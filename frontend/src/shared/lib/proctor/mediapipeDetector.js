import { estimateAway } from "./faceRules.js";
import { extractBehavior } from "./behaviorFeatures.js";

// Mặc định lấy runtime WASM và các mô hình từ CDN (cần Internet). Có thể tự host rồi đổi bằng biến môi trường Vite:
// VITE_MEDIAPIPE_WASM_URL, VITE_MEDIAPIPE_MODEL_URL, VITE_MEDIAPIPE_FACE_LANDMARKER_URL, VITE_MEDIAPIPE_HAND_LANDMARKER_URL.
const WASM_URL = import.meta.env.VITE_MEDIAPIPE_WASM_URL || "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.35/wasm";
const MODELS = "https://storage.googleapis.com/mediapipe-models";
const MODEL_URL =
  import.meta.env.VITE_MEDIAPIPE_MODEL_URL || `${MODELS}/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite`;
const FACE_LANDMARKER_URL =
  import.meta.env.VITE_MEDIAPIPE_FACE_LANDMARKER_URL || `${MODELS}/face_landmarker/face_landmarker/float16/1/face_landmarker.task`;
const HAND_LANDMARKER_URL =
  import.meta.env.VITE_MEDIAPIPE_HAND_LANDMARKER_URL || `${MODELS}/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task`;

/**
 * Tạo bộ nhận diện chạy hoàn toàn trong trình duyệt (MediaPipe). Thư viện được tải lười: chỉ khi đề bật giám sát camera
 * mới tải. Không gửi hình đi đâu để nhận diện, và không lưu mẫu sinh trắc.
 *
 * - FaceDetector (nhẹ, bắt buộc): đếm số khuôn mặt và ước lượng quay mặt đi. Có nó là bộ nhận diện sẵn sàng.
 * - FaceLandmarker + HandLandmarker (nặng hơn, tuỳ chọn): ánh mắt, cúi xuống và bàn tay. Tải NỀN sau khi bộ trên đã sẵn
 *   sàng; nếu tải lỗi thì chỉ mất phần hành vi, việc đếm khuôn mặt vẫn chạy bình thường.
 *
 * Trả về detect(video, { behavior = true }) => { faces, away, behavior? } cùng hàm close() để giải phóng.
 * Nơi cần phản hồi nhanh (màn hình kiểm tra) truyền { behavior: false } để khỏi chạy các mô hình nặng.
 */
export async function createMediapipeDetector() {
  const { FaceDetector, FaceLandmarker, HandLandmarker, FilesetResolver } = await import("@mediapipe/tasks-vision");
  const fileset = await FilesetResolver.forVisionTasks(WASM_URL);
  const detector = await FaceDetector.createFromOptions(fileset, {
    baseOptions: { modelAssetPath: MODEL_URL },
    runningMode: "VIDEO",
    minDetectionConfidence: 0.5,
  });

  let faceLandmarker = null;
  let handLandmarker = null;
  let closed = false;
  const optional = async (create) => {
    try {
      const model = await create();
      if (closed) model.close();
      else return model;
    } catch {
      /* thiếu mô hình phụ: bỏ qua phần hành vi */
    }
    return null;
  };
  optional(() =>
    FaceLandmarker.createFromOptions(fileset, {
      baseOptions: { modelAssetPath: FACE_LANDMARKER_URL },
      runningMode: "VIDEO",
      numFaces: 1,
      outputFaceBlendshapes: true,
    })
  ).then((m) => (faceLandmarker = m));
  optional(() =>
    HandLandmarker.createFromOptions(fileset, {
      baseOptions: { modelAssetPath: HAND_LANDMARKER_URL },
      runningMode: "VIDEO",
      numHands: 2,
    })
  ).then((m) => (handLandmarker = m));

  /** Mỗi mô hình phụ lỗi ở một mẫu thì bỏ qua riêng mô hình đó. */
  const safely = (fn) => {
    try {
      return fn();
    } catch {
      return undefined;
    }
  };

  return {
    detect(video, { behavior = true } = {}) {
      const now = performance.now();
      const { detections } = detector.detectForVideo(video, now);
      const keypoints = detections[0]?.keypoints;
      const sample = { faces: detections.length, away: detections.length === 1 && estimateAway(keypoints) };
      if (behavior && detections.length === 1 && (faceLandmarker || handLandmarker)) {
        const face = faceLandmarker && safely(() => faceLandmarker.detectForVideo(video, now));
        const hands = handLandmarker && safely(() => handLandmarker.detectForVideo(video, now));
        sample.behavior = extractBehavior({
          blendshapes: face?.faceBlendshapes?.[0]?.categories,
          faceLandmarks: face?.faceLandmarks?.[0],
          hands: hands?.landmarks,
        });
      }
      return sample;
    },
    close() {
      closed = true;
      detector.close();
      faceLandmarker?.close();
      handLandmarker?.close();
    },
  };
}
