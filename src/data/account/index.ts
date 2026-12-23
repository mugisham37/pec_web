/** `/api/account/v1`: the signed-in party's own records (plan §5.2, §9). */
import { COMPANY, read, send, surface, type Page } from "../public/client.ts";

export const accountHttp = surface("/api/account/v1", {
  csrfCookie: "pec_account_csrf",
  on401: () => {
    if (typeof window === "undefined" || location.pathname === "/sign-in") return;
    location.assign(`/sign-in?next=${encodeURIComponent(location.pathname + location.search)}`);
  },
});

export type Me = { id: string; name: string; phone?: string | null; email?: string | null; language?: string | null; roles: string[]; urgent?: { title: string; detail?: string; href: string }[] };
export const me = async (): Promise<Me> => {
  const r = await read<{ party: Omit<Me, "roles">; roles: string[]; urgent?: Me["urgent"] }>(accountHttp, "/auth/me");
  return { ...r.party, roles: r.roles, urgent: r.urgent };
};
export const requestCode = (phone: string) => send(accountHttp, "/auth/request-code", { phone, company: COMPANY });
export const verifyCode = (phone: string, code: string) => send(accountHttp, "/auth/verify-code", { phone, code, company: COMPANY });
/** From the staff invitation link. */
export const activate = (token: string) => send(accountHttp, "/auth/verify-code", { token });
export const signOut = () => send(accountHttp, "/auth/sign-out");

/** A record of any account list: amounts are digit strings, converted where they are shown. */
export type Row = Record<string, unknown> & { id: string };
export const list = (path: string, cursor?: string) => read<Page<Row>>(accountHttp, `/${path}`, { cursor });
export const detail = (path: string, id: string) => read<Row>(accountHttp, `/${path}/${encodeURIComponent(id)}`);
export const act = (path: string, body: unknown, key?: string) => send<{ paymentId?: string; redirectUrl?: string; status?: string } | void>(accountHttp, `/${path}`, body, key);
