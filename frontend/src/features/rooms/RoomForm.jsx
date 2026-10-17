import { useEffect, useMemo, useState } from "react";
import { Button, Checkbox, DateTimeInput, FieldRow, Modal, TextInput } from "../../shared/ui";
import { toIsoUtc, toLocalInputValue } from "../../shared/lib/format.js";
import { cx } from "../../shared/lib/cx.js";
import { useAsync } from "../../shared/hooks/useAsync.js";
import { studentsApi } from "./roomsApi.js";
import styles from "./RoomForm.module.css";

/** Mã phòng gợi ý: 6 ký tự chữ in hoa + số, tránh ký tự dễ đọc nhầm (0/O, 1/I). */
function suggestCode() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  return Array.from({ length: 6 }, () => alphabet[Math.floor(Math.random() * alphabet.length)]).join("");
}

function defaultWindow() {
  const start = new Date(Date.now() + 5 * 60_000);
  const end = new Date(start.getTime() + 60 * 60_000);
  return { start: toLocalInputValue(start.toISOString()), end: toLocalInputValue(end.toISOString()) };
}

/**
 * Form tạo / sửa phòng thi: tên phòng, mã vào phòng, cửa sổ thời gian,
 * có bật đảo câu hỏi, và danh sách sinh viên được gán vào phòng.
 */
export default function RoomForm({ open, exam, room, onSubmit, onClose }) {
  const isEdit = Boolean(room);
  const [form, setForm] = useState({ name: "", code: "", shuffle: true, ...defaultWindow() });
  const [members, setMembers] = useState([]);
  const [filter, setFilter] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const students = useAsync(() => studentsApi.list(), [open]);

  useEffect(() => {
    if (!open) return;
    setError("");
    setFilter("");
    setMembers([]);
    setForm(
      room
        ? {
            name: room.name,
            code: room.code,
            shuffle: room.shuffle,
            start: toLocalInputValue(room.start_time),
            end: toLocalInputValue(room.end_time),
          }
        : { name: `${exam?.title ?? "Phòng thi"} - kỳ 1`, code: suggestCode(), shuffle: true, ...defaultWindow() }
    );
  }, [open, room, exam]);

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const visible = useMemo(() => {
    const items = students.data ?? [];
    const text = filter.trim().toLowerCase();
    if (!text) return items;
    return items.filter((s) => s.username.toLowerCase().includes(text) || s.full_name.toLowerCase().includes(text));
  }, [students.data, filter]);

  const toggle = (id) => setMembers((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const validate = () => {
    if (!form.name.trim()) return "Phải nhập tên phòng";
    if (form.code.trim().length < 3) return "Mã phòng phải có ít nhất 3 ký tự";
    const start = toIsoUtc(form.start);
    const end = toIsoUtc(form.end);
    if (!start || !end) return "Phải nhập đầy đủ giờ mở và giờ kết thúc";
    if (end <= start) return "Giờ kết thúc phải sau giờ mở";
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
    const payload = {
      name: form.name.trim(),
      code: form.code.trim().toUpperCase(),
      start_time: toIsoUtc(form.start),
      end_time: toIsoUtc(form.end),
      shuffle: form.shuffle,
    };
    // Tạo mới: gán kèm danh sách SV. Sửa: cần nút riêng để gán, tránh vô tình xoá danh sách đang có.
    const ok = await (isEdit ? onSubmit(payload) : onSubmit(payload, members));
    setBusy(false);
    if (ok) onClose();
  };

  return (
    <Modal
      open={open}
      wide
      title={isEdit ? "Sửa phòng thi" : `Tạo phòng thi — ${exam?.title ?? ""}`}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Huỷ
          </Button>
          <Button type="submit" form="room-form" loading={busy}>
            {isEdit ? "Lưu phòng thi" : "Tạo phòng thi"}
          </Button>
        </>
      }
    >
      <form id="room-form" onSubmit={submit} className={styles.form}>
        {error && (
          <p className={styles.error} role="alert">
            {error}
          </p>
        )}

        <FieldRow>
          <TextInput label="Tên phòng" value={form.name} onChange={set("name")} disabled={busy} />
          <TextInput
            label="Mã vào phòng"
            value={form.code}
            onChange={set("code")}
            hint="Sinh viên nhập mã này để vào phòng"
            disabled={busy}
            className={styles.code}
          />
        </FieldRow>

        <FieldRow>
          <DateTimeInput label="Giờ mở phòng" value={form.start} onChange={set("start")} disabled={busy} />
          <DateTimeInput label="Giờ đóng phòng" value={form.end} onChange={set("end")} disabled={busy} />
        </FieldRow>

        <Checkbox
          label="Đảo thứ tự câu hỏi riêng cho từng thí sinh"
          hint="(khuyến nghị - mỗi người thấy một thứ tự khác nhau)"
          checked={form.shuffle}
          onChange={(e) => setForm((f) => ({ ...f, shuffle: e.target.checked }))}
          disabled={busy}
        />

        {!isEdit && (
          <fieldset className={styles.picker} disabled={busy}>
            <legend>Gán sinh viên vào phòng ({members.length} người)</legend>
            <TextInput
              placeholder="Lọc theo tên hoặc tên đăng nhập..."
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            />
            {students.loading && <p className="muted">Đang tải danh sách sinh viên...</p>}
            {students.error && <p className={styles.error}>Không tải được danh sách sinh viên: {students.error.message}</p>}
            {!students.loading && !students.error && (
              <ul className={styles.studentList}>
                {visible.map((s) => (
                  <li key={s.id} className={cx(styles.student, members.includes(s.id) && styles.studentPicked)}>
                    <Checkbox label={`${s.full_name} (${s.username})`} checked={members.includes(s.id)} onChange={() => toggle(s.id)} />
                  </li>
                ))}
              </ul>
            )}
          </fieldset>
        )}
      </form>
    </Modal>
  );
}