import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { IS_API } from "@/data/api/source";
import type { Module, RoleGrants } from "@/domain/permissions";

async function Guard({ module }: { module?: Module }) {
  const session = (await cookies()).get("pec_session");
  if (!session) redirect("/sign-in");
  if (!module) return null;
  const res = await fetch(`${process.env.API_ORIGIN ?? "http://localhost:4000"}/api/v1/me`, {
    headers: { cookie: `pec_session=${session.value}` },
    cache: "no-store",
  }).catch(() => null);
  if (res?.status === 401) redirect("/sign-in");
  // An unreachable or failing server is the screen's error to show; the API still enforces access.
  if (!res?.ok) return null;
  const { permissions } = (await res.json()) as { permissions: RoleGrants | null };
  if (permissions && (permissions[module]?.level ?? "none") === "none") redirect("/403");
  return null;
}

/**
 * Api mode: server-side redirect to sign-in (no session cookie) or /403 (module denied).
 * A sibling of the page, so the static shell still prerenders. Demo mode renders nothing.
 */
export function ServerGuard({ module }: { module?: Module }) {
  return IS_API ? (
    <Suspense>
      <Guard module={module} />
    </Suspense>
  ) : null;
}
