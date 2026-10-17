import { Badge, Button, DataTable } from "../../shared/ui";
import { formatDateTime } from "../../shared/lib/format.js";

/**
 * Bảng điểm. `violations` (tuỳ chọn) là map user_id -> { attempt_id, total, counted } từ API giám sát;
 * có thì thêm cột "Vi phạm" và nút xem chi tiết (onShowViolations).
 * Cấu hình cột nằm trong hàm để cột vi phạm chỉ xuất hiện khi đề có dữ liệu giám sát.
 */
export default function ScoreTable({ rows, violations, onShowViolations }) {
  const columns = [
    { key: "username", header: "Tài khoản" },
    { key: "full_name", header: "Họ tên" },
    { key: "score", header: "Điểm", align: "right" },
    {
      key: "submitted_at",
      header: "Nộp lúc",
      render: (r) => (r.submitted_at ? formatDateTime(r.submitted_at) : "Đang làm"),
    },
    { key: "auto_submitted", header: "Tự thu", render: (r) => (r.auto_submitted ? <Badge tone="warning">Có</Badge> : "") },
  ];

  if (violations) {
    columns.push({
      key: "violations",
      header: "Vi phạm",
      render: (r) => {
        const v = violations[r.user_id];
        if (!v || v.total === 0) return "0";
        return (
          <Button variant="link" size="sm" onClick={() => onShowViolations?.(r, v)}>
            <Badge tone={v.counted > 0 ? "danger" : "neutral"}>{v.counted}</Badge> ({v.total} sự kiện)
          </Button>
        );
      },
    });
  }

  return <DataTable columns={columns} rows={rows} getRowKey={(r) => r.user_id} emptyText="Chưa có bài làm nào" />;
}
