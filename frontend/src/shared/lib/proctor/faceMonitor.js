import { createBehaviorRules } from "./behaviorRules.js";
import { createFaceRules } from "./faceRules.js";

/**
 * Vòng lấy mẫu khuôn mặt: cứ intervalMs lại gọi detector(video) rồi đưa mẫu cho các máy trạng thái.
 * - video: phần tử <video> HOẶC hàm trả về phần tử đó (nên dùng hàm: phần tử có thể bị dựng lại giữa chừng)
 * - detector: (video) => { faces, away, behavior? } (tiêm từ ngoài nên test được mà không cần camera thật)
 * - onViolation(type) nhận loại vi phạm/hành vi mới phát sinh (hành vi AI cũng đi qua đây, phân biệt bằng BEHAVIOR_TYPES)
 * - onSample(sample) nhận MỌI mẫu, kể cả trong thời gian ân hạn, để giao diện hiện trạng thái nhận diện theo thời gian thực
 * - graceMs: trong khoảng đầu (camera mới bật, người ngồi chỉnh tư thế) vẫn lấy mẫu để hiển thị nhưng chưa ghi gì
 * Trả về hàm dừng.
 */
export function startFaceMonitor({
  video,
  detector,
  onViolation,
  onSample,
  intervalMs = 1500,
  graceMs = 10_000,
  rules,
  behaviorRules,
}) {
  const machine = rules ?? createFaceRules();
  const behaviors = behaviorRules ?? createBehaviorRules();
  const startedAt = Date.now();
  const timer = setInterval(() => {
    const el = typeof video === "function" ? video() : video;
    if (!el || el.readyState < 2) return; // chưa có khung hình
    let sample;
    try {
      sample = detector(el);
    } catch {
      return; // một lần nhận diện lỗi không được làm hỏng bài thi
    }
    onSample?.(sample);
    if (Date.now() - startedAt < graceMs) return;
    machine.push(sample).forEach(onViolation);
    // Hành vi chỉ xét khi thấy đúng một khuôn mặt: không mặt/nhiều mặt đã được tính riêng ở trên.
    if (sample.faces === 1 && sample.behavior) behaviors.push(sample.behavior).forEach(onViolation);
  }, intervalMs);
  return () => clearInterval(timer);
}
