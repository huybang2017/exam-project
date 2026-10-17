import { useCallback, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useAuth } from "../auth/AuthContext.jsx";
import {
  Alert,
  AsyncBoundary,
  Badge,
  Button,
  Card,
  ConfirmDialog,
  DataTable,
  DownloadButton,
  PageHeader,
  useToast,
} from "../../shared/ui";
import { formatDateTime } from "../../shared/lib/format.js";
import { useAction } from "../../shared/hooks/useAction.js";
import { useAsync } from "../../shared/hooks/useAsync.js";
import { roomsApi } from "./roomsApi.js";
import RoomMembersModal from "./RoomMembersModal.jsx";
import { roomState } from "./RoomsPage.jsx";
import styles from "./RoomDetail.module.css";

const COLUMNS = [
  { key: "username", header: "Tên đăng nhập", sortable: true },
  { key: "full_name", header: "Họ tên", sortable: true },
  {
    key: "score",
    header: "Điểm",
    align: "right",
    sortable: true,
    render: (s) => (s.score == null ? "–" : s.score.toFixed(2)),
  },
  {
    key: "status",
    header: "Trạng thái",
    render: (s) =>
      !s.has_attempt ? (
        <Badge tone="neutral">Chưa làm</Badge>
      ) : s.submitted ? (
        <Badge tone="success">Đã nộp{s.auto_submitted ? " (tự động)" : ""}</Badge>
      ) : (
        <Badge tone="warning">Đang làm</Badge>
      ),
  },
];

/** Chi tiết một phòng thi. Giáo viên quản lý; sinh viên vào phòng và bắt đầu thi. */
export default function RoomDetailPage() {
  const { roomId } = useParams();
  const { user } = useAuth();
  const isStudent = user.role === "student";
  const navigate = useNavigate();
  const toast = useToast();

  const room = useAsync(() => roomsApi.get(roomId), [roomId]);
  const results = useAsync(() => (isStudent ? Promise.resolve(null) : roomsApi.results(roomId)), [
    roomId,
    isStudent,
  ]);

  const [confirming, setConfirming] = useState(null); // "open" | "close" | "delete"
  const [assigning, setAssigning] = useState(false);
  const [downloadError, setDownloadError] = useState(null);

  const saveMembers = useCallback(
    async (userIds) => {
      try {
        await roomsApi.setMembers(roomId, userIds);
        toast.success(`Đã cập nhật ${userIds.length} thí sinh trong phòng`);
        room.reload();
        return true;
      } catch (err) {
        toast.error(err.message);
        return false;
      }
    },
    [room, roomId, toast]
  );

  const toggleOpen = useAction(async () => {
    const action = confirming;
    await (action === "close" ? roomsApi.close(roomId) : roomsApi.open(roomId));
    toast.success(action === "close" ? "Đã đóng phòng" : "Đã mở phòng");
    setConfirming(null);
    room.reload();
  });

  const remove = useAction(async () => {
    await roomsApi.remove(roomId);
    toast.success("Đã xoá phòng thi");
    navigate("/rooms");
  });

  const startExam = useCallback(async () => {
    try {
      const attempt = await roomsApi.startAttempt(roomId);
      if (attempt.submitted) {
        navigate(`/attempts/${attempt.id}/result`, { replace: true });
        return;
      }
      navigate(`/exams/${attempt.exam_id}/take?room=${roomId}`);
    } catch (err) {
      toast.error(err.message);
    }
  }, [navigate, roomId, toast]);

  const data = room.data;
  const state = data ? roomState(data) : null;
  const startedCount = (results.data ?? []).filter((r) => r.submitted_at != null).length;

  return (
    <AsyncBoundary loading={room.loading} error={room.error} onRetry={room.reload}>
      {data && (
        <>
          <PageHeader
            title={data.name}
            subtitle={
              <>
                Mã phòng: <strong className={styles.code}>{data.code}</strong> · {data.member_count} thí sinh ·{" "}
                {formatDateTime(data.start_time)} → {formatDateTime(data.end_time)}
              </>
            }
            actions={
              isStudent ? (
                <Button onClick={startExam} disabled={state.key !== "open"}>
                  Bắt đầu thi
                </Button>
              ) : (
                <>
                  <Button variant="secondary" onClick={() => setAssigning(true)}>
                    Gán sinh viên
                  </Button>
                  <Button onClick={() => setConfirming(data.is_open ? "close" : "open")}>
                    {data.is_open ? "Đóng phòng" : "Mở phòng"}
                  </Button>
                  <Button variant="danger" onClick={() => setConfirming("delete")}>
                    Xoá phòng
                  </Button>
                </>
              )
            }
          />

          <div className={styles.badges}>
            <Badge tone={state.tone}>{state.label}</Badge>
            {data.shuffle && <Badge tone="info">Đảo câu hỏi theo từng thí sinh</Badge>}
            {!isStudent && (
              <Badge tone="neutral">
                {startedCount}/{data.member_count} đã nộp bài
              </Badge>
            )}
          </div>

          {isStudent && state.key !== "open" && (
            <Alert tone="warning">
              {state.key === "closed"
                ? "Phòng thi đang đóng. Hãy liên hệ giáo viên để được mở lại."
                : "Phòng thi chưa tới giờ. Bạn có thể tải trang lại sau."}
            </Alert>
          )}

          {!isStudent && (
            <Card
              title="Thí sinh trong phòng"
              subtitle={data.members.length === 0 ? "Chưa gán sinh viên nào" : undefined}
              actions={
                <DownloadButton
                  fetcher={() => roomsApi.downloadCsv(roomId)}
                  filename={`room_${roomId}_results.csv`}
                  onError={setDownloadError}
                >
                  Tải CSV
                </DownloadButton>
              }
            >
              {downloadError && <Alert tone="danger">{downloadError.message}</Alert>}
              <AsyncBoundary
                loading={results.loading}
                error={results.error}
                onRetry={results.reload}
                isEmpty={data.members.length === 0}
                emptyTitle="Chưa có thí sinh nào trong phòng"
                emptyDescription="Sinh viên có thể tự vào bằng mã phòng, hoặc bạn gán thủ công khi sửa phòng."
              >
                <DataTable
                  columns={COLUMNS}
                  rows={data.members}
                  getRowKey={(m) => m.user_id}
                  emptyText="Chưa có thí sinh nào trong phòng"
                />
              </AsyncBoundary>
            </Card>
          )}

          <ConfirmDialog
            open={confirming !== null}
            title={
              confirming === "delete"
                ? "Xoá phòng thi?"
                : confirming === "close"
                  ? "Đóng phòng thi?"
                  : "Mở phòng thi?"
            }
            message={
              confirming === "delete"
                ? "Thí sinh sẽ không vào được phòng nữa. Bài đang làm vẫn nộp được tới hạn."
                : confirming === "close"
                  ? "Thí sinh chưa bắt đầu thi sẽ không vào được phòng nữa. Bài đang làm vẫn nộp tới hạn."
                  : "Sau khi mở, thí sinh trong phòng có thể bắt đầu thi."
            }
            confirmLabel={confirming === "delete" ? "Xoá" : confirming === "close" ? "Đóng phòng" : "Mở phòng"}
            tone={confirming === "open" ? "primary" : "danger"}
            loading={toggleOpen.loading || remove.loading}
            onConfirm={confirming === "delete" ? remove.run : toggleOpen.run}
            onCancel={() => setConfirming(null)}
          />

          <RoomMembersModal
            open={assigning}
            room={data}
            onSubmit={saveMembers}
            onClose={() => setAssigning(false)}
          />
        </>
      )}
    </AsyncBoundary>
  );
}