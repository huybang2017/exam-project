import { useCallback, useState } from "react";
import {
  Alert,
  AsyncBoundary,
  Badge,
  Button,
  ConfirmDialog,
  DataTable,
  PageHeader,
  Pagination,
  TextInput,
  useToast,
} from "../../shared/ui";
import { useAction } from "../../shared/hooks/useAction.js";
import QuestionForm from "./QuestionForm.jsx";
import { questionsApi } from "./questionsApi.js";
import { useQuestionBank } from "./useQuestionBank.js";
import styles from "./QuestionBank.module.css";

/** Cột bảng: hiển thị trích đoạn đầu của câu hỏi và các đáp án kèm dấu đúng/sai. */
const COLUMNS = [
  {
    key: "content",
    header: "Nội dung",
    render: (q) => (
      <div className={styles.questionCell}>
        <span className={styles.content}>{q.content}</span>
        <span className={styles.choices}>
          {q.choices.map((c) => (
            <Badge key={c.id} tone={c.is_correct ? "success" : "neutral"}>
              {c.text}
            </Badge>
          ))}
        </span>
      </div>
    ),
  },
  { key: "created", header: "Số đáp án", align: "center", render: (q) => q.choices.length },
];

/** Trang quản lý kho câu hỏi: tìm, xem, thêm, sửa, xoá. */
export default function QuestionBankPage() {
  const bank = useQuestionBank();
  const toast = useToast();
  const [editing, setEditing] = useState(null); // null | "new" | question
  const [deleting, setDeleting] = useState(null);
  const [actionError, setActionError] = useState(null);

  const save = useAction(async (payload) => {
    if (editing === "new") return questionsApi.create(payload);
    return questionsApi.update(editing.id, payload);
  });

  const remove = useAction(async (id) => questionsApi.remove(id));

  const submitQuestion = useCallback(
    async (payload) => {
      setActionError(null);
      try {
        await save.execute(payload);
        toast.success(editing === "new" ? "Đã thêm câu hỏi" : "Đã cập nhật câu hỏi");
        bank.reload();
        return true;
      } catch (err) {
        setActionError(err);
        return false;
      }
    },
    [bank, editing, save, toast]
  );

  const confirmDelete = useCallback(async () => {
    try {
      await remove.execute(deleting.id);
      toast.success("Đã xoá câu hỏi");
      setDeleting(null);
      bank.reload();
    } catch (err) {
      toast.error(err.message);
    }
  }, [bank, deleting, remove, toast]);

  const columns = [
    ...COLUMNS,
    {
      key: "actions",
      header: "Thao tác",
      align: "right",
      render: (q) => (
        <div className={styles.actions}>
          <Button size="sm" variant="secondary" onClick={() => setEditing(q)}>
            Sửa
          </Button>
          <Button size="sm" variant="danger" onClick={() => setDeleting(q)}>
            Xoá
          </Button>
        </div>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title="Kho câu hỏi"
        subtitle={`${bank.total} câu hỏi trong ngân hàng`}
        actions={
          <Button onClick={() => setEditing("new")}>+ Thêm câu hỏi</Button>
        }
      />

      {actionError && (
        <Alert onClose={() => setActionError(null)}>{actionError.message}</Alert>
      )}

      <div className={styles.toolbar}>
        <TextInput
          placeholder="Tìm theo nội dung câu hỏi..."
          value={bank.search}
          onChange={(e) => bank.onSearch(e.target.value)}
          className={styles.search}
        />
      </div>

      <AsyncBoundary
        loading={bank.loading}
        error={bank.error}
        onRetry={bank.reload}
        isEmpty={!bank.loading && !bank.error && bank.items.length === 0}
        emptyTitle="Chưa có câu hỏi nào"
        emptyDescription="Bấm “Thêm câu hỏi” để bắt đầu soạn ngân hàng câu hỏi."
      >
        <DataTable columns={columns} rows={bank.items} getRowKey={(q) => q.id} />
        <Pagination total={bank.total} limit={bank.limit} page={bank.page} onPageChange={bank.goTo} />
      </AsyncBoundary>

      <QuestionForm
        open={editing !== null}
        question={editing === "new" ? null : editing}
        onSubmit={submitQuestion}
        onClose={() => setEditing(null)}
      />

      <ConfirmDialog
        open={deleting !== null}
        title="Xoá câu hỏi?"
        message={deleting ? `“${deleting.content.slice(0, 60)}” sẽ bị xoá vĩnh viễn.` : ""}
        confirmLabel="Xoá"
        tone="danger"
        loading={remove.loading}
        onConfirm={confirmDelete}
        onCancel={() => setDeleting(null)}
      />
    </>
  );
}