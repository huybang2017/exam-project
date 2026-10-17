import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import AnswerReview from "../features/attempts/AnswerReview.jsx";
import ResultSummary from "../features/attempts/ResultSummary.jsx";
import { useAttemptResult } from "../features/attempts/useAttemptResult.js";
import { AsyncBoundary, Button } from "../shared/ui";

/** Trang kết quả: điểm số và xem lại từng câu sau khi nộp bài. */
export default function ResultPage() {
  const { attemptId } = useParams();
  const [tab, setTab] = useState("summary");
  const result = useAttemptResult(attemptId);

  return (
    <AsyncBoundary loading={result.loading} error={result.error} onRetry={result.reload}>
      {result.data && (
        <>
          <AnswerReview
            attemptId={attemptId}
            summary={<ResultSummary result={result.data} />}
            tab={tab}
            onTabChange={setTab}
          />
          <Button as={Link} to="/" variant="secondary">
            Về danh sách đề
          </Button>
        </>
      )}
    </AsyncBoundary>
  );
}