"use client";

import { getAccessInfo } from "@/data/remote/access";
import { useQuery as useServerQuery } from "@tanstack/react-query";
import {
  createContext,
  Fragment,
  useContext,
  useMemo,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { AccessDenied } from "@/components/auth/access-denied";
import { NoAccess } from "@/components/blocks/states";
import { ROLE_LABELS, type User } from "@/domain/people";
import {
  check,
  moduleDepartment,
  moduleOwnerRole,
  type Action,
  type CanContext,
  type Check,
  type Module,
} from "@/domain/permissions";
import { useDb } from "@/data/api/use-query";
import { signOut } from "@/data/api/auth";
import { IS_API } from "@/data/api/source";
import { loadMe } from "@/data/remote/me";
import {
  getServerSessionUserId,
  getSessionUserId,
  setViewAs,
  subscribeSession,
} from "@/data/session";
import { ApiError } from "@/data/http/errors";

type Session = {
  /** Signed-in user (or the "View as" user in dev). Null while loading or signed out. */
  user: User | null;
  /** "loading" during SSR/hydration, before the browser session is read. */
  status: "loading" | "signed-in" | "signed-out";
  /** Dev only: act as another user. */
  viewAs: (userId: string) => void;
  signOut: () => void;
};
const SessionContext = createContext<Session | null>(null);

/** Signed-in user from `GET /me`; also installs the server's effective permissions for `check()`. */
function useServerUser() {
  const me = useServerQuery({
    queryKey: ["me"],
    queryFn: loadMe,
    enabled: IS_API,
    // 401 means signed out; anything else with nothing cached goes to the error boundary.
    throwOnError: (e, q) => q.state.data === undefined && !(e instanceof ApiError && e.code === "forbidden"),
  });
  return { user: me.data ?? null, loading: me.isPending };
}

/** Current user (demo store, or the server when NEXT_PUBLIC_DATA_SOURCE=api). Wrap every signed-in page. */
export function SessionProvider({ children }: { children: ReactNode }) {
  const userId = useSyncExternalStore(
    subscribeSession,
    getSessionUserId,
    getServerSessionUserId,
  );
  const db = useDb();
  const server = useServerUser();
  const demoUser =
    (userId &&
      db.users.find((u) => u.id === userId && u.status !== "suspended")) ||
    null;
  const user = IS_API ? server.user : demoUser;
  const loading = IS_API ? server.loading : userId === undefined;
  const status = loading ? "loading" : user ? "signed-in" : "signed-out";
  const value = useMemo<Session>(
    () => ({ user, status, viewAs: IS_API ? () => {} : setViewAs, signOut }),
    [user, status],
  );
  // Keyed by user: switching user (sign-in, View as) remounts pages so every query refetches as them.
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
  useDb(); // re-render when roles change (S55 edits apply live)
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
  const db = useDb();
  const role = moduleOwnerRole(module);
  const dept = moduleDepartment(module);
  const server = useServerQuery({ queryKey: ["access-owner", module], queryFn: () => getAccessInfo(module), enabled: IS_API });
  if (IS_API) {
    const o = server.data?.owner;
    return o ? `${o.name} (${ROLE_LABELS[o.role]})` : undefined;
  }
  const owner = db.users.find(
    (u) =>
      u.role === role &&
      u.status === "active" &&
      (!dept || u.department === dept),
  );
  return owner
    ? `${owner.name} (${owner.title ?? ROLE_LABELS[owner.role]})`
    : undefined;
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
