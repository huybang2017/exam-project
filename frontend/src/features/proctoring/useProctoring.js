import { useCallback, useEffect, useRef, useState } from "react";
import { captureFrame } from "../../shared/lib/proctor/captureFrame.js";
import { startFaceMonitor } from "../../shared/lib/proctor/faceMonitor.js";
import { faceStateOf } from "../../shared/lib/proctor/faceRules.js";
import { isFullscreen, watchFullscreenExit } from "../../shared/lib/proctor/fullscreen.js";
import { watchFocus } from "../../shared/lib/proctor/focusDetector.js";
import { installInputGuards } from "../../shared/lib/proctor/inputGuards.js";
import { BEHAVIOR_NOTICE, BEHAVIOR_TYPES, V, VIOLATION_WARNING } from "../../shared/lib/proctor/violationTypes.js";
import { proctoringApi } from "./proctoringApi.js";

// Các loại vi phạm không đính kèm ảnh: camera đã mất thì không có hình để chụp.
const NO_IMAGE = new Set([V.CAMERA_LOST]);

/**
 * Gắn các bộ phát hiện vào phiên làm bài và báo vi phạm về server. Client CHỈ báo cáo; server đếm,
 * quyết định tự nộp bài và trả về { count, max, auto_submitted }.
 *
 * - active: chỉ giám sát khi đề bật giám sát và bài làm đã bắt đầu
 * - settings: { require_camera, require_fullscreen, max_violations }
 * - camera: kết quả của useCamera (có videoRef); detector: kết quả của useFaceDetector
 * - onAutoSubmitted(): server đã tự nộp bài (vượt ngưỡng)
 */
export function useProctoring({ active, attemptId, settings, camera, detector, onAutoSubmitted }) {
  const [count, setCount] = useState(0);
  const [warning, setWarning] = useState(null);
  const [fullscreen, setFullscreen] = useState(() => isFullscreen());
  const [face, setFace] = useState("starting");
  const [notice, setNotice] = useState(null); // hành vi AI vừa ghi nhận (không phải vi phạm)
  const noticeTimer = useRef(null);
  const stopped = useRef(false);

  useEffect(() => () => clearTimeout(noticeTimer.current), []);

  const latest = useRef({});
  latest.current = { attemptId, camera, onAutoSubmitted };

  const report = useCallback(async (type, detail = "") => {
    const { attemptId: id, camera: cam, onAutoSubmitted: done } = latest.current;
    if (!id || stopped.current) return;
    try {
      const image = NO_IMAGE.has(type) ? null : await captureFrame(cam?.videoRef.current);
      const outcome = await proctoringApi.report(id, { type, detail, image });
      if (outcome.max > 0) setCount(outcome.count);
      if (outcome.recorded && VIOLATION_WARNING[type]) setWarning(VIOLATION_WARNING[type]);
      if (outcome.recorded && BEHAVIOR_TYPES.has(type)) {
        // Hành vi AI ghi nhận: báo nhẹ, không phải vi phạm nên không đụng tới bộ đếm hay ngưỡng.
        setNotice(BEHAVIOR_NOTICE[type]);
        clearTimeout(noticeTimer.current);
        noticeTimer.current = setTimeout(() => setNotice(null), 10_000);
      }
      if (outcome.auto_submitted) {
        stopped.current = true;
        done?.();
      }
    } catch (err) {
      if (err.status === 409) stopped.current = true; // bài đã nộp rồi, không báo thêm
      // Lỗi mạng: bỏ qua. Mất một lần báo không được làm gián đoạn bài thi của thí sinh.
    }
  }, []);

  useEffect(() => {
    if (!active || !attemptId) return undefined;
    stopped.current = false;
    const cleanups = [watchFocus(report), installInputGuards(report)];

    if (settings.require_fullscreen) {
      const sync = () => setFullscreen(isFullscreen());
      document.addEventListener("fullscreenchange", sync);
      cleanups.push(watchFullscreenExit(report), () => document.removeEventListener("fullscreenchange", sync));
    }
    if (settings.require_camera) {
      cleanups.push(
        startFaceMonitor({
          video: () => camera.videoRef.current, // lấy lại mỗi lần: <video> có thể bị dựng lại khi giao diện thay đổi
          // Chưa có mô hình thì coi như bình thường (không tính vi phạm) nhưng đánh dấu để giao diện báo "AI không chạy".
          detector: (video) => detector.detect(video) ?? { faces: 1, unavailable: true },
          onViolation: report,
          onSample: (s) => setFace(faceStateOf(s)),
        })
      );
    }
    return () => cleanups.forEach((fn) => fn());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, attemptId, settings.require_fullscreen, settings.require_camera, report]);

  // Mô hình nhận diện không tải được: vẫn cho thi (lỗi hạ tầng không được chặn thí sinh) nhưng PHẢI để lại dấu vết
  // phía server, để giáo viên biết bài này không được kiểm tra khuôn mặt. Mỗi bài chỉ báo một lần.
  const reportedDetectorFailure = useRef(false);
  useEffect(() => {
    if (!active || !attemptId || !settings.require_camera || detector.status !== "failed") return;
    if (reportedDetectorFailure.current) return;
    reportedDetectorFailure.current = true;
    report(V.DETECTOR_UNAVAILABLE, "Không tải được mô hình nhận diện khuôn mặt");
  }, [active, attemptId, settings.require_camera, detector.status, report]);

  // Camera bị tắt giữa chừng
  useEffect(() => {
    if (active && settings.require_camera && camera.status === "lost") report(V.CAMERA_LOST);
  }, [active, settings.require_camera, camera.status, report]);

  return {
    count,
    max: settings.max_violations,
    warning,
    notice,
    face,
    dismissWarning: () => setWarning(null),
    fullscreen,
    needsFullscreen: Boolean(active && settings.require_fullscreen && !fullscreen),
  };
}
