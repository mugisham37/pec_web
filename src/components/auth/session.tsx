"use client";

import { getAccessInfo } from "@/data/remote/access";
import { useQuery as useServerQuery } from "@tanstack/react-query";
import {
  createContext,
  Fragment,
  useContext,
  useMemo,
  type ReactNode,
} from "react";
import { AccessDenied } from "@/components/auth/access-denied";
import { NoAccess } from "@/components/blocks/states";
import { ROLE_LABELS, type User } from "@/domain/people";
import {
  check,
  type Action,
  type CanContext,
  type Check,
  type Module,
} from "@/domain/permissions";
import { signOut } from "@/data/api/auth";
import { loadMe } from "@/data/remote/me";
import { ApiError } from "@/data/http/errors";

type Session = {
  /** Signed-in user. Null while loading or signed out. */
  user: User | null;
  /** "loading" until `GET /me` answers. */
  status: "loading" | "signed-in" | "signed-out";
  signOut: () => void;
};
const SessionContext = createContext<Session | null>(null);

/** Signed-in user from `GET /me`; also installs the server's effective permissions for `check()`. */
function useServerUser() {
  const me = useServerQuery({
    queryKey: ["me"],
    queryFn: loadMe,
    // Field apps open without signal: ask anyway, the service worker has the last answer.
    networkMode: typeof location !== "undefined" && location.pathname.startsWith("/field") ? "always" : "online",
    // 401 means signed out; anything else with nothing cached goes to the error boundary.
    throwOnError: (e, q) => q.state.data === undefined && !(e instanceof ApiError && e.code === "forbidden"),
  });
  return { user: me.data ?? null, loading: me.isPending };
}

/** Current user from the server. Wrap every signed-in page. */
export function SessionProvider({ children }: { children: ReactNode }) {
  const { user, loading } = useServerUser();
  const status = loading ? "loading" : user ? "signed-in" : "signed-out";
  const value = useMemo<Session>(() => ({ user, status, signOut }), [user, status]);
  // Keyed by user: switching user (sign-in) remounts pages so every query refetches as them.
  return (
    <SessionContext.Provider value={value}>
      <Fragment key={user?.id ?? status}>{children}</Fragment>
    </SessionContext.Provider>
  );
}

export function useSession(): Session {
  const s = useContext(SessionContext);
  if (!s) throw new Error("useSession must be used inside <SessionProvider>");
  return s;
}

/** Full check result, for disabled-button tooltips ("Above your 2,000,000 limit"). */
export function useCheck(
  module: Module,
  action: Action = "view",
  ctx?: CanContext,
): Check {
  const { user } = useSession();
  return user
    ? check(user, module, action, ctx)
    : { ok: false, reason: "inactive" };
}
export function useCan(
  module: Module,
  action: Action = "view",
  ctx?: CanContext,
): boolean {
  return useCheck(module, action, ctx).ok;
}

/** Renders children only when allowed; `fallback` otherwise (default nothing). */
export function Can({
  module,
  action = "view",
  ctx,
  fallback = null,
  children,
}: {
  module: Module;
  action?: Action;
  ctx?: CanContext;
  fallback?: ReactNode;
  children: ReactNode;
}) {
  return useCan(module, action, ctx) ? children : fallback;
}

/** "Diane Kamanzi (Finance manager)": who to ask for access to a module. */
export function useAccessOwner(module: Module): string | undefined {
  const owner = useServerQuery({ queryKey: ["access-owner", module], queryFn: () => getAccessInfo(module) }).data?.owner;
  return owner ? `${owner.name} (${ROLE_LABELS[owner.role]})` : undefined;
}

/** Page guard: children when allowed, otherwise NoAccess naming who to ask. */
export function RequirePermission({
  module,
  action = "view",
  ctx,
  children,
}: {
  module: Module;
  action?: Action;
  ctx?: CanContext;
  children: ReactNode;
}) {
  const result = useCheck(module, action, ctx);
  if (result.ok) return children;
  if (result.reason === "expired")
    return (
      <NoAccess
        size="page"
        title="Your access has ended"
        description="Your auditor access period is over. Ask the CEO to extend it."
      />
    );
  return <AccessDenied module={module} />;
}
