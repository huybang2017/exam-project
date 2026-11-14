import { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useAttemptSession } from "../features/attempts/useAttemptSession.js";
import ExamTimerBar from "../features/attempts/ExamTimerBar.jsx";
import QuestionPalette from "../features/attempts/QuestionPalette.jsx";
import QuestionCard from "../features/attempts/QuestionCard.jsx";
import CameraPreview from "../features/proctoring/CameraPreview.jsx";
import FaceStatus from "../features/proctoring/FaceStatus.jsx";
import FullscreenGate from "../features/proctoring/FullscreenGate.jsx";
import ProctorPrecheck from "../features/proctoring/ProctorPrecheck.jsx";
import ViolationBanner from "../features/proctoring/ViolationBanner.jsx";
import { useCamera } from "../features/proctoring/useCamera.js";
import { useFaceDetector } from "../features/proctoring/useFaceDetector.js";
import { useProctorSettings } from "../features/proctoring/useProctorSettings.js";
import { useProctoring } from "../features/proctoring/useProctoring.js";
import { Alert, Button, ConfirmDialog, Spinner } from "../shared/ui";
import styles from "./TakeExamPage.module.css";

// Đề không giám sát: dùng các giá trị "tắt hết" để useProctoring không phải rẽ nhánh.
const NO_SETTINGS = { require_camera: false, require_fullscreen: false, max_violations: 0 };
const NO_CAMERA = { videoRef: { current: null }, status: "idle", setVideoEl: () => {} };
const NO_DETECTOR = { status: "idle", detect: () => null };

/**
 * Cổng vào trang làm bài. Đề có bật giám sát phải qua màn hình kiểm tra (camera, toàn màn hình, đồng ý)
 * TRƯỚC KHI bài làm được tạo, vì bắt đầu bài là lúc đồng hồ bắt đầu chạy.
 * Camera và mô hình nhận diện nằm ở đây để sống xuyên suốt từ kiểm tra tới lúc làm bài.
 */
export default function TakeExamPage() {
  const { examId } = useParams();
  const navigate = useNavigate();
  const settings = useProctorSettings(examId);
  const [started, setStarted] = useState(false);

  const proctored = Boolean(settings.data?.enabled);
  const needCamera = proctored && settings.data.require_camera;
  const camera = useCamera();
  const detector = useFaceDetector(needCamera);

  if (settings.loading) return <Spinner label="Đang tải đề..." />;
  if (settings.error) return <Alert>{settings.error.message}</Alert>;

  if (proctored && !started) {
    return (
      <ProctorPrecheck
        settings={settings.data}
        camera={camera}
        detector={detector}
        onStart={() => setStarted(true)}
        onCancel={() => navigate("/")}
      />
    );
  }
  return (
    <ExamSession
      examId={examId}
      proctor={proctored ? { settings: settings.data, camera, detector } : null}
    />
  );
}

/**
 * Phiên làm bài: hiện một câu tại một thời điểm kèm bảng điều hướng câu hỏi.
 * Mọi logic (đồng hồ, autosave, nộp bài) nằm trong useAttemptSession; giám sát nằm trong useProctoring.
 */
function ExamSession({ examId, proctor }) {
  const [searchParams] = useSearchParams();
  const roomId = searchParams.get("room");
  const navigate = useNavigate();
  const [confirming, setConfirming] = useState(false);
  const [index, setIndex] = useState(0);

  const onFinished = useCallback(
    (attemptId) => {
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
      navigate(`/attempts/${attemptId}/result`, { replace: true });
    },
    [navigate]
  );
  const session = useAttemptSession(examId, { onFinished });

  const proctoring = useProctoring({
    active: Boolean(proctor) && session.ready && !session.submitting,
    attemptId: session.attemptId,
    settings: proctor?.settings ?? NO_SETTINGS,
    camera: proctor?.camera ?? NO_CAMERA,
    detector: proctor?.detector ?? NO_DETECTOR,
    onAutoSubmitted: () => onFinished(session.attemptId), // server đã tự nộp vì vượt ngưỡng vi phạm
  });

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
      {proctor && (
        <ViolationBanner
          count={proctoring.count}
          max={proctoring.max}
          warning={proctoring.warning}
          notice={proctoring.notice}
          onDismiss={proctoring.dismissWarning}
        />
      )}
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

      {proctor?.settings.require_camera && (
        <>
          <FaceStatus state={proctoring.face} />
          <CameraPreview floating setVideoEl={proctor.camera.setVideoEl} />
        </>
      )}
      <FullscreenGate open={proctoring.needsFullscreen} />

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
