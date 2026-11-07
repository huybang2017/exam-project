"""Composition root: nơi duy nhất lắp ghép cài đặt cụ thể (infrastructure) vào use case (application)."""
from collections.abc import AsyncIterator
from typing import Annotated

from fastapi import Depends, Request
from fastapi.security import OAuth2PasswordBearer

from app.application.dto import AttemptPolicy
from app.application.use_cases.attempts import (
    GetAttempt,
    GetAttemptResult,
    ListMyAttempts,
    ReviewAttempt,
    SaveAnswers,
    StartAttempt,
    StartRoomAttempt,
    SubmitAttempt,
)
from app.application.use_cases.auth import Authenticate, Login, RegisterStudent
from app.application.use_cases.exams import (
    CreateExam,
    DeleteExam,
    ExamResults,
    GetExamDetail,
    ListExams,
    PublishExam,
    UpdateExam,
)
from app.application.use_cases.proctoring import (
    GetEvidence,
    GetProctorSettings,
    ListAttemptViolations,
    RecordViolation,
    SaveProctorSettings,
    ViolationSummaryForExam,
)
from app.application.use_cases.questions import CreateQuestion, DeleteQuestion, GetQuestion, SearchQuestions, UpdateQuestion
from app.application.use_cases.rooms import (
    CreateRoom,
    DeleteRoom,
    GetRoom,
    JoinRoom,
    ListRooms,
    RoomResults,
    SetRoomMembers,
    SetRoomOpen,
    UpdateRoom,
)
from app.application.use_cases.users import ChangeMyPassword, CreateUser, DeleteUser, ListUsers, UpdateUser
from app.domain import rules
from app.domain.entities import ROLE_ADMIN, ROLE_STUDENT, ROLE_TEACHER, User
from app.domain.errors import UnauthorizedError
from app.domain.repositories import UnitOfWork
from app.infrastructure.cache.ttl_cache import TTLCache
from app.infrastructure.clock import SystemClock
from app.infrastructure.config import settings
from app.infrastructure.db.engine import SessionLocal
from app.infrastructure.db.unit_of_work import SqlAlchemyUnitOfWork
from app.infrastructure.rate_limit import LoginRateLimiter
from app.infrastructure.security.jwt_service import JwtTokenService
from app.infrastructure.security.bcrypt_hasher import BcryptHasher
from app.infrastructure.storage.local_evidence_storage import LocalEvidenceStorage

# ---- Dịch vụ dùng chung (mỗi tiến trình một bản) -----------------------------------------------------
hasher = BcryptHasher()
tokens = JwtTokenService(settings.secret_key, settings.jwt_algorithm, settings.token_expire_minutes)
clock = SystemClock()
exam_cache = TTLCache()
token_blacklist = TTLCache()
login_rate_limiter = LoginRateLimiter(settings)
attempt_policy = AttemptPolicy(settings.cache_enabled, settings.cache_ttl_seconds, settings.submit_grace_seconds)
evidence_storage = LocalEvidenceStorage(settings.evidence_dir)


def uow_factory() -> SqlAlchemyUnitOfWork:
    """Dùng cho ngoài request (vòng quét nền, WebSocket) - nơi không có Depends."""
    return SqlAlchemyUnitOfWork(SessionLocal)


async def get_uow() -> AsyncIterator[UnitOfWork]:
    """Mỗi request một Unit of Work, tự đóng khi xong."""
    async with uow_factory() as uow:
        yield uow


UowDep = Annotated[UnitOfWork, Depends(get_uow)]


# ---- Xác thực và phân quyền ----------------------------------------------------------------------------
oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/auth/login")


async def get_current_user(token: Annotated[str, Depends(oauth2_scheme)], uow: UowDep) -> User:
    if token_blacklist.get(token) is not None:
        raise UnauthorizedError("Token đã bị thu hồi")
    return await Authenticate(uow, tokens).execute(token)


CurrentUser = Annotated[User, Depends(get_current_user)]


def require_roles(*roles: str):
    """Dependency factory: chỉ cho phép các vai trò được liệt kê."""

    async def checker(user: CurrentUser) -> User:
        rules.ensure_role(user, *roles)
        return user

    return checker


Teacher = Annotated[User, Depends(require_roles(ROLE_TEACHER, ROLE_ADMIN))]
Admin = Annotated[User, Depends(require_roles(ROLE_ADMIN))]
Student = Annotated[User, Depends(require_roles(ROLE_STUDENT))]


async def login_rate_limit(request: Request) -> None:
    login_rate_limiter.check(request.client.host if request.client else "unknown")


# ---- Use case: mỗi hàm lắp một use case với Unit of Work của request ----------------------------------
def _register_student(uow: UowDep) -> RegisterStudent:
    return RegisterStudent(uow, hasher)


def _login(uow: UowDep) -> Login:
    return Login(uow, hasher, tokens)


def _list_users(uow: UowDep) -> ListUsers:
    return ListUsers(uow)


def _create_user(uow: UowDep) -> CreateUser:
    return CreateUser(uow, hasher)


def _update_user(uow: UowDep) -> UpdateUser:
    return UpdateUser(uow, hasher)


def _delete_user(uow: UowDep) -> DeleteUser:
    return DeleteUser(uow)


def _change_my_password(uow: UowDep) -> ChangeMyPassword:
    return ChangeMyPassword(uow, hasher)


def _create_question(uow: UowDep) -> CreateQuestion:
    return CreateQuestion(uow)


def _search_questions(uow: UowDep) -> SearchQuestions:
    return SearchQuestions(uow)


def _get_question(uow: UowDep) -> GetQuestion:
    return GetQuestion(uow)


def _update_question(uow: UowDep) -> UpdateQuestion:
    return UpdateQuestion(uow, exam_cache)


def _delete_question(uow: UowDep) -> DeleteQuestion:
    return DeleteQuestion(uow)


def _create_exam(uow: UowDep) -> CreateExam:
    return CreateExam(uow)


def _update_exam(uow: UowDep) -> UpdateExam:
    return UpdateExam(uow, exam_cache)


def _delete_exam(uow: UowDep) -> DeleteExam:
    return DeleteExam(uow, exam_cache)


def _list_exams(uow: UowDep) -> ListExams:
    return ListExams(uow)


def _get_exam_detail(uow: UowDep) -> GetExamDetail:
    return GetExamDetail(uow)


def _publish_exam(uow: UowDep) -> PublishExam:
    return PublishExam(uow, exam_cache, clock)


def _exam_results(uow: UowDep) -> ExamResults:
    return ExamResults(uow)


def _create_room(uow: UowDep) -> CreateRoom:
    return CreateRoom(uow, clock)


def _list_rooms(uow: UowDep) -> ListRooms:
    return ListRooms(uow)


def _get_room(uow: UowDep) -> GetRoom:
    return GetRoom(uow)


def _update_room(uow: UowDep) -> UpdateRoom:
    return UpdateRoom(uow, clock)


def _set_room_members(uow: UowDep) -> SetRoomMembers:
    return SetRoomMembers(uow)


def _join_room(uow: UowDep) -> JoinRoom:
    return JoinRoom(uow)


def _set_room_open(uow: UowDep) -> SetRoomOpen:
    return SetRoomOpen(uow)


def _delete_room(uow: UowDep) -> DeleteRoom:
    return DeleteRoom(uow)


def _room_results(uow: UowDep) -> RoomResults:
    return RoomResults(uow)


def _start_room_attempt(uow: UowDep) -> StartRoomAttempt:
    return StartRoomAttempt(uow, exam_cache, clock, attempt_policy)


def _start_attempt(uow: UowDep) -> StartAttempt:
    return StartAttempt(uow, exam_cache, clock, attempt_policy)


def _get_attempt(uow: UowDep) -> GetAttempt:
    return GetAttempt(uow, exam_cache, clock, attempt_policy)


def _list_my_attempts(uow: UowDep) -> ListMyAttempts:
    return ListMyAttempts(uow, clock)


def _save_answers(uow: UowDep) -> SaveAnswers:
    return SaveAnswers(uow, clock, attempt_policy)


def _submit_attempt(uow: UowDep) -> SubmitAttempt:
    return SubmitAttempt(uow, clock)


def _get_attempt_result(uow: UowDep) -> GetAttemptResult:
    return GetAttemptResult(uow, clock)


def _review_attempt(uow: UowDep) -> ReviewAttempt:
    return ReviewAttempt(uow)


RegisterStudentDep = Annotated[RegisterStudent, Depends(_register_student)]
LoginDep = Annotated[Login, Depends(_login)]
ListUsersDep = Annotated[ListUsers, Depends(_list_users)]
CreateUserDep = Annotated[CreateUser, Depends(_create_user)]
UpdateUserDep = Annotated[UpdateUser, Depends(_update_user)]
DeleteUserDep = Annotated[DeleteUser, Depends(_delete_user)]
ChangeMyPasswordDep = Annotated[ChangeMyPassword, Depends(_change_my_password)]
CreateQuestionDep = Annotated[CreateQuestion, Depends(_create_question)]
SearchQuestionsDep = Annotated[SearchQuestions, Depends(_search_questions)]
GetQuestionDep = Annotated[GetQuestion, Depends(_get_question)]
UpdateQuestionDep = Annotated[UpdateQuestion, Depends(_update_question)]
DeleteQuestionDep = Annotated[DeleteQuestion, Depends(_delete_question)]
CreateExamDep = Annotated[CreateExam, Depends(_create_exam)]
UpdateExamDep = Annotated[UpdateExam, Depends(_update_exam)]
DeleteExamDep = Annotated[DeleteExam, Depends(_delete_exam)]
ListExamsDep = Annotated[ListExams, Depends(_list_exams)]
GetExamDetailDep = Annotated[GetExamDetail, Depends(_get_exam_detail)]
PublishExamDep = Annotated[PublishExam, Depends(_publish_exam)]
ExamResultsDep = Annotated[ExamResults, Depends(_exam_results)]
CreateRoomDep = Annotated[CreateRoom, Depends(_create_room)]
ListRoomsDep = Annotated[ListRooms, Depends(_list_rooms)]
GetRoomDep = Annotated[GetRoom, Depends(_get_room)]
UpdateRoomDep = Annotated[UpdateRoom, Depends(_update_room)]
SetRoomMembersDep = Annotated[SetRoomMembers, Depends(_set_room_members)]
JoinRoomDep = Annotated[JoinRoom, Depends(_join_room)]
SetRoomOpenDep = Annotated[SetRoomOpen, Depends(_set_room_open)]
DeleteRoomDep = Annotated[DeleteRoom, Depends(_delete_room)]
RoomResultsDep = Annotated[RoomResults, Depends(_room_results)]
StartRoomAttemptDep = Annotated[StartRoomAttempt, Depends(_start_room_attempt)]
StartAttemptDep = Annotated[StartAttempt, Depends(_start_attempt)]
GetAttemptDep = Annotated[GetAttempt, Depends(_get_attempt)]
ListMyAttemptsDep = Annotated[ListMyAttempts, Depends(_list_my_attempts)]
SaveAnswersDep = Annotated[SaveAnswers, Depends(_save_answers)]
SubmitAttemptDep = Annotated[SubmitAttempt, Depends(_submit_attempt)]
GetAttemptResultDep = Annotated[GetAttemptResult, Depends(_get_attempt_result)]
ReviewAttemptDep = Annotated[ReviewAttempt, Depends(_review_attempt)]


# ---- Giám sát thi (chống gian lận) -------------------------------------------------------------------
def _get_proctor_settings(uow: UowDep) -> GetProctorSettings:
    return GetProctorSettings(uow)


def _save_proctor_settings(uow: UowDep) -> SaveProctorSettings:
    return SaveProctorSettings(uow)


def _record_violation(uow: UowDep) -> RecordViolation:
    return RecordViolation(uow, clock, evidence_storage)


def _list_attempt_violations(uow: UowDep) -> ListAttemptViolations:
    return ListAttemptViolations(uow)


def _violation_summary(uow: UowDep) -> ViolationSummaryForExam:
    return ViolationSummaryForExam(uow)


def _get_evidence(uow: UowDep) -> GetEvidence:
    return GetEvidence(uow, evidence_storage)


GetProctorSettingsDep = Annotated[GetProctorSettings, Depends(_get_proctor_settings)]
SaveProctorSettingsDep = Annotated[SaveProctorSettings, Depends(_save_proctor_settings)]
RecordViolationDep = Annotated[RecordViolation, Depends(_record_violation)]
ListAttemptViolationsDep = Annotated[ListAttemptViolations, Depends(_list_attempt_violations)]
ViolationSummaryDep = Annotated[ViolationSummaryForExam, Depends(_violation_summary)]
GetEvidenceDep = Annotated[GetEvidence, Depends(_get_evidence)]
