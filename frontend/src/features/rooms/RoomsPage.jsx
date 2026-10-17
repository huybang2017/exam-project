import { useCallback, useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "../auth/AuthContext.jsx";
import {
  Alert,
  AsyncBoundary,
  Badge,
  Button,
  Card,
  PageHeader,
  TextInput,
  useToast,
} from "../../shared/ui";
import { useAction } from "../../shared/hooks/useAction.js";
import { useAsync } from "../../shared/hooks/useAsync.js";
import { examsApi } from "../exams/examsApi.js";
import { roomsApi } from "./roomsApi.js";
import RoomForm from "./RoomForm.jsx";
import styles from "./RoomsPage.module.css";

/** Thời trạng phòng: ưu tiên cờ do giáo viên đặt, sau đó tới giờ mở/đóng. */
export function roomState(room) {
  if (!room.is_open) return { key: "closed", label: "Đã đóng", tone: "neutral" };
  const now = Date.now();
  if (now < new Date(room.start_time).getTime()) return { key: "upcoming", label: "Chưa tới giờ", tone: "warning" };
  if (now > new Date(room.end_time).getTime()) return { key: "ended", label: "Đã kết thúc", tone: "danger" };
  return { key: "open", label: "Đang mở", tone: "success" };
}

/** Danh sách phòng thi: giáo viên quản lý phòng của mình, sinh viên vào phòng bằng mã. */
export default function RoomsPage() {
  const { user } = useAuth();
  const isStudent = user.role === "student";
  const navigate = useNavigate();
  const toast = useToast();
  // Đến từ nút "Tạo phòng" trên một đề cụ thể: /rooms?examId=12
  const [searchParams] = useSearchParams();

  const rooms = useAsync(() => roomsApi.list(), []);
  const exams = useAsync(() => (isStudent ? Promise.resolve(null) : examsApi.list()), [isStudent]);

  const [examId, setExamId] = useState(searchParams.get("examId") ?? "");
  const [formOpen, setFormOpen] = useState(false);
  const [joinCode, setJoinCode] = useState("");
  const [error, setError] = useState(null);
  const join = useAction((code) => roomsApi.join(code));

  const publishedExams = (exams.data ?? []).filter((e) => e.is_published);
  const selectedExam = publishedExams.find((e) => e.id === Number(examId));

  // Mở sẵn form khi tới từ trang đề thi và đã có đề hợp lệ.
  useEffect(() => {
    if (!isStudent && selectedExam) setFormOpen(true);
  }, [isStudent, selectedExam]);

  const submitRoom = useCallback(
    async (payload, members) => {
      try {
        const room = await roomsApi.create(examId, payload);
        if (members?.length) await roomsApi.setMembers(room.id, members);
        toast.success(`Đã tạo phòng “${room.name}” — mã vào phòng: ${room.code}`);
        rooms.reload();
        return true;
      } catch (err) {
        setError(err);
        return false;
      }
    },
    [examId, rooms, toast]
  );

  const doJoin = useCallback(
    async (e) => {
      e.preventDefault();
      const code = joinCode.trim();
      if (!code) return;
      const room = await join.run(code);
      if (!room) return;
      setJoinCode("");
      rooms.reload();
      toast.success(`Đã vào phòng “${room.name}”`);
      navigate(`/rooms/${room.id}`);
    },
    [join, joinCode, navigate, rooms, toast]
  );

  return (
    <>
      <PageHeader
        title={isStudent ? "Phòng thi của tôi" : "Phòng thi"}
        subtitle={
          isStudent
            ? "Vào phòng bằng mã giáo viên cung cấp, hoặc mở một phòng đã tham gia"
            : "Mỗi phòng là một kỳ thi: sinh viên vào bằng mã, thứ tự câu hỏi đảo riêng"
        }
      />

      {error && <Alert onClose={() => setError(null)}>{error.message}</Alert>}

      {isStudent ? (
        <Card title="Vào phòng thi bằng mã">
          <form onSubmit={doJoin} className={styles.joinForm}>
            <TextInput
              label="Mã phòng"
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
              placeholder="ABC123"
              className={styles.codeInput}
              autoComplete="off"
            />
            <Button type="submit" loading={join.loading} className={styles.joinButton}>
              Vào phòng
            </Button>
          </form>
          {join.error && <Alert tone="danger">{join.error.message}</Alert>}
        </Card>
      ) : (
        <div className={styles.createRow}>
          <label className={styles.createLabel}>
            <span>Đề thi đã công bố</span>
            <select
              className={styles.select}
              value={examId}
              onChange={(e) => setExamId(e.target.value)}
              disabled={exams.loading}
            >
              <option value="">{exams.loading ? "Đang tải..." : "-- Chọn đề thi --"}</option>
              {publishedExams.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.title}
                </option>
              ))}
            </select>
          </label>
          <Button disabled={!selectedExam} onClick={() => setFormOpen(true)}>
            + Tạo phòng thi
          </Button>
        </div>
      )}

      <div className={styles.list}>
        <AsyncBoundary
          loading={rooms.loading}
          error={rooms.error}
          onRetry={rooms.reload}
          isEmpty={(rooms.data ?? []).length === 0}
          emptyTitle={isStudent ? "Bạn chưa tham gia phòng thi nào" : "Bạn chưa tạo phòng thi nào"}
          emptyDescription={
            isStudent
              ? "Nhập mã phòng ở trên để vào phòng thi của giáo viên."
              : "Chọn một đề đã công bố rồi bấm “Tạo phòng thi”."
          }
        >
          <ul className={styles.roomList}>
            {(rooms.data ?? []).map((room) => {
              const state = roomState(room);
              const exam = (exams.data ?? []).find((e) => e.id === room.exam_id);
              return (
                <li key={room.id}>
                  <Card
                    title={room.name}
                    actions={<Badge tone={state.tone}>{state.label}</Badge>}
                    footer={
                      <Button size="sm" onClick={() => navigate(`/rooms/${room.id}`)}>
                        Chi tiết phòng
                      </Button>
                    }
                  >
                    <p className="muted">
                      Đề: {exam?.title ?? `#${room.exam_id}`} · {room.member_count} thí sinh
                      {room.shuffle ? " · Đảo câu hỏi" : ""}
                    </p>
                    {!isStudent && (
                      <p className={styles.code}>
                        Mã vào phòng: <strong>{room.code}</strong>
                      </p>
                    )}
                  </Card>
                </li>
              );
            })}
          </ul>
        </AsyncBoundary>
      </div>

      <RoomForm
        open={formOpen}
        exam={selectedExam}
        onSubmit={submitRoom}
        onClose={() => setFormOpen(false)}
      />
    </>
  );
}