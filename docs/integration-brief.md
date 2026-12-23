# Module wiring brief (B2–B9 agents)

Read: `docs/integration-B0.md` (pattern + drafts example), `../pec_server/docs/backend-plan.md` §6/§8, your server module's `../pec_server/docs/progress/A*.md` and its controllers (exact routes, zod schemas in `*.schemas.ts`).

Goal for your modules: with `NEXT_PUBLIC_DATA_SOURCE=api`, every screen of the module runs on the real server and reads no demo data.

1. Implement every export of `src/data/remote/<module>.ts` against the server (same name and signature as demo). Map server responses to the front-end domain types (money strings → `toMoney`). Pass `Idempotency-Key` on commands the server marks `@Idempotent()`; send `If-Match`/version where the server needs it.
2. Find every component/section/route of your module that reads `useDb()`, `getDb()`, `data/seed` or `data/selectors/*` directly (`grep -rn`). Switch them to query hooks over API functions (server read models) so api mode has no demo reads. Keep demo mode working (the API functions already switch).
3. Lists: use `use-cursor-list` + DataTable server mode where the server paginates.
4. Undo toasts call the server's undo/reversal routes.
5. If the server lacks something the screen needs (a field, filter, `sort`, route), add it minimally in the matching `../pec_server/src/<module>/` (zod schema + service + repository) and list it in your report. Don't touch other modules.

Rules: BUILD ONLY — no lint, tests, `next build`, dev server, commits. One `pnpm typecheck` (web) and `pnpm tsc --noEmit` (server, if edited) at the end; fix only your files. Never read `.env*`. Components keep their look; don't redesign.
Report to `docs/progress/<phase>.md`: functions wired, screens converted, server edits, gaps.
