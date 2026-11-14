from pydantic import BaseModel, Field

from app.application.dto import ViolationOutcome
from app.domain.entities import BEHAVIOR_NOTES, ProctorSettings, Violation, ViolationSummary
from app.presentation.api.schemas.common import UtcDT


class ProctorSettingsIn(BaseModel):
    enabled: bool = False
    require_camera: bool = True
    require_fullscreen: bool = True
    max_violations: int = Field(default=5, ge=1, le=50)


class ProctorSettingsOut(ProctorSettingsIn):
    exam_id: int

    @classmethod
    def from_entity(cls, s: ProctorSettings) -> "ProctorSettingsOut":
        return cls(exam_id=s.exam_id, enabled=s.enabled, require_camera=s.require_camera,
                   require_fullscreen=s.require_fullscreen, max_violations=s.max_violations)


class ViolationOutcomeOut(BaseModel):
    recorded: bool
    count: int
    max: int
    auto_submitted: bool

    @classmethod
    def from_outcome(cls, o: ViolationOutcome) -> "ViolationOutcomeOut":
        return cls(recorded=o.recorded, count=o.count, max=o.max, auto_submitted=o.auto_submitted)


class ViolationOut(BaseModel):
    id: int
    type: str
    occurred_at: UtcDT
    detail: str
    counted: bool
    is_behavior: bool  # hành vi do AI ghi nhận: không phải vi phạm, không tính vào ngưỡng
    has_evidence: bool

    @classmethod
    def from_entity(cls, v: Violation) -> "ViolationOut":
        return cls(id=v.id, type=v.type, occurred_at=v.occurred_at, detail=v.detail, counted=v.counted,
                   is_behavior=v.type in BEHAVIOR_NOTES, has_evidence=v.evidence_key is not None)


class ViolationSummaryOut(BaseModel):
    user_id: int
    username: str
    full_name: str
    attempt_id: int
    total: int
    counted: int

    @classmethod
    def from_entity(cls, s: ViolationSummary) -> "ViolationSummaryOut":
        return cls(user_id=s.user_id, username=s.username, full_name=s.full_name, attempt_id=s.attempt_id,
                   total=s.total, counted=s.counted)
