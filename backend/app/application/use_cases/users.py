from app.domain.entities import User
from app.domain.errors import ConflictError, InvalidError, NotFoundError
from app.domain.ports import PasswordHasher
from app.domain.repositories import UnitOfWork


class ListUsers:
    def __init__(self, uow: UnitOfWork) -> None:
        self.uow = uow

    async def execute(self, role: str | None, skip: int, limit: int) -> tuple[int, list[User]]:
        return await self.uow.users.list(role, skip, limit)


class CreateUser:
    """Admin tạo tài khoản với vai trò bất kỳ."""

    def __init__(self, uow: UnitOfWork, hasher: PasswordHasher) -> None:
        self.uow, self.hasher = uow, hasher

    async def execute(self, username: str, password: str, full_name: str, role: str) -> User:
        password_hash = await self.hasher.hash(password)
        user = await self.uow.users.add(User(username, full_name, role, password_hash))
        await self.uow.commit()
        return user


class UpdateUser:
    """Admin sửa hồ sơ và (tuỳ chọn) đặt lại mật khẩu."""

    def __init__(self, uow: UnitOfWork, hasher: PasswordHasher) -> None:
        self.uow, self.hasher = uow, hasher

    async def execute(
        self, user_id: int, full_name: str | None, role: str | None, new_password: str | None
    ) -> User:
        user = await self.uow.users.get(user_id)
        if user is None:
            raise NotFoundError("Không tìm thấy người dùng")
        if full_name:
            user.full_name = full_name
        if role:
            user.role = role
        await self.uow.users.save(user)
        if new_password:
            user.password_hash = await self.hasher.hash(new_password)
            await self.uow.users.update_password(user)
        await self.uow.commit()
        return user


class DeleteUser:
    def __init__(self, uow: UnitOfWork) -> None:
        self.uow = uow

    async def execute(self, user_id: int, actor: User) -> None:
        if actor.id == user_id:
            raise InvalidError("Không thể tự xoá tài khoản của mình")
        user = await self.uow.users.get(user_id)
        if user is None:
            raise NotFoundError("Không tìm thấy người dùng")
        # Giữ lại lịch sử thi: chỉ cho xoá tài khoản chưa từng thuộc phòng nào.
        if await self.uow.rooms.count_memberships(user_id) > 0:
            raise ConflictError("Người dùng còn thuộc phòng thi, không thể xoá")
        await self.uow.users.delete(user_id)
        await self.uow.commit()


class ChangeMyPassword:
    """Sinh viên tự đổi mật khẩu (không cần admin)."""

    def __init__(self, uow: UnitOfWork, hasher: PasswordHasher) -> None:
        self.uow, self.hasher = uow, hasher

    async def execute(self, user_id: int, current_password: str, new_password: str) -> None:
        user = await self.uow.users.get(user_id)
        if user is None:
            raise NotFoundError("Không tìm thấy người dùng")
        if not await self.hasher.verify(current_password, user.password_hash):
            raise InvalidError("Mật khẩu hiện tại không đúng")
        user.password_hash = await self.hasher.hash(new_password)
        await self.uow.users.update_password(user)
        await self.uow.commit()