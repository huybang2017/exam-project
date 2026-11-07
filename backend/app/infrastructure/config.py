from pydantic import AliasChoices, Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Cấu hình đọc từ biến môi trường / file .env (12-factor)."""

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    # PostgreSQL chạy bằng `docker compose up -d db` (xem docker-compose.yml).
    database_url: str = Field(
        default="postgresql+asyncpg://exam:exam@localhost:5432/exam",
        validation_alias=AliasChoices("DATABASE_URL", "POSTGRES_SERVER"),
    )
    db_pool_size: int = 20
    db_max_overflow: int = 20

    secret_key: str = Field(
        default="change-me-in-production",
        validation_alias=AliasChoices("SECRET_KEY", "JWT_SECRET"),
    )
    jwt_algorithm: str = "HS256"
    token_expire_minutes: int = 120

    cache_enabled: bool = True
    cache_ttl_seconds: int = 60

    rate_limit_enabled: bool = True
    login_rate_limit: int = 10  # số lần đăng nhập / cửa sổ
    login_rate_window_seconds: int = 60

    expiry_scan_seconds: float = 5.0  # chu kỳ quét bài hết giờ
    submit_grace_seconds: int = 5  # độ trễ mạng cho phép khi lưu đáp án

    evidence_dir: str = "evidence"  # nơi lưu ảnh bằng chứng giám sát (đã nằm trong .gitignore)
    evidence_retention_days: int = 30  # quá hạn thì tự xoá
    evidence_purge_interval_seconds: float = 6 * 3600

    cors_origins: list[str] = ["http://localhost:5173", "http://127.0.0.1:5173"]


settings = Settings()
