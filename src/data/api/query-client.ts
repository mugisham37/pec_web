import { isServer, QueryClient } from "@tanstack/react-query";
import { ApiError } from "../http/errors.ts";
import { onServerWrite } from "../http/client.ts";

const make = () => {
  const client = new QueryClient({
    defaultOptions: {
      queries: {
        // One more go on network errors.
        retry: (count, error) => count < 1 && error instanceof ApiError && error.code === "network",
        refetchOnWindowFocus: true,
        // "always": offline handling is the app's (banner, receipt queue), not the cache's.
        networkMode: "always",
      },
      mutations: { retry: false, networkMode: "always" },
    },
  });
  // shortcut: any server write refetches every mounted query; map keys per resource if that gets slow.
  if (!isServer) onServerWrite(() => void client.invalidateQueries());
  return client;
};

let browser: QueryClient | undefined;
export const getQueryClient = () => (isServer ? make() : (browser ??= make()));
