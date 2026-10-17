import { useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import ViolationTimeline from "../features/proctoring/ViolationTimeline.jsx";
import { proctoringApi } from "../features/proctoring/proctoringApi.js";
import { resultsApi } from "../features/results/resultsApi.js";
import ScoreTable from "../features/results/ScoreTable.jsx";
import { summarizeResults } from "../features/results/summarizeResults.js";
import { useExamResults } from "../features/results/useExamResults.js";
import { useAsync } from "../shared/hooks/useAsync.js";
import { Alert, AsyncBoundary, Button, DownloadButton, Modal, PageHeader } from "../shared/ui";

export default function ResultsPage() {
  const { examId } = useParams();
  const { rows, loading, error, reload } = useExamResults(examId);
  const [downloadError, setDownloadError] = useState(null);
  const [viewing, setViewing] = useState(null); // { row, summary } đang xem vi phạm
  const summary = summarizeResults(rows);

  // Đề không bật giám sát vẫn trả danh sách (mỗi người 0 sự kiện); chỉ hiện cột khi thật sự có sự kiện nào.
  const proctoring = useAsync(() => proctoringApi.examSummary(examId), [examId]);
  const violations = useMemo(() => {
    const items = proctoring.data ?? [];
    if (!items.some((s) => s.total > 0)) return null;
    return Object.fromEntries(items.map((s) => [s.user_id, { attempt_id: s.attempt_id, total: s.total, counted: s.counted }]));
  }, [proctoring.data]);

  return (
    <>
      <PageHeader
        title={`Bảng điểm đề #${examId}`}
        subtitle={`${summary.total} bài làm · ${summary.submitted} đã nộp · điểm trung bình ${summary.average}`}
        actions={
          <>
            <DownloadButton
              fetcher={() => resultsApi.downloadCsv(examId)}
              filename={`exam_${examId}_results.csv`}
              onError={setDownloadError}
            >
              Tải CSV
            </DownloadButton>
            <Button as={Link} to="/" variant="secondary">
              Quay lại
            </Button>
          </>
        }
      />
      {downloadError && <Alert onClose={() => setDownloadError(null)}>{downloadError.message}</Alert>}
      <AsyncBoundary loading={loading} error={error} onRetry={reload}>
        <ScoreTable
          rows={rows}
          violations={violations}
          onShowViolations={(row, v) => setViewing({ row, attemptId: v.attempt_id })}
        />
      </AsyncBoundary>

      <Modal
        open={viewing !== null}
        title={viewing ? `Vi phạm của ${viewing.row.full_name} (${viewing.row.username})` : ""}
        onClose={() => setViewing(null)}
      >
        {viewing && <ViolationTimeline attemptId={viewing.attemptId} />}
      </Modal>
    </>
  );
}
