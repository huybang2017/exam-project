"""Thực thể nghiệp vụ thuần Python: không biết gì về ORM, HTTP hay Pydantic."""
from dataclasses import dataclass, field
from datetime import datetime

ROLE_ADMIN = "admin"
ROLE_TEACHER = "teacher"
ROLE_STUDENT = "student"


@dataclass
class User:
    username: str
    full_name: str
    role: str
    password_hash: str
    id: int | None = None


@dataclass
class Choice:
    text: str
    is_correct: bool = False
    id: int | None = None


@dataclass
class Question:
    content: str
    owner_id: int
    choices: list[Choice] = field(default_factory=list)
    id: int | None = None


@dataclass
class ExamItem:
    question_id: int
    points: float = 1.0
    position: int = 0


@dataclass
class Exam:
    title: str
    description: str
    duration_minutes: int
    start_time: datetime
    end_time: datetime
    owner_id: int
    is_published: bool = False
    items: list[ExamItem] = field(default_factory=list)
    id: int | None = None


@dataclass
class Attempt:
    exam_id: int
    user_id: int
    started_at: datetime
    deadline: datetime
    submitted_at: datetime | None = None
    score: float | None = None
    auto_submitted: bool = False
    id: int | None = None
    room_id: int | None = None  # None nghĩa là thi trực tiếp, không qua phòng

    @property
    def is_submitted(self) -> bool:
        return self.submitted_at is not None


@dataclass
class ExamRoom:
    """Phòng thi: một kỳ ngồi thi cụ thể của một đề. Sinh viên vào phòng bằng mã, giáo viên mở/đóng phòng."""

    exam_id: int
    owner_id: int
    name: str
    code: str
    start_time: datetime
    end_time: datetime
    is_open: bool = False
    shuffle: bool = True  # đảo thứ tự câu hỏi riêng cho từng thí sinh
    member_ids: list[int] = field(default_factory=list)
    id: int | None = None


# --- Giá trị chỉ đọc dùng cho truy vấn/kết quả -------------------------------------------------
@dataclass(frozen=True)
class PublicChoice:
    id: int
    text: str


@dataclass(frozen=True)
class PublicQuestion:
    """Câu hỏi gửi cho thí sinh: KHÔNG có is_correct."""

    id: int
    content: str
    points: float
    choices: tuple[PublicChoice, ...]


@dataclass(frozen=True)
class GradeInputs:
    earned_points: float
    correct_count: int
    total_points: float
    total_questions: int


@dataclass(frozen=True)
class ExamResultRow:
    user_id: int
    username: str
    full_name: str
    score: float | None
    submitted_at: datetime | None
    auto_submitted: bool
    violation_count: int = 0  # số lần vi phạm TÍNH VÀO NGƯỠNG (xem ProctorSettings)


@dataclass(frozen=True)
class RoomStudentRow:
    """Một thí sinh trong phòng, kèm trạng thái bài làm (nếu đã thi)."""

    user_id: int
    username: str
    full_name: str
    has_attempt: bool = False
    submitted: bool = False
    score: float | None = None


@dataclass(frozen=True)
class ChoiceReview:
    """Lựa chọn kèm đáp án đúng, chỉ trả về SAU khi bài đã nộp."""

    id: int
    text: str
    is_correct: bool
    chosen: bool


@dataclass(frozen=True)
class QuestionReview:
    """Chi tiết một câu để thí sinh xem lại sau khi nộp bài."""

    question_id: int
    content: str
    points: float
    correct: bool
    choices: tuple[ChoiceReview, ...]


# --- Giám sát thi (chống gian lận) -------------------------------------------------------------
V_TAB_HIDDEN = "tab_hidden"  # chuyển tab, thu nhỏ trình duyệt
V_WINDOW_BLUR = "window_blur"  # cửa sổ mất focus (Alt-Tab sang ứng dụng khác)
V_FULLSCREEN_EXIT = "fullscreen_exit"
V_NO_FACE = "no_face"
V_MULTIPLE_FACES = "multiple_faces"
V_CAMERA_LOST = "camera_lost"
V_FACE_AWAY = "face_away"  # chỉ ghi log, độ tin cậy thấp
V_COPY_PASTE = "copy_paste"  # chỉ ghi log
V_CONTEXT_MENU = "context_menu"  # chỉ ghi log
V_PRINT_SHORTCUT = "print_shortcut"  # chỉ ghi log
V_DETECTOR_UNAVAILABLE = "detector_unavailable"  # chỉ ghi log: mô hình nhận diện không tải được trên máy thí sinh
# Hành vi do AI (camera) nhận ra: CHỈ GHI NHẬN để giáo viên xem lại, không bao giờ là vi phạm và không tính vào ngưỡng.
V_GAZE_AWAY = "gaze_away"  # mắt nhìn sang bên liên tục
V_LOOKING_DOWN = "looking_down"  # cúi nhìn xuống (điện thoại, tài liệu, dưới bàn)
V_HAND_IN_VIEW = "hand_in_view"  # bàn tay xuất hiện trong khung hình
V_HAND_NEAR_FACE = "hand_near_face"  # bàn tay đưa lên gần mặt (che miệng, cầm điện thoại, ra hiệu)
V_LIMIT_REACHED = "limit_reached"  # do SERVER ghi khi vượt ngưỡng và tự nộp bài; client không được gửi

# Loại vi phạm tính vào ngưỡng tự nộp bài; các loại còn lại chỉ để giáo viên xem lại.
COUNTED_VIOLATIONS = frozenset(
    {V_TAB_HIDDEN, V_WINDOW_BLUR, V_FULLSCREEN_EXIT, V_NO_FACE, V_MULTIPLE_FACES, V_CAMERA_LOST}
)
# Các loại client được phép báo cáo
BEHAVIOR_NOTES = frozenset({V_FACE_AWAY, V_GAZE_AWAY, V_LOOKING_DOWN, V_HAND_IN_VIEW, V_HAND_NEAR_FACE})
REPORTABLE_VIOLATIONS = (
    COUNTED_VIOLATIONS
    | BEHAVIOR_NOTES
    | frozenset({V_COPY_PASTE, V_CONTEXT_MENU, V_PRINT_SHORTCUT, V_DETECTOR_UNAVAILABLE})
)


@dataclass
class ProctorSettings:
    """Cấu hình giám sát của một đề. Mặc định tắt để không ảnh hưởng đề cũ."""

    exam_id: int
    enabled: bool = False
    require_camera: bool = True
    require_fullscreen: bool = True
    max_violations: int = 5  # đủ số lần này thì server tự nộp bài


@dataclass
class Violation:
    attempt_id: int
    type: str
    occurred_at: datetime
    detail: str = ""
    counted: bool = False
    evidence_key: str | None = None  # khoá ảnh bằng chứng trong EvidenceStorage (nếu có)
    id: int | None = None


@dataclass(frozen=True)
class ViolationSummary:
    """Tổng hợp vi phạm của một thí sinh trong một đề, dùng cho bảng của giáo viên."""

    user_id: int
    username: str
    full_name: str
    attempt_id: int
    total: int
    counted: int
