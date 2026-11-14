import { V } from "./violationTypes.js";

/**
 * Ngưỡng nhận biết hành vi. Các giá trị này là điểm khởi đầu CHƯA được hiệu chỉnh trên người dùng thật
 * (ánh mắt nhìn xuống màn hình tự nhiên đã khiến "down" khác 0). Chỉnh ở đây nếu báo quá nhiều hoặc quá ít.
 */
export const BEHAVIOR_THRESHOLDS = { gaze: 0.55, down: 0.6 };

/** Hành vi đang diễn ra ở một mẫu (để hiện chỉ báo tức thời, chưa cần kéo dài): hand_near | hand | down | gaze | null. */
export function instantBehavior(behavior, thresholds = BEHAVIOR_THRESHOLDS) {
  if (!behavior) return null;
  if (behavior.handNearFace) return "hand_near";
  if (behavior.hands > 0) return "hand";
  if (behavior.down >= thresholds.down) return "down";
  if (behavior.gaze >= thresholds.gaze) return "gaze";
  return null;
}

/**
 * Máy trạng thái biến mẫu hành vi thành sự kiện GHI NHẬN (không bao giờ là vi phạm). Mỗi hành vi chỉ phát một lần
 * cho mỗi đợt kéo dài và có thời gian nghỉ (`cooldownSamples` mẫu) trước khi được phát lại, để không ghi dồn dập.
 */
export function createBehaviorRules({
  gazeSamples = 4,
  downSamples = 4,
  handSamples = 3,
  nearFaceSamples = 2,
  cooldownSamples = 20,
  thresholds = BEHAVIOR_THRESHOLDS,
} = {}) {
  const state = {};

  function track(type, active, needed) {
    const s = (state[type] ??= { streak: 0, fired: false, cooldown: 0 });
    if (s.cooldown > 0) s.cooldown -= 1;
    if (!active) {
      s.streak = 0;
      s.fired = false;
      return null;
    }
    s.streak += 1;
    if (!s.fired && s.streak >= needed && s.cooldown === 0) {
      s.fired = true;
      s.cooldown = cooldownSamples;
      return type;
    }
    return null;
  }

  /** Nhận mẫu { gaze, down, hands, handNearFace }; trả về mảng loại hành vi MỚI cần ghi nhận (thường rỗng). */
  function push(behavior) {
    if (!behavior) return [];
    const near = Boolean(behavior.handNearFace);
    return [
      track(V.HAND_NEAR_FACE, near, nearFaceSamples),
      track(V.HAND_IN_VIEW, behavior.hands > 0 && !near, handSamples),
      track(V.LOOKING_DOWN, behavior.down >= thresholds.down, downSamples),
      track(V.GAZE_AWAY, behavior.gaze >= thresholds.gaze, gazeSamples),
    ].filter(Boolean);
  }

  return { push };
}
