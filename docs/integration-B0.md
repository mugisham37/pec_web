# Connecting a module to pec_server (B0/B1 foundation)

## Layout
| Path | What |
| --- | --- |
| `src/data/api/<m>.ts` | Switch only: exports `demo` or `remote` by `NEXT_PUBLIC_DATA_SOURCE` (`demo` default, `api` when every module is wired). Components keep importing these. |
| `src/data/demo/<m>.ts` | The old demo implementations and their tests. They define the types and signatures. |
| `src/data/remote/<m>.ts` | Server implementation. You fill these. |
| `src/data/http/` | Axios client (`http`, `newKey`, `toMoney`, `Page`), `ApiError`. |

Next rewrites `/api/v1/*` to `API_ORIGIN` (default `http://localhost:4000`).

**Production guard:** ESLint (`eslint.config.mjs`) rejects value imports of `data/demo`, `data/seed` and `data/db` outside the switch files. Three components and `data/selectors/**` are exempt until wired; remove each exemption with its module. The switch files still import the demo code, so B10 must drop it from production builds.

## What each module agent (B3-B9) does
1. In `remote/<m>.ts` replace every `= notWired` with a real body. Keep the `typeof demo.x` annotation: it is the signature check. A new export in `demo` needs a `remote` twin and a line in the switch file.
2. Shared pure helpers come from `data/rules/<area>.ts` (domain, lib and clock only); `data/selectors` is allowed. Never value-import demo.
3. Money arrives as digit strings: `toMoney(row, "amount", …)` in the remote function, nowhere else.
4. Commands: URL is a command route (`POST /x/:ref/approve`). Where the server has `@Idempotent()`, pass `{ idempotencyKey: newKey() }`, one key per user action. Edits send `If-Match: <version>`.
5. Errors: throw nothing yourself for HTTP failures; the client already maps problem+json and network errors to `ApiError`, and handles 401.
6. Components that read `useDb()` or `data/selectors/*` still see demo data. Replace those reads with `useQuery` on your module's API (add the function to `demo`, `remote` and the switch).
7. Lists: `useCursorList(fetch, filters)` and spread `table` into `<DataTable>`; column ids are the server's sort keys (`sort=-date` means descending; **the server does not read `sort` yet**, so add it there or leave columns `enableSorting: false`). Inside `<Suspense>`.
8. Pickers: `<Combobox onSearch loading>` / `<PartyPicker onSearch>`; hold the text in state and feed it to `useQuery`.
9. Files: `uploadFile(file)` from `remote/upload.ts` returns `uploadKey`; then call the owning command with it (`POST /documents`). `UploadDropzone` itself is unchanged.

`useQuery`/`useMutation` are TanStack Query underneath; any successful non-GET through `http` refetches all mounted queries, so no per-mutation invalidation is needed.

## Already wired
`GET /me` session and permissions, sign-out, drafts, `GET /search` in the palette and `/search`, bell and approval badges (`hooks/use-live-badges.ts`).

## Still open
- `auth` is stubs: api mode cannot sign in until it is wired.
- `useAccessOwner` returns nothing in api mode (access module).
- Bell "Mark all as read" and the notifications page wait for the people module.
- Server-side permission redirect and hover prefetch (§8 "Routes") are not built.

## Example: `src/data/remote/drafts.ts`
```ts
/** Wizard drafts on pec_server (`/me/drafts`). The reference implementation for the other remote modules. */
import type * as demo from "../demo/drafts.ts";
import { ApiError, http, type Page } from "../http/client.ts";

export { newDraftId } from "../demo/drafts.ts";

const path = (kind: string, id?: string) => `/me/drafts/${encodeURIComponent(kind)}${id ? `/${encodeURIComponent(id)}` : ""}`;

export const saveDraft: typeof demo.saveDraft = async <T>(kind: string, id: string, value: T) =>
  (await http.put<demo.Draft<T>>(path(kind, id), { value })).data;

export const getDraft: typeof demo.getDraft = async <T>(kind: string, id: string) => {
  try {
    return (await http.get<demo.Draft<T>>(path(kind, id))).data;
  } catch (e) {
    if (e instanceof ApiError && e.code === "not-found") return null;
    throw e;
  }
};

export const discardDraft: typeof demo.discardDraft = async (kind, id) => {
  await http.delete(path(kind, id));
};

// shortcut: newest 100 by creation, no paging; add a cursor when someone keeps that many drafts.
export const listDrafts: typeof demo.listDrafts = async <T>(kind: string) => {
  const { data } = await http.get<Page<demo.Draft<T>>>(path(kind), { params: { limit: 100 } });
  return data.items.sort((a, b) => b.savedAt.localeCompare(a.savedAt));
};
```
