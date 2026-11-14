"""Quy tắc nghiệp vụ là hàm thuần: không I/O, không đọc đồng hồ (giờ hiện tại được truyền vào)."""
import random
from datetime import datetime, timedelta

from app.domain.entities import (
    COUNTED_VIOLATIONS,
    REPORTABLE_VIOLATIONS,
    ROLE_ADMIN,
    V_TAB_HIDDEN,
    V_WINDOW_BLUR,
    Attempt,
    Exam,
    ExamRoom,
    User,
    Violation,
)
from app.domain.errors import ConflictError, ForbiddenError, InvalidError, NotFoundError


def exactly_one_correct(flags: list[bool]) -> bool:
    return sum(flags) == 1


def ensure_role(user: User, *roles: str) -> None:
    if user.role not in roles:
        raise ForbiddenError("Bạn không có quyền thực hiện thao tác này")


def ensure_exam_owner(exam: Exam, user: User) -> None:
    if user.role != ROLE_ADMIN and exam.owner_id != user.id:
        raise ForbiddenError("Đề thi này thuộc giáo viên khác")


def ensure_window_open(exam: Exam, now: datetime) -> None:
    if now < exam.start_time:
        raise ForbiddenError("Chưa đến giờ thi")
    if now > exam.end_time:
        raise ForbiddenError("Kỳ thi đã kết thúc")


def ensure_can_publish(exam: Exam, now: datetime) -> None:
    if exam.end_time <= now:
        raise ConflictError("Đề đã quá thời gian kết thúc")


def compute_deadline(now: datetime, duration_minutes: int, exam_end: datetime) -> datetime:
    return min(now + timedelta(minutes=duration_minutes), exam_end)


def remaining_seconds(attempt: Attempt, now: datetime) -> int:
    if attempt.is_submitted:
        return 0
    return max(0, int((attempt.deadline - now).total_seconds()))


def ensure_can_save_answers(attempt: Attempt, now: datetime, grace_seconds: int) -> None:
    if attempt.is_submitted:
        raise ConflictError("Bài đã nộp, không thể sửa đáp án")
    if now > attempt.deadline + timedelta(seconds=grace_seconds):
        raise ConflictError("Đã hết giờ làm bài")


def to_ten_scale(earned_points: float, total_points: float) -> float:
    return round(earned_points / total_points * 10, 2) if total_points else 0.0


# --- Phòng thi -------------------------------------------------------------------------------------------
def shuffle_seed(room_id: int, user_id: int) -> int:
    """Hạt giống đảo câu hỏi, chỉ phụ thuộc (phòng, thí sinh) nên tải lại bài vẫn ra cùng thứ tự."""
    return room_id * 1_000_003 + user_id


def shuffled_order(question_ids: list[int], seed: int) -> list[int]:
    """Đảo thứ tự câu hỏi một cách tất định theo `seed`."""
    order = list(question_ids)
    random.Random(seed).shuffle(order)
    return order


def ensure_room_owner(room: ExamRoom, user: User) -> None:
    if user.role != ROLE_ADMIN and room.owner_id != user.id:
        raise ForbiddenError("Phòng thi này thuộc giáo viên khác")


def ensure_room_open(room: ExamRoom, now: datetime) -> None:
    if not room.is_open:
        raise ForbiddenError("Phòng thi chưa mở hoặc đã đóng")
    if now < room.start_time:
        raise ForbiddenError("Phòng thi chưa đến giờ")
    if now > room.end_time:
        raise ForbiddenError("Phòng thi đã kết thúc")


def ensure_room_member(room: ExamRoom, user_id: int) -> None:
    if user_id not in room.member_ids:
        raise ForbiddenError("Bạn không thuộc phòng thi này")


def ensure_room_has_exam(room: ExamRoom, exam: Exam | None) -> Exam:
    """Phòng phải trỏ tới một đề đã công bố thì thí sinh mới làm được."""
    if exam is None or exam.id != room.exam_id:
        raise NotFoundError("Không tìm thấy đề thi của phòng")
    if not exam.is_published:
        raise ConflictError("Đề thi chưa được công bố")
    return exam


def ensure_room_window(start_time: datetime, end_time: datetime) -> None:
    if end_time <= start_time:
        raise InvalidError("end_time phải sau start_time")


def ensure_exam_window(start_time: datetime, end_time: datetime) -> None:
    if end_time <= start_time:
        raise InvalidError("end_time phải sau start_time")


def normalize_room_code(code: str) -> str:
    return code.strip().upper()


# --- Giám sát thi ------------------------------------------------------------------------------
VIOLATION_MERGE_SECONDS = 2  # chuyển tab thường kéo theo cả blur: gộp lại để không đếm đôi
MAX_EVIDENCE_PER_ATTEMPT = 24  # gồm cả ảnh của vi phạm thật lẫn hành vi AI ghi nhận
MAX_EVIDENCE_BYTES = 200_000
MIN_VIOLATIONS_LIMIT, MAX_VIOLATIONS_LIMIT = 1, 50
_FOCUS_LOSS = {V_TAB_HIDDEN, V_WINDOW_BLUR}


def ensure_reportable_violation(vtype: str) -> None:
    if vtype not in REPORTABLE_VIOLATIONS:
        raise InvalidError(f"Loại vi phạm không hợp lệ: {vtype}")


def counts_toward_limit(vtype: str) -> bool:
    return vtype in COUNTED_VIOLATIONS


def is_duplicate_violation(last: Violation | None, vtype: str, now: datetime) -> bool:
    """Cùng loại (hoặc cùng là mất focus) xảy ra liền nhau trong vài giây thì chỉ tính một lần."""
    if last is None or (now - last.occurred_at).total_seconds() > VIOLATION_MERGE_SECONDS:
        return False
    return last.type == vtype or (last.type in _FOCUS_LOSS and vtype in _FOCUS_LOSS)


def limit_reached(counted: int, max_violations: int) -> bool:
    return counted >= max_violations


def ensure_valid_violation_limit(max_violations: int) -> None:
    if not MIN_VIOLATIONS_LIMIT <= max_violations <= MAX_VIOLATIONS_LIMIT:
        raise InvalidError(f"Số lần vi phạm tối đa phải từ {MIN_VIOLATIONS_LIMIT} đến {MAX_VIOLATIONS_LIMIT}")


def looks_like_jpeg(data: bytes) -> bool:
    return data.startswith(bytes([0xFF, 0xD8, 0xFF]))  # chữ ký đầu file JPEG


def can_store_evidence(data: bytes, already_stored: int) -> bool:
    """Ảnh bằng chứng phải là JPEG nhỏ và mỗi bài chỉ lưu tối đa vài ảnh (chống lạm dụng dung lượng)."""
    return (
        looks_like_jpeg(data)
        and len(data) <= MAX_EVIDENCE_BYTES
        and already_stored < MAX_EVIDENCE_PER_ATTEMPT
    )
