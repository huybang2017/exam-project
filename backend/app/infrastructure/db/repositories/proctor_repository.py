from datetime import datetime

from sqlalchemy import func, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.domain.entities import ProctorSettings, Violation, ViolationSummary
from app.infrastructure.db.mappers import to_proctor_settings, to_violation
from app.infrastructure.db.orm_models import AttemptORM, ProctorSettingsORM, UserORM, ViolationORM


class SqlAlchemyProctorRepository:
    def __init__(self, session: AsyncSession) -> None:
        self.session = session

    async def get_settings(self, exam_id: int) -> ProctorSettings | None:
        orm = await self.session.get(ProctorSettingsORM, exam_id)
        return to_proctor_settings(orm) if orm else None

    async def save_settings(self, settings: ProctorSettings) -> None:
        orm = await self.session.get(ProctorSettingsORM, settings.exam_id)
        if orm is None:
            orm = ProctorSettingsORM(exam_id=settings.exam_id)
            self.session.add(orm)
        orm.enabled, orm.require_camera = settings.enabled, settings.require_camera
        orm.require_fullscreen, orm.max_violations = settings.require_fullscreen, settings.max_violations
        await self.session.flush()

    async def add_violation(self, violation: Violation) -> Violation:
        orm = ViolationORM(
            attempt_id=violation.attempt_id, type=violation.type, occurred_at=violation.occurred_at,
            detail=violation.detail, counted=violation.counted, evidence_key=violation.evidence_key,
        )
        self.session.add(orm)
        await self.session.flush()
        return to_violation(orm)

    async def last_violation(self, attempt_id: int) -> Violation | None:
        orm = (
            await self.session.execute(
                select(ViolationORM)
                .where(ViolationORM.attempt_id == attempt_id)
                .order_by(ViolationORM.occurred_at.desc(), ViolationORM.id.desc())
                .limit(1)
            )
        ).scalar_one_or_none()
        return to_violation(orm) if orm else None

    async def count_counted(self, attempt_id: int) -> int:
        return (
            await self.session.execute(
                select(func.count()).select_from(ViolationORM)
                .where(ViolationORM.attempt_id == attempt_id, ViolationORM.counted.is_(True))
            )
        ).scalar_one()

    async def count_evidence(self, attempt_id: int) -> int:
        return (
            await self.session.execute(
                select(func.count()).select_from(ViolationORM)
                .where(ViolationORM.attempt_id == attempt_id, ViolationORM.evidence_key.is_not(None))
            )
        ).scalar_one()

    async def get_violation(self, violation_id: int) -> Violation | None:
        orm = await self.session.get(ViolationORM, violation_id)
        return to_violation(orm) if orm else None

    async def list_for_attempt(self, attempt_id: int) -> list[Violation]:
        rows = (
            await self.session.execute(
                select(ViolationORM).where(ViolationORM.attempt_id == attempt_id)
                .order_by(ViolationORM.occurred_at, ViolationORM.id)
            )
        ).scalars().all()
        return [to_violation(r) for r in rows]

    async def summary_for_exam(self, exam_id: int) -> list[ViolationSummary]:
        rows = (
            await self.session.execute(
                select(
                    UserORM.id, UserORM.username, UserORM.full_name, AttemptORM.id,
                    func.count(ViolationORM.id),
                    func.count(ViolationORM.id).filter(ViolationORM.counted.is_(True)),
                )
                .select_from(AttemptORM)
                .join(UserORM, UserORM.id == AttemptORM.user_id)
                .outerjoin(ViolationORM, ViolationORM.attempt_id == AttemptORM.id)
                .where(AttemptORM.exam_id == exam_id)
                .group_by(UserORM.id, UserORM.username, UserORM.full_name, AttemptORM.id)
                .order_by(UserORM.username)
            )
        ).all()
        return [ViolationSummary(uid, uname, fname, aid, int(total), int(counted)) for uid, uname, fname, aid, total, counted in rows]

    async def counts_by_user_for_exam(self, exam_id: int) -> dict[int, int]:
        rows = (
            await self.session.execute(
                select(AttemptORM.user_id, func.count(ViolationORM.id))
                .join(ViolationORM, ViolationORM.attempt_id == AttemptORM.id)
                .where(AttemptORM.exam_id == exam_id, ViolationORM.counted.is_(True))
                .group_by(AttemptORM.user_id)
            )
        ).all()
        return {uid: int(n) for uid, n in rows}

    async def evidence_older_than(self, before: datetime) -> list[Violation]:
        rows = (
            await self.session.execute(
                select(ViolationORM).where(ViolationORM.evidence_key.is_not(None), ViolationORM.occurred_at < before)
            )
        ).scalars().all()
        return [to_violation(r) for r in rows]

    async def clear_evidence(self, violation_id: int) -> None:
        await self.session.execute(
            update(ViolationORM).where(ViolationORM.id == violation_id).values(evidence_key=None)
        )
