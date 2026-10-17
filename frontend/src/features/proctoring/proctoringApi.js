import { request } from "../../shared/api/httpClient.js";

export const proctoringApi = {
  /** Cấu hình giám sát của đề (thí sinh và giáo viên đều đọc được). */
  getSettings: (examId) => request(`/api/exams/${examId}/proctoring`),

  saveSettings: (examId, settings) => request(`/api/exams/${examId}/proctoring`, { method: "PUT", json: settings }),

  /** Báo một vi phạm. image (Blob JPEG, không bắt buộc) là ảnh bằng chứng chụp lúc đó. */
  report: (attemptId, { type, detail = "", image = null }) => {
    const formData = new FormData();
    formData.append("type", type);
    formData.append("detail", detail);
    if (image) formData.append("image", image, "frame.jpg");
    return request(`/api/attempts/${attemptId}/violations`, { method: "POST", formData });
  },

  examSummary: (examId) => request(`/api/exams/${examId}/violations`),

  attemptViolations: (attemptId) => request(`/api/attempts/${attemptId}/violations`),

  /** Ảnh bằng chứng cần header Authorization nên lấy bằng fetch rồi đổi thành Blob. */
  evidence: (violationId) => request(`/api/violations/${violationId}/evidence`, { blob: true }),
};
