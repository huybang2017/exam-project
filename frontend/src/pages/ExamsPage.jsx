import { useCallback, useState } from "react";
import { useAuth } from "../features/auth/AuthContext.jsx";
import { useMyAttempts } from "../features/attempts/useMyAttempts.js";
import ExamForm from "../features/exams/ExamForm.jsx";
import ExamList from "../features/exams/ExamList.jsx";
import StudentExamActions from "../features/exams/StudentExamActions.jsx";
import TeacherExamActions from "../features/exams/TeacherExamActions.jsx";
import { examsApi } from "../features/exams/examsApi.js";
import { proctoringApi } from "../features/proctoring/proctoringApi.js";
import { useExams } from "../features/exams/useExams.js";
import { Alert, AsyncBoundary, Button, ConfirmDialog, PageHeader, useToast } from "../shared/ui";
import { useAction } from "../shared/hooks/useAction.js";

/** Trang chủ: cùng một ExamList, khác nhau ở hành động theo vai trò. */
export default function ExamsPage() {
  const { user } = useAuth();
  const isStudent = user.role === "student";
  const exams = useExams();
  const attempts = useMyAttempts({ enabled: isStudent });
  const toast = useToast();
  const [actionError, setActionError] = useState(null);
  const [editing, setEditing] = useState(null); // null | "new" | ExamDetail
  const [deleting, setDeleting] = useState(null);
  const remove = useAction((id) => examsApi.remove(id));

  const save = useAction(async (payload, proctoring) => {
    const exam = editing === "new" ? await examsApi.create(payload) : await examsApi.update(editing.id, payload);
    // Cấu hình giám sát lưu riêng theo đề; bật hoặc tắt đều lưu để giữ đúng lựa chọn của giáo viên.
    await proctoringApi.saveSettings(exam.id, proctoring);
    return exam;
  });

  const submitExam = useCallback(
    async (payload, proctoring) => {
      try {
        await save.execute(payload, proctoring);
        toast.success(editing === "new" ? "Đã tạo đề thi" : "Đã cập nhật đề thi");
        exams.reload();
        return true;
      } catch (err) {
        setActionError(err);
        return false;
      }
    },
    [editing, exams, save, toast]
  );

  /** Sửa đề cần cả danh sách câu hỏi và điểm từng câu nên phải gọi endpoint chi tiết. */
  const openEditor = useCallback(async (exam) => {
    setActionError(null);
    try {
      if (exam === "new") return setEditing("new");
      const [detail, proctoring] = await Promise.all([examsApi.detail(exam.id), proctoringApi.getSettings(exam.id)]);
      setEditing({ ...detail, proctoring });
    } catch (err) {
      setActionError(err);
    }
  }, []);

  const confirmDelete = useCallback(async () => {
    try {
      await remove.execute(deleting.id);
      toast.success("Đã xoá đề thi");
      setDeleting(null);
      exams.reload();
    } catch (err) {
      toast.error(err.message);
    }
  }, [deleting, exams, remove, toast]);

  return (
    <>
      <PageHeader
        title={isStudent ? "Đề thi dành cho bạn" : "Đề thi của tôi"}
        subtitle={isStudent ? "Chọn một đề để bắt đầu làm bài" : "Tạo đề, công bố và mở phòng thi cho học sinh"}
        actions={!isStudent && <Button onClick={() => openEditor("new")}>+ Tạo đề thi</Button>}
      />
      {actionError && <Alert onClose={() => setActionError(null)}>{actionError.message}</Alert>}

      <AsyncBoundary
        loading={exams.loading || attempts.loading}
        error={exams.error || attempts.error}
        onRetry={() => {
          exams.reload();
          attempts.reload();
        }}
        isEmpty={exams.exams.length === 0}
        emptyTitle={isStudent ? "Chưa có đề thi nào" : "Bạn chưa tạo đề thi nào"}
        emptyDescription={
          isStudent ? "Khi giáo viên công bố đề, bạn sẽ thấy ở đây." : "Bấm “Tạo đề thi” để soạn đề đầu tiên."
        }
      >
        <ExamList
          exams={exams.exams}
          renderMeta={isStudent ? undefined : (exam) => (exam.is_published ? " · Đã công bố" : " · Bản nháp")}
          renderActions={(exam) =>
            isStudent ? (
              <StudentExamActions exam={exam} attempt={attempts.byExam[exam.id]} />
            ) : (
              <TeacherExamActions
                exam={exam}
                onChanged={exams.reload}
                onError={setActionError}
                onEdit={openEditor}
                onDelete={setDeleting}
              />
            )
          }
        />
      </AsyncBoundary>

      <ExamForm
        open={editing !== null}
        exam={editing === "new" ? null : editing}
        onSubmit={submitExam}
        onClose={() => setEditing(null)}
      />

      <ConfirmDialog
        open={deleting !== null}
        title="Xoá đề thi?"
        message={
          deleting
            ? `“${deleting.title}” sẽ bị xoá. Đề đã có bài làm hoặc còn phòng thi thì không xoá được.`
            : ""
        }
        confirmLabel="Xoá"
        tone="danger"
        loading={remove.loading}
        onConfirm={confirmDelete}
        onCancel={() => setDeleting(null)}
      />
    </>
  );
}