"""Cài đặt giả trong bộ nhớ cho các port/repository: test use case không cần DB, HTTP hay đồng hồ thật."""
import copy
from datetime import datetime, timedelta

from app.domain import rules
from app.domain.entities import (
    ROLE_ADMIN,
    ROLE_STUDENT,
    ROLE_TEACHER,
    Attempt,
    ChoiceReview,
    Exam,
    ExamResultRow,
    ExamRoom,
    GradeInputs,
    PublicChoice,
    PublicQuestion,
    Question,
    QuestionReview,
    RoomStudentRow,
    User,
)
from app.domain.entities import ProctorSettings, Violation, ViolationSummary
from app.domain.errors import ConflictError, DuplicateAttemptError, NotFoundError, UnauthorizedError
from app.domain.ports import TokenPayload


class FakeClock:
    def __init__(self, now: datetime | None = None) -> None:
        self._now = now or datetime(2026, 10, 10, 8, 0, 0)

    def now(self) -> datetime:
        return self._now

    def advance(self, **kwargs) -> None:
        self._now += timedelta(**kwargs)


class FakeHasher:
    async def hash(self, password: str) -> str:
        return f"hashed:{password}"

    async def verify(self, password: str, stored: str | None) -> bool:
        return stored is not None and stored == f"hashed:{password}"


class FakeTokens:
    def create(self, user_id: int, role: str) -> str:
        return f"token-{user_id}-{role}"

    def decode(self, token: str) -> TokenPayload:
        try:
            _, uid, role = token.split("-")
            return TokenPayload(int(uid), role)
        except ValueError:
            raise UnauthorizedError("Token không hợp lệ hoặc đã hết hạn")


class FakeCache:
    def __init__(self) -> None:
        self.data: dict = {}
        self.sets = 0

    def get(self, exam_id):
        return self.data.get(exam_id)

    def set(self, exam_id, questions, ttl) -> None:
        self.data[exam_id] = questions
        self.sets += 1

    def invalidate(self, exam_id) -> None:
        self.data.pop(exam_id, None)


class _Store:
    """Kho dữ liệu dùng chung cho các repository giả (mô phỏng một CSDL)."""

    def __init__(self) -> None:
        self.users: dict[int, User] = {}
        self.questions: dict[int, Question] = {}
        self.exams: dict[int, Exam] = {}
        self.rooms: dict[int, ExamRoom] = {}
        self.attempts: dict[int, Attempt] = {}
        self.answers: dict[int, dict[int, int]] = {}
        self.proctor_settings: dict[int, ProctorSettings] = {}
        self.violations: list[Violation] = []
        self.next_id = 1

    def new_id(self) -> int:
        self.next_id += 1
        return self.next_id - 1


class FakeUsers:
    def __init__(self, s: _Store) -> None:
        self.s = s

    async def get(self, user_id):
        return copy.deepcopy(self.s.users.get(user_id))

    async def get_by_username(self, username):
        return next((copy.deepcopy(u) for u in self.s.users.values() if u.username == username), None)

    async def add(self, user):
        if any(u.username == user.username for u in self.s.users.values()):
            raise ConflictError("Tên đăng nhập đã tồn tại")
        user = copy.deepcopy(user)
        user.id = self.s.new_id()
        self.s.users[user.id] = user
        return copy.deepcopy(user)

    async def list(self, role, skip, limit):
        items = [u for u in self.s.users.values() if role is None or u.role == role]
        return len(items), copy.deepcopy(items[skip: skip + limit])

    async def count(self):
        return len(self.s.users)

    async def save(self, user):
        if any(u.username == user.username and u.id != user.id for u in self.s.users.values()):
            raise ConflictError("Tên đăng nhập đã tồn tại")
        self.s.users[user.id] = copy.deepcopy(user)

    async def update_password(self, user):
        self.s.users[user.id].password_hash = user.password_hash

    async def delete(self, user_id):
        self.s.users.pop(user_id, None)


class FakeQuestions:
    def __init__(self, s: _Store) -> None:
        self.s = s

    async def add(self, question):
        question = copy.deepcopy(question)
        question.id = self.s.new_id()
        for c in question.choices:
            c.id = self.s.new_id()
        self.s.questions[question.id] = question
        return copy.deepcopy(question)

    async def get(self, question_id):
        return copy.deepcopy(self.s.questions.get(question_id))

    async def search(self, text, skip, limit):
        items = [q for q in self.s.questions.values() if not text or text.lower() in q.content.lower()]
        return len(items), copy.deepcopy(items[skip: skip + limit])

    async def delete(self, question_id):
        self.s.questions.pop(question_id, None)

    async def is_used_in_exam(self, question_id):
        return any(i.question_id == question_id for e in self.s.exams.values() for i in e.items)

    async def count_existing(self, question_ids):
        return sum(1 for q in question_ids if q in self.s.questions)

    async def update(self, question):
        question = copy.deepcopy(question)
        for c in question.choices:
            c.id = self.s.new_id()
        self.s.questions[question.id] = question
        return copy.deepcopy(question)

    async def count(self, owner_id):
        return sum(1 for q in self.s.questions.values() if owner_id is None or q.owner_id == owner_id)


class FakeExams:
    def __init__(self, s: _Store) -> None:
        self.s = s

    async def add(self, exam):
        exam = copy.deepcopy(exam)
        exam.id = self.s.new_id()
        self.s.exams[exam.id] = exam
        return copy.deepcopy(exam)

    async def get(self, exam_id):
        return copy.deepcopy(self.s.exams.get(exam_id))

    async def list_for(self, user):
        exams = list(self.s.exams.values())
        if user.role == ROLE_STUDENT:
            exams = [e for e in exams if e.is_published]
        elif user.role == ROLE_TEACHER:
            exams = [e for e in exams if e.owner_id == user.id]
        return copy.deepcopy(exams)

    async def save(self, exam):
        self.s.exams[exam.id] = copy.deepcopy(exam)

    async def questions_with_answers(self, exam_id):
        exam = self.s.exams[exam_id]
        return copy.deepcopy([self.s.questions[i.question_id] for i in exam.items])

    async def public_questions(self, exam_id):
        exam = self.s.exams[exam_id]
        out = []
        for item in exam.items:
            q = self.s.questions[item.question_id]
            out.append(PublicQuestion(q.id, q.content, item.points,
                                      tuple(PublicChoice(c.id, c.text) for c in q.choices)))
        return tuple(out)

    async def valid_choice_pairs(self, exam_id, choice_ids):
        exam = self.s.exams[exam_id]
        pairs = set()
        for item in exam.items:
            for c in self.s.questions[item.question_id].choices:
                if c.id in choice_ids:
                    pairs.add((c.id, item.question_id))
        return pairs

    async def replace_items(self, exam):
        self.s.exams[exam.id] = copy.deepcopy(exam)

    async def count_attempts(self, exam_id):
        return sum(1 for a in self.s.attempts.values() if a.exam_id == exam_id)

    async def delete(self, exam_id):
        self.s.exams.pop(exam_id, None)


class FakeRooms:
    def __init__(self, s: _Store) -> None:
        self.s = s

    async def add(self, room):
        if any(r.code == room.code for r in self.s.rooms.values()):
            raise ConflictError("Mã phòng thi đã tồn tại")
        room = copy.deepcopy(room)
        room.id = self.s.new_id()
        self.s.rooms[room.id] = room
        return copy.deepcopy(room)

    async def get(self, room_id):
        return copy.deepcopy(self.s.rooms.get(room_id))

    async def get_by_code(self, code):
        return next((copy.deepcopy(r) for r in self.s.rooms.values() if r.code == code), None)

    async def list_for(self, user):
        rooms = list(self.s.rooms.values())
        if user.role == ROLE_STUDENT:
            rooms = [r for r in rooms if user.id in r.member_ids]
        elif user.role == ROLE_TEACHER:
            rooms = [r for r in rooms if r.owner_id == user.id]
        return copy.deepcopy(rooms)

    async def save(self, room):
        self.s.rooms[room.id] = copy.deepcopy(room)

    async def set_members(self, room_id, user_ids):
        self.s.rooms[room_id].member_ids = list(user_ids)

    async def students(self, room_id):
        rows = []
        for uid in self.s.rooms[room_id].member_ids:
            u = self.s.users.get(uid)
            if u is None:
                continue
            a = next((x for x in self.s.attempts.values() if x.room_id == room_id and x.user_id == uid), None)
            rows.append(RoomStudentRow(u.id, u.username, u.full_name,
                                       a is not None, bool(a and a.is_submitted), a.score if a else None))
        return rows

    async def has_rooms_for_exam(self, exam_id):
        return any(r.exam_id == exam_id for r in self.s.rooms.values())

    async def count_memberships(self, user_id):
        return sum(1 for r in self.s.rooms.values() if user_id in r.member_ids)

    async def delete(self, room_id):
        self.s.rooms.pop(room_id, None)


class FakeAttempts:
    def __init__(self, s: _Store) -> None:
        self.s = s
        self.race_for: tuple[int, int] | None = None  # (exam_id, user_id): mô phỏng request khác chen vào trước

    async def add(self, attempt):
        if self.race_for == (attempt.exam_id, attempt.user_id):
            self.race_for = None
            other = copy.deepcopy(attempt)
            other.id = self.s.new_id()
            self.s.attempts[other.id] = other
            raise DuplicateAttemptError()
        if any(a.exam_id == attempt.exam_id and a.user_id == attempt.user_id for a in self.s.attempts.values()):
            raise DuplicateAttemptError()
        attempt = copy.deepcopy(attempt)
        attempt.id = self.s.new_id()
        self.s.attempts[attempt.id] = attempt
        return copy.deepcopy(attempt)

    async def get(self, attempt_id):
        return copy.deepcopy(self.s.attempts.get(attempt_id))

    async def get_for_exam_user(self, exam_id, user_id):
        return next((copy.deepcopy(a) for a in self.s.attempts.values()
                     if a.exam_id == exam_id and a.user_id == user_id), None)

    async def list_for_user(self, user_id):
        return copy.deepcopy([a for a in self.s.attempts.values() if a.user_id == user_id])

    async def save(self, attempt):
        self.s.attempts[attempt.id] = copy.deepcopy(attempt)

    async def saved_answers(self, attempt_id):
        return dict(self.s.answers.get(attempt_id, {}))

    async def upsert_answers(self, attempt_id, answers):
        self.s.answers.setdefault(attempt_id, {}).update(answers)

    async def grade_inputs(self, attempt):
        exam = self.s.exams[attempt.exam_id]
        points = {i.question_id: i.points for i in exam.items}
        earned, correct = 0.0, 0
        for qid, cid in self.s.answers.get(attempt.id, {}).items():
            q = self.s.questions[qid]
            if any(c.id == cid and c.is_correct for c in q.choices):
                earned += points[qid]
                correct += 1
        return GradeInputs(earned, correct, sum(points.values()), len(points))

    async def list_expired(self, now):
        return copy.deepcopy([a for a in self.s.attempts.values() if not a.is_submitted and a.deadline < now])

    async def results_for_exam(self, exam_id):
        rows = []
        for a in self.s.attempts.values():
            if a.exam_id == exam_id:
                u = self.s.users[a.user_id]
                rows.append(ExamResultRow(u.id, u.username, u.full_name, a.score, a.submitted_at, a.auto_submitted))
        return rows

    async def results_for_room(self, room_id):
        rows = []
        for a in self.s.attempts.values():
            if a.room_id == room_id:
                u = self.s.users[a.user_id]
                rows.append(ExamResultRow(u.id, u.username, u.full_name, a.score, a.submitted_at, a.auto_submitted))
        return rows

    async def reviews(self, attempt):
        exam = self.s.exams[attempt.exam_id]
        points = {i.question_id: i.points for i in exam.items}
        chosen = self.s.answers.get(attempt.id, {})
        order = list(points)
        if attempt.room_id is not None:
            order = rules.shuffled_order(order, rules.shuffle_seed(attempt.room_id, attempt.user_id))
        out = []
        for qid in order:
            q = self.s.questions[qid]
            choices = tuple(ChoiceReview(c.id, c.text, c.is_correct, c.id == chosen.get(qid)) for c in q.choices)
            correct = any(c.is_correct and c.chosen for c in choices)
            out.append(QuestionReview(qid, q.content, points[qid], correct, choices))
        return tuple(out)


class FakeProctor:
    def __init__(self, s: _Store) -> None:
        self.s = s

    async def get_settings(self, exam_id):
        return copy.deepcopy(self.s.proctor_settings.get(exam_id))

    async def save_settings(self, settings):
        self.s.proctor_settings[settings.exam_id] = copy.deepcopy(settings)

    async def add_violation(self, violation):
        violation = copy.deepcopy(violation)
        violation.id = self.s.new_id()
        self.s.violations.append(violation)
        return copy.deepcopy(violation)

    def _of(self, attempt_id):
        return [v for v in self.s.violations if v.attempt_id == attempt_id]

    async def last_violation(self, attempt_id):
        items = sorted(self._of(attempt_id), key=lambda v: (v.occurred_at, v.id))
        return copy.deepcopy(items[-1]) if items else None

    async def count_counted(self, attempt_id):
        return sum(1 for v in self._of(attempt_id) if v.counted)

    async def count_evidence(self, attempt_id):
        return sum(1 for v in self._of(attempt_id) if v.evidence_key)

    async def get_violation(self, violation_id):
        return next((copy.deepcopy(v) for v in self.s.violations if v.id == violation_id), None)

    async def list_for_attempt(self, attempt_id):
        return copy.deepcopy(sorted(self._of(attempt_id), key=lambda v: (v.occurred_at, v.id)))

    async def summary_for_exam(self, exam_id):
        rows = []
        for a in self.s.attempts.values():
            if a.exam_id == exam_id:
                u = self.s.users[a.user_id]
                vs = self._of(a.id)
                rows.append(ViolationSummary(u.id, u.username, u.full_name, a.id, len(vs), sum(1 for v in vs if v.counted)))
        return rows

    async def counts_by_user_for_exam(self, exam_id):
        out = {}
        for a in self.s.attempts.values():
            if a.exam_id == exam_id:
                out[a.user_id] = sum(1 for v in self._of(a.id) if v.counted)
        return out

    async def evidence_older_than(self, before):
        return copy.deepcopy([v for v in self.s.violations if v.evidence_key and v.occurred_at < before])

    async def clear_evidence(self, violation_id):
        for v in self.s.violations:
            if v.id == violation_id:
                v.evidence_key = None


class FakeEvidenceStorage:
    def __init__(self) -> None:
        self.files: dict[str, bytes] = {}

    async def save(self, data):
        key = f"{len(self.files) + 1:032x}.jpg"
        self.files[key] = data
        return key

    async def read(self, key):
        if key not in self.files:
            raise NotFoundError("Không có ảnh bằng chứng")
        return self.files[key]

    async def delete(self, key):
        self.files.pop(key, None)


class FakeUnitOfWork:
    def __init__(self) -> None:
        s = _Store()
        self.store = s
        self.users, self.questions = FakeUsers(s), FakeQuestions(s)
        self.exams, self.rooms, self.attempts = FakeExams(s), FakeRooms(s), FakeAttempts(s)
        self.proctor = FakeProctor(s)
        self.commits = 0

    async def __aenter__(self):
        return self

    async def __aexit__(self, *exc) -> None:
        return None

    async def commit(self) -> None:
        self.commits += 1

    async def rollback(self) -> None:
        return None


def make_user(role: str, name: str, user_id: int) -> User:
    return User(name, name, role, f"hashed:{name}", user_id)


__all__ = ["FakeUnitOfWork", "FakeClock", "FakeHasher", "FakeTokens", "FakeCache", "make_user",
           "ROLE_ADMIN", "ROLE_STUDENT", "ROLE_TEACHER"]
