/**
 * Request bodies and queries from the server's OpenAPI document (`pnpm gen:api`).
 * The server declares no response schemas yet, so response types are still written by hand.
 */
import type { paths } from "../openapi.gen.ts";

export type Body<P extends keyof paths, M extends keyof paths[P]> = paths[P][M] extends { requestBody?: { content: { "application/json": infer B } } } ? B : never;
