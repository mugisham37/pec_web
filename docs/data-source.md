# Data source

The app reads and writes `pec_server` only. There is no demo mode and no seeded data in the front end.

- Set `API_ORIGIN` (default `http://localhost:4000`). It is used by the `/api/v1` rewrite in `next.config.ts` and by the server guard.
- The server must be running and reachable from the Next server.
- Screens import `src/data/api/*`, which re-exports `src/data/remote/*` (axios client in `src/data/http`).
- `src/data/contracts/*` holds the types of that API (`remote/*` is checked against them). `src/data/rules/*` and `src/data/selectors/*` are pure.
- `components/auth/server-guard.tsx` redirects to `/sign-in` or `/403` from the protected layouts.
