import { useCallback, useState } from "react";
import { useAsync } from "./useAsync.js";

/**
 * Quản lý trang hiện tại cho các API trả { total, items }.
 * `load(page, limit)` được gọi lại mỗi khi page đổi; page bắt đầu từ 1.
 */
export function usePagination(load, { limit = 20, initialPage = 1, deps = [] } = {}) {
  const [page, setPage] = useState(initialPage);
  // `deps`: các giá trị khác ngoài trang mà `load` phụ thuộc (vd. từ khoá tìm kiếm). Thiếu chúng thì đổi
  // từ khoá khi đang ở trang 1 sẽ không tải lại vì page/limit không đổi.
  const query = useAsync(() => load(page, limit), [page, limit, ...deps]);

  const total = query.data?.total ?? 0;
  const items = query.data?.items ?? [];
  const pages = Math.max(1, Math.ceil(total / limit));

  const goTo = useCallback(
    (next) => setPage(Math.min(Math.max(1, Math.round(next)), pages)),
    [pages]
  );
  const first = useCallback(() => setPage(1), []);

  return { page, pages, total, limit, items, loading: query.loading, error: query.error, reload: query.reload, goTo, first };
}