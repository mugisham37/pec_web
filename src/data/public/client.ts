/** Axios instances for the public and account surfaces (plan §3.2). The staff one is `data/http`. */
import axios, { AxiosError, type AxiosInstance } from "axios";
import { newKey, toMoney } from "../http/client.ts";
import { ApiError, problemToError } from "../http/errors.ts";
import type { Amounts } from "../http/api-types.ts";
import { botToken } from "../../lib/turnstile.ts";

export { newKey, toMoney, ApiError };
export type { Page } from "../http/client.ts";

/** Company slug; unset works while there is only one active company (contact form aside). */
export const COMPANY = process.env.NEXT_PUBLIC_COMPANY_SLUG || undefined;

const cookie = (name: string) =>
  typeof document === "undefined" ? undefined : document.cookie.split("; ").find((c) => c.startsWith(`${name}=`))?.slice(name.length + 1);

export function surface(baseURL: string, opts: { csrfCookie?: string; on401?: () => void } = {}): AxiosInstance {
  const client = axios.create({ baseURL, withCredentials: true, timeout: 30_000, headers: COMPANY ? { "x-company": COMPANY } : {} });
  client.interceptors.request.use((config) => {
    config.headers.set("x-request-id", newKey());
    const csrf = opts.csrfCookie && cookie(opts.csrfCookie);
    if (csrf && config.method !== "get") config.headers.set("x-csrf-token", decodeURIComponent(csrf));
    if (config.idempotencyKey) config.headers.set("Idempotency-Key", config.idempotencyKey);
    return config;
  });
  client.interceptors.response.use(undefined, (error: unknown) => {
    if (!(error instanceof AxiosError)) throw error;
    // The account guard answers 401 or 403 "Sign in first." without a session.
    const detail = (error.response?.data as { detail?: string } | undefined)?.detail;
    if (error.response?.status === 401 || detail === "Sign in first.") opts.on401?.();
    if (error.response?.status === 404) throw new ApiError("We couldn't find that.", "not-found");
    throw problemToError(error.response?.data);
  });
  return client;
}

export const publicHttp = surface("/api/public/v1");

/** The waiting room, seat holds and orders carry a Turnstile token (no-op without a site key). */
publicHttp.interceptors.request.use(async (config) => {
  if (config.method === "post" && /^\/(queue\/|checkout\/(hold|orders)$)/.test(config.url ?? "")) {
    const token = await botToken();
    if (token) config.headers.set("x-turnstile-token", token);
  }
  return config;
});

/** GET returning the body. */
export const read = async <T>(client: AxiosInstance, url: string, params?: object) => (await client.get<T>(url, { params })).data;
/** POST with an idempotency key, returning the body. */
export const send = async <T = void>(client: AxiosInstance, url: string, body?: unknown, idempotencyKey = newKey()) =>
  (await client.post<T>(url, body, { idempotencyKey })).data;

/** Money arrives as digit strings (bigint). Converts the named fields of a row. */
export const money = <T extends object, K extends keyof T>(row: T, ...keys: K[]) => toMoney(row, ...keys) as unknown as Amounts<T, K>;
