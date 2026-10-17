import { cx } from "../../lib/cx.js";
import styles from "./Tabs.module.css";

/** Tabs đơn giản: tabs = [{ value, label, badge? }]. Giá trị đang chọn do component cha giữ. */
export default function Tabs({ tabs, value, onChange, className }) {
  return (
    <div className={cx(styles.tabs, className)} role="tablist">
      {tabs.map((t) => (
        <button
          key={t.value}
          type="button"
          role="tab"
          aria-selected={value === t.value}
          className={cx(styles.tab, value === t.value && styles.active)}
          onClick={() => onChange(t.value)}
        >
          {t.label}
          {t.badge != null && <span className={styles.badge}>{t.badge}</span>}
        </button>
      ))}
    </div>
  );
}