import { createFaceRules } from "./faceRules.js";

/**
 * Vòng lấy mẫu khuôn mặt: cứ intervalMs lại gọi detector(video) rồi đưa mẫu cho máy trạng thái faceRules.
 * - detector: (video) => { faces, away } (tiêm từ ngoài nên test được mà không cần camera thật)
 * - onViolation(type) nhận loại vi phạm mới phát sinh
 * - graceMs: bỏ qua mẫu trong khoảng đầu (camera mới bật, người ngồi chỉnh tư thế)
 * Trả về hàm dừng.
 */
export function startFaceMonitor({ video, detector, onViolation, intervalMs = 1500, graceMs = 10_000, rules }) {
  const machine = rules ?? createFaceRules();
  const startedAt = Date.now();
  const timer = setInterval(() => {
    if (Date.now() - startedAt < graceMs) return;
    if (!video || video.readyState < 2) return; // chưa có khung hình
    let sample;
    try {
      sample = detector(video);
    } catch {
      return; // một lần nhận diện lỗi không được làm hỏng bài thi
    }
    machine.push(sample).forEach(onViolation);
  }, intervalMs);
  return () => clearInterval(timer);
}
