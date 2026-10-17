"""Test use case phòng thi: tạo/gán SV/mở-đóng, vào phòng bằng mã, đảo câu hỏi, xem lại bài."""
import asyncio
from datetime import timedelta

import pytest

from app.application.dto import AnswerChoice, AttemptPolicy, NewChoice, NewExamItem
from app.application.use_cases.attempts import (
    GetAttempt,
    ReviewAttempt,
    SaveAnswers,
    StartAttempt,
    StartRoomAttempt,
    SubmitAttempt,
)
from app.application.use_cases.exams import CreateExam, PublishExam
from app.application.use_cases.questions import CreateQuestion
from app.application.use_cases.rooms import (
    CreateRoom,
    GetRoom,
    JoinRoom,
    SetRoomMembers,
    SetRoomOpen,
)
from app.domain.entities import ROLE_ADMIN, ROLE_STUDENT, ROLE_TEACHER, User
from app.domain.errors import ConflictError, ForbiddenError, InvalidError, NotFoundError

from .fakes import FakeCache, FakeClock, FakeUnitOfWork

POLICY = AttemptPolicy(cache_enabled=True, cache_ttl_seconds=60, submit_grace_seconds=5)
run = asyncio.run


class RoomWorld:
    """Giáo viên có đề đã công bố 4 câu, 3 sinh viên, và một phòng thi chưa mở."""

    def __init__(self, *, shuffle: bool = True, open_now: bool = True, n_students: int = 3):
        self.uow, self.clock, self.cache = FakeUnitOfWork(), FakeClock(), FakeCache()
        self.teacher = run(self.uow.users.add(User("gv", "GV", ROLE_TEACHER, "h")))
        self.admin = run(self.uow.users.add(User("ad", "AD", ROLE_ADMIN, "h")))
        self.students = [
            run(self.uow.users.add(User(f"sv{i}", f"SV {i}", ROLE_STUDENT, "h")))
            for i in range(1, n_students + 1)
        ]
        self.questions = [
            run(CreateQuestion(self.uow).execute(
                self.teacher.id, f"Câu {i}?", [NewChoice("A"), NewChoice("B", True), NewChoice("C")]))
            for i in range(4)
        ]
        now = self.clock.now()
        exam = run(CreateExam(self.uow).execute(
            self.teacher, "Đề", "", 30, now - timedelta(hours=1), now + timedelta(days=1),
            [NewExamItem(q.id) for q in self.questions]))
        self.exam_id = exam.id
        run(PublishExam(self.uow, self.cache, self.clock).execute(exam.id, self.teacher))
        self.room = run(CreateRoom(self.uow, self.clock).execute(
            self.teacher, self.exam_id, "Phòng 1", "ABC123", now - timedelta(hours=1),
            now + timedelta(days=1), shuffle, [s.id for s in self.students]))
        if open_now:
            run(SetRoomOpen(self.uow).execute(self.room.id, self.teacher, True))
            self.room = run(self.uow.rooms.get(self.room.id))  # nạp lại để thấy cờ is_open

    def correct_for(self, question_id: int) -> int:
        """Đáp án đúng của một câu, tra theo id để không phụ thuộc thứ tự sau khi đã đảo."""
        q = next(q for q in self.questions if q.id == question_id)
        return next(c.id for c in q.choices if c.is_correct)

    def answer_all_correct(self, view, student: User):
        answers = [AnswerChoice(q.id, self.correct_for(q.id)) for q in view.questions]
        return run(SaveAnswers(self.uow, self.clock, POLICY).execute(view.attempt.id, student.id, answers))

    def start(self, student: User):
        """Bắt đầu thi trong phòng -> (AttemptView, vừa_tạo_mới)."""
        return run(StartRoomAttempt(self.uow, self.cache, self.clock, POLICY).execute(self.room.id, student.id))

    def start_view(self, student: User):
        return self.start(student)[0]


# ------------------------------------------------------------------ tạo / gán / mở
def test_teacher_creates_room_for_published_exam():
    w = RoomWorld()
    assert w.room.code == "ABC123"
    assert w.room.member_ids == [s.id for s in w.students]
    assert w.room.is_open


def test_room_code_is_normalized_and_unique():
    w = RoomWorld()
    with pytest.raises(ConflictError, match="Mã phòng"):
        run(CreateRoom(w.uow, w.clock).execute(
            w.teacher, w.exam_id, "Phòng 2", " abc123 ", w.clock.now(), w.clock.now() + timedelta(hours=1),
            True, []))


def test_room_needs_a_published_exam():
    w = RoomWorld()
    exam = run(w.uow.exams.get(w.exam_id))
    exam.is_published = False
    run(w.uow.exams.save(exam))
    with pytest.raises(ConflictError, match="công bố"):
        run(CreateRoom(w.uow, w.clock).execute(
            w.teacher, w.exam_id, "P", "XYZ999", w.clock.now(), w.clock.now() + timedelta(hours=1), True, []))


def test_room_end_must_be_after_start():
    w = RoomWorld()
    now = w.clock.now()
    with pytest.raises(InvalidError):
        run(CreateRoom(w.uow, w.clock).execute(w.teacher, w.exam_id, "P", "XYZ999", now, now, True, []))


def test_only_students_can_be_assigned():
    w = RoomWorld()
    with pytest.raises(InvalidError, match="không phải sinh viên"):
        run(SetRoomMembers(w.uow).execute(w.room.id, w.teacher, [w.students[0].id, w.teacher.id]))


def test_unknown_user_cannot_be_assigned():
    w = RoomWorld()
    with pytest.raises(InvalidError, match="Không tìm thấy"):
        run(SetRoomMembers(w.uow).execute(w.room.id, w.teacher, [9999]))


def test_other_teacher_cannot_touch_the_room():
    w = RoomWorld()
    other = run(w.uow.users.add(User("gv2", "GV2", ROLE_TEACHER, "h")))
    with pytest.raises(ForbiddenError):
        run(SetRoomOpen(w.uow).execute(w.room.id, other, False))
    # admin thì được phép
    run(SetRoomOpen(w.uow).execute(w.room.id, w.admin, False))


def test_teacher_sees_students_but_student_does_not():
    w = RoomWorld()
    _, students, is_owner = run(GetRoom(w.uow).execute(w.room.id, w.teacher))
    assert is_owner and len(students) == 3 and not any(s.has_attempt for s in students)

    _, mine, is_owner = run(GetRoom(w.uow).execute(w.room.id, w.students[0]))
    assert not is_owner and mine == []

    with pytest.raises(ForbiddenError):
        run(GetRoom(w.uow).execute(w.room.id, run(w.uow.users.add(User("x", "X", ROLE_STUDENT, "h")))))


# ------------------------------------------------------------------ sinh viên vào phòng
def test_student_joins_by_code_and_is_idempotent():
    w = RoomWorld()
    newcomer = run(w.uow.users.add(User("new", "Mới", ROLE_STUDENT, "h")))
    before = run(w.uow.rooms.count_memberships(newcomer.id))

    joined = run(JoinRoom(w.uow).execute("  abc123 ", newcomer))
    assert joined.id == w.room.id
    assert run(w.uow.rooms.count_memberships(newcomer.id)) == before + 1

    run(JoinRoom(w.uow).execute("ABC123", newcomer))  # vào lần hai không tăng thêm
    assert run(w.uow.rooms.count_memberships(newcomer.id)) == before + 1


def test_join_unknown_code_is_not_found():
    w = RoomWorld()
    with pytest.raises(NotFoundError):
        run(JoinRoom(w.uow).execute("NOPE", w.students[0]))


def test_student_not_in_room_cannot_start():
    w = RoomWorld()
    outsider = run(w.uow.users.add(User("out", "Ngoài", ROLE_STUDENT, "h")))
    with pytest.raises(ForbiddenError, match="không thuộc phòng"):
        w.start(outsider)


def test_closing_room_locks_new_students_but_not_ongoing_ones():
    w = RoomWorld(open_now=False)
    with pytest.raises(ForbiddenError, match="chưa mở"):
        w.start(w.students[0])

    run(SetRoomOpen(w.uow).execute(w.room.id, w.teacher, True))
    view, created = w.start(w.students[0])
    assert created

    run(SetRoomOpen(w.uow).execute(w.room.id, w.teacher, False))
    again, created_again = w.start(w.students[0])
    assert not created_again and again.attempt.id == view.attempt.id, "vào lại phải nhận đúng bài cũ"

    # Thí sinh chưa bắt đầu thì đóng phòng là không thi được nữa
    with pytest.raises(ForbiddenError, match="chưa mở"):
        w.start(w.students[1])


# ------------------------------------------------------------------ đảo câu hỏi
def test_room_shuffles_questions_differently_per_student():
    w = RoomWorld(shuffle=True)
    a = w.start_view(w.students[0]).questions
    b = w.start_view(w.students[1]).questions

    ids_a, ids_b = [q.id for q in a], [q.id for q in b]
    assert sorted(ids_a) == sorted(ids_b) == [q.id for q in w.questions]
    assert ids_a != ids_b, "hai thí sinh phải thấy thứ tự câu hỏi khác nhau"


def test_shuffled_order_is_stable_when_reopening_the_attempt():
    w = RoomWorld(shuffle=True)
    first = w.start_view(w.students[0])
    reopened = run(GetAttempt(w.uow, w.cache, w.clock, POLICY).execute(first.attempt.id, w.students[0].id))
    assert [q.id for q in reopened.questions] == [q.id for q in first.questions]


def test_order_survives_re_entering_through_the_exam_endpoint():
    """Vào phòng thi rồi F5 (hoặc vào lại từ danh sách đề) phải ra đúng thứ tự đã đảo.

    Đường vào lại dùng POST /api/exams/{id}/attempts chứ không phải phòng, nên nó phải tự suy ra
    phòng từ chính bài làm chứ không được phụ thuộc tham số của request.
    """
    w = RoomWorld(shuffle=True)
    via_room = w.start_view(w.students[0])
    via_exam, created = run(StartAttempt(w.uow, w.cache, w.clock, POLICY).execute(w.exam_id, w.students[0].id))

    assert not created, "phải trả lại bài làm cũ chứ không tạo bài mới"
    assert via_exam.attempt.id == via_room.attempt.id
    assert [q.id for q in via_exam.questions] == [q.id for q in via_room.questions]


def test_room_without_shuffle_keeps_exam_order():
    w = RoomWorld(shuffle=False)
    view = w.start_view(w.students[0])
    assert [q.id for q in view.questions] == [q.id for q in w.questions]


def test_direct_exam_start_is_never_shuffled():
    """Thi không qua phòng thì giữ thứ tự gốc của đề, không phụ thuộc seed nào."""
    w = RoomWorld(shuffle=True)
    direct, _ = run(StartAttempt(w.uow, w.cache, w.clock, POLICY).execute(w.exam_id, w.students[2].id))
    assert [q.id for q in direct.questions] == [q.id for q in w.questions]
    assert direct.attempt.room_id is None


# ------------------------------------------------------------------ làm bài + xem lại
def test_full_room_attempt_flow_grades_and_allows_review():
    w = RoomWorld()
    view = w.start_view(w.students[0])
    w.answer_all_correct(view, w.students[0])
    result, _ = run(SubmitAttempt(w.uow, w.clock).execute(view.attempt.id, w.students[0].id))
    assert result.attempt.score == 10.0

    attempt, reviews = run(ReviewAttempt(w.uow).execute(view.attempt.id, w.students[0].id))
    assert len(reviews) == 4
    assert all(r.correct for r in reviews)
    assert all(sum(c.chosen for c in r.choices) == 1 for r in reviews), "mỗi câu đúng một lựa chọn được chọn"
    assert all(next(c for c in r.choices if c.chosen).is_correct for r in reviews)
    assert attempt.room_id == w.room.id


def test_review_is_locked_before_submit():
    w = RoomWorld()
    view = w.start_view(w.students[0])
    with pytest.raises(ConflictError, match="chưa được nộp"):
        run(ReviewAttempt(w.uow).execute(view.attempt.id, w.students[0].id))


def test_room_students_list_reflects_attempts():
    w = RoomWorld()
    view = w.start_view(w.students[0])
    w.answer_all_correct(view, w.students[0])
    run(SubmitAttempt(w.uow, w.clock).execute(view.attempt.id, w.students[0].id))
    _, students, _ = run(GetRoom(w.uow).execute(w.room.id, w.teacher))
    by_name = {s.username: s for s in students}
    assert by_name["sv1"].has_attempt and by_name["sv1"].submitted and by_name["sv1"].score == 10.0
    assert not by_name["sv2"].has_attempt


def test_room_results_only_covers_that_room():
    from app.application.use_cases.rooms import RoomResults

    w = RoomWorld()
    other = run(CreateRoom(w.uow, w.clock).execute(
        w.teacher, w.exam_id, "Phòng 2", "XYZ999", w.clock.now() - timedelta(hours=1),
        w.clock.now() + timedelta(hours=1), False, [w.students[1].id, w.students[2].id]))
    run(SetRoomOpen(w.uow).execute(other.id, w.teacher, True))

    a = w.start_view(w.students[0])
    run(SubmitAttempt(w.uow, w.clock).execute(a.attempt.id, w.students[0].id))
    b, _ = run(StartRoomAttempt(w.uow, w.cache, w.clock, POLICY).execute(other.id, w.students[1].id))
    run(SubmitAttempt(w.uow, w.clock).execute(b.attempt.id, w.students[1].id))

    mine = run(RoomResults(w.uow).execute(w.room.id, w.teacher))
    assert [r.username for r in mine] == ["sv1"]