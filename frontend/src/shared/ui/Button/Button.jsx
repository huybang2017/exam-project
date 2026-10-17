import { forwardRef } from "react";
import { cx } from "../../lib/cx.js";
import styles from "./Button.module.css";

/**
 * Nút dùng chung.
 * - variant: "primary" | "secondary" | "danger" | "link"
 * - size: "md" | "sm"
 * - loading: khoá nút và hiện nhãn đang xử lý
 * - as: đổi thẻ gốc (vd. as={Link} to="/...")
 * Có forwardRef để truyền ref tới phần tử thật (dùng cho focus trong hộp thoại).
 */
const Button = forwardRef(function Button(
  { variant = "primary", size = "md", loading = false, disabled = false, as: Tag = "button", className, children, ...rest },
  ref
) {
  const extra = Tag === "button" ? { type: rest.type ?? "button", disabled: disabled || loading } : {};
  return (
    <Tag
      ref={ref}
      className={cx(styles.button, styles[variant], styles[size], className)}
      aria-busy={loading || undefined}
      {...extra}
      {...rest}
    >
      {loading ? "Đang xử lý..." : children}
    </Tag>
  );
});

export default Button;