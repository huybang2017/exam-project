import { cx } from "../../shared/lib/cx.js";
import styles from "./CameraPreview.module.css";

/** Khung camera nhỏ (phản chiếu như gương). `floating` ghim ở góc dưới phải khi đang làm bài. */
export default function CameraPreview({ setVideoEl, floating = false, className }) {
  return (
    <video
      ref={setVideoEl}
      className={cx(styles.video, floating && styles.floating, className)}
      muted
      playsInline
      autoPlay
      aria-label="Camera của bạn"
    />
  );
}
