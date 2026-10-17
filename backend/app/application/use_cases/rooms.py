"""Use case phòng thi: giáo viên tạo/gán thí sinh/mở-đóng, thí sinh vào phòng bằng mã và bắt đầu thi."""
from dataclasses import replace
from datetime import datetime

from app.domain import rules
from app.domain.entities import ROLE_STUDENT, ExamRoom, RoomStudentRow, User
from app.domain.errors import ConflictError, InvalidError, NotFoundError
from app.domain.ports import Clock
from app.domain.repositories import UnitOfWork


async def load_owned_room(uow: UnitOfWork, room_id: int, user: User) -> ExamRoom:
    room = await uow.rooms.get(room_id)
    if room is None:
        raise NotFoundError("Không tìm thấy phòng thi")
    rules.ensure_room_owner(room, user)
    return room


async def _check_members(uow: UnitOfWork, user_ids: list[int]) -> None:
    """Mọi id được gán phải là sinh viên có thật, nếu không sẽ chỉ ra một phòng thi không tồn tại."""
    if len(set(user_ids)) != len(user_ids):
        raise InvalidError("Danh sách sinh viên bị trùng")
    for user_id in user_ids:
        student = await uow.users.get(user_id)
        if student is None:
            raise InvalidError(f"Không tìm thấy người dùng #{user_id}")
        if student.role != ROLE_STUDENT:
            raise InvalidError(f"#{user_id} không phải sinh viên")


class CreateRoom:
    def __init__(self, uow: UnitOfWork, clock: Clock) -> None:
        self.uow, self.clock = uow, clock

    async def execute(
        self,
        owner: User,
        exam_id: int,
        name: str,
        code: str,
        start_time: datetime,
        end_time: datetime,
        shuffle: bool,
        member_ids: list[int],
    ) -> ExamRoom:
        rules.ensure_room_window(start_time, end_time)
        exam = await self.uow.exams.get(exam_id)
        if exam is None:
            raise NotFoundError("Không tìm thấy đề thi")
        rules.ensure_exam_owner(exam, owner)
        if not exam.is_published:
            raise ConflictError("Phải công bố đề thi rồi mới tạo phòng")
        if await self.uow.exams.count_attempts(exam_id) > 0:
            raise ConflictError("Đề thi đã có bài làm, không thể thay đổi danh sách câu hỏi")
        await _check_members(self.uow, member_ids)

        room = await self.uow.rooms.add(
            ExamRoom(exam_id=exam_id, owner_id=owner.id, name=name, code=rules.normalize_room_code(code),
                     start_time=start_time, end_time=end_time, shuffle=shuffle, member_ids=member_ids)
        )
        await self.uow.commit()
        return room


class ListRooms:
    def __init__(self, uow: UnitOfWork) -> None:
        self.uow = uow

    async def execute(self, user: User) -> list[ExamRoom]:
        return await self.uow.rooms.list_for(user)


class GetRoom:
    """Chi tiết phòng. Giáo viên xem ai đã vào; sinh viên chỉ xem phòng mình thuộc."""

    def __init__(self, uow: UnitOfWork) -> None:
        self.uow = uow

    async def execute(self, room_id: int, user: User) -> tuple[ExamRoom, list[RoomStudentRow], bool]:
        room = await self.uow.rooms.get(room_id)
        if room is None:
            raise NotFoundError("Không tìm thấy phòng thi")
        is_owner = user.role != ROLE_STUDENT
        if is_owner:
            rules.ensure_room_owner(room, user)
        else:
            rules.ensure_room_member(room, user.id)
        students = await self.uow.rooms.students(room_id) if is_owner else []
        return room, students, is_owner


class UpdateRoom:
    def __init__(self, uow: UnitOfWork, clock: Clock) -> None:
        self.uow, self.clock = uow, clock

    async def execute(
        self,
        room_id: int,
        owner: User,
        name: str,
        code: str,
        start_time: datetime,
        end_time: datetime,
        shuffle: bool,
    ) -> ExamRoom:
        room = await load_owned_room(self.uow, room_id, owner)
        rules.ensure_room_window(start_time, end_time)
        room.name, room.code = name, rules.normalize_room_code(code)
        room.start_time, room.end_time, room.shuffle = start_time, end_time, shuffle
        await self.uow.rooms.save(room)
        await self.uow.commit()
        return room


class SetRoomMembers:
    """Gán lại đúng danh sách sinh viên của phòng."""

    def __init__(self, uow: UnitOfWork) -> None:
        self.uow = uow

    async def execute(self, room_id: int, owner: User, user_ids: list[int]) -> ExamRoom:
        room = await load_owned_room(self.uow, room_id, owner)
        await _check_members(self.uow, user_ids)
        await self.uow.rooms.set_members(room_id, user_ids)
        await self.uow.commit()
        room.member_ids = user_ids
        return room


class JoinRoom:
    """Thí sinh tự vào phòng bằng mã."""

    def __init__(self, uow: UnitOfWork) -> None:
        self.uow = uow

    async def execute(self, code: str, student: User) -> ExamRoom:
        room = await self.uow.rooms.get_by_code(rules.normalize_room_code(code))
        if room is None:
            raise NotFoundError("Không tìm thấy phòng thi với mã này")
        if student.id not in room.member_ids:
            room.member_ids.append(student.id)
            await self.uow.rooms.set_members(room.id, room.member_ids)
            await self.uow.commit()
        return room


class SetRoomOpen:
    """Giáo viên mở / đóng phòng thi."""

    def __init__(self, uow: UnitOfWork) -> None:
        self.uow = uow

    async def execute(self, room_id: int, owner: User, is_open: bool) -> ExamRoom:
        room = await load_owned_room(self.uow, room_id, owner)
        room.is_open = is_open
        await self.uow.rooms.save(room)
        await self.uow.commit()
        return room


class DeleteRoom:
    def __init__(self, uow: UnitOfWork) -> None:
        self.uow = uow

    async def execute(self, room_id: int, owner: User) -> None:
        await load_owned_room(self.uow, room_id, owner)
        await self.uow.rooms.delete(room_id)
        await self.uow.commit()


class RoomResults:
    def __init__(self, uow: UnitOfWork) -> None:
        self.uow = uow

    async def execute(self, room_id: int, owner: User):
        room = await load_owned_room(self.uow, room_id, owner)
        rows = await self.uow.attempts.results_for_room(room_id)
        counts = await self.uow.proctor.counts_by_user_for_exam(room.exam_id)
        return [replace(r, violation_count=counts.get(r.user_id, 0)) for r in rows]