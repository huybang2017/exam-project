import { request } from "../../shared/api/httpClient.js";

export const attemptsApi = {
  list: () => request("/api/attempts"),

  start: (examId) => request(`/api/exams/${examId}/attempts`, { method: "POST" }),

  detail: (attemptId) => request(`/api/attempts/${attemptId}`),

  saveAnswers: (attemptId, answers) =>
    request(`/api/attempts/${attemptId}/answers`, { method: "PUT", json: { answers } }),

  submit: (attemptId) => request(`/api/attempts/${attemptId}/submit`, { method: "POST" }),

  result: (attemptId) => request(`/api/attempts/${attemptId}/result`),

  /** Xem lại từng câu kèm đáp án đúng - chỉ có sau khi nộp bài. */
  review: (attemptId) => request(`/api/attempts/${attemptId}/review`),
};
