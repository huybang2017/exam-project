from typing import Annotated

from fastapi import APIRouter, Query, status

from app.presentation.api.dependencies import (
    Admin,
    CreateUserDep,
    DeleteUserDep,
    ListUsersDep,
    Teacher,
    UpdateUserDep,
)
from app.presentation.api.schemas.auth import UserCreate, UserOut, UserUpdate
from app.presentation.api.schemas.common import Page, Role

router = APIRouter(prefix="/api/users", tags=["Users (Admin)"])


@router.get("", response_model=Page)
async def list_users(
    use_case: ListUsersDep,
    _: Admin,
    role: Role | None = None,
    q: Annotated[str | None, Query(description="Tìm theo tên đăng nhập hoặc họ tên")] = None,
    skip: Annotated[int, Query(ge=0)] = 0,
    limit: Annotated[int, Query(ge=1, le=100)] = 20,
):
    total, users = await use_case.execute(role, skip, limit)
    text = q.strip().lower() if q else None
    if text:
        users = [u for u in users if text in u.username.lower() or text in u.full_name.lower()]
    return Page(total=total, items=[UserOut.model_validate(u) for u in users])


@router.post("", response_model=UserOut, status_code=status.HTTP_201_CREATED)
async def create_user(data: UserCreate, use_case: CreateUserDep, _: Admin):
    return UserOut.model_validate(await use_case.execute(data.username, data.password, data.full_name, data.role))


@router.get("/students", response_model=list[UserOut])
async def list_students(
    use_case: ListUsersDep,
    _: Teacher,
    q: Annotated[str | None, Query(description="Lọc theo tên đăng nhập hoặc họ tên")] = None,
    limit: Annotated[int, Query(ge=1, le=500)] = 200,
):
    """Danh sách sinh viên để giáo viên gán vào phòng thi - không cần quyền admin."""
    _, users = await use_case.execute("student", 0, limit)
    text = q.strip().lower() if q else None
    if text:
        users = [u for u in users if text in u.username.lower() or text in u.full_name.lower()]
    return [UserOut.model_validate(u) for u in users]


@router.put("/{user_id}", response_model=UserOut)
async def update_user(user_id: int, data: UserUpdate, use_case: UpdateUserDep, _: Admin):
    """Sửa hồ sơ / đổi vai trò / đặt lại mật khẩu. Bỏ trống `new_password` nghĩa là giữ mật khẩu cũ."""
    return UserOut.model_validate(
        await use_case.execute(user_id, data.full_name, data.role, data.new_password)
    )


@router.delete("/{user_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_user(user_id: int, use_case: DeleteUserDep, admin: Admin):
    await use_case.execute(user_id, admin)
