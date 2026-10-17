import csv
import io
from collections.abc import Iterator

from fastapi import APIRouter, Response, status
from fastapi.responses import StreamingResponse

from app.presentation.api.dependencies import (
    CreateRoomDep,
    CurrentUser,
    DeleteRoomDep,
    GetRoomDep,
    JoinRoomDep,
    ListRoomsDep,
    RoomResultsDep,
    SetRoomMembersDep,
    SetRoomOpenDep,
    StartRoomAttemptDep,
    Student,
    Teacher,
    UpdateRoomDep,
)
from app.presentation.api.schemas.attempts import AttemptDetail
from app.presentation.api.schemas.exams import ExamResultRow
from app.presentation.api.schemas.rooms import (
    JoinRoomIn,
    RoomDetail,
    RoomIn,
    RoomMembersIn,
    RoomOut,
    RoomStudentRow,
    RoomUpdate,
)

router = APIRouter(prefix="/api/rooms", tags=["Rooms (phòng thi)"])


@router.post("", response_model=RoomOut, status_code=status.HTTP_201_CREATED)
async def create_room(data: RoomIn, exam_id: int, use_case: CreateRoomDep, user: Teacher):
    """Tạo phòng thi cho một đề đã công bố. Mã phòng dùng để sinh viên tự vào."""
    room = await use_case.execute(
        user, exam_id, data.name, data.code, data.start_time, data.end_time, data.shuffle, data.member_ids
    )
    return RoomOut.from_entity(room)


@router.get("", response_model=list[RoomOut])
async def list_rooms(use_case: ListRoomsDep, user: CurrentUser):
    """Giáo viên xem phòng của mình, sinh viên xem các phòng mình đã tham gia."""
    return [RoomOut.from_entity(r) for r in await use_case.execute(user)]


@router.post("/join", response_model=RoomOut)
async def join_room(data: JoinRoomIn, use_case: JoinRoomDep, user: Student):
    """Sinh viên tự vào phòng bằng mã (gọi lại nhiều lần vẫn được)."""
    return RoomOut.from_entity(await use_case.execute(data.code, user))


@router.get("/{room_id}", response_model=RoomDetail)
async def get_room(room_id: int, use_case: GetRoomDep, user: CurrentUser):
    room, students, is_owner = await use_case.execute(room_id, user)
    return RoomDetail(**RoomOut.from_entity(room).model_dump(),
                      members=[RoomStudentRow.from_entity(s) for s in students], is_owner=is_owner)


@router.put("/{room_id}", response_model=RoomOut)
async def update_room(room_id: int, data: RoomUpdate, use_case: UpdateRoomDep, user: Teacher):
    room = await use_case.execute(room_id, user, data.name, data.code, data.start_time, data.end_time, data.shuffle)
    return RoomOut.from_entity(room)


@router.put("/{room_id}/members", response_model=RoomOut)
async def set_room_members(room_id: int, data: RoomMembersIn, use_case: SetRoomMembersDep, user: Teacher):
    """Gán lại danh sách sinh viên của phòng."""
    return RoomOut.from_entity(await use_case.execute(room_id, user, data.user_ids))


@router.post("/{room_id}/open", response_model=RoomOut)
async def open_room(room_id: int, use_case: SetRoomOpenDep, user: Teacher):
    """Mở phòng để thí sinh bắt đầu thi."""
    return RoomOut.from_entity(await use_case.execute(room_id, user, True))


@router.post("/{room_id}/close", response_model=RoomOut)
async def close_room(room_id: int, use_case: SetRoomOpenDep, user: Teacher):
    """Đóng phòng: thí sinh chưa vào thì không thi được nữa (bài đang làm vẫn nộp tới hạn)."""
    return RoomOut.from_entity(await use_case.execute(room_id, user, False))


@router.delete("/{room_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_room(room_id: int, use_case: DeleteRoomDep, user: Teacher):
    await use_case.execute(room_id, user)


@router.get("/{room_id}/results", response_model=list[ExamResultRow])
async def room_results(room_id: int, use_case: RoomResultsDep, user: Teacher):
    return [ExamResultRow.from_entity(r) for r in await use_case.execute(room_id, user)]


@router.get("/{room_id}/results.csv")
async def export_room_results_csv(room_id: int, use_case: RoomResultsDep, user: Teacher):
    """Xuất bảng điểm của riêng phòng này ra CSV (StreamingResponse, không giữ cả file trong RAM)."""
    rows = await use_case.execute(room_id, user)

    def generate() -> Iterator[str]:
        buf = io.StringIO()
        w = csv.writer(buf)
        w.writerow(["username", "full_name", "score", "submitted_at", "auto_submitted"])
        yield "﻿" + buf.getvalue()  # BOM để Excel đọc đúng tiếng Việt
        for r in rows:
            buf.seek(0)
            buf.truncate()
            w.writerow([r.username, r.full_name, r.score, r.submitted_at, r.auto_submitted])
            yield buf.getvalue()

    return StreamingResponse(
        generate(), media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="room_{room_id}_results.csv"'},
    )


@router.post("/{room_id}/attempts", response_model=AttemptDetail)
async def start_room_attempt(room_id: int, response: Response, use_case: StartRoomAttemptDep, user: Student):
    """Bắt đầu thi trong phòng. Phải là thành viên, phòng đang mở và đang trong giờ thi."""
    view, created = await use_case.execute(room_id, user.id)
    if created:
        response.status_code = status.HTTP_201_CREATED
    return AttemptDetail.from_view(view)