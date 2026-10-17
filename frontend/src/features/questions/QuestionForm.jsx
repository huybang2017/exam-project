import { useEffect, useState } from "react";
import { Button, Modal, Textarea, TextInput } from "../../shared/ui";
import { cx } from "../../shared/lib/cx.js";
import styles from "./QuestionForm.module.css";

const MIN_CHOICES = 2;
const MAX_CHOICES = 6;

const emptyChoice = () => ({ text: "", is_correct: false });

/**
 * Form soạn/sửa một câu hỏi trắc nghiệm.
 * Ràng buộc nghiệp vụ (đúng 1 đáp án đúng, 2-6 đáp án) được kiểm tra ở cả form lẫn server.
 */
export default function QuestionForm({ open, question, onSubmit, onClose }) {
  const isEdit = Boolean(question);
  const [content, setContent] = useState("");
  const [choices, setChoices] = useState([emptyChoice(), emptyChoice()]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setContent(question?.content ?? "");
    setChoices(question?.choices?.map((c) => ({ text: c.text, is_correct: c.is_correct })) ?? [emptyChoice(), emptyChoice()]);
    setError("");
  }, [open, question]);

  const setChoiceText = (i, text) =>
    setChoices((prev) => prev.map((c, n) => (n === i ? { ...c, text } : c)));

  const markCorrect = (i) =>
    setChoices((prev) => prev.map((c, n) => ({ ...c, is_correct: n === i }))); // chỉ một đáp án đúng

  const addChoice = () =>
    setChoices((prev) => (prev.length >= MAX_CHOICES ? prev : [...prev, emptyChoice()]));

  const removeChoice = (i) =>
    setChoices((prev) => (prev.length <= MIN_CHOICES ? prev : prev.filter((_, n) => n !== i)));

  const validate = () => {
    if (content.trim().length < 3) return "Nội dung câu hỏi phải có ít nhất 3 ký tự";
    if (choices.length < MIN_CHOICES) return `Câu hỏi cần ít nhất ${MIN_CHOICES} đáp án`;
    if (choices.some((c) => !c.text.trim())) return "Mỗi đáp án phải có nội dung";
    if (choices.filter((c) => c.is_correct).length !== 1) return "Phải chọn đúng 1 đáp án đúng";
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
    const ok = await onSubmit({
      content: content.trim(),
      choices: choices.map((c) => ({ text: c.text.trim(), is_correct: c.is_correct })),
    });
    setBusy(false);
    if (!ok) return;
    onClose();
  };

  return (
    <Modal
      open={open}
      title={isEdit ? "Sửa câu hỏi" : "Thêm câu hỏi"}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Huỷ
          </Button>
          <Button type="submit" form="question-form" loading={busy}>
            {isEdit ? "Lưu thay đổi" : "Thêm câu hỏi"}
          </Button>
        </>
      }
    >
      <form id="question-form" onSubmit={submit} className={styles.form}>
        {error && (
          <p className={styles.error} role="alert">
            {error}
          </p>
        )}

        <Textarea
          label="Nội dung câu hỏi"
          rows={3}
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder="Ví dụ: FastAPI dùng chuẩn giao tiếp web nào?"
          disabled={busy}
        />

        <fieldset className={styles.choices} disabled={busy}>
          <legend>Đáp án (chọn đúng 1 là đáp án đúng)</legend>
          {choices.map((choice, i) => (
            <div key={i} className={styles.choiceRow}>
              <label className={styles.radio} title="Đánh dấu là đáp án đúng">
                <input
                  type="radio"
                  name="correct-choice"
                  checked={choice.is_correct}
                  onChange={() => markCorrect(i)}
                />
              </label>
              <TextInput
                aria-label={`Đáp án ${i + 1}`}
                value={choice.text}
                onChange={(e) => setChoiceText(i, e.target.value)}
                placeholder={`Đáp án ${i + 1}`}
              />
              <Button
                variant="secondary"
                size="sm"
                onClick={() => removeChoice(i)}
                disabled={choices.length <= MIN_CHOICES}
                aria-label={`Xoá đáp án ${i + 1}`}
              >
                ✕
              </Button>
            </div>
          ))}
          <Button variant="secondary" size="sm" onClick={addChoice} disabled={choices.length >= MAX_CHOICES}>
            + Thêm đáp án
          </Button>
          <p className={cx("muted", styles.hint)}>Tối đa {MAX_CHOICES} đáp án.</p>
        </fieldset>
      </form>
    </Modal>
  );
}