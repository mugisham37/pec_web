# Web verification

## Fixed
- Lint: shared pure helpers moved from `data/demo/*` to `data/rules/*`; demo and remote import from there.
- `contractApproved`, `orderInvoice`, `applyEcommerceApproval`, `applyEventsApproval` are demo-only: removed from the switches and remote.
- `refPattern`/`lastRefNumber` moved to `domain/settings.ts` (`db.ts` re-exports them).
- `useQuery`: replaced the non-literal `useMemo` deps (lint error).
- API build: `/finance/budgets` and `/finance/close` redirects wait for `connection()` (clock read during prerender).

## Status
- `pnpm lint` 0 errors (22 warnings), `pnpm typecheck` ok, `pnpm test` 223/223.
- Demo and api builds pass; `check-no-demo` ok.
- Api smoke (port 3100, accountant): sign-in 200, pages 200; `/approvals`, `/settings/company`, `/settings/users` redirect to `/403` (role).
  HTML status only, no browser pass, so client-side rendering with server data is not verified.

## Server
- Sign-in answers 403 "Cross-origin sign-in refused" unless `Origin` matches `APP_ORIGIN` (default `http://localhost:3000`).
  The smoke test sent `Origin: http://localhost:3000`. Deployments must set `APP_ORIGIN` to the web origin.
