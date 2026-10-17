import { useCallback, useState } from "react";

/**
 * Bọc một thao tác ghi (đăng nhập, tạo đề, xoá, ...) để có sẵn trạng thái loading/error.
 *
 * Có hai cách gọi, chọn theo nơi hiển thị lỗi:
 * - run(...args): KHÔNG ném lỗi; trả về kết quả hoặc undefined nếu lỗi (lỗi nằm ở `error`).
 *   Phù hợp form tự hiển thị `error`.
 * - execute(...args): vẫn cập nhật `error` nhưng ném lại lỗi để dùng với try/catch.
 *   Phải dùng execute (không phải run) khi muốn `catch` để báo lỗi/ngăn toast "thành công" giả.
 */
export function useAction(fn) {
  const [state, setState] = useState({ loading: false, error: null });

  const execute = useCallback(
    async (...args) => {
      setState({ loading: true, error: null });
      try {
        const result = await fn(...args);
        setState({ loading: false, error: null });
        return result;
      } catch (error) {
        setState({ loading: false, error });
        throw error;
      }
    },
    [fn]
  );

  const run = useCallback(
    async (...args) => {
      try {
        return await execute(...args);
      } catch {
        return undefined;
      }
    },
    [execute]
  );

  const reset = useCallback(() => setState({ loading: false, error: null }), []);
  return { run, execute, reset, ...state };
}
