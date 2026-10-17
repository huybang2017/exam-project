import { V } from "./violationTypes.js";

export const isFullscreen = (doc = document) => Boolean(doc.fullscreenElement);

/** Phải gọi từ một thao tác của người dùng (bấm nút) thì trình duyệt mới cho phép. */
export async function enterFullscreen(el = document.documentElement) {
  if (!el.requestFullscreen) return false;
  try {
    await el.requestFullscreen();
    return true;
  } catch {
    return false;
  }
}

/** Gọi onViolation khi thí sinh THOÁT toàn màn hình (vào thì bỏ qua). Trả về hàm huỷ đăng ký. */
export function watchFullscreenExit(onViolation, doc = document) {
  const onChange = () => {
    if (!doc.fullscreenElement) onViolation(V.FULLSCREEN_EXIT);
  };
  doc.addEventListener("fullscreenchange", onChange);
  return () => doc.removeEventListener("fullscreenchange", onChange);
}
