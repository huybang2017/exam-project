import { request } from "../../shared/api/httpClient.js";

export const examsApi = {
  list: () => request("/api/exams"),

  detail: (id) => request(`/api/exams/${id}`),

  create: (payload) => request("/api/exams", { method: "POST", json: payload }),

  update: (id, payload) => request(`/api/exams/${id}`, { method: "PUT", json: payload }),

  publish: (examId) => request(`/api/exams/${examId}/publish`, { method: "POST" }),

  remove: (examId) => request(`/api/exams/${examId}`, { method: "DELETE" }),
};
