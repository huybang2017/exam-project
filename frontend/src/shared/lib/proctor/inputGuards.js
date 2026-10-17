import { V } from "./violationTypes.js";

/**
 * Chặn các thao tác răn đe khi làm bài: sao chép, cắt, dán, chuột phải, phím in trang.
 * Đây chỉ là rào cản nhẹ (người dùng kỹ thuật vẫn né được), nên các sự kiện này CHỈ ghi log, không tính vào ngưỡng.
 * Trả về hàm huỷ đăng ký.
 */
export function installInputGuards(onViolation, doc = document) {
  const block = (type) => (e) => {
    e.preventDefault();
    onViolation(type);
  };
  const onCopyLike = block(V.COPY_PASTE);
  const onContext = block(V.CONTEXT_MENU);
  const onKeyDown = (e) => {
    const ctrl = e.ctrlKey || e.metaKey;
    if ((ctrl && e.key.toLowerCase() === "p") || e.key === "PrintScreen") {
      e.preventDefault();
      onViolation(V.PRINT_SHORTCUT);
    }
  };

  doc.addEventListener("copy", onCopyLike);
  doc.addEventListener("cut", onCopyLike);
  doc.addEventListener("paste", onCopyLike);
  doc.addEventListener("contextmenu", onContext);
  doc.addEventListener("keydown", onKeyDown);
  return () => {
    doc.removeEventListener("copy", onCopyLike);
    doc.removeEventListener("cut", onCopyLike);
    doc.removeEventListener("paste", onCopyLike);
    doc.removeEventListener("contextmenu", onContext);
    doc.removeEventListener("keydown", onKeyDown);
  };
}
