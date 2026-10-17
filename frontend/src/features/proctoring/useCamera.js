import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Quản lý camera của thí sinh. Luồng hình giữ trong ref nên sống xuyên suốt từ màn hình kiểm tra tới lúc làm bài
 * (miễn là cùng một component gọi hook này). Gắn video bằng ref callback `setVideoEl`.
 *
 * status: idle | requesting | ready | denied | error | lost
 * Không ghi âm (audio: false) và không lưu video; xem captureFrame.js cho ảnh bằng chứng.
 */
export function useCamera({ onLost } = {}) {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const onLostRef = useRef(onLost);
  onLostRef.current = onLost;
  const [status, setStatus] = useState("idle");

  const attach = useCallback(() => {
    const el = videoRef.current;
    if (el && streamRef.current && el.srcObject !== streamRef.current) {
      el.srcObject = streamRef.current;
      el.play?.().catch(() => {});
    }
  }, []);

  const setVideoEl = useCallback(
    (el) => {
      videoRef.current = el;
      attach();
    },
    [attach]
  );

  const start = useCallback(async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      setStatus("error"); // thường do trang không chạy trên HTTPS hoặc localhost
      return false;
    }
    setStatus("requesting");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: "user" },
        audio: false,
      });
      streamRef.current = stream;
      stream.getVideoTracks()[0]?.addEventListener("ended", () => {
        setStatus("lost");
        onLostRef.current?.();
      });
      attach();
      setStatus("ready");
      return true;
    } catch (err) {
      setStatus(err?.name === "NotAllowedError" ? "denied" : "error");
      return false;
    }
  }, [attach]);

  const stop = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setStatus("idle");
  }, []);

  useEffect(() => () => streamRef.current?.getTracks().forEach((t) => t.stop()), []);

  return { status, start, stop, videoRef, setVideoEl };
}
