from dataclasses import replace
from datetime import datetime

from app.application.dto import NewExamItem
from app.domain import rules
from app.domain.entities import Exam, ExamItem, ExamResultRow, Question, User
from app.domain.errors import ConflictError, InvalidError, NotFoundError
from app.domain.ports import Clock, ExamQuestionCache
from app.domain.repositories import UnitOfWork


async def load_owned_exam(uow: UnitOfWork, exam_id: int, user: User) -> Exam:
    exam = await uow.exams.get(exam_id)
    if exam is None:
        raise NotFoundError("Không tìm thấy đề thi")
    rules.ensure_exam_owner(exam, user)
    return exam


class CreateExam:
    def __init__(self, uow: UnitOfWork) -> None:
        self.uow = uow

    async def execute(
        self,
        owner: User,
        title: str,
        description: str,
        duration_minutes: int,
        start_time: datetime,
        end_time: datetime,
        items: list[NewExamItem],
    ) -> Exam:
        rules.ensure_exam_window(start_time, end_time)
        ids = [i.question_id for i in items]
        if len(set(ids)) != len(ids):
            raise InvalidError("Có câu hỏi bị trùng trong đề")
        if await self.uow.questions.count_existing(ids) != len(ids):
            raise InvalidError("Có question_id không tồn tại")
        exam = await self.uow.exams.add(
            Exam(
                title=title,
                description=description,
                duration_minutes=duration_minutes,
                start_time=start_time,
                end_time=end_time,
                owner_id=owner.id,
                items=[ExamItem(i.question_id, i.points, n) for n, i in enumerate(items)],
            )
        )
        await self.uow.commit()
        return exam


class UpdateExam:
    """Sửa đề. Chỉ đổi được danh sách câu hỏi khi đề chưa có ai làm (đề đã thi thì điểm từng câu phải giữ nguyên)."""

    def __init__(self, uow: UnitOfWork, cache: ExamQuestionCache) -> None:
        self.uow, self.cache = uow, cache

    async def execute(
        self,
        exam_id: int,
        owner: User,
        title: str,
        description: str,
        duration_minutes: int,
        start_time: datetime,
        end_time: datetime,
        items: list[NewExamItem],
    ) -> Exam:
        exam = await load_owned_exam(self.uow, exam_id, owner)
        rules.ensure_exam_window(start_time, end_time)
        ids = [i.question_id for i in items]
        if len(set(ids)) != len(ids):
            raise InvalidError("Có câu hỏi bị trùng trong đề")
        if await self.uow.questions.count_existing(ids) != len(ids):
            raise InvalidError("Có question_id không tồn tại")
        if await self.uow.exams.count_attempts(exam_id) > 0:
            # Đề đã có bài làm: đổi câu hỏi hoặc điểm từng câu sẽ làm sai điểm các bài đã chấm
            if {i.question_id: i.points for i in items} != {i.question_id: i.points for i in exam.items}:
                raise ConflictError("Đề đã có bài làm, không thể đổi câu hỏi hoặc điểm từng câu")

        exam.title, exam.description = title, description
        exam.duration_minutes, exam.start_time, exam.end_time = duration_minutes, start_time, end_time
        await self.uow.exams.save(exam)
        await self.uow.exams.replace_items(exam)
        exam.items = [ExamItem(i.question_id, i.points, n) for n, i in enumerate(items)]
        await self.uow.commit()
        self.cache.invalidate(exam_id)
        return exam


class DeleteExam:
    def __init__(self, uow: UnitOfWork, cache: ExamQuestionCache) -> None:
        self.uow, self.cache = uow, cache

    async def execute(self, exam_id: int, owner: User) -> None:
        await load_owned_exam(self.uow, exam_id, owner)
        if await self.uow.exams.count_attempts(exam_id) > 0:
            raise ConflictError("Đề đã có bài làm, không thể xoá")
        if await self.uow.rooms.has_rooms_for_exam(exam_id):
            raise ConflictError("Đề còn phòng thi, không thể xoá")
        await self.uow.exams.delete(exam_id)
        await self.uow.commit()
        self.cache.invalidate(exam_id)


class ListExams:
    def __init__(self, uow: UnitOfWork) -> None:
        self.uow = uow

    async def execute(self, user: User) -> list[Exam]:
        return await self.uow.exams.list_for(user)


class GetExamDetail:
    def __init__(self, uow: UnitOfWork) -> None:
        self.uow = uow

    async def execute(self, exam_id: int, user: User) -> tuple[Exam, list[Question]]:
        exam = await load_owned_exam(self.uow, exam_id, user)
        return exam, await self.uow.exams.questions_with_answers(exam_id)


class PublishExam:
    def __init__(self, uow: UnitOfWork, cache: ExamQuestionCache, clock: Clock) -> None:
        self.uow, self.cache, self.clock = uow, cache, clock

    async def execute(self, exam_id: int, user: User) -> Exam:
        exam = await load_owned_exam(self.uow, exam_id, user)
        rules.ensure_can_publish(exam, self.clock.now())
        exam.is_published = True
        await self.uow.exams.save(exam)
        await self.uow.commit()
        self.cache.invalidate(exam_id)
        return exam


class ExamResults:
    def __init__(self, uow: UnitOfWork) -> None:
        self.uow = uow

    async def execute(self, exam_id: int, user: User) -> list[ExamResultRow]:
        await load_owned_exam(self.uow, exam_id, user)
        rows = await self.uow.attempts.results_for_exam(exam_id)
        counts = await self.uow.proctor.counts_by_user_for_exam(exam_id)
        return [replace(r, violation_count=counts.get(r.user_id, 0)) for r in rows]
