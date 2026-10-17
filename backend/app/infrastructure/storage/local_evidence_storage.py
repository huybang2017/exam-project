import asyncio
import re
import uuid
from pathlib import Path

from app.domain.errors import NotFoundError

_KEY = re.compile(r"^[0-9a-f]{32}\.jpg$")  # chỉ nhận khoá do chính mình sinh ra, chặn path traversal


class LocalEvidenceStorage:
    """Lưu ảnh bằng chứng thành file trên đĩa. Cài đặt cổng EvidenceStorage (domain/ports.py)."""

    def __init__(self, directory: str | Path) -> None:
        self.directory = Path(directory)

    def _path(self, key: str) -> Path:
        if not _KEY.match(key):
            raise NotFoundError("Không có ảnh bằng chứng")
        return self.directory / key

    async def save(self, data: bytes) -> str:
        key = f"{uuid.uuid4().hex}.jpg"

        def write() -> None:
            self.directory.mkdir(parents=True, exist_ok=True)
            (self.directory / key).write_bytes(data)

        await asyncio.to_thread(write)
        return key

    async def read(self, key: str) -> bytes:
        path = self._path(key)
        try:
            return await asyncio.to_thread(path.read_bytes)
        except FileNotFoundError:
            raise NotFoundError("Không có ảnh bằng chứng")

    async def delete(self, key: str) -> None:
        path = self._path(key)
        await asyncio.to_thread(lambda: path.unlink(missing_ok=True))
