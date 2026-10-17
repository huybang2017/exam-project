from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.domain.entities import ROLE_STUDENT, ROLE_TEACHER, ExamRoom, RoomStudentRow, User
from app.domain.errors import ConflictError
from app.infrastructure.db.mappers import to_room
from app.infrastructure.db.orm_models import (
    AttemptORM,
    ExamRoomMemberORM,
    ExamRoomORM,
    UserORM,
)


class SqlAlchemyRoomRepository:
    def __init__(self, session: AsyncSession) -> None:
        self.session = session

    async def add(self, room: ExamRoom) -> ExamRoom:
        orm = ExamRoomORM(
            exam_id=room.exam_id, owner_id=room.owner_id, name=room.name, code=room.code,
            start_time=room.start_time, end_time=room.end_time, is_open=room.is_open, shuffle=room.shuffle,
            members=[ExamRoomMemberORM(user_id=u) for u in room.member_ids],
        )
        self.session.add(orm)
        try:
            await self.session.flush()
        except IntegrityError:
            raise ConflictError("Mã phòng thi đã tồn tại")
        return to_room(orm)

    async def _load(self, room_id: int) -> ExamRoomORM | None:
        return (
            await self.session.execute(
                select(ExamRoomORM).options(selectinload(ExamRoomORM.members)).where(ExamRoomORM.id == room_id)
            )
        ).scalar_one_or_none()

    async def get(self, room_id: int) -> ExamRoom | None:
        orm = await self._load(room_id)
        return to_room(orm) if orm else None

    async def get_by_code(self, code: str) -> ExamRoom | None:
        orm = (
            await self.session.execute(
                select(ExamRoomORM)
                .options(selectinload(ExamRoomORM.members))
                .where(ExamRoomORM.code == code)
            )
        ).scalar_one_or_none()
        return to_room(orm) if orm else None

    async def list_for(self, user: User) -> list[ExamRoom]:
        stmt = select(ExamRoomORM).options(selectinload(ExamRoomORM.members)).order_by(ExamRoomORM.start_time.desc())
        if user.role == ROLE_STUDENT:
            stmt = stmt.join(ExamRoomMemberORM, ExamRoomMemberORM.room_id == ExamRoomORM.id).where(
                ExamRoomMemberORM.user_id == user.id
            )
        elif user.role == ROLE_TEACHER:
            stmt = stmt.where(ExamRoomORM.owner_id == user.id)
        return [to_room(o) for o in (await self.session.execute(stmt)).scalars().unique().all()]

    async def save(self, room: ExamRoom) -> None:
        orm = await self._load(room.id)
        orm.name, orm.code = room.name, room.code
        orm.start_time, orm.end_time = room.start_time, room.end_time
        orm.is_open, orm.shuffle = room.is_open, room.shuffle
        await self.session.flush()

    async def set_members(self, room_id: int, user_ids: list[int]) -> None:
        orm = await self._load(room_id)
        orm.members.clear()
        orm.members = [ExamRoomMemberORM(user_id=u) for u in user_ids]
        await self.session.flush()

    async def students(self, room_id: int) -> list[RoomStudentRow]:
        rows = (
            await self.session.execute(
                select(UserORM.id, UserORM.username, UserORM.full_name, AttemptORM)
                .join(ExamRoomMemberORM, ExamRoomMemberORM.user_id == UserORM.id)
                .outerjoin(AttemptORM, (AttemptORM.user_id == UserORM.id) & (AttemptORM.room_id == room_id))
                .where(ExamRoomMemberORM.room_id == room_id)
                .order_by(UserORM.username)
            )
        ).all()
        return [
            RoomStudentRow(uid, username, full_name,
                           a is not None, bool(a and a.submitted_at), a.score if a else None)
            for uid, username, full_name, a in rows
        ]

    async def has_rooms_for_exam(self, exam_id: int) -> bool:
        used = (
            await self.session.execute(
                select(func.count()).select_from(ExamRoomORM).where(ExamRoomORM.exam_id == exam_id)
            )
        ).scalar_one()
        return used > 0

    async def count_memberships(self, user_id: int) -> int:
        return (
            await self.session.execute(
                select(func.count())
                .select_from(ExamRoomMemberORM)
                .where(ExamRoomMemberORM.user_id == user_id)
            )
        ).scalar_one()

    async def delete(self, room_id: int) -> None:
        orm = await self._load(room_id)
        if orm is not None:
            await self.session.delete(orm)
            await self.session.flush()