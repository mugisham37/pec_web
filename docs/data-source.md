# Data source

`NEXT_PUBLIC_DATA_SOURCE` is `demo` or `api`, fixed at build time (`next.config.ts`).
Unset, `pnpm build` uses `api` and `pnpm dev` uses `demo`. A demo build needs `NEXT_PUBLIC_DATA_SOURCE=demo`.
Tests run on demo.

In `api` mode:
- `scripts/strip-demo.cjs` (Turbopack loader) empties the seed and points every `src/data/api/*` switch at `src/data/remote/*`.
  Pure helpers both sides use (validation, constants, calculators) live in `src/data/rules/*`; `remote/*` may only `import type` from demo.
- `scripts/check-no-demo.mjs` runs at the end of `pnpm build` and fails if the output holds `DEMO_MARKER`.
- `components/auth/server-guard.tsx` redirects to `/sign-in` or `/403` from the protected layouts.
  `API_ORIGIN` must be reachable from the Next server.
