import { useEffect, useRef, useState } from "react";
import { createMediapipeDetector } from "../../shared/lib/proctor/mediapipeDetector.js";

/**
 * Tải mô hình nhận diện khuôn mặt khi `enabled`. status: idle | loading | ready | failed.
 * `detect(video, { behavior })` -> { faces, away, behavior? }; trước khi sẵn sàng hoặc khi tải lỗi thì trả null.
 * Lỗi tải mô hình (mất mạng, bị chặn CDN) KHÔNG được chặn thí sinh thi: bài vẫn được giám sát bằng các tín hiệu khác.
 */
export function useFaceDetector(enabled, factory = createMediapipeDetector) {
  const detectorRef = useRef(null);
  const [status, setStatus] = useState("idle");

  useEffect(() => {
    if (!enabled) return undefined;
    let cancelled = false;
    setStatus("loading");
    factory().then(
      (detector) => {
        if (cancelled) return detector.close?.();
        detectorRef.current = detector;
        setStatus("ready");
      },
      () => !cancelled && setStatus("failed")
    );
    return () => {
      cancelled = true;
      detectorRef.current?.close?.();
      detectorRef.current = null;
    };
  }, [enabled, factory]);

  const detect = (video, options) => detectorRef.current?.detect(video, options) ?? null;
  return { status, detect };
}
