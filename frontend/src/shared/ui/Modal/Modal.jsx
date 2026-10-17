import { useEffect } from "react";
import Button from "../Button/Button.jsx";
import styles from "./Modal.module.css";

/**
 * Hộp thoại lớn dùng cho form dài (soạn câu hỏi, tạo đề, tạo phòng).
 * - Phím Esc đóng, bấm vùng nền ngoài cũng đóng
 * - Không bị khoá cuộn trang phía sau
 */
export default function Modal({ open, title, onClose, footer, children, wide = false }) {
  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (e) => e.key === "Escape" && onClose?.();
    document.addEventListener("keydown", onKeyDown);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previous;
    };
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className={styles.overlay} onMouseDown={onClose}>
      <div
        className={wide ? `${styles.dialog} ${styles.wide}` : styles.dialog}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <header className={styles.header}>
          <h2>{title}</h2>
          <Button variant="link" onClick={onClose} aria-label="Đóng">
            ✕
          </Button>
        </header>
        <div className={styles.body}>{children}</div>
        {footer && <footer className={styles.footer}>{footer}</footer>}
      </div>
    </div>
  );
}