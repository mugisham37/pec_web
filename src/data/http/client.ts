/** The one Axios instance for pec_server. Used only by `src/data/remote/*` (and session/search/live badges). */
import axios, { AxiosError } from "axios";
import { ApiError, problemToError } from "./errors.ts";
import { noteVersions } from "./versions.ts";

export { ApiError, toMoney } from "./errors.ts";

declare module "axios" {
  interface AxiosRequestConfig {
    /** Sent as `Idempotency-Key`. One `newKey()` per user action; pass the same one when retrying it. */
    idempotencyKey?: string;
  }
}

export type Page<T> = { items: T[]; nextCursor: string | null; total?: number };
export type PageParams = { cursor?: string; limit?: number; sort?: string };

/** Not crypto.randomUUID: that needs a secure context, and phones test over plain http on the LAN. */
export const newKey = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}${Math.random().toString(36).slice(2, 10)}`;

export const http = axios.create({ baseURL: "/api/v1", withCredentials: true, timeout: 30_000 });

const writeListeners = new Set<() => void>();
/** Runs after every successful write; the query client uses it to refetch. */
export function onServerWrite(fn: () => void) {
  writeListeners.add(fn);
  return () => void writeListeners.delete(fn);
}

const cookie = (name: string) =>
  typeof document === "undefined" ? undefined : document.cookie.split("; ").find((c) => c.startsWith(`${name}=`))?.slice(name.length + 1);
const isRead = (method?: string) => ["get", "head", "options"].includes((method ?? "get").toLowerCase());
const AUTH_PAGES = /^\/(sign-in|forgot-password|reset-password|invite)(\/|$)/;

http.interceptors.request.use((config) => {
  config.headers.set("x-request-id", newKey());
  const csrf = cookie("pec_csrf");
  if (!isRead(config.method) && csrf) config.headers.set("x-csrf-token", decodeURIComponent(csrf));
  if (config.idempotencyKey) config.headers.set("Idempotency-Key", config.idempotencyKey);
  return config;
});

http.interceptors.response.use(
  (res) => {
    noteVersions(res.data);
    if (!isRead(res.config.method)) for (const fn of writeListeners) fn();
    return res;
  },
  (error: unknown) => {
    if (!(error instanceof AxiosError)) throw error;
    const { response, config } = error;
    // No session refresh: the server's sessions are sliding cookies (A2).
    if (response?.status === 401 && !config?.url?.startsWith("/auth/") && typeof window !== "undefined" && !AUTH_PAGES.test(location.pathname)) {
      location.assign(`/sign-in?next=${encodeURIComponent(location.pathname + location.search)}`);
      throw new ApiError("You're signed out. Sign in again.", "forbidden");
    }
    throw problemToError(response?.data);
  },
);
