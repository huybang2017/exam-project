import { cx } from "../../shared/lib/cx.js";
import styles from "./FaceStatus.module.css";

const STATE = {
  starting: { tone: "neutral", text: "Đang khởi động nhận diện..." },
  ok: { tone: "ok", text: "AI đang theo dõi: bình thường" },
  none: { tone: "bad", text: "Không thấy khuôn mặt!" },
  multiple: { tone: "bad", text: "Có hơn một khuôn mặt!" },
  away: { tone: "warn", text: "Bạn đang quay mặt đi (chỉ ghi nhận)" },
  hand_near: { tone: "warn", text: "Tay đang gần mặt (chỉ ghi nhận)" },
  hand: { tone: "warn", text: "Có bàn tay trong khung hình (chỉ ghi nhận)" },
  down: { tone: "warn", text: "Đang cúi nhìn xuống (chỉ ghi nhận)" },
  gaze: { tone: "warn", text: "Mắt nhìn sang bên (chỉ ghi nhận)" },
  unavailable: { tone: "warn", text: "AI nhận diện không chạy (không tải được mô hình)" },
};

/**
 * Chỉ báo trạng thái nhận diện khuôn mặt theo thời gian thực, ghim ngay trên khung camera. Hiện NGAY khi có bất thường,
 * không chờ vi phạm được tính, để thí sinh biết hệ thống đang theo dõi và kịp chỉnh lại tư thế.
 */
export default function FaceStatus({ state }) {
  const { tone, text } = STATE[state] ?? STATE.starting;
  return (
    <div className={cx(styles.status, styles[tone])} role="status" aria-live="polite">
      <span className={styles.dot} aria-hidden="true" />
      {text}
    </div>
  );
}
