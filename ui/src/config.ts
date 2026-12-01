const raw: string =
  (import.meta.env.VITE_API_BASE_URL as string | undefined) ??
  (import.meta.env.REACT_APP_API_BASE_URL as string | undefined) ??
  "http://127.0.0.1:8000";

export const API_BASE_URL: string = raw.replace(/\/+$/, "");
export const POLL_INTERVAL_MS = 3000;
