import { request } from "../../shared/api/httpClient.js";

/** Kho câu hỏi: chỉ giáo viên/admin được dùng (backend cũng chặn ở tầng API). */
export const questionsApi = {
  list: ({ q, skip = 0, limit = 20 } = {}) =>
    request(`/api/questions?skip=${skip}&limit=${limit}${q ? `&q=${encodeURIComponent(q)}` : ""}`),

  get: (id) => request(`/api/questions/${id}`),

  create: (payload) => request("/api/questions", { method: "POST", json: payload }),

  update: (id, payload) => request(`/api/questions/${id}`, { method: "PUT", json: payload }),

  remove: (id) => request(`/api/questions/${id}`, { method: "DELETE" }),
};