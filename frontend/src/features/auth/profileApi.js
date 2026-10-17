import { request } from "../../shared/api/httpClient.js";

export const profileApi = {
  me: () => request("/api/auth/me"),

  changePassword: (current_password, new_password) =>
    request("/api/auth/password", { method: "POST", json: { current_password, new_password } }),
};