/** `/api/account/v1`: the signed-in party's own records (plan §5.2, §9). */
import { COMPANY, read, send, surface, type Page } from "../public/client.ts";

export const accountHttp = surface("/api/account/v1", {
  csrfCookie: "pec_account_csrf",
  on401: () => {
    if (typeof window === "undefined" || location.pathname === "/sign-in") return;
    location.assign(`/sign-in?next=${encodeURIComponent(location.pathname + location.search)}`);
  },
});

export type Me = { id: string; name: string; phone?: string | null; email?: string | null; language?: string | null; roles: string[] };
export const me = async (): Promise<Me> => {
  const r = await read<{ party: Omit<Me, "roles">; roles: string[] }>(accountHttp, "/auth/me");
  return { ...r.party, roles: r.roles };
};
export const urgent = () => read<{ items: { title: string; detail?: string; href: string }[] }>(accountHttp, "/urgent");
export type ProfileData = { otherPhones: string[]; consents: { channel: string; purpose: string; granted: boolean }[] };
export const profile = () => read<ProfileData>(accountHttp, "/profile");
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

/** Uploads a photo to storage and returns the key to send with the record. */
export async function uploadPhoto(area: string, file: File) {
  const signed = await send<{ uploadKey: string; url: string; headers: Record<string, string> }>(accountHttp, `/${area}/uploads`, { mime: file.type, sizeBytes: file.size });
  // Plain fetch: storage must not get our cookies. The browser sets Content-Length itself.
  const res = await fetch(signed.url, { method: "PUT", body: file, headers: Object.fromEntries(Object.entries(signed.headers).filter(([k]) => k.toLowerCase() !== "content-length")) });
  if (!res.ok) throw new Error("The photo didn't upload. Try again.");
  return signed.uploadKey;
}
