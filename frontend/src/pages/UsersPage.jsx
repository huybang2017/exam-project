import { useState } from "react";
import {
  Alert,
  AsyncBoundary,
  Button,
  Card,
  ConfirmDialog,
  DataTable,
  Modal,
  PageHeader,
  Pagination,
  Select,
  TextInput,
  useToast,
} from "../shared/ui";
import { useAction } from "../shared/hooks/useAction.js";
import { useDebouncedCallback } from "../shared/hooks/useDebouncedCallback.js";
import { usePagination } from "../shared/hooks/usePagination.js";
import { request } from "../shared/api/httpClient.js";
import styles from "./UsersPage.module.css";

const ROLE_OPTIONS = [
  { value: "student", label: "Sinh viên" },
  { value: "teacher", label: "Giáo viên" },
  { value: "admin", label: "Quản trị viên" },
];

const ROLE_LABEL = { student: "Sinh viên", teacher: "Giáo viên", admin: "Admin" };

const listUsers = ({ role, q, skip, limit }) => {
  const params = new URLSearchParams({ skip, limit });
  if (role) params.set("role", role);
  if (q) params.set("q", q);
  return request(`/api/users?${params}`);
};

/** Form tạo tài khoản mới (sinh viên, giáo viên hoặc admin). */
function CreateUserForm({ onSubmit, onClose, busy }) {
  const [form, setForm] = useState({ username: "", full_name: "", password: "", role: "student" });
  const [error, setError] = useState("");

  const submit = async (e) => {
    e.preventDefault();
    if (form.username.trim().length < 3) return setError("Tên đăng nhập phải có ít nhất 3 ký tự");
    if (form.password.length < 6) return setError("Mật khẩu phải có ít nhất 6 ký tự");
    if (!form.full_name.trim()) return setError("Phải nhập họ tên");
    const ok = await onSubmit({ ...form, username: form.username.trim(), full_name: form.full_name.trim() });
    if (ok) onClose();
  };

  return (
    <Modal
      open
      title="Tạo tài khoản"
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Huỷ
          </Button>
          <Button type="submit" form="create-user-form" loading={busy}>
            Tạo
          </Button>
        </>
      }
    >
      <form id="create-user-form" onSubmit={submit} className={styles.form}>
        {error && <Alert tone="danger">{error}</Alert>}
        <TextInput
          label="Tên đăng nhập"
          value={form.username}
          onChange={(e) => setForm((f) => ({ ...f, username: e.target.value }))}
          disabled={busy}
        />
        <TextInput
          label="Họ và tên"
          value={form.full_name}
          onChange={(e) => setForm((f) => ({ ...f, full_name: e.target.value }))}
          disabled={busy}
        />
        <TextInput
          label="Mật khẩu"
          type="password"
          autoComplete="new-password"
          value={form.password}
          onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
          disabled={busy}
        />
        <Select
          label="Vai trò"
          options={ROLE_OPTIONS}
          value={form.role}
          onChange={(e) => setForm((f) => ({ ...f, role: e.target.value }))}
          disabled={busy}
        />
      </form>
    </Modal>
  );
}

/** Trang quản lý người dùng - chỉ admin. */
export default function UsersPage() {
  const toast = useToast();
  const [role, setRole] = useState("");
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [creating, setCreating] = useState(false);
  const [deleting, setDeleting] = useState(null);
  const [actionError, setActionError] = useState(null);

  const users = usePagination(
    (page, limit) => listUsers({ role: role || undefined, q: query || undefined, skip: (page - 1) * limit, limit }),
    { deps: [role, query] }
  );

  const debouncedSearch = useDebouncedCallback((text) => {
    setQuery(text);
    users.first();
  }, 350);

  const create = useAction((payload) => request("/api/users", { method: "POST", json: payload }));
  const remove = useAction((id) => request(`/api/users/${id}`, { method: "DELETE" }));

  const submitCreate = async (payload) => {
    try {
      const created = await create.execute(payload);
      toast.success(`Đã tạo tài khoản ${created.username}`);
      users.reload();
      return true;
    } catch (err) {
      setActionError(err);
      return false;
    }
  };

  const confirmDelete = async () => {
    try {
      await remove.execute(deleting.id);
      toast.success("Đã xoá tài khoản");
      setDeleting(null);
      users.reload();
    } catch (err) {
      toast.error(err.message);
    }
  };

  const columns = [
    { key: "username", header: "Tên đăng nhập", sortable: true },
    { key: "full_name", header: "Họ tên", sortable: true },
    {
      key: "role",
      header: "Vai trò",
      sortable: true,
      render: (u) => ROLE_LABEL[u.role] ?? u.role,
    },
    {
      key: "actions",
      header: "",
      align: "right",
      render: (u) => (
        <Button size="sm" variant="danger" onClick={() => setDeleting(u)}>
          Xoá
        </Button>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title="Người dùng"
        subtitle={`${users.total} tài khoản trong hệ thống`}
        actions={<Button onClick={() => setCreating(true)}>+ Tạo tài khoản</Button>}
      />

      {actionError && <Alert onClose={() => setActionError(null)}>{actionError.message}</Alert>}

      <div className={styles.toolbar}>
        <Select
          label="Vai trò"
          options={[{ value: "", label: "Tất cả" }, ...ROLE_OPTIONS]}
          value={role}
          onChange={(e) => {
            setRole(e.target.value);
            users.first();
          }}
          className={styles.roleFilter}
        />
        <TextInput
          label="Tìm theo tên"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            debouncedSearch.call(e.target.value);
          }}
          className={styles.search}
        />
      </div>

      <AsyncBoundary
        loading={users.loading}
        error={users.error}
        onRetry={users.reload}
        isEmpty={users.items.length === 0}
        emptyTitle="Không có tài khoản nào khớp"
        emptyDescription="Thử đổi bộ lọc vai trò hoặc từ khoá tìm kiếm."
      >
        <Card>
          <DataTable columns={columns} rows={users.items} getRowKey={(u) => u.id} />
        </Card>
        <Pagination total={users.total} limit={users.limit} page={users.page} onPageChange={users.goTo} />
      </AsyncBoundary>

      {creating && (
        <CreateUserForm onSubmit={submitCreate} onClose={() => setCreating(false)} busy={create.loading} />
      )}

      <ConfirmDialog
        open={deleting !== null}
        title="Xoá tài khoản?"
        message={
          deleting ? `“${deleting.full_name} (${deleting.username})” sẽ bị xoá.` : ""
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