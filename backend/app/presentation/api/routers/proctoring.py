from typing import Annotated

from fastapi import APIRouter, File, Form, Response, UploadFile

from app.domain import rules
from app.presentation.api.dependencies import (
    CurrentUser,
    GetEvidenceDep,
    GetProctorSettingsDep,
    ListAttemptViolationsDep,
    RecordViolationDep,
    SaveProctorSettingsDep,
    Student,
    Teacher,
    ViolationSummaryDep,
)
from app.presentation.api.schemas.proctoring import (
    ProctorSettingsIn,
    ProctorSettingsOut,
    ViolationOut,
    ViolationOutcomeOut,
    ViolationSummaryOut,
)

router = APIRouter(tags=["Proctoring (chống gian lận)"])


@router.get("/api/exams/{exam_id}/proctoring", response_model=ProctorSettingsOut)
async def get_proctor_settings(exam_id: int, use_case: GetProctorSettingsDep, _: CurrentUser):
    """Cấu hình giám sát của đề. Thí sinh đọc để biết có phải bật camera/toàn màn hình trước khi thi không."""
    return ProctorSettingsOut.from_entity(await use_case.execute(exam_id))


@router.put("/api/exams/{exam_id}/proctoring", response_model=ProctorSettingsOut)
async def save_proctor_settings(exam_id: int, data: ProctorSettingsIn, use_case: SaveProctorSettingsDep, user: Teacher):
    settings = await use_case.execute(
        exam_id, user, data.enabled, data.require_camera, data.require_fullscreen, data.max_violations
    )
    return ProctorSettingsOut.from_entity(settings)


@router.post("/api/attempts/{attempt_id}/violations", response_model=ViolationOutcomeOut)
async def report_violation(
    attempt_id: int,
    use_case: RecordViolationDep,
    user: Student,
    type: Annotated[str, Form(description="Loại vi phạm, vd. tab_hidden")],
    detail: Annotated[str, Form()] = "",
    image: Annotated[UploadFile | None, File(description="Ảnh JPEG bằng chứng (không bắt buộc)")] = None,
):
    """Client báo một vi phạm. Server đếm và tự nộp bài khi vượt ngưỡng của đề."""
    data = await image.read(rules.MAX_EVIDENCE_BYTES + 1) if image is not None else None
    outcome = await use_case.execute(attempt_id, user.id, type, detail, data or None)
    return ViolationOutcomeOut.from_outcome(outcome)


@router.get("/api/exams/{exam_id}/violations", response_model=list[ViolationSummaryOut])
async def exam_violation_summary(exam_id: int, use_case: ViolationSummaryDep, user: Teacher):
    return [ViolationSummaryOut.from_entity(s) for s in await use_case.execute(exam_id, user)]


@router.get("/api/attempts/{attempt_id}/violations", response_model=list[ViolationOut])
async def attempt_violations(attempt_id: int, use_case: ListAttemptViolationsDep, user: Teacher):
    return [ViolationOut.from_entity(v) for v in await use_case.execute(attempt_id, user)]


@router.get("/api/violations/{violation_id}/evidence", response_class=Response, responses={200: {"content": {"image/jpeg": {}}}})
async def violation_evidence(violation_id: int, use_case: GetEvidenceDep, user: Teacher):
    return Response(content=await use_case.execute(violation_id, user), media_type="image/jpeg",
                    headers={"Cache-Control": "private, no-store"})
