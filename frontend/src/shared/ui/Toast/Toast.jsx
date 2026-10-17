import { createContext, useCallback, useContext, useMemo, useRef, useState } from "react";
import styles from "./Toast.module.css";

const ToastContext = createContext(null);

const AUTO_HIDE_MS = 4000;

/**
 * Thông báo nhỏ góc màn hình, tự ẩn sau vài giây.
 * Dùng: const toast = useToast(); toast.success("Đã lưu");
 */
export function ToastProvider({ children }) {
  const [items, setItems] = useState([]);
  const nextId = useRef(1);

  const dismiss = useCallback((id) => setItems((xs) => xs.filter((x) => x.id !== id)), []);

  const push = useCallback(
    (message, tone = "info") => {
      const id = nextId.current++;
      setItems((xs) => [...xs, { id, message, tone }]);
      setTimeout(() => dismiss(id), AUTO_HIDE_MS);
    },
    [dismiss]
  );

  const value = useMemo(
    () => ({
      show: push,
      success: (m) => push(m, "success"),
      error: (m) => push(m, "danger"),
      info: (m) => push(m, "info"),
    }),
    [push]
  );

  return (
    <ToastContext.Provider value={value}>
      {children}
      {items.length > 0 && (
        <div className={styles.stack} role="status" aria-live="polite">
          {items.map((t) => (
            <div key={t.id} className={`${styles.toast} ${styles[t.tone]}`} onClick={() => dismiss(t.id)}>
              {t.message}
            </div>
          ))}
        </div>
      )}
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast phải nằm trong <ToastProvider>");
  return ctx;
}