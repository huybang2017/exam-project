"""Đổi qua lại giữa mô hình ORM và thực thể nghiệp vụ."""
from app.domain.entities import (
    Attempt,
    Choice,
    Exam,
    ExamItem,
    ExamRoom,
    ProctorSettings,
    Question,
    User,
    Violation,
)
from app.infrastructure.db.orm_models import (
    AttemptORM,
    ChoiceORM,
    ExamORM,
    ExamRoomORM,
    ProctorSettingsORM,
    QuestionORM,
    UserORM,
    ViolationORM,
)


def to_user(o: UserORM) -> User:
    return User(o.username, o.full_name, o.role, o.password_hash, o.id)


def to_question(o: QuestionORM) -> Question:
    return Question(o.content, o.owner_id, [Choice(c.text, c.is_correct, c.id) for c in o.choices], o.id)


def question_to_orm(q: Question) -> QuestionORM:
    return QuestionORM(content=q.content, owner_id=q.owner_id,
                       choices=[ChoiceORM(text=c.text, is_correct=c.is_correct) for c in q.choices])


def to_exam(o: ExamORM) -> Exam:
    return Exam(
        title=o.title, description=o.description, duration_minutes=o.duration_minutes,
        start_time=o.start_time, end_time=o.end_time, owner_id=o.owner_id, is_published=o.is_published,
        items=[ExamItem(i.question_id, i.points, i.position) for i in o.items], id=o.id,
    )


def to_attempt(o: AttemptORM) -> Attempt:
    return Attempt(exam_id=o.exam_id, user_id=o.user_id, started_at=o.started_at, deadline=o.deadline,
                   submitted_at=o.submitted_at, score=o.score, auto_submitted=o.auto_submitted,
                   id=o.id, room_id=o.room_id)


def to_room(o: ExamRoomORM) -> ExamRoom:
    return ExamRoom(
        exam_id=o.exam_id, owner_id=o.owner_id, name=o.name, code=o.code,
        start_time=o.start_time, end_time=o.end_time, is_open=o.is_open, shuffle=o.shuffle,
        member_ids=[m.user_id for m in o.members], id=o.id,
    )


def to_violation(o: ViolationORM) -> Violation:
    return Violation(o.attempt_id, o.type, o.occurred_at, o.detail, o.counted, o.evidence_key, o.id)


def to_proctor_settings(o: ProctorSettingsORM) -> ProctorSettings:
    return ProctorSettings(o.exam_id, o.enabled, o.require_camera, o.require_fullscreen, o.max_violations)
