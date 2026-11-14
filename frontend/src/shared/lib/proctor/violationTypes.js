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
  DETECTOR_UNAVAILABLE: "detector_unavailable",
  GAZE_AWAY: "gaze_away",
  LOOKING_DOWN: "looking_down",
  HAND_IN_VIEW: "hand_in_view",
  HAND_NEAR_FACE: "hand_near_face",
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
  [V.DETECTOR_UNAVAILABLE]: "Không chạy được nhận diện khuôn mặt trên máy thí sinh (chỉ ghi nhận)",
  [V.GAZE_AWAY]: "Mắt nhìn sang bên liên tục (hành vi ghi nhận)",
  [V.LOOKING_DOWN]: "Cúi nhìn xuống (hành vi ghi nhận)",
  [V.HAND_IN_VIEW]: "Có bàn tay trong khung hình (hành vi ghi nhận)",
  [V.HAND_NEAR_FACE]: "Bàn tay đưa lên gần mặt (hành vi ghi nhận)",
  [V.LIMIT_REACHED]: "Vượt ngưỡng vi phạm, hệ thống tự nộp bài",
};

/**
 * Hành vi do AI ghi nhận: KHÔNG phải vi phạm, không tính vào ngưỡng tự nộp bài (khớp BEHAVIOR_NOTES của backend).
 * Thí sinh được báo nhẹ nhàng; giáo viên xem lại cùng ảnh chụp.
 */
export const BEHAVIOR_TYPES = new Set([V.FACE_AWAY, V.GAZE_AWAY, V.LOOKING_DOWN, V.HAND_IN_VIEW, V.HAND_NEAR_FACE]);

export const BEHAVIOR_NOTICE = {
  [V.FACE_AWAY]: "Bạn đang quay mặt đi khỏi màn hình.",
  [V.GAZE_AWAY]: "Mắt bạn đang nhìn sang bên.",
  [V.LOOKING_DOWN]: "Bạn đang cúi nhìn xuống.",
  [V.HAND_IN_VIEW]: "Có bàn tay trong khung hình camera.",
  [V.HAND_NEAR_FACE]: "Tay bạn đang đưa lên gần mặt.",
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
