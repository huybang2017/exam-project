// Đặc trưng hành vi lấy từ kết quả mô hình MediaPipe (FaceLandmarker + HandLandmarker). Thuần JS, không biết gì về camera
// nên kiểm tra được bằng dữ liệu giả. Mọi toạ độ là chuẩn hoá 0..1 theo khung hình.

const score = (categories, name) => categories?.find((c) => c.categoryName === name)?.score ?? 0;

/**
 * Hướng nhìn từ các blendshape của mắt (0..1):
 * - gaze: mức nhìn sang BÊN (trái hoặc phải), lấy bên nào mạnh hơn
 * - down: mức nhìn xuống
 */
export function gazeFromBlendshapes(categories) {
  const outL = score(categories, "eyeLookOutLeft");
  const inL = score(categories, "eyeLookInLeft");
  const outR = score(categories, "eyeLookOutRight");
  const inR = score(categories, "eyeLookInRight");
  const downL = score(categories, "eyeLookDownLeft");
  const downR = score(categories, "eyeLookDownRight");
  return {
    gaze: Math.max((outL + inR) / 2, (inL + outR) / 2),
    down: (downL + downR) / 2,
  };
}

/** Khung bao khuôn mặt từ các điểm mốc, nới thêm `margin` (tỉ lệ theo kích thước mặt) để tính cả vùng sát mặt. */
export function faceBox(landmarks, margin = 0.25) {
  if (!landmarks?.length) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of landmarks) {
    minX = Math.min(minX, p.x);
    maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y);
    maxY = Math.max(maxY, p.y);
  }
  const w = maxX - minX;
  const h = maxY - minY;
  return { x0: minX - w * margin, x1: maxX + w * margin, y0: minY - h * margin, y1: maxY + h * margin };
}

/** Có bàn tay nào có từ `minInside` điểm mốc trở lên nằm trong khung mặt (đã nới) không: tay che miệng, chống cằm, cầm điện thoại sát mặt... */
export function handsNearFace(hands, faceLandmarks, { margin = 0.25, minInside = 3 } = {}) {
  const box = faceBox(faceLandmarks, margin);
  if (!box || !hands?.length) return false;
  return hands.some((hand) => hand.filter((p) => p.x >= box.x0 && p.x <= box.x1 && p.y >= box.y0 && p.y <= box.y1).length >= minInside);
}

/**
 * Gộp kết quả các mô hình thành một mẫu hành vi: { gaze, down, hands, handNearFace }.
 * Mô hình nào chưa sẵn sàng thì truyền undefined: phần tương ứng bằng 0 / false.
 */
export function extractBehavior({ blendshapes, faceLandmarks, hands } = {}) {
  const { gaze, down } = blendshapes ? gazeFromBlendshapes(blendshapes) : { gaze: 0, down: 0 };
  return {
    gaze,
    down,
    hands: hands?.length ?? 0,
    handNearFace: handsNearFace(hands, faceLandmarks),
  };
}
