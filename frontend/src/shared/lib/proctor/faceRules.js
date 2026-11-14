import { instantBehavior } from "./behaviorRules.js";
import { V } from "./violationTypes.js";

/**
 * Máy trạng thái biến từng "mẫu" nhận diện thành sự kiện vi phạm. Thuần JS, không biết gì về camera/MediaPipe
 * nên kiểm tra được bằng cách đẩy mẫu giả vào.
 *
 * Mẫu: { faces: số khuôn mặt, away?: boolean (đang quay mặt đi) }
 * Mỗi lỗi chỉ phát MỘT lần cho mỗi đợt kéo dài, và chỉ phát lại sau khi tình trạng đã trở lại bình thường.
 * Các ngưỡng dùng số mẫu liên tiếp (mẫu cách nhau ~1,5 giây) để giảm dương tính giả.
 */
export function createFaceRules({ noFaceSamples = 3, multiFaceSamples = 3, awaySamples = 4 } = {}) {
  const streak = { noFace: 0, multi: 0, away: 0 };
  const fired = { noFace: false, multi: false, away: false };

  function track(name, active, needed, type) {
    if (!active) {
      streak[name] = 0;
      fired[name] = false;
      return null;
    }
    streak[name] += 1;
    if (!fired[name] && streak[name] >= needed) {
      fired[name] = true;
      return type;
    }
    return null;
  }

  /** Trả về mảng loại vi phạm mới phát sinh ở mẫu này (thường rỗng). */
  function push({ faces, away = false }) {
    return [
      track("noFace", faces === 0, noFaceSamples, V.NO_FACE),
      track("multi", faces > 1, multiFaceSamples, V.MULTIPLE_FACES),
      track("away", faces === 1 && away, awaySamples, V.FACE_AWAY),
    ].filter(Boolean);
  }

  return { push };
}

/**
 * Trạng thái nhận diện của một mẫu, để hiển thị tức thời:
 * unavailable (không có mô hình) | none | multiple | hand_near | hand | down | gaze | away | ok.
 */
export function faceStateOf(sample) {
  if (sample.unavailable) return "unavailable";
  if (sample.faces === 0) return "none";
  if (sample.faces > 1) return "multiple";
  return instantBehavior(sample.behavior) ?? (sample.away ? "away" : "ok");
}

/**
 * Ước lượng "quay mặt đi" từ điểm mốc khuôn mặt (toạ độ 0..1): mũi lệch khỏi trung điểm hai mắt quá nhiều
 * so với khoảng cách giữa hai mắt. Độ tin cậy thấp nên chỉ dùng để GHI LOG, không tính vào ngưỡng tự nộp.
 */
export function estimateAway(keypoints, threshold = 0.45) {
  if (!keypoints || keypoints.length < 3) return false;
  const [eyeA, eyeB, nose] = keypoints; // thứ tự của MediaPipe: mắt phải, mắt trái, mũi, ...
  const eyeDistance = Math.abs(eyeA.x - eyeB.x);
  if (eyeDistance < 0.01) return false;
  const middle = (eyeA.x + eyeB.x) / 2;
  return Math.abs(nose.x - middle) / eyeDistance > threshold;
}
