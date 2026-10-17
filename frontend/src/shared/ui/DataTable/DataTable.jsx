import { useId, useMemo, useState } from "react";
import { cx } from "../../lib/cx.js";
import Button from "../Button/Button.jsx";
import EmptyState from "../EmptyState/EmptyState.jsx";
import styles from "./DataTable.module.css";

/**
 * Bảng dữ liệu điều khiển bằng cấu hình cột.
 * columns: [{ key, header, render?: (row) => node, align?, sortable?: boolean }]
 * Không có render thì hiển thị row[key] ("–" khi null/rỗng).
 * Cột sortable sắp xếp ngay trên client; nếu API đã trả sẵn trang dữ liệu thì dùng phân trang bên ngoài.
 */
export default function DataTable({ columns, rows, getRowKey, emptyText = "Không có dữ liệu", initialSort }) {
  const [sort, setSort] = useState(initialSort || null);
  const sortId = useId();

  const sorted = useMemo(() => {
    if (!sort) return rows;
    const column = columns.find((c) => c.key === sort.key);
    if (!column?.sortable) return rows;
    const dir = sort.dir === "asc" ? 1 : -1;
    return [...rows].sort((a, b) => {
      const av = column.sortValue ? column.sortValue(a) : a[sort.key];
      const bv = column.sortValue ? column.sortValue(b) : b[sort.key];
      if (av == null) return 1;
      if (bv == null) return -1;
      return (av > bv ? 1 : av < bv ? -1 : 0) * dir;
    });
  }, [rows, columns, sort]);

  const toggleSort = (key) =>
    setSort((s) => (s?.key === key ? (s.dir === "asc" ? { key, dir: "desc" } : null) : { key, dir: "asc" }));

  if (rows.length === 0) return <EmptyState title={emptyText} />;
  return (
    <div className={styles.wrap}>
      <table className={styles.table}>
        <thead>
          <tr>
            {columns.map((c) => (
              <th
                key={c.key}
                style={{ textAlign: c.align }}
                aria-sort={sort?.key === c.key ? (sort.dir === "asc" ? "ascending" : "descending") : undefined}
              >
                {c.sortable ? (
                  <button type="button" id={`${sortId}-${c.key}`} className={styles.sortButton} onClick={() => toggleSort(c.key)}>
                    {c.header}
                    <span className={styles.sortMark}>{sort?.key === c.key ? (sort.dir === "asc" ? "▲" : "▼") : "↕"}</span>
                  </button>
                ) : (
                  c.header
                )}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {sorted.map((row) => (
            <tr key={getRowKey(row)}>
              {columns.map((c) => (
                <td key={c.key} style={{ textAlign: c.align }}>
                  {c.render ? c.render(row) : (row[c.key] ?? "–")}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Thanh phân trang dùng chung cho các API trả { total, items }. */
export function Pagination({ total, limit, page, onPageChange, className }) {
  const pages = Math.max(1, Math.ceil(total / limit));
  if (pages <= 1) return null;
  const from = (page - 1) * limit + 1;
  const to = Math.min(total, page * limit);
  return (
    <div className={cx(styles.pagination, className)}>
      <span className="muted">
        {from}–{to} trên {total}
      </span>
      <div className={styles.pagerButtons}>
        <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => onPageChange(page - 1)}>
          Trước
        </Button>
        <span className="muted">
          {page} / {pages}
        </span>
        <Button variant="secondary" size="sm" disabled={page >= pages} onClick={() => onPageChange(page + 1)}>
          Sau
        </Button>
      </div>
    </div>
  );
}