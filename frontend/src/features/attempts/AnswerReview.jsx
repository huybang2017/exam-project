import { Badge, Card, Tabs } from "../../shared/ui";
import { cx } from "../../shared/lib/cx.js";
import { AsyncBoundary } from "../../shared/ui";
import { attemptsApi } from "./attemptsApi.js";
import { useAsync } from "../../shared/hooks/useAsync.js";
import styles from "./AnswerReview.module.css";

/** Một câu sau khi nộp: đánh dấu đáp án đúng và đáp án thí sinh đã chọn. */
function ReviewQuestion({ index, question }) {
  return (
    <Card
      title={`Câu ${index + 1}`}
      actions={<Badge tone={question.correct ? "success" : "danger"}>{question.correct ? "Đúng" : "Sai"}</Badge>}
    >
      <p>{question.content}</p>
      <ul className={styles.choices}>
        {question.choices.map((choice) => (
          <li
            key={choice.id}
            className={cx(
              styles.choice,
              choice.is_correct && styles.correct,
              choice.chosen && !choice.is_correct && styles.wrong,
              choice.chosen && styles.chosen
            )}
          >
            <span>{choice.text}</span>
            <span className={styles.tags}>
              {choice.is_correct && <Badge tone="success">Đáp án đúng</Badge>}
              {choice.chosen && <Badge tone="info">Bạn chọn</Badge>}
            </span>
          </li>
        ))}
      </ul>
      {!question.choices.some((c) => c.chosen) && <p className="muted">Bạn chưa trả lời câu này.</p>}
    </Card>
  );
}

/** Tab chi tiết. Chỉ được gắn vào DOM khi người dùng bấm "Chi tiết" nên mới tải lúc đó. */
function DetailTab({ attemptId }) {
  const review = useAsync(() => attemptsApi.review(attemptId), []);
  return (
    <AsyncBoundary loading={review.loading} error={review.error} onRetry={review.reload}>
      <div className={styles.list}>
        {review.data.questions.map((q, i) => (
          <ReviewQuestion key={q.question_id} index={i} question={q} />
        ))}
      </div>
    </AsyncBoundary>
  );
}

/** Tab tổng kết + chi tiết từng câu của một bài đã nộp. */
export default function AnswerReview({ attemptId, summary, tab, onTabChange }) {
  return (
    <div className={styles.wrap}>
      <Tabs
        tabs={[
          { value: "summary", label: "Tổng kết" },
          { value: "detail", label: "Xem lại đáp án" },
        ]}
        value={tab}
        onChange={onTabChange}
        className={styles.tabs}
      />
      {tab === "summary" ? summary : <DetailTab attemptId={attemptId} />}
    </div>
  );
}