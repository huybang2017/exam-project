import { useCallback } from "react";
import { useNavigate } from "react-router-dom";
import {
  AsyncBoundary,
  Badge,
  Button,
  Card,
  DataTable,
  PageHeader,
} from "../shared/ui";
import { formatDateTime } from "../shared/lib/format.js";
import { useMyAttempts } from "../features/attempts/useMyAttempts.js";
import { useExams } from "../features/exams/useExams.js";

/** Trang lịch sử làm bài của sinh viên: xem điểm và mở lại bài đã nộp. */
export default function HistoryPage() {
  const attempts = useMyAttempts();
  const exams = useExams();
  const navigate = useNavigate();

  const examTitle = useCallback(
    (examId) => exams.exams.find((e) => e.id === examId)?.title ?? `Đề #${examId}`,
    [exams.exams]
  );

  const columns = [
    {
      key: "exam",
      header: "Đề thi",
      sortable: true,
      sortValue: (a) => examTitle(a.exam_id),
      render: (a) => examTitle(a.exam_id),
    },
    { key: "started_at", header: "Bắt đầu", sortable: true, render: (a) => formatDateTime(a.started_at) },
    {
      key: "status",
      header: "Trạng thái",
      render: (a) =>
        a.submitted ? (
          <Badge tone={a.auto_submitted ? "warning" : "success"}>
            {a.auto_submitted ? "Tự động nộp" : "Đã nộp"}
          </Badge>
        ) : (
          <Badge tone="info">Đang làm</Badge>
        ),
    },
    {
      key: "score",
      header: "Điểm",
      align: "right",
      sortable: true,
      render: (a) => (a.score == null ? "–" : `${a.score.toFixed(2)}/10`),
    },
    {
      key: "actions",
      header: "",
      align: "right",
      render: (a) => (
        <Button
          size="sm"
          variant="secondary"
          onClick={() =>
            a.submitted ? navigate(`/attempts/${a.id}/result`) : navigate(`/exams/${a.exam_id}/take`)
          }
        >
          {a.submitted ? "Xem kết quả" : "Tiếp tục làm"}
        </Button>
      ),
    },
  ];

  return (
    <>
      <PageHeader title="Lịch sử làm bài" subtitle="Tất cả các bài bạn đã làm và điểm đã đạt" />
      <AsyncBoundary
        loading={attempts.loading || exams.loading}
        error={attempts.error || exams.error}
        onRetry={() => {
          attempts.reload();
          exams.reload();
        }}
        isEmpty={attempts.attempts.length === 0}
        emptyTitle="Bạn chưa làm bài nào"
        emptyDescription="Chọn một đề thi ở trang Đề thi để bắt đầu."
      >
        <Card>
          <DataTable columns={columns} rows={attempts.attempts} getRowKey={(a) => a.id} />
        </Card>
      </AsyncBoundary>
    </>
  );
}