import { isServer, QueryClient } from "@tanstack/react-query";
import { ApiError } from "../http/errors.ts";
import { onServerWrite } from "../http/client.ts";
import { IS_API } from "./source.ts";

const make = () => {
  const client = new QueryClient({
    defaultOptions: {
      queries: {
        // Demo keeps its injected failures visible; the server gets one more go on network errors.
        retry: (count, error) => IS_API && count < 1 && error instanceof ApiError && error.code === "network",
        refetchOnWindowFocus: IS_API,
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
