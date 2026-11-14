import { Alert } from "../../shared/ui";
import styles from "./ViolationBanner.module.css";

/**
 * Thanh cảnh báo cho thí sinh: số lần vi phạm đã tính và lý do của cảnh báo gần nhất.
 * Ghim (sticky) ở đầu màn hình để thí sinh luôn thấy dù đang cuộn xuống làm bài.
 * `notice` là hành vi AI vừa ghi nhận: hiện riêng, giọng nhẹ nhàng, và nói rõ KHÔNG phải vi phạm.
 */
export default function ViolationBanner({ count, max, warning, notice, onDismiss }) {
  if (!max) return null;
  const remaining = Math.max(0, max - count);
  const tone = count === 0 ? "info" : remaining <= 1 ? "danger" : "warning";
  return (
    <div className={styles.sticky} role="alert" aria-live="assertive">
      <Alert tone={tone} onClose={warning ? onDismiss : undefined}>
        <strong>
          Giám sát: {count}/{max} lần vi phạm.
        </strong>{" "}
        {warning ? `${warning} ` : ""}
        {count === 0
          ? "Không chuyển tab, không thoát toàn màn hình và luôn giữ khuôn mặt trong camera."
          : `Còn ${remaining} lần nữa bài sẽ tự động nộp.`}
      </Alert>
      {notice && (
        <Alert tone="info">
          <strong>Hệ thống ghi nhận hành vi:</strong> {notice} Đây không phải vi phạm và không bị trừ lượt, nhưng giáo
          viên có thể xem lại.
        </Alert>
      )}
    </div>
  );
}
