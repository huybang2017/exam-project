"""Giám sát thi: quy tắc thuần và use case, chạy bằng repository giả (không cần DB)."""
import asyncio
from datetime import datetime, timedelta

import pytest

from app.application.use_cases.attempts import GetAttemptResult
from app.application.use_cases.exams import ExamResults
from app.application.use_cases.proctoring import (
    GetEvidence,
    GetProctorSettings,
    ListAttemptViolations,
    PurgeExpiredEvidence,
    RecordViolation,
    SaveProctorSettings,
    ViolationSummaryForExam,
)
from app.domain import rules
from app.domain.entities import (
    BEHAVIOR_NOTES,
    ROLE_TEACHER,
    V_COPY_PASTE,
    V_DETECTOR_UNAVAILABLE,
    V_FACE_AWAY,
    V_GAZE_AWAY,
    V_HAND_IN_VIEW,
    V_HAND_NEAR_FACE,
    V_LIMIT_REACHED,
    V_LOOKING_DOWN,
    V_NO_FACE,
    V_TAB_HIDDEN,
    V_WINDOW_BLUR,
    User,
    Violation,
)
from app.domain.errors import ConflictError, ForbiddenError, InvalidError, NotFoundError

from .fakes import FakeEvidenceStorage
from .test_use_cases import World

run = asyncio.run
NOW = datetime(2026, 10, 10, 8, 0, 0)
JPEG = bytes([0xFF, 0xD8, 0xFF, 0xE0]) + b"fake-image-bytes"


# ---------------------------------------------------------------- quy tắc thuần
def test_only_listed_types_count_toward_limit():
    assert rules.counts_toward_limit(V_TAB_HIDDEN) and rules.counts_toward_limit(V_NO_FACE)
    assert not rules.counts_toward_limit(V_COPY_PASTE) and not rules.counts_toward_limit(V_FACE_AWAY)


def test_client_cannot_report_server_only_or_unknown_types():
    rules.ensure_reportable_violation(V_TAB_HIDDEN)
    for bad in (V_LIMIT_REACHED, "lam-bai-ho", ""):
        with pytest.raises(InvalidError):
            rules.ensure_reportable_violation(bad)


def test_detector_unavailable_is_reportable_but_never_counts_toward_limit():
    rules.ensure_reportable_violation(V_DETECTOR_UNAVAILABLE)
    assert not rules.counts_toward_limit(V_DETECTOR_UNAVAILABLE)


def test_focus_loss_events_close_together_are_merged():
    last = Violation(1, V_TAB_HIDDEN, NOW, counted=True)
    assert rules.is_duplicate_violation(last, V_WINDOW_BLUR, NOW + timedelta(seconds=1))  # tab_hidden kéo theo blur
    assert rules.is_duplicate_violation(last, V_TAB_HIDDEN, NOW + timedelta(seconds=2))
    assert not rules.is_duplicate_violation(last, V_WINDOW_BLUR, NOW + timedelta(seconds=3))
    assert not rules.is_duplicate_violation(last, V_NO_FACE, NOW + timedelta(seconds=1))  # khác bản chất
    assert not rules.is_duplicate_violation(None, V_TAB_HIDDEN, NOW)


def test_limit_and_settings_validation():
    assert rules.limit_reached(3, 3) and not rules.limit_reached(2, 3)
    for ok in (1, 5, 50):
        rules.ensure_valid_violation_limit(ok)
    for bad in (0, 51, -1):
        with pytest.raises(InvalidError):
            rules.ensure_valid_violation_limit(bad)


def test_evidence_must_be_small_jpeg_and_limited_in_number():
    assert rules.can_store_evidence(JPEG, 0)
    assert not rules.can_store_evidence(b"GIF89a-not-jpeg", 0)
    assert not rules.can_store_evidence(JPEG + b"x" * rules.MAX_EVIDENCE_BYTES, 0)
    assert not rules.can_store_evidence(JPEG, rules.MAX_EVIDENCE_PER_ATTEMPT)


# ---------------------------------------------------------------- use case
class Proctored(World):
    """Kỳ thi mẫu đã bật giám sát với ngưỡng `limit` và một bài làm đang mở của sinh viên."""

    def __init__(self, limit: int = 3, **kwargs):
        super().__init__(**kwargs)
        self.storage = FakeEvidenceStorage()
        run(SaveProctorSettings(self.uow).execute(self.exam_id, self.teacher, True, True, True, limit))
        self.attempt_id = self.start()[0].attempt.id

    def report(self, vtype: str, image: bytes | None = None, user: User | None = None, detail: str = ""):
        uc = RecordViolation(self.uow, self.clock, self.storage)
        return run(uc.execute(self.attempt_id, (user or self.student).id, vtype, detail, image))

    def violation_types(self) -> list[str]:
        return [v.type for v in run(self.uow.proctor.list_for_attempt(self.attempt_id))]


def test_settings_default_to_disabled_and_only_owner_can_change():
    w = World()
    default = run(GetProctorSettings(w.uow).execute(w.exam_id))
    assert default.enabled is False
    other = run(w.uow.users.add(User("gv2", "GV2", ROLE_TEACHER, "h")))
    with pytest.raises(ForbiddenError):
        run(SaveProctorSettings(w.uow).execute(w.exam_id, other, True, True, True, 3))
    with pytest.raises(InvalidError):
        run(SaveProctorSettings(w.uow).execute(w.exam_id, w.teacher, True, True, True, 0))
    saved = run(SaveProctorSettings(w.uow).execute(w.exam_id, w.teacher, True, False, True, 4))
    assert (saved.enabled, saved.require_camera, saved.max_violations) == (True, False, 4)
    with pytest.raises(NotFoundError):
        run(GetProctorSettings(w.uow).execute(424242))


def test_violations_are_ignored_when_proctoring_is_off():
    w = World()
    attempt_id = w.start()[0].attempt.id
    out = run(RecordViolation(w.uow, w.clock, FakeEvidenceStorage()).execute(attempt_id, w.student.id, V_TAB_HIDDEN))
    assert (out.recorded, out.max, out.auto_submitted) == (False, 0, False)
    assert run(w.uow.proctor.list_for_attempt(attempt_id)) == []


def test_counted_violations_increase_count_but_log_only_types_do_not():
    w = Proctored(limit=5)
    assert w.report(V_TAB_HIDDEN).count == 1
    w.clock.advance(seconds=5)
    assert w.report(V_COPY_PASTE).count == 1  # chỉ ghi log
    w.clock.advance(seconds=5)
    assert w.report(V_FACE_AWAY).count == 1
    w.clock.advance(seconds=5)
    out = w.report(V_NO_FACE, detail="Không thấy khuôn mặt")
    assert (out.recorded, out.count, out.max) == (True, 2, 5)
    assert w.violation_types() == [V_TAB_HIDDEN, V_COPY_PASTE, V_FACE_AWAY, V_NO_FACE]


def test_ai_behavior_notes_are_recorded_but_never_count_or_auto_submit():
    w = Proctored(limit=1)  # ngưỡng thấp nhất: chỉ một vi phạm thật là bị nộp bài
    behaviors = (V_GAZE_AWAY, V_LOOKING_DOWN, V_HAND_IN_VIEW, V_HAND_NEAR_FACE, V_FACE_AWAY)
    for _ in range(3):  # lặp nhiều lần vẫn không tính điểm vi phạm
        for b in behaviors:
            w.clock.advance(seconds=5)
            out = w.report(b, JPEG)
            assert (out.recorded, out.count, out.auto_submitted) == (True, 0, False), b
    assert all(rules.ensure_reportable_violation(b) is None for b in behaviors)
    assert not any(rules.counts_toward_limit(b) for b in behaviors)
    assert all(b in BEHAVIOR_NOTES for b in behaviors)
    assert w.report(V_TAB_HIDDEN).auto_submitted  # vi phạm thật vẫn tự nộp bài như cũ


def test_tab_hidden_followed_by_blur_is_counted_once():
    w = Proctored(limit=5)
    assert w.report(V_TAB_HIDDEN).count == 1
    w.clock.advance(seconds=1)
    merged = w.report(V_WINDOW_BLUR)
    assert (merged.recorded, merged.count) == (False, 1)
    assert w.violation_types() == [V_TAB_HIDDEN]


def test_reaching_the_limit_auto_submits_once_and_logs_the_reason():
    w = Proctored(limit=3)
    for _ in range(2):
        assert not w.report(V_TAB_HIDDEN).auto_submitted
        w.clock.advance(seconds=5)
    last = w.report(V_TAB_HIDDEN)
    assert (last.count, last.max, last.auto_submitted) == (3, 3, True)
    assert w.violation_types()[-1] == V_LIMIT_REACHED

    result = run(GetAttemptResult(w.uow, w.clock).execute(w.attempt_id, w.student.id))
    assert result.attempt.auto_submitted is True and result.attempt.is_submitted
    with pytest.raises(ConflictError):  # bài đã nộp thì không nhận thêm vi phạm
        w.report(V_TAB_HIDDEN)


def test_cannot_report_for_someone_elses_attempt_or_with_a_forged_type():
    w = Proctored()
    other = run(w.uow.users.add(User("sv2", "SV2", "student", "h")))
    with pytest.raises(NotFoundError):
        w.report(V_TAB_HIDDEN, user=other)
    with pytest.raises(InvalidError):
        w.report(V_LIMIT_REACHED)


def test_evidence_is_stored_only_for_valid_jpeg_and_up_to_the_cap():
    w = Proctored(limit=50)
    w.report(V_NO_FACE, image=b"not-an-image")
    assert w.storage.files == {}  # vi phạm vẫn được ghi, chỉ bỏ ảnh sai định dạng
    assert w.violation_types() == [V_NO_FACE]
    for _ in range(rules.MAX_EVIDENCE_PER_ATTEMPT + 3):
        w.clock.advance(seconds=5)
        w.report(V_NO_FACE, image=JPEG)
    assert len(w.storage.files) == rules.MAX_EVIDENCE_PER_ATTEMPT


def test_teacher_can_review_violations_and_evidence_but_other_teachers_cannot():
    w = Proctored(limit=10)
    w.report(V_NO_FACE, image=JPEG)
    other = run(w.uow.users.add(User("gv2", "GV2", ROLE_TEACHER, "h")))

    items = run(ListAttemptViolations(w.uow).execute(w.attempt_id, w.teacher))
    assert [v.type for v in items] == [V_NO_FACE] and items[0].evidence_key
    assert run(GetEvidence(w.uow, w.storage).execute(items[0].id, w.teacher)) == JPEG
    with pytest.raises(ForbiddenError):
        run(ListAttemptViolations(w.uow).execute(w.attempt_id, other))
    with pytest.raises(ForbiddenError):
        run(GetEvidence(w.uow, w.storage).execute(items[0].id, other))
    with pytest.raises(NotFoundError):
        run(GetEvidence(w.uow, w.storage).execute(999999, w.teacher))

    summary = run(ViolationSummaryForExam(w.uow).execute(w.exam_id, w.teacher))
    assert [(s.username, s.total, s.counted) for s in summary] == [("sv", 1, 1)]


def test_results_include_the_counted_violations():
    w = Proctored(limit=10)
    w.report(V_TAB_HIDDEN)
    w.clock.advance(seconds=5)
    w.report(V_COPY_PASTE)  # không tính
    rows = run(ExamResults(w.uow).execute(w.exam_id, w.teacher))
    assert [(r.username, r.violation_count) for r in rows] == [("sv", 1)]


def test_expired_evidence_is_purged_but_the_violation_log_stays():
    w = Proctored(limit=10)
    w.report(V_NO_FACE, image=JPEG)
    purge = PurgeExpiredEvidence(w.uow, w.clock, w.storage, retention_days=30)
    assert run(purge.execute()) == 0  # chưa quá hạn
    w.clock.advance(days=31)
    assert run(purge.execute()) == 1
    assert w.storage.files == {}
    log = run(w.uow.proctor.list_for_attempt(w.attempt_id))
    assert [v.type for v in log] == [V_NO_FACE] and log[0].evidence_key is None
