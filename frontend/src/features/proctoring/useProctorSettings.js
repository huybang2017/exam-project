import { useAsync } from "../../shared/hooks/useAsync.js";
import { proctoringApi } from "./proctoringApi.js";

/** Cấu hình giám sát của một đề; data = { enabled, require_camera, require_fullscreen, max_violations }. */
export function useProctorSettings(examId) {
  return useAsync(() => proctoringApi.getSettings(examId), [examId]);
}
