/**
 * Chụp một khung hình từ <video> thành JPEG nhỏ (mặc định 320 px ngang, chất lượng 0,6, thường dưới ~30 KB).
 * Chỉ dùng làm ảnh bằng chứng khi có vi phạm; hệ thống KHÔNG quay hay gửi video liên tục.
 * Trả về Blob, hoặc null nếu camera chưa có hình.
 */
export function captureFrame(video, { width = 320, quality = 0.6 } = {}) {
  if (!video || !video.videoWidth || !video.videoHeight) return Promise.resolve(null);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = Math.round((video.videoHeight / video.videoWidth) * width);
  canvas.getContext("2d").drawImage(video, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob), "image/jpeg", quality));
}
