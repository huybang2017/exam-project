const LOCALE = "vi-VN";

export const formatDateTime = (iso) => (iso ? new Date(iso).toLocaleString(LOCALE) : "–");

/** 125 -> "02:05" */
export function formatMmSs(totalSeconds) {
  const s = Math.max(0, Math.floor(totalSeconds));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

/**
 * Đổi ISO (giờ UTC) sang chuỗi mà <input type="datetime-local"> hiểu được.
 * datetime-local luôn hiển thị theo giờ địa phương nên ta cũng dùng giờ địa phương khi gửi đi.
 */
export function toLocalInputValue(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n) => String(n).padStart(2, "0");
  return (
    `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` + `T${pad(d.getHours())}:${pad(d.getMinutes())}`
  );
}

/**
 * Ngược lại: chuỗi của datetime-local -> ISO UTC để gửi API.
 * Server luôn hiểu mọi mốc thời gian là UTC (xem schemas/common.py).
 */
export function toIsoUtc(localValue) {
  if (!localValue) return null;
  const d = new Date(localValue);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}