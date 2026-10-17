import { enterFullscreen } from "../../shared/lib/proctor/fullscreen.js";
import { Button } from "../../shared/ui";
import styles from "./FullscreenGate.module.css";

/** Lớp phủ che bài thi khi thí sinh đang không ở toàn màn hình, buộc phải vào lại (một thao tác bấm nút). */
export default function FullscreenGate({ open }) {
  if (!open) return null;
  return (
    <div className={styles.overlay} role="alertdialog" aria-modal="true" aria-label="Cần toàn màn hình">
      <div className={styles.box}>
        <h2>Cần làm bài ở chế độ toàn màn hình</h2>
        <p className="muted">Bài thi tạm ẩn. Hãy vào lại toàn màn hình để tiếp tục; thời gian vẫn đang chạy.</p>
        <Button onClick={() => enterFullscreen()}>Vào toàn màn hình</Button>
      </div>
    </div>
  );
}
