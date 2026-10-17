import { estimateAway } from "./faceRules.js";

// Mặc định lấy runtime WASM và mô hình từ CDN (cần Internet). Có thể tự host rồi đổi bằng biến môi trường Vite:
// VITE_MEDIAPIPE_WASM_URL, VITE_MEDIAPIPE_MODEL_URL.
const WASM_URL = import.meta.env.VITE_MEDIAPIPE_WASM_URL || "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.35/wasm";
const MODEL_URL =
  import.meta.env.VITE_MEDIAPIPE_MODEL_URL ||
  "https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite";

/**
 * Tạo hàm phát hiện khuôn mặt chạy hoàn toàn trong trình duyệt (MediaPipe Face Detector).
 * Thư viện được tải lười: chỉ khi đề bật giám sát camera mới tải. Không gửi hình đi đâu để nhận diện,
 * và không lưu mẫu sinh trắc.
 *
 * Trả về detect(video) => { faces, away } cùng hàm close() để giải phóng.
 */
export async function createMediapipeDetector() {
  const { FaceDetector, FilesetResolver } = await import("@mediapipe/tasks-vision");
  const fileset = await FilesetResolver.forVisionTasks(WASM_URL);
  const detector = await FaceDetector.createFromOptions(fileset, {
    baseOptions: { modelAssetPath: MODEL_URL },
    runningMode: "VIDEO",
    minDetectionConfidence: 0.5,
  });

  return {
    detect(video) {
      const { detections } = detector.detectForVideo(video, performance.now());
      const keypoints = detections[0]?.keypoints;
      return { faces: detections.length, away: detections.length === 1 && estimateAway(keypoints) };
    },
    close: () => detector.close(),
  };
}
