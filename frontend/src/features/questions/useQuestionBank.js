import { useCallback, useState } from "react";
import { useDebouncedCallback } from "../../shared/hooks/useDebouncedCallback.js";
import { usePagination } from "../../shared/hooks/usePagination.js";
import { questionsApi } from "./questionsApi.js";

const SEARCH_DELAY_MS = 350;

/**
 * Kho câu hỏi: ô tìm kiểu (debounce) + phân trang.
 * Trả về state để trang chỉ việc render, không tự gọi API.
 */
export function useQuestionBank() {
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");

  const page = usePagination(
    (current, limit) => questionsApi.list({ q: query || undefined, skip: (current - 1) * limit, limit }),
    { limit: 20, deps: [query] }
  );

  const applySearch = useDebouncedCallback(
    (text) => {
      setQuery(text);
      page.first(); // từ khoá mới thì luôn về trang đầu, nếu không có thể rơi vào trang trống
    },
    SEARCH_DELAY_MS
  );

  const onSearch = useCallback(
    (text) => {
      setSearch(text);
      applySearch.call(text);
    },
    [applySearch]
  );

  return { ...page, search, onSearch };
}