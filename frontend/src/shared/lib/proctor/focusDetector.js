import { V } from "./violationTypes.js";

/**
 * Phát hiện thí sinh rời trang làm bài.
 * - visibilitychange (tab bị ẩn): chuyển tab, thu nhỏ trình duyệt
 * - window blur: cửa sổ mất focus, ví dụ Alt-Tab sang ứng dụng khác
 * Hai sự kiện thường đến liền nhau; server gộp chúng trong 2 giây nên client cứ báo cả hai.
 * Trả về hàm huỷ đăng ký.
 */
export function watchFocus(onViolation, doc = document, win = window) {
  const onVisibility = () => {
    if (doc.visibilityState === "hidden") onViolation(V.TAB_HIDDEN);
  };
  const onBlur = () => onViolation(V.WINDOW_BLUR);

  doc.addEventListener("visibilitychange", onVisibility);
  win.addEventListener("blur", onBlur);
  return () => {
    doc.removeEventListener("visibilitychange", onVisibility);
    win.removeEventListener("blur", onBlur);
  };
}
