import axios from "axios";
import { storage } from "../lib/storage";

const api = axios.create({
  baseURL:
    import.meta.env.MODE === "production"
      ? "https://ascend-gyxk.onrender.com/api"
      : import.meta.env.VITE_API_URL || "https://ascend-gyxk.onrender.com/api",
  timeout: 70000, // 70s — accommodates Render free-tier cold-start (~60s)
  adapter: "fetch",
  // Spring can restore a browser session before checking the bearer token.
  withCredentials: false,
  fetchOptions: { cache: "no-store" },
  headers: {
    "Content-Type": "application/json",
  },
});

export const AUTH_EXPIRED_EVENT = "ascend_auth_expired";
export const TOKEN_KEY = "ascend_verified_token";
let sessionToken = null;

export function setSessionToken(token) {
  sessionToken = token;
}

api.interceptors.request.use(async (config) => {
  if (config.url === "/auth/register-oauth") return config;

  if ((config.url === "/users/me" || config.url === "/auth/logout") && config.candidateToken) {
    config.headers.Authorization = `Bearer ${config.candidateToken}`;
    return config;
  }

  const token = sessionToken;
  if (!token || token !== await storage.get(TOKEN_KEY) || token !== sessionToken) {
    throw new axios.CanceledError("Ascend session changed.");
  }
  config.ascendSessionToken = token;
  config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  async (response) => {
    const token = response.config.ascendSessionToken;
    if (token && (token !== await storage.get(TOKEN_KEY) || token !== sessionToken)) {
      throw new axios.CanceledError("Ascend session changed.");
    }
    return response;
  },
  async (error) => {
    const token = error.config?.ascendSessionToken;
    if (error.response?.status === 401 && token && token === sessionToken) {
      window.dispatchEvent(new CustomEvent(AUTH_EXPIRED_EVENT, { detail: token }));
    }

    return Promise.reject(error);
  }
);

export default api;
