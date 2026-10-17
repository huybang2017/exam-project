import { request } from "../../shared/api/httpClient.js";

export const roomsApi = {
  list: () => request("/api/rooms"),

  get: (id) => request(`/api/rooms/${id}`),

  create: (examId, payload) => request(`/api/rooms?exam_id=${examId}`, { method: "POST", json: payload }),

  update: (id, payload) => request(`/api/rooms/${id}`, { method: "PUT", json: payload }),

  setMembers: (id, userIds) => request(`/api/rooms/${id}/members`, { method: "PUT", json: { user_ids: userIds } }),

  open: (id) => request(`/api/rooms/${id}/open`, { method: "POST" }),

  close: (id) => request(`/api/rooms/${id}/close`, { method: "POST" }),

  remove: (id) => request(`/api/rooms/${id}`, { method: "DELETE" }),

  join: (code) => request("/api/rooms/join", { method: "POST", json: { code } }),

  results: (id) => request(`/api/rooms/${id}/results`),

  downloadCsv: (id) => request(`/api/rooms/${id}/results.csv`, { blob: true }),

  startAttempt: (id) => request(`/api/rooms/${id}/attempts`, { method: "POST" }),
};

/** Danh sách sinh viên để giáo viên gán vào phòng (giáo viên không cần quyền admin). */
export const studentsApi = {
  list: () => request("/api/users/students?limit=500"),
};