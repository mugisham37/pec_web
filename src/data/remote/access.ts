/** Server implementation of `demo/access.ts`: same exports, same signatures. See docs/integration-B0.md. */
import type { User } from "../../domain/people.ts";
import type { Module } from "../../domain/permissions.ts";
import type * as demo from "../demo/access.ts";
import { http } from "../http/client.ts";
import { allowed } from "./pages.ts";

// Demo-store helpers: components use `getAccessInfo` in api mode.
export const accessOwner: typeof demo.accessOwner = () => undefined;
export const lastAccessRequest: typeof demo.lastAccessRequest = () => undefined;

type Owner = Pick<User, "id" | "name" | "email" | "role">;
const base = (module: Module) => `/access/${encodeURIComponent(module)}`;
const ownerOf = (module: Module) => allowed<Owner | undefined>(http.get<Owner>(`${base(module)}/owner`).then((r) => r.data), undefined);

/** Api mode: who can grant the module, and when I last asked. */
export async function getAccessInfo(module: Module) {
  const [owner, latest] = await Promise.all([
    ownerOf(module),
    http.get<{ request: { at: string } | null }>(`${base(module)}/requests/latest`),
  ]);
  return { owner, requestedAt: latest.data.request?.at };
}

export const requestAccess: typeof demo.requestAccess = async (module, message) => {
  await http.post(`${base(module)}/requests`, { message: message.trim() });
  return (await ownerOf(module)) as User;
};
