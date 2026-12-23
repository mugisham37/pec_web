# pec_web

Next.js 16 (App Router, TypeScript strict, Tailwind v4) front end for PEC. Back end lives in `../pec_server`.
The app needs the server running (`API_ORIGIN`, default `http://localhost:4000`); see `docs/data-source.md`.

```bash
cp .env.example .env.local
pnpm install
pnpm dev          # http://localhost:3000
pnpm check        # lint + typecheck + tests
pnpm build
```

## Layout

- `src/app/(app)/` signed-in screens, rendered inside the sidebar shell (`layout.tsx`)
- `src/app/(auth)/` sign-in and other screens without the shell
- `src/components/shell/` sidebar and top bar
- `src/lib/nav.ts` sidebar sections (exactly one active row)
- `src/lib/format.ts` RWF money formatting
- `src/app/globals.css` design tokens (colours, radii, fonts) from `../reference/screens`

Design references: `../reference/Designed/` (DES_SNN images). Read `AGENTS.md` before using Next.js APIs: this version differs from older docs.
