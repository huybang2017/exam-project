import { useCallback, useEffect, useRef, useState } from "react";
import { captureFrame } from "../../shared/lib/proctor/captureFrame.js";
import { startFaceMonitor } from "../../shared/lib/proctor/faceMonitor.js";
import { isFullscreen, watchFullscreenExit } from "../../shared/lib/proctor/fullscreen.js";
import { watchFocus } from "../../shared/lib/proctor/focusDetector.js";
import { installInputGuards } from "../../shared/lib/proctor/inputGuards.js";
import { V, VIOLATION_WARNING } from "../../shared/lib/proctor/violationTypes.js";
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
  const stopped = useRef(false);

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
          video: camera.videoRef.current,
          detector: (video) => detector.detect(video) ?? { faces: 1 }, // chưa có mô hình thì coi như bình thường
          onViolation: report,
        })
      );
    }
    return () => cleanups.forEach((fn) => fn());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, attemptId, settings.require_fullscreen, settings.require_camera, report]);

  // Camera bị tắt giữa chừng
  useEffect(() => {
    if (active && settings.require_camera && camera.status === "lost") report(V.CAMERA_LOST);
  }, [active, settings.require_camera, camera.status, report]);

  return {
    count,
    max: settings.max_violations,
    warning,
    dismissWarning: () => setWarning(null),
    fullscreen,
    needsFullscreen: Boolean(active && settings.require_fullscreen && !fullscreen),
  };
}
