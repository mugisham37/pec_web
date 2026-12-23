/**
 * Types from the server's OpenAPI document (`pnpm gen:api`). Responses exist for routes marked `@Returns`
 * on the server (pec_server shared/openapi-response.ts); the rest are still written by hand in data/contracts.
 */
import type { paths } from "../openapi.gen.ts";

export type Body<P extends keyof paths, M extends keyof paths[P]> = paths[P][M] extends { requestBody?: { content: { "application/json": infer B } } } ? B : never;

export type Response<P extends keyof paths, M extends keyof paths[P]> = paths[P][M] extends { responses: infer R }
  ? R extends { 200: { content: { "application/json": infer B } } }
    ? B
    : R extends { 201: { content: { "application/json": infer B } } }
      ? B
      : never
  : never;

/** What a GET answers: `Got<"/api/v1/approvals">`. */
export type Got<P extends keyof paths> = paths[P] extends { get: { responses: { 200: { content: { "application/json": infer B } } } } } ? B : never;

/** Money travels as digit strings; the named fields are numbers once `money()` has run. */
export type Amounts<T, K extends keyof T> = { [P in keyof T]: P extends K ? Exclude<T[P], string> | number : T[P] };
