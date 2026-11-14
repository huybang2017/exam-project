import { useEffect, useState } from "react";
import { enterFullscreen, isFullscreen } from "../../shared/lib/proctor/fullscreen.js";
import { Alert, Badge, Button, Card, Checkbox } from "../../shared/ui";
import CameraPreview from "./CameraPreview.jsx";
import styles from "./ProctorPrecheck.module.css";

const CAMERA_ERROR = {
  denied: "Bạn đã chặn quyền camera. Hãy cho phép camera trong cài đặt trình duyệt rồi thử lại.",
  error: "Không mở được camera. Kiểm tra camera có đang bị ứng dụng khác dùng không, và trang phải chạy trên HTTPS hoặc localhost.",
  lost: "Camera đã bị ngắt kết nối.",
};

/**
 * Màn hình kiểm tra trước khi vào thi (đề có bật giám sát): giải thích dữ liệu được thu thập, xin đồng ý,
 * bật camera, kiểm tra thấy đúng một khuôn mặt, vào toàn màn hình. Bài làm CHƯA bắt đầu (đồng hồ chưa chạy)
 * cho tới khi bấm "Bắt đầu thi".
 */
export default function ProctorPrecheck({ settings, camera, detector, onStart, onCancel }) {
  const [consent, setConsent] = useState(false);
  const [faces, setFaces] = useState(null); // số khuôn mặt ở mẫu gần nhất
  const [goodSamples, setGoodSamples] = useState(0);
  const [fullscreen, setFullscreen] = useState(isFullscreen());
  const needCamera = settings.require_camera;
  const cameraReady = camera.status === "ready";
  // Không tải được mô hình thì không kiểm tra khuôn mặt được; không chặn thí sinh vì lỗi hạ tầng.
  const canCheckFace = detector.status === "ready";

  useEffect(() => {
    const sync = () => setFullscreen(isFullscreen());
    document.addEventListener("fullscreenchange", sync);
    return () => document.removeEventListener("fullscreenchange", sync);
  }, []);

  useEffect(() => {
    if (!needCamera || !cameraReady || !canCheckFace) return undefined;
    const timer = setInterval(() => {
      const sample = detector.detect(camera.videoRef.current, { behavior: false }); // chỉ cần đếm mặt, khỏi chạy mô hình nặng
      if (!sample) return;
      setFaces(sample.faces);
      setGoodSamples((n) => (sample.faces === 1 ? n + 1 : 0));
    }, 700);
    return () => clearInterval(timer);
  }, [needCamera, cameraReady, canCheckFace, detector, camera.videoRef]);

  const faceOk = !needCamera || (cameraReady && (!canCheckFace || goodSamples >= 2));
  const fullscreenOk = !settings.require_fullscreen || fullscreen;
  const ready = consent && faceOk && fullscreenOk;

  const start = async () => {
    if (settings.require_fullscreen && !isFullscreen()) await enterFullscreen(); // phải nằm trong thao tác bấm nút
    onStart();
  };

  return (
    <Card title="Đề thi có giám sát" subtitle="Hoàn tất các bước dưới đây để bắt đầu làm bài">
      <div className={styles.section}>
        <h3>Quy định</h3>
        <ul>
          <li>
            Vi phạm quá <strong>{settings.max_violations}</strong> lần, bài sẽ <strong>tự động nộp</strong>.
          </li>
          <li>Không chuyển tab, không mở ứng dụng khác khi đang làm bài.</li>
          {settings.require_fullscreen && <li>Làm bài ở chế độ toàn màn hình.</li>}
          {needCamera && <li>Luôn giữ một khuôn mặt trong khung camera, không để người khác vào hình.</li>}
          <li>Sao chép, dán, chuột phải và in trang bị chặn; mỗi lần thử đều được ghi nhận.</li>
        </ul>
      </div>

      <div className={styles.section}>
        <h3>Dữ liệu được thu thập</h3>
        <p className="muted">
          Nhận diện khuôn mặt chạy ngay trên máy của bạn. Hệ thống không quay video, không ghi âm và không lưu đặc
          điểm khuôn mặt. Chỉ khi xảy ra vi phạm mới có một ảnh chụp nhỏ được gửi lên để giáo viên xem lại, và ảnh tự
          xoá sau thời hạn lưu trữ. Giáo viên của đề này mới xem được.
        </p>
        <Checkbox
          label="Tôi đã đọc và đồng ý với quy định và việc thu thập dữ liệu trên"
          checked={consent}
          onChange={(e) => setConsent(e.target.checked)}
        />
      </div>

      {needCamera && (
        <div className={styles.section}>
          <h3>
            Camera <Badge tone={faceOk ? "success" : "warning"}>{faceOk ? "Sẵn sàng" : "Chưa sẵn sàng"}</Badge>
          </h3>
          {CAMERA_ERROR[camera.status] && <Alert>{CAMERA_ERROR[camera.status]}</Alert>}
          {cameraReady ? (
            <>
              <CameraPreview setVideoEl={camera.setVideoEl} />
              <p className="muted">
                {detector.status === "loading" && "Đang tải mô hình nhận diện khuôn mặt..."}
                {detector.status === "failed" &&
                  "Không tải được mô hình nhận diện nên chưa kiểm tra được khuôn mặt; bạn vẫn có thể thi, camera vẫn được dùng để chụp ảnh khi có vi phạm."}
                {canCheckFace && faces === null && "Đang kiểm tra khuôn mặt..."}
                {canCheckFace && faces === 0 && "Không thấy khuôn mặt. Hãy ngồi chính diện, đủ sáng."}
                {canCheckFace && faces > 1 && "Có hơn một khuôn mặt trong hình."}
                {canCheckFace && faces === 1 && "Đã thấy một khuôn mặt."}
              </p>
            </>
          ) : (
            <Button onClick={camera.start} loading={camera.status === "requesting"}>
              Bật camera
            </Button>
          )}
        </div>
      )}

      {settings.require_fullscreen && (
        <div className={styles.section}>
          <h3>
            Toàn màn hình <Badge tone={fullscreenOk ? "success" : "warning"}>{fullscreenOk ? "Đã bật" : "Chưa bật"}</Badge>
          </h3>
          {!fullscreenOk && (
            <Button variant="secondary" onClick={() => enterFullscreen()}>
              Vào toàn màn hình
            </Button>
          )}
        </div>
      )}

      <div className={styles.actions}>
        <Button variant="secondary" onClick={onCancel}>
          Quay lại
        </Button>
        <Button disabled={!ready} onClick={start}>
          Bắt đầu thi
        </Button>
      </div>
    </Card>
  );
}
