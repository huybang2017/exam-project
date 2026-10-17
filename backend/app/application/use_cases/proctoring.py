"""Giám sát thi: cấu hình theo đề, ghi nhận vi phạm, tự nộp khi vượt ngưỡng, xem lại bằng chứng.

Client chỉ BÁO CÁO sự kiện; server mới là nơi đếm và quyết định tự nộp bài (client có thể bị sửa/né).
"""
from datetime import timedelta

from app.application.dto import ViolationOutcome
from app.application.use_cases.attempts import AttemptGrader, load_own_attempt
from app.application.use_cases.exams import load_owned_exam
from app.domain import rules
from app.domain.entities import V_LIMIT_REACHED, ProctorSettings, User, Violation, ViolationSummary
from app.domain.errors import ConflictError, NotFoundError
from app.domain.ports import Clock, EvidenceStorage
from app.domain.repositories import UnitOfWork


async def _settings_or_default(uow: UnitOfWork, exam_id: int) -> ProctorSettings:
    return await uow.proctor.get_settings(exam_id) or ProctorSettings(exam_id=exam_id)


class GetProctorSettings:
    """Ai đăng nhập cũng đọc được cấu hình giám sát của đề (thí sinh cần biết để bật camera trước khi thi)."""

    def __init__(self, uow: UnitOfWork) -> None:
        self.uow = uow

    async def execute(self, exam_id: int) -> ProctorSettings:
        if await self.uow.exams.get(exam_id) is None:
            raise NotFoundError("Không tìm thấy đề thi")
        return await _settings_or_default(self.uow, exam_id)


class SaveProctorSettings:
    def __init__(self, uow: UnitOfWork) -> None:
        self.uow = uow

    async def execute(
        self, exam_id: int, user: User, enabled: bool, require_camera: bool, require_fullscreen: bool, max_violations: int
    ) -> ProctorSettings:
        await load_owned_exam(self.uow, exam_id, user)
        rules.ensure_valid_violation_limit(max_violations)
        settings = ProctorSettings(exam_id, enabled, require_camera, require_fullscreen, max_violations)
        await self.uow.proctor.save_settings(settings)
        await self.uow.commit()
        return settings


class RecordViolation:
    """Ghi một vi phạm do client báo. Đủ ngưỡng thì server tự nộp bài và ghi dòng `limit_reached`."""

    def __init__(self, uow: UnitOfWork, clock: Clock, storage: EvidenceStorage) -> None:
        self.uow, self.clock, self.storage = uow, clock, storage

    async def execute(
        self, attempt_id: int, user_id: int, vtype: str, detail: str = "", image: bytes | None = None
    ) -> ViolationOutcome:
        rules.ensure_reportable_violation(vtype)
        attempt = await load_own_attempt(self.uow, attempt_id, user_id)
        if attempt.is_submitted:
            raise ConflictError("Bài đã nộp")

        settings = await _settings_or_default(self.uow, attempt.exam_id)
        if not settings.enabled:  # đề không giám sát: bỏ qua, không phải lỗi
            return ViolationOutcome(recorded=False, count=0, max=0, auto_submitted=False)

        counted_so_far = await self.uow.proctor.count_counted(attempt.id)
        now = self.clock.now()
        if rules.is_duplicate_violation(await self.uow.proctor.last_violation(attempt.id), vtype, now):
            return ViolationOutcome(False, counted_so_far, settings.max_violations, False)

        evidence_key = None
        if image is not None and rules.can_store_evidence(image, await self.uow.proctor.count_evidence(attempt.id)):
            evidence_key = await self.storage.save(image)

        counted = rules.counts_toward_limit(vtype)
        await self.uow.proctor.add_violation(
            Violation(attempt.id, vtype, now, detail[:300], counted=counted, evidence_key=evidence_key)
        )
        total = counted_so_far + (1 if counted else 0)

        if counted and rules.limit_reached(total, settings.max_violations):
            await self.uow.proctor.add_violation(
                Violation(attempt.id, V_LIMIT_REACHED, now,
                          f"Vượt ngưỡng {settings.max_violations} lần vi phạm, hệ thống tự nộp bài")
            )
            await AttemptGrader(self.uow, self.clock).submit(attempt, auto=True)  # commit cùng giao dịch
            return ViolationOutcome(True, total, settings.max_violations, True)

        await self.uow.commit()
        return ViolationOutcome(True, total, settings.max_violations, False)


async def _load_attempt_for_teacher(uow: UnitOfWork, attempt_id: int, user: User):
    attempt = await uow.attempts.get(attempt_id)
    if attempt is None:
        raise NotFoundError("Không tìm thấy bài làm")
    await load_owned_exam(uow, attempt.exam_id, user)  # chỉ giáo viên chủ đề (hoặc admin)
    return attempt


class ListAttemptViolations:
    def __init__(self, uow: UnitOfWork) -> None:
        self.uow = uow

    async def execute(self, attempt_id: int, user: User) -> list[Violation]:
        attempt = await _load_attempt_for_teacher(self.uow, attempt_id, user)
        return await self.uow.proctor.list_for_attempt(attempt.id)


class ViolationSummaryForExam:
    def __init__(self, uow: UnitOfWork) -> None:
        self.uow = uow

    async def execute(self, exam_id: int, user: User) -> list[ViolationSummary]:
        await load_owned_exam(self.uow, exam_id, user)
        return await self.uow.proctor.summary_for_exam(exam_id)


class GetEvidence:
    def __init__(self, uow: UnitOfWork, storage: EvidenceStorage) -> None:
        self.uow, self.storage = uow, storage

    async def execute(self, violation_id: int, user: User) -> bytes:
        violation = await self.uow.proctor.get_violation(violation_id)
        if violation is None or violation.evidence_key is None:
            raise NotFoundError("Không có ảnh bằng chứng")
        await _load_attempt_for_teacher(self.uow, violation.attempt_id, user)
        return await self.storage.read(violation.evidence_key)


class PurgeExpiredEvidence:
    """Xoá ảnh bằng chứng quá thời hạn lưu trữ (giảm rủi ro quyền riêng tư và dung lượng)."""

    def __init__(self, uow: UnitOfWork, clock: Clock, storage: EvidenceStorage, retention_days: int) -> None:
        self.uow, self.clock, self.storage, self.retention_days = uow, clock, storage, retention_days

    async def execute(self) -> int:
        cutoff = self.clock.now() - timedelta(days=self.retention_days)
        expired = await self.uow.proctor.evidence_older_than(cutoff)
        for v in expired:
            await self.storage.delete(v.evidence_key)
            await self.uow.proctor.clear_evidence(v.id)
        if expired:
            await self.uow.commit()
        return len(expired)
