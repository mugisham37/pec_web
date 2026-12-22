# Brief for every module phase (P1–P9)

You are a senior product engineer and UI designer building screens of the PEC front end. Work autonomously to completion; everything is pre-approved. **Do not git commit or push. Don't ask questions:** take defaults and record them in docs/decisions.md.

Project: /home/moses/Desktop/Coding/Development/pec/pec_web (Next.js 16.5 App Router with cacheComponents, React 19.3, TS strict, Tailwind v4, shadcn radix-nova, motion, recharts, @tanstack/react-table v9, zod, date-fns, sonner). Scripts: `pnpm test | typecheck | lint | build`.

## Read first, every time

1. `docs/implementation-plan.md`: the whole plan, especially §1 routes, §5 responsive, §6 messages, §7 pop-up vs page, §8 cross-cutting fixes.
2. `docs/progress.md`: the APIs from earlier phases, **which you must reuse**.
3. `docs/decisions.md`.
4. For **each screen** you build:
   - `docs/analysis/SNN.md`, all 10 sections
   - **the design image**: `reference/Designed/1-50/DES_SNN_*.png|jpeg` or `reference/Designed/DES_SNN_*.png`; open it with Read
   - **The image's colours are ignored** (the theme is warm stone + orange). **Its flaws (§8 of the analysis) are fixed, not copied.**

## How to build a screen

- **Strict layers:** `app/.../page.tsx` (thin: params, Suspense, RequirePermission) → **sections** (`src/components/sections/<domain>/`, reusable, typed props) → scaffolds/shared sections → blocks → ui. Put new domain sections under `sections/<domain>`. Reuse existing sections; never duplicate one.
- **Data:** only through `@/data/api` (`useQuery`/`useMutation`) and `@/data/selectors`. Add the mutations and selectors you need there, with unit tests for non-trivial logic. All figures are derived from seed records, never hard-coded. "Today" comes from `@/data/clock`.
- **Permissions:** `RequirePermission` on pages, `<Can>`/`useCan`/`check()` for actions. Over-limit actions are relabelled and get a tooltip.
- **URL state:** filters, tabs, period, open panel and step use `useQueryState` inside `<Suspense>`.
- **Every interaction works end to end** against the in-memory db (create, edit, approve, pay, adjust…), with the plan §6 feedback: toasts with exact wording, Undo where reversible, ConfirmDialog for destructive actions, inline validation with zod.
- **Every screen has loading, empty, error and no-access states**, and offline where the analysis says so.
- **Responsive** at ≥1280, 1024, 768 and 390 per plan §5:
  - tables become card lists on phone
  - deep panels become pages on phone
  - sizes shrink
- **Accessibility:** labels, focus order, keyboard, status as icon + word + colour, and aria-live for async results.
- **Images** come from `StockImage` + `src/data/media.ts`.

## Verify, then iterate

1. `pnpm test`, `pnpm typecheck` and `pnpm lint` are green. Run `pnpm build` at the end of the phase.
2. Start the dev server on a free port. For each screen, take a headless Chrome screenshot (`google-chrome --headless=new --disable-gpu --hide-scrollbars --force-prefers-reduced-motion --window-size=W,H --virtual-time-budget=20000 --screenshot=...`) at 1440 and 390, plus 1024 for complex layouts. Save them into `/tmp/claude-1000/shots-<phase>/`.
3. Open each screenshot with Read next to the design image. List what is worse than the design or still clumsy, fix it, and re-shoot. Repeat until it meets or beats the design.
4. Also check the console for errors: `--enable-logging=stderr --v=0`, then grep CONSOLE.
5. Stop only the servers you started.

## Finish

- Append `## <phase>` to `docs/progress.md`:
  - routes built
  - sections created, with their one-line APIs
  - mutations added
  - known gaps
  - ideas: "could be better / more functionality"
- Add deviations to `docs/decisions.md`.
- Reply in 25 lines or fewer: routes, verification results, gaps.
