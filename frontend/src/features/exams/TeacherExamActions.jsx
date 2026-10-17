import { Link } from "react-router-dom";
import { useAction } from "../../shared/hooks/useAction.js";
import { Button } from "../../shared/ui";
import { examsApi } from "./examsApi.js";

/**
 * Nút hành động của giáo viên/admin trên một đề:
 * Sửa, Xoá, Công bố (nếu còn là bản nháp), Xem phòng thi, Bảng điểm.
 */
export default function TeacherExamActions({ exam, onChanged, onError, onEdit, onDelete }) {
  const { run: publish, loading } = useAction(async () => {
    try {
      await examsApi.publish(exam.id);
      onChanged?.();
    } catch (error) {
      onError?.(error);
    }
  });

  return (
    <>
      <Button variant="secondary" onClick={() => onEdit?.(exam)}>
        Sửa
      </Button>
      {!exam.is_published && (
        <Button loading={loading} onClick={publish}>
          Công bố
        </Button>
      )}
      <Button as={Link} to={`/rooms?examId=${exam.id}`} variant="secondary">
        Tạo phòng
      </Button>
      <Button as={Link} to={`/exams/${exam.id}/results`} variant="secondary">
        Bảng điểm
      </Button>
      <Button variant="danger" onClick={() => onDelete?.(exam)}>
        Xoá
      </Button>
    </>
  );
}