import { useEffect, useMemo, useState } from "react";
import { Alert, Button, Checkbox, Modal, TextInput } from "../../shared/ui";
import { cx } from "../../shared/lib/cx.js";
import { useAsync } from "../../shared/hooks/useAsync.js";
import { studentsApi } from "./roomsApi.js";
import styles from "./RoomForm.module.css";

/**
 * Gán / bỏ gán sinh viên cho phòng. Danh sách hiện tại đánh dấu sẵn khi mở.
 * Lưu ý: API gán lại đúng danh sách gửi lên (PUT, không phải POST).
 */
export default function RoomMembersModal({ open, room, onSubmit, onClose }) {
  const students = useAsync(() => studentsApi.list(), [open]);
  const [picked, setPicked] = useState([]);
  const [filter, setFilter] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    setPicked((room?.members ?? []).map((m) => m.user_id));
    setFilter("");
    setError("");
  }, [open, room]);

  const visible = useMemo(() => {
    const items = students.data ?? [];
    const text = filter.trim().toLowerCase();
    if (!text) return items;
    return items.filter((s) => s.username.toLowerCase().includes(text) || s.full_name.toLowerCase().includes(text));
  }, [students.data, filter]);

  const toggle = (id) => setPicked((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const submit = async () => {
    setBusy(true);
    setError("");
    const ok = await onSubmit(picked);
    setBusy(false);
    if (ok) onClose();
    else setError("Không lưu được danh sách thí sinh, thử lại.");
  };

  return (
    <Modal
      open={open}
      wide
      title={`Gán sinh viên — ${room?.name ?? ""}`}
      onClose={onClose}
      footer={
        <>
          <span className="muted">{picked.length} sinh viên</span>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Huỷ
          </Button>
          <Button onClick={submit} loading={busy}>
            Lưu danh sách
          </Button>
        </>
      }
    >
      <div className={styles.picker}>
        <TextInput
          placeholder="Lọc theo tên hoặc tên đăng nhập..."
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          disabled={busy}
        />
        {students.loading && <p className="muted">Đang tải danh sách sinh viên...</p>}
        {students.error && <Alert tone="danger">Không tải được danh sách sinh viên: {students.error.message}</Alert>}
        {error && <Alert tone="danger">{error}</Alert>}
        <ul className={styles.studentList}>
          {visible.map((s) => (
            <li key={s.id} className={cx(styles.student, picked.includes(s.id) && styles.studentPicked)}>
              <Checkbox
                label={`${s.full_name} (${s.username})`}
                checked={picked.includes(s.id)}
                onChange={() => toggle(s.id)}
                disabled={busy}
              />
            </li>
          ))}
        </ul>
      </div>
    </Modal>
  );
}