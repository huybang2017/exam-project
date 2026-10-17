import { useState } from "react";
import {
  Button,
  Checkbox,
  DateTimeInput,
  FieldRow,
  Modal,
  NumberInput,
  Pagination,
  TextInput,
  Textarea,
} from "../../shared/ui";
import { toIsoUtc, toLocalInputValue } from "../../shared/lib/format.js";
import { cx } from "../../shared/lib/cx.js";
import { useQuestionBank } from "../questions/useQuestionBank.js";
import styles from "./ExamForm.module.css";

const DEFAULT_PROCTORING = { enabled: false, require_camera: true, require_fullscreen: true, max_violations: 5 };

function defaultWindow() {
  const start = new Date(Date.now() + 60_000); // bắt đầu sau 1 phút để không vô phòng thi
  const end = new Date(start.getTime() + 24 * 3600_000);
  return { start: toLocalInputValue(start.toISOString()), end: toLocalInputValue(end.toISOString()) };
}

/** Đổi đề đang sửa thành danh sách câu đã chọn theo đúng thứ tự: [{ id, content, points }]. */
function pickedFromExam(exam) {
  const contentById = new Map((exam?.questions ?? []).map((q) => [q.id, q.content]));
  return (exam?.items ?? []).map((i) => ({
    id: i.question_id,
    content: contentById.get(i.question_id) ?? `Câu hỏi #${i.question_id}`,
    points: i.points,
  }));
}

/**
 * Hộp thoại tạo / sửa đề thi. Chỉ dựng nội dung khi mở, nên mỗi lần mở là một form mới (không phải reset tay)
 * và kho câu hỏi chỉ được tải khi thật sự cần.
 */
export default function ExamForm({ open, exam, onSubmit, onClose }) {
  if (!open) return null;
  return <ExamFormDialog key={exam?.id ?? "new"} exam={exam} onSubmit={onSubmit} onClose={onClose} />;
}

function ExamFormDialog({ exam, onSubmit, onClose }) {
  const isEdit = Boolean(exam);
  const [form, setForm] = useState(() =>
    exam
      ? {
          title: exam.title,
          description: exam.description ?? "",
          duration_minutes: exam.duration_minutes,
          start: toLocalInputValue(exam.start_time),
          end: toLocalInputValue(exam.end_time),
        }
      : { title: "", description: "", duration_minutes: 30, ...defaultWindow() }
  );
  // Nguồn sự thật duy nhất cho "câu nào, điểm bao nhiêu, thứ tự nào". Không giữ state song song nên không thể lệch nhau.
  const [picked, setPicked] = useState(() => pickedFromExam(exam));
  const [proctor, setProctor] = useState(() => ({ ...DEFAULT_PROCTORING, ...(exam?.proctoring ?? {}) }));
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const bank = useQuestionBank(); // tìm kiếm phía server + phân trang, không giới hạn số câu trong kho

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));
  const isPicked = (id) => picked.some((p) => p.id === id);
  const setProctorFlag = (key) => (e) => setProctor((p) => ({ ...p, [key]: e.target.checked }));

  const toggle = (question) =>
    setPicked((prev) =>
      prev.some((p) => p.id === question.id)
        ? prev.filter((p) => p.id !== question.id)
        : [...prev, { id: question.id, content: question.content, points: 1 }]
    );
  const setPoints = (id, points) => setPicked((prev) => prev.map((p) => (p.id === id ? { ...p, points } : p)));
  const move = (index, delta) =>
    setPicked((prev) => {
      const next = [...prev];
      const target = index + delta;
      if (target < 0 || target >= next.length) return prev;
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });

  const validate = () => {
    if (form.title.trim().length < 3) return "Tiêu đề đề thi phải có ít nhất 3 ký tự";
    const duration = Number(form.duration_minutes);
    if (!Number.isInteger(duration) || duration < 1 || duration > 300)
      return "Thời lượng phải là số nguyên từ 1 đến 300 phút";
    const start = toIsoUtc(form.start);
    const end = toIsoUtc(form.end);
    if (!start || !end) return "Phải nhập đầy đủ giờ mở và giờ kết thúc";
    if (end <= start) return "Giờ kết thúc phải sau giờ mở";
    if (picked.length === 0) return "Phải chọn ít nhất 1 câu hỏi cho đề";
    if (picked.some((p) => !(Number(p.points) > 0))) return "Điểm mỗi câu phải lớn hơn 0";
    const limit = Number(proctor.max_violations);
    if (proctor.enabled && (!Number.isInteger(limit) || limit < 1 || limit > 50))
      return "Số lần vi phạm tối đa phải là số nguyên từ 1 đến 50";
    return "";
  };

  const submit = async (e) => {
    e.preventDefault();
    const problem = validate();
    if (problem) {
      setError(problem);
      return;
    }
    setBusy(true);
    const ok = await onSubmit(
      {
        title: form.title.trim(),
        description: form.description.trim(),
        duration_minutes: Number(form.duration_minutes),
        start_time: toIsoUtc(form.start),
        end_time: toIsoUtc(form.end),
        items: picked.map((p) => ({ question_id: p.id, points: Number(p.points) })),
      },
      { ...proctor, max_violations: Number(proctor.max_violations) }
    );
    setBusy(false);
    if (ok) onClose();
  };

  return (
    <Modal
      open
      wide
      title={isEdit ? "Sửa đề thi" : "Tạo đề thi"}
      onClose={onClose}
      footer={
        <>
          <span className="muted">{picked.length} câu đã chọn</span>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Huỷ
          </Button>
          <Button type="submit" form="exam-form" loading={busy}>
            {isEdit ? "Lưu đề thi" : "Tạo đề thi"}
          </Button>
        </>
      }
    >
      <form id="exam-form" onSubmit={submit} className={styles.form}>
        {error && (
          <p className={styles.error} role="alert">
            {error}
          </p>
        )}

        <TextInput
          label="Tiêu đề đề thi"
          value={form.title}
          onChange={set("title")}
          placeholder="Ví dụ: Kiểm tra giữa kỳ môn CSDL"
          disabled={busy}
        />
        <Textarea
          label="Mô tả (không bắt buộc)"
          rows={2}
          value={form.description}
          onChange={set("description")}
          disabled={busy}
        />
        <FieldRow>
          <NumberInput
            label="Thời lượng (phút)"
            min={1}
            max={300}
            value={form.duration_minutes}
            onChange={set("duration_minutes")}
            disabled={busy}
          />
          <DateTimeInput label="Giờ mở đề" value={form.start} onChange={set("start")} disabled={busy} />
          <DateTimeInput label="Giờ kết thúc" value={form.end} onChange={set("end")} disabled={busy} />
        </FieldRow>

        <fieldset className={styles.picker} disabled={busy}>
          <legend>Giám sát chống gian lận</legend>
          <Checkbox
            label="Bật giám sát khi làm bài"
            hint="(phát hiện chuyển tab, thoát toàn màn hình, camera)"
            checked={proctor.enabled}
            onChange={setProctorFlag("enabled")}
          />
          {proctor.enabled && (
            <>
              <Checkbox label="Bắt buộc bật camera" checked={proctor.require_camera} onChange={setProctorFlag("require_camera")} />
              <Checkbox
                label="Bắt buộc làm bài ở chế độ toàn màn hình"
                checked={proctor.require_fullscreen}
                onChange={setProctorFlag("require_fullscreen")}
              />
              <NumberInput
                label="Số lần vi phạm tối đa trước khi tự nộp bài"
                min={1}
                max={50}
                value={proctor.max_violations}
                onChange={(e) => setProctor((p) => ({ ...p, max_violations: e.target.value }))}
                hint="Chỉ tính chuyển tab, thoát toàn màn hình, mất/nhiều khuôn mặt, mất camera. Sao chép/dán chỉ được ghi nhận."
              />
            </>
          )}
        </fieldset>

        <fieldset className={styles.picker} disabled={busy}>
          <legend>Câu hỏi trong đề ({picked.length})</legend>
          {picked.length === 0 ? (
            <p className="muted">Chưa chọn câu nào. Chọn từ kho ở bên dưới.</p>
          ) : (
            <ol className={styles.chosen}>
              {picked.map((p, index) => (
                <li key={p.id} className={styles.chosenItem}>
                  <span className={styles.chosenText}>{p.content}</span>
                  <NumberInput
                    aria-label={`Điểm cho: ${p.content.slice(0, 40)}`}
                    min={0.5}
                    step={0.5}
                    value={p.points}
                    onChange={(e) => setPoints(p.id, e.target.value)}
                    className={styles.points}
                  />
                  <span className={styles.moves}>
                    <Button variant="secondary" size="sm" aria-label="Lên" disabled={index === 0} onClick={() => move(index, -1)}>
                      ↑
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      aria-label="Xuống"
                      disabled={index === picked.length - 1}
                      onClick={() => move(index, 1)}
                    >
                      ↓
                    </Button>
                    <Button variant="secondary" size="sm" aria-label="Bỏ chọn" onClick={() => setPicked((prev) => prev.filter((x) => x.id !== p.id))}>
                      ×
                    </Button>
                  </span>
                </li>
              ))}
            </ol>
          )}
        </fieldset>

        <fieldset className={styles.picker} disabled={busy}>
          <legend>Kho câu hỏi ({bank.total})</legend>
          <TextInput
            placeholder="Tìm theo nội dung câu hỏi..."
            value={bank.search}
            onChange={(e) => bank.onSearch(e.target.value)}
          />
          {bank.loading && <p className="muted">Đang tải kho câu hỏi...</p>}
          {bank.error && <p className={styles.error}>Không tải được kho câu hỏi: {bank.error.message}</p>}
          {!bank.loading && !bank.error && bank.items.length === 0 && (
            <p className="muted">Không có câu hỏi nào khớp. Hãy thêm câu hỏi vào kho trước.</p>
          )}

          <ul className={styles.questionList}>
            {bank.items.map((q) => (
              <li key={q.id} className={cx(styles.question, isPicked(q.id) && styles.questionPicked)}>
                <Checkbox label={q.content} checked={isPicked(q.id)} onChange={() => toggle(q)} />
              </li>
            ))}
          </ul>
          <Pagination total={bank.total} limit={bank.limit} page={bank.page} onPageChange={bank.goTo} />
        </fieldset>
      </form>
    </Modal>
  );
}
