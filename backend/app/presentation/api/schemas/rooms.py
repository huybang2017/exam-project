from pydantic import BaseModel, Field

from app.domain.entities import ExamRoom
from app.domain.entities import RoomStudentRow as RoomStudentRowEntity
from app.presentation.api.schemas.common import UtcDT


class RoomIn(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    code: str = Field(min_length=3, max_length=20)
    start_time: UtcDT
    end_time: UtcDT
    shuffle: bool = True
    member_ids: list[int] = Field(default_factory=list)


class RoomUpdate(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    code: str = Field(min_length=3, max_length=20)
    start_time: UtcDT
    end_time: UtcDT
    shuffle: bool = True


class RoomMembersIn(BaseModel):
    user_ids: list[int] = Field(default_factory=list)


class JoinRoomIn(BaseModel):
    code: str = Field(min_length=1, max_length=20)


class RoomStudentRow(BaseModel):
    user_id: int
    username: str
    full_name: str
    has_attempt: bool
    submitted: bool
    score: float | None

    @classmethod
    def from_entity(cls, r: RoomStudentRowEntity) -> "RoomStudentRow":
        return cls(user_id=r.user_id, username=r.username, full_name=r.full_name, has_attempt=r.has_attempt,
                   submitted=r.submitted, score=r.score)


class RoomOut(BaseModel):
    id: int
    exam_id: int
    name: str
    code: str
    start_time: UtcDT
    end_time: UtcDT
    is_open: bool
    shuffle: bool
    member_count: int

    @classmethod
    def from_entity(cls, r: ExamRoom) -> "RoomOut":
        return cls(id=r.id, exam_id=r.exam_id, name=r.name, code=r.code, start_time=r.start_time,
                   end_time=r.end_time, is_open=r.is_open, shuffle=r.shuffle, member_count=len(r.member_ids))


class RoomDetail(RoomOut):
    members: list[RoomStudentRow]
    is_owner: bool