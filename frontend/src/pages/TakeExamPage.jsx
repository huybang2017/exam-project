import { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useAttemptSession } from "../features/attempts/useAttemptSession.js";
import ExamTimerBar from "../features/attempts/ExamTimerBar.jsx";
import QuestionPalette from "../features/attempts/QuestionPalette.jsx";
import QuestionCard from "../features/attempts/QuestionCard.jsx";
import { Alert, Button, ConfirmDialog, Spinner } from "../shared/ui";
import styles from "./TakeExamPage.module.css";

/**
 * Trang làm bài: hiện một câu tại một thời điểm kèm bảng điều hướng câu hỏi.
 * Mọi logic (đồng hồ, autosave, nộp bài) nằm trong useAttemptSession.
 */
export default function TakeExamPage() {
  const { examId } = useParams();
  const [searchParams] = useSearchParams();
  const roomId = searchParams.get("room");
  const navigate = useNavigate();
  const [confirming, setConfirming] = useState(false);
  const [index, setIndex] = useState(0);

  const onFinished = useCallback(
    (attemptId) => navigate(`/attempts/${attemptId}/result`, { replace: true }),
    [navigate]
  );
  const session = useAttemptSession(examId, { onFinished });

  // Cảnh báo khi thí sinh định đóng tab hoặc rời trang giữa chừng.
  useEffect(() => {
    if (!session.ready || session.submitting) return undefined;
    const warn = (e) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [session.ready, session.submitting]);

  if (session.error && !session.ready) return <Alert>{session.error.message}</Alert>;
  if (!session.ready) return <Spinner label="Đang tải đề..." />;

  const { questions, answers } = session;
  const total = questions.length;
  const current = Math.min(index, total - 1);
  const question = questions[current];

  return (
    <>
      <ExamTimerBar
        answered={Object.keys(answers).length}
        total={total}
        remaining={session.remaining}
        saveState={session.saveState}
      />
      {session.error && <Alert>{session.error.message}</Alert>}
      {roomId && <p className="muted">Bạn đang thi trong phòng thi.</p>}

      <div className={styles.layout}>
        <div className={styles.main}>
          {question && (
            <QuestionCard
              index={current}
              question={question}
              value={answers[question.id]}
              onChange={session.choose}
            />
          )}

          <div className={styles.nav}>
            <Button variant="secondary" disabled={current === 0} onClick={() => setIndex((i) => i - 1)}>
              ← Câu trước
            </Button>
            <span className="muted">
              Câu {current + 1}/{total}
            </span>
            <Button
              variant="secondary"
              disabled={current >= total - 1}
              onClick={() => setIndex((i) => i + 1)}
            >
              Câu sau →
            </Button>
          </div>

          <div className={styles.submitRow}>
            <Button onClick={() => setConfirming(true)} loading={session.submitting}>
              Nộp bài
            </Button>
          </div>
        </div>

        <aside className={styles.aside}>
          <QuestionPalette
            total={total}
            current={current}
            answered={answers}
            questions={questions}
            onJump={setIndex}
          />
        </aside>
      </div>

      <ConfirmDialog
        open={confirming}
        title="Nộp bài?"
        message={`Bạn đã làm ${Object.keys(answers).length}/${total} câu. Bài không thể sửa sau khi nộp.`}
        confirmLabel="Nộp bài"
        loading={session.submitting}
        onConfirm={session.submit}
        onCancel={() => setConfirming(false)}
      />
    </>
  );
}