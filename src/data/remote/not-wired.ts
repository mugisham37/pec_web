import { ApiError } from "../http/errors.ts";

/** Placeholder body until a module is connected to pec_server. */
export const notWired = (): Promise<never> => Promise.reject(new ApiError("not wired", "network"));
