import { useId } from "react";
import { cx } from "../../lib/cx.js";
import styles from "./FormField.module.css";

/** Khung nhãn + thông báo lỗi/gợi ý bọc quanh một ô nhập bất kỳ (render-prop nhận id để nối label). */
export function FormField({ label, error, hint, children }) {
  const id = useId();
  return (
    <div className={styles.field}>
      {label && <label htmlFor={id}>{label}</label>}
      {children(id)}
      {hint && !error && <span className="muted">{hint}</span>}
      {error && <span className={styles.error}>{error}</span>}
    </div>
  );
}

/** Ô nhập một dòng: <TextInput label="Tên đăng nhập" value={v} onChange={...} error={...} />. */
export default function TextInput({ label, error, hint, className, ...inputProps }) {
  return (
    <FormField label={label} error={error} hint={hint}>
      {(id) => <input id={id} className={cx(styles.input, error && styles.invalid, className)} {...inputProps} />}
    </FormField>
  );
}

/** Ô nhập nhiều dòng - dùng cho nội dung câu hỏi và mô tả đề. */
export function Textarea({ label, error, hint, rows = 3, className, ...rest }) {
  return (
    <FormField label={label} error={error} hint={hint}>
      {(id) => (
        <textarea id={id} rows={rows} className={cx(styles.input, styles.textarea, error && styles.invalid, className)} {...rest} />
      )}
    </FormField>
  );
}

/**
 * Ô chọn một giá trị trong danh sách.
 * options: [{ value, label }] hoặc mảng string đơn giản.
 */
export function Select({ label, error, hint, options = [], placeholder, className, ...rest }) {
  return (
    <FormField label={label} error={error} hint={hint}>
      {(id) => (
        <select id={id} className={cx(styles.input, error && styles.invalid, className)} {...rest}>
          {placeholder && <option value="">{placeholder}</option>}
          {options.map((o) => {
            const value = typeof o === "string" ? o : o.value;
            const text = typeof o === "string" ? o : o.label;
            return (
              <option key={value} value={value}>
                {text}
              </option>
            );
          })}
        </select>
      )}
    </FormField>
  );
}

/** Ô nhập số. emptyAs = giá trị khi người dùng xoá trống (mặc định "" để form tự bắt lỗi). */
export function NumberInput({ label, error, hint, min, max, step = 1, className, ...rest }) {
  return (
    <FormField label={label} error={error} hint={hint}>
      {(id) => (
        <input
          id={id}
          type="number"
          min={min}
          max={max}
          step={step}
          className={cx(styles.input, error && styles.invalid, className)}
          {...rest}
        />
      )}
    </FormField>
  );
}

/**
 * Ô nhập ngày giờ. Kiểu datetime-local trả về "YYYY-MM-DDTHH:mm" giờ địa phương;
 * hàm `toIsoUtc` trong shared/lib/datetime.js đổi sang UTC trước khi gửi API.
 */
export function DateTimeInput({ label, error, hint, className, ...rest }) {
  return (
    <FormField label={label} error={error} hint={hint}>
      {(id) => (
        <input
          id={id}
          type="datetime-local"
          className={cx(styles.input, error && styles.invalid, className)}
          {...rest}
        />
      )}
    </FormField>
  );
}

/** Ô tích chọn (checkbox) có nhãn đặt bên phải. */
export function Checkbox({ label, hint, className, ...rest }) {
  const id = useId();
  return (
    <label htmlFor={id} className={cx(styles.checkbox, className)}>
      <input id={id} type="checkbox" {...rest} />
      <span>
        {label}
        {hint && !rest.checked && <span className="muted"> {hint}</span>}
      </span>
    </label>
  );
}

/** Nhóm các ô nằm cạnh nhau trên một hàng (tiết kiệm dọc cho form dài). */
export function FieldRow({ children, className }) {
  return <div className={cx(styles.row, className)}>{children}</div>;
}