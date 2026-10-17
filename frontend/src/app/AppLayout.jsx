import { useState } from "react";
import { Link, NavLink, Outlet } from "react-router-dom";
import { ROLE_LABEL, useAuth } from "../features/auth/AuthContext.jsx";
import { Button } from "../shared/ui";
import { cx } from "../shared/lib/cx.js";
import styles from "./AppLayout.module.css";

const TEACHING_ROLES = ["teacher", "admin"];

/** Menu trái đổi theo vai trò: học sinh chỉ thấy phần thi, giáo viên thấy thêm soạn đề và phòng thi. */
function navItemsFor(role) {
  const items = [{ to: "/", label: "Đề thi", end: true }];
  if (role === "student") {
    items.push({ to: "/history", label: "Lịch sử làm bài" });
    items.push({ to: "/rooms", label: "Phòng thi" });
  } else if (TEACHING_ROLES.includes(role)) {
    items.push({ to: "/questions", label: "Kho câu hỏi" });
    items.push({ to: "/rooms", label: "Phòng thi" });
  }
  if (role === "admin") items.push({ to: "/users", label: "Người dùng" });
  return items;
}

/** Khung chung cho các trang sau đăng nhập: thanh trên + menu trái + vùng nội dung (<Outlet />). */
export default function AppLayout() {
  const { user, logout } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const items = navItemsFor(user.role);

  return (
    <div className={styles.shell}>
      <header className={styles.topbar}>
        <Link to="/" className={styles.brand}>
          Thi trực tuyến
        </Link>
        <button type="button" className={styles.menuToggle} onClick={() => setMenuOpen((v) => !v)} aria-expanded={menuOpen}>
          ☰
        </button>
        <div className={styles.account}>
          <Link to="/profile" className={styles.accountName}>
            {user.full_name} <em>({ROLE_LABEL[user.role]})</em>
          </Link>
          <Button variant="link" onClick={logout}>
            Đăng xuất
          </Button>
        </div>
      </header>

      <div className={styles.body}>
        <nav className={cx(styles.side, menuOpen && styles.sideOpen)} aria-label="Điều hướng chính">
          {items.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={() => setMenuOpen(false)}
              className={({ isActive }) => cx(styles.link, isActive && styles.linkActive)}
            >
              {item.label}
            </NavLink>
          ))}
        </nav>
        {menuOpen && <div className={styles.scrim} onClick={() => setMenuOpen(false)} aria-hidden="true" />}

        <main className={styles.main}>
          <Outlet />
        </main>
      </div>
    </div>
  );
}