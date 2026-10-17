// Loại vi phạm (khớp domain/entities.py của backend) kèm nhãn hiển thị và thông báo cảnh báo cho thí sinh.

export const V = {
  TAB_HIDDEN: "tab_hidden",
  WINDOW_BLUR: "window_blur",
  FULLSCREEN_EXIT: "fullscreen_exit",
  NO_FACE: "no_face",
  MULTIPLE_FACES: "multiple_faces",
  CAMERA_LOST: "camera_lost",
  FACE_AWAY: "face_away",
  COPY_PASTE: "copy_paste",
  CONTEXT_MENU: "context_menu",
  PRINT_SHORTCUT: "print_shortcut",
  LIMIT_REACHED: "limit_reached",
};

export const VIOLATION_LABEL = {
  [V.TAB_HIDDEN]: "Chuyển tab / thu nhỏ trình duyệt",
  [V.WINDOW_BLUR]: "Cửa sổ mất focus (mở ứng dụng khác)",
  [V.FULLSCREEN_EXIT]: "Thoát chế độ toàn màn hình",
  [V.NO_FACE]: "Không thấy khuôn mặt",
  [V.MULTIPLE_FACES]: "Có nhiều khuôn mặt",
  [V.CAMERA_LOST]: "Camera bị tắt hoặc mất kết nối",
  [V.FACE_AWAY]: "Quay mặt đi chỗ khác (chỉ ghi nhận)",
  [V.COPY_PASTE]: "Sao chép/dán (đã chặn, chỉ ghi nhận)",
  [V.CONTEXT_MENU]: "Bấm chuột phải (đã chặn, chỉ ghi nhận)",
  [V.PRINT_SHORTCUT]: "Phím in trang (đã chặn, chỉ ghi nhận)",
  [V.LIMIT_REACHED]: "Vượt ngưỡng vi phạm, hệ thống tự nộp bài",
};

/** Thông báo cảnh báo hiện cho thí sinh khi một vi phạm TÍNH VÀO NGƯỠNG xảy ra. */
export const VIOLATION_WARNING = {
  [V.TAB_HIDDEN]: "Bạn vừa rời khỏi trang làm bài.",
  [V.WINDOW_BLUR]: "Bạn vừa chuyển sang cửa sổ khác.",
  [V.FULLSCREEN_EXIT]: "Bạn đã thoát chế độ toàn màn hình.",
  [V.NO_FACE]: "Hệ thống không thấy khuôn mặt của bạn trong camera.",
  [V.MULTIPLE_FACES]: "Camera phát hiện nhiều hơn một khuôn mặt.",
  [V.CAMERA_LOST]: "Camera đã bị tắt. Hãy bật lại camera.",
};
