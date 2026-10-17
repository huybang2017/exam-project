import { Alert } from "../../shared/ui";

/** Thanh cảnh báo cho thí sinh: số lần vi phạm đã tính và lý do của cảnh báo gần nhất. */
export default function ViolationBanner({ count, max, warning, onDismiss }) {
  if (!max) return null;
  const remaining = Math.max(0, max - count);
  const tone = count === 0 ? "info" : remaining <= 1 ? "danger" : "warning";
  return (
    <Alert tone={tone} onClose={warning ? onDismiss : undefined}>
      <strong>
        Giám sát: {count}/{max} lần vi phạm.
      </strong>{" "}
      {warning ? `${warning} ` : ""}
      {count === 0
        ? "Không chuyển tab, không thoát toàn màn hình và luôn giữ khuôn mặt trong camera."
        : `Còn ${remaining} lần nữa bài sẽ tự động nộp.`}
    </Alert>
  );
}
