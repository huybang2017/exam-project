from datetime import datetime, timedelta

import pytest

from app.domain import rules
from app.domain.entities import ROLE_ADMIN, ROLE_STUDENT, ROLE_TEACHER, Attempt, Exam, ExamRoom, User
from app.domain.errors import ConflictError, ForbiddenError, InvalidError, NotFoundError

NOW = datetime(2026, 10, 10, 8, 0, 0)


def exam(**kw) -> Exam:
    base = dict(title="Đề", description="", duration_minutes=30, start_time=NOW - timedelta(hours=1),
                end_time=NOW + timedelta(hours=1), owner_id=7, id=1)
    return Exam(**{**base, **kw})


def attempt(**kw) -> Attempt:
    base = dict(exam_id=1, user_id=2, started_at=NOW, deadline=NOW + timedelta(minutes=30), id=1)
    return Attempt(**{**base, **kw})


def room(**kw) -> ExamRoom:
    base = dict(exam_id=1, owner_id=7, name="Phòng 1", code="ABC123", start_time=NOW - timedelta(hours=1),
                end_time=NOW + timedelta(hours=1), is_open=True, id=1, member_ids=[2])
    return ExamRoom(**{**base, **kw})


def test_exactly_one_correct():
    assert rules.exactly_one_correct([False, True, False])
    assert not rules.exactly_one_correct([False, False])
    assert not rules.exactly_one_correct([True, True])


def test_ensure_role():
    rules.ensure_role(User("a", "a", ROLE_TEACHER, "h", 1), ROLE_TEACHER, ROLE_ADMIN)
    with pytest.raises(ForbiddenError):
        rules.ensure_role(User("a", "a", ROLE_STUDENT, "h", 1), ROLE_TEACHER, ROLE_ADMIN)


def test_exam_owner_or_admin():
    rules.ensure_exam_owner(exam(), User("t", "t", ROLE_TEACHER, "h", 7))
    rules.ensure_exam_owner(exam(), User("ad", "ad", ROLE_ADMIN, "h", 99))
    with pytest.raises(ForbiddenError):
        rules.ensure_exam_owner(exam(), User("other", "o", ROLE_TEACHER, "h", 8))


def test_window_open():
    rules.ensure_window_open(exam(), NOW)
    with pytest.raises(ForbiddenError, match="Chưa đến giờ thi"):
        rules.ensure_window_open(exam(start_time=NOW + timedelta(minutes=1)), NOW)
    with pytest.raises(ForbiddenError, match="đã kết thúc"):
        rules.ensure_window_open(exam(end_time=NOW - timedelta(minutes=1)), NOW)


def test_deadline_is_capped_by_exam_end():
    assert rules.compute_deadline(NOW, 30, NOW + timedelta(hours=2)) == NOW + timedelta(minutes=30)
    assert rules.compute_deadline(NOW, 30, NOW + timedelta(minutes=10)) == NOW + timedelta(minutes=10)


def test_remaining_seconds():
    assert rules.remaining_seconds(attempt(), NOW) == 1800
    assert rules.remaining_seconds(attempt(), NOW + timedelta(hours=1)) == 0
    assert rules.remaining_seconds(attempt(submitted_at=NOW), NOW) == 0


def test_save_answers_window_with_grace():
    a = attempt()
    rules.ensure_can_save_answers(a, a.deadline + timedelta(seconds=5), 5)
    with pytest.raises(ConflictError, match="hết giờ"):
        rules.ensure_can_save_answers(a, a.deadline + timedelta(seconds=6), 5)
    with pytest.raises(ConflictError, match="đã nộp"):
        rules.ensure_can_save_answers(attempt(submitted_at=NOW), NOW, 5)


def test_to_ten_scale():
    assert rules.to_ten_scale(2, 4) == 5.0
    assert rules.to_ten_scale(1, 3) == 3.33
    assert rules.to_ten_scale(0, 0) == 0.0


def test_publish_rejected_after_end():
    rules.ensure_can_publish(exam(), NOW)
    with pytest.raises(ConflictError):
        rules.ensure_can_publish(exam(end_time=NOW), NOW)


# ------------------------------------------------------------------ phòng thi
def test_shuffled_order_is_stable_and_differs_between_students():
    ids = list(range(1, 11))
    a1 = rules.shuffled_order(ids, rules.shuffle_seed(1, 100))
    a2 = rules.shuffled_order(ids, rules.shuffle_seed(1, 100))
    b = rules.shuffled_order(ids, rules.shuffle_seed(1, 101))

    assert a1 == a2, "cùng (phòng, thí sinh) phải ra cùng thứ tự để F5 không bị đảo lại"
    assert sorted(a1) == ids, "đảo chỉ đổi thứ tự, không mất hay thêm câu nào"
    assert a1 != b, "hai thí sinh khác nhau phải ra thứ tự khác nhau"


def test_room_owner_or_admin():
    rules.ensure_room_owner(room(), User("t", "t", ROLE_TEACHER, "h", 7))
    rules.ensure_room_owner(room(), User("ad", "ad", ROLE_ADMIN, "h", 99))
    with pytest.raises(ForbiddenError, match="giáo viên khác"):
        rules.ensure_room_owner(room(), User("other", "o", ROLE_TEACHER, "h", 8))


def test_room_must_be_open_and_inside_its_window():
    rules.ensure_room_open(room(), NOW)
    with pytest.raises(ForbiddenError, match="chưa mở"):
        rules.ensure_room_open(room(is_open=False), NOW)
    with pytest.raises(ForbiddenError, match="chưa đến giờ"):
        rules.ensure_room_open(room(start_time=NOW + timedelta(minutes=1)), NOW)
    with pytest.raises(ForbiddenError, match="đã kết thúc"):
        rules.ensure_room_open(room(end_time=NOW - timedelta(minutes=1)), NOW)


def test_room_membership():
    rules.ensure_room_member(room(member_ids=[2]), 2)
    with pytest.raises(ForbiddenError, match="không thuộc phòng"):
        rules.ensure_room_member(room(member_ids=[2]), 3)


def test_room_exam_must_be_published():
    assert rules.ensure_room_has_exam(room(), exam(is_published=True))
    with pytest.raises(ConflictError, match="chưa được công bố"):
        rules.ensure_room_has_exam(room(), exam(is_published=False))
    with pytest.raises(NotFoundError):
        rules.ensure_room_has_exam(room(exam_id=2), exam(id=1))


def test_windows_must_end_after_start():
    rules.ensure_room_window(NOW, NOW + timedelta(hours=1))
    rules.ensure_exam_window(NOW, NOW + timedelta(hours=1))
    with pytest.raises(InvalidError):
        rules.ensure_room_window(NOW, NOW)
    with pytest.raises(InvalidError):
        rules.ensure_exam_window(NOW, NOW - timedelta(minutes=1))


def test_room_code_is_normalized():
    assert rules.normalize_room_code("  ab-12 ") == "AB-12"
