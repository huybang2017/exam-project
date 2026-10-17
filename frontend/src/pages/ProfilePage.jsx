import { useState } from "react";
import { ROLE_LABEL, useAuth } from "../features/auth/AuthContext.jsx";
import { profileApi } from "../features/auth/profileApi.js";
import { Alert, Button, Card, PageHeader, TextInput, useToast } from "../shared/ui";
import { useAction } from "../shared/hooks/useAction.js";
import styles from "./ProfilePage.module.css";

/** Hồ sơ của tôi: xem thông tin tài khoản và tự đổi mật khẩu. */
export default function ProfilePage() {
  const { user } = useAuth();
  const toast = useToast();
  const [form, setForm] = useState({ current_password: "", new_password: "", confirm: "" });
  const [error, setError] = useState(null);

  const change = useAction(() => profileApi.changePassword(form.current_password, form.new_password));

  const submit = async (e) => {
    e.preventDefault();
    setError(null);
    if (form.new_password.length < 6) return setError("Mật khẩu mới phải có ít nhất 6 ký tự");
    if (form.new_password !== form.confirm) return setError("Xác nhận mật khẩu không khớp");
    if (form.current_password === form.new_password) return setError("Mật khẩu mới phải khác mật khẩu cũ");

    const done = await change.run();
    if (!done) {
      setError(change.error);
      return;
    }
    setForm({ current_password: "", new_password: "", confirm: "" });
    toast.success("Đã đổi mật khẩu");
  };

  return (
    <>
      <PageHeader title="Hồ sơ của tôi" />
      <Card title="Thông tin tài khoản">
        <dl className={styles.info}>
          <dt>Tên đăng nhập</dt>
          <dd>{user.username}</dd>
          <dt>Họ và tên</dt>
          <dd>{user.full_name}</dd>
          <dt>Vai trò</dt>
          <dd>{ROLE_LABEL[user.role]}</dd>
        </dl>
      </Card>

      <Card title="Đổi mật khẩu">
        <form onSubmit={submit} className={styles.form}>
          {error && <Alert tone="danger">{error}</Alert>}
          <TextInput
            label="Mật khẩu hiện tại"
            type="password"
            autoComplete="current-password"
            value={form.current_password}
            onChange={(e) => setForm((f) => ({ ...f, current_password: e.target.value }))}
          />
          <TextInput
            label="Mật khẩu mới"
            type="password"
            autoComplete="new-password"
            value={form.new_password}
            onChange={(e) => setForm((f) => ({ ...f, new_password: e.target.value }))}
          />
          <TextInput
            label="Xác nhận mật khẩu mới"
            type="password"
            autoComplete="new-password"
            value={form.confirm}
            onChange={(e) => setForm((f) => ({ ...f, confirm: e.target.value }))}
          />
          <div>
            <Button type="submit" loading={change.loading}>
              Đổi mật khẩu
            </Button>
          </div>
        </form>
      </Card>
    </>
  );
}