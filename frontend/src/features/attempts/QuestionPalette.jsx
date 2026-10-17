import { cx } from "../../shared/lib/cx.js";
import styles from "./QuestionPalette.module.css";

/**
 * Bảng điều hướng nhanh qua các câu hỏi: số câu, đã làm / chưa làm / câu đang xem.
 */
export default function QuestionPalette({ total, current, answered, questions, onJump }) {
  return (
    <nav className={styles.palette} aria-label="Danh sách câu hỏi">
      <h3 className={styles.title}>Danh sách câu hỏi</h3>
      <ul className={styles.grid}>
        {Array.from({ length: total }, (_, i) => {
          const q = questions[i];
          const done = q && answered[q.id] !== undefined;
          return (
            <li key={q?.id ?? i}>
              <button
                type="button"
                className={cx(styles.cell, done && styles.done, i === current && styles.current)}
                onClick={() => onJump(i)}
                aria-current={i === current ? "true" : undefined}
                aria-label={`Câu ${i + 1}${done ? " (đã làm)" : ""}`}
              >
                {i + 1}
              </button>
            </li>
          );
        })}
      </ul>
      <p className={styles.legend}>
        <span className={cx(styles.swatch, styles.done)} /> đã làm
        <span className={cx(styles.swatch, styles.current)} /> đang xem
      </p>
    </nav>
  );
}