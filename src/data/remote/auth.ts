/** Server implementation of `data/contracts/auth.ts`. See docs/integration-B0.md. */
import type { User } from "../../domain/people.ts";
import type * as contract from "../contracts/auth.ts";
import { ApiError, http } from "../http/client.ts";

const NEXT = "pec:auth:next";

type SignedIn = { status: "ok"; next: string; mfaEnrolmentRequired: boolean; backupLeft?: number };

/** Where to land: `?next=`, else my start page, else the role's home the server picked. */
async function landing(r: SignedIn, next?: string) {
  if (r.mfaEnrolmentRequired) return "/profile/security";
  if (next) return r.next;
  // Platform users have no preferences (403).
  return http.get<{ display: { startPage: string } }>("/me/preferences").then(
    (p) => p.data.display.startPage,
    () => r.next,
  );
}

export const pendingSignIn: typeof contract.pendingSignIn = async () => {
  try {
    const { data } = await http.get<{ maskedEmail: string }>("/auth/2fa/pending");
    return { email: data.maskedEmail };
  } catch (e) {
    if (e instanceof ApiError && e.code === "not-found") return null;
    throw e;
  }
};

/** `keep` is ignored: the server's sessions are always 12h idle / 30 days. */
export const signIn: typeof contract.signIn = async (email, password, _keep, next) => {
  const { data } = await http.post<
    SignedIn | { status: "2fa" } | { status: "invalid"; triesLeft: number } | { status: "locked"; until: number | string } | { status: "deactivated" }
  >("/auth/sign-in", { email, password, next });
  if (data.status === "2fa") {
    sessionStorage.setItem(NEXT, next ?? "");
    return { status: "verify" };
  }
  if (data.status === "locked") return { status: "locked", until: new Date(data.until).getTime() };
  if (data.status !== "ok") return data;
  return { status: "ok", to: await landing(data, next) };
};

export const verifyCode: typeof contract.verifyCode = async (code, trust, backup = false) => {
  const next = sessionStorage.getItem(NEXT) || undefined;
  const { data } = await http.post<SignedIn | { status: "invalid" } | { status: "expired" }>("/auth/2fa/verify", { code, trust, backup, next });
  if (data.status !== "ok") return data;
  sessionStorage.removeItem(NEXT);
  return { status: "ok", to: await landing(data, next), backupLeft: data.backupLeft };
};

/** The server answers the same whether or not the account exists; the link only goes by email. */
export const requestPasswordReset: typeof contract.requestPasswordReset = async (email) => {
  await http.post("/auth/password/forgot", { email });
  return { token: "" };
};

export const checkResetToken: typeof contract.checkResetToken = async (token) => {
  const { data } = await http.get<{ valid: boolean; email?: string }>(`/auth/password/reset/${encodeURIComponent(token)}`);
  return data.valid ? { status: "valid", email: data.email! } : { status: "expired" };
};

export const resetPassword: typeof contract.resetPassword = async (token, password) => {
  await http.post("/auth/password/reset", { token, password });
};

export const checkInvite: typeof contract.checkInvite = async (token) => {
  const { data } = await http.get<{ expired: boolean; name: string; email: string; role: string }>(`/auth/invites/${encodeURIComponent(token)}`);
  if (data.expired) return { status: "expired" };
  const user = { id: "", slug: "", createdAt: "", name: data.name, email: data.email, role: data.role, phone: "", title: "", status: "invited" as const, mfa: false };
  return { status: "valid", user: user as User };
};

export const acceptInvite: typeof contract.acceptInvite = async (token, input) => {
  const { data } = await http.post<SignedIn>(`/auth/invites/${encodeURIComponent(token)}/accept`, {
    name: input.name.trim(),
    phone: input.phone.trim() || undefined,
    password: input.password,
  });
  return { to: data.mfaEnrolmentRequired ? "/profile/security" : data.next };
};

export const signOut: typeof contract.signOut = () => {
  // Full navigation so no cached server data survives into the next session.
  void http.post("/auth/sign-out").finally(() => location.assign("/sign-in"));
};
