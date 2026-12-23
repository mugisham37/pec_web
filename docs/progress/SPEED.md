# Build and dev speed

Wall times on 8 cores, shared with other jobs (load 6-28), so compare roughly.

| Command                  | Before                | After          |
| ------------------------ | --------------------- | -------------- |
| `lint` cold / warm       | 133 s / 19 s          | 0.7-1.6 s      |
| `lint:full` (ESLint) warm | 19 s                 | 2 s (unchanged config, lower load) |
| `typecheck` cold / warm  | 137 s / 18 s          | 18 s (tsgo only, cold) / 1.5 s |
| `test`                   | 5-21 s                | 1.3 s          |
| `build` cold             | 171 s                 | 397 s, one run, unexplained (see below) |
| `build` warm             | 29 s                  | 48-56 s under load 12-18 |
| `dev` (unchanged)        | ready 3.5 s; first `/` 19 s, `/dashboard` 3.4 s; Fast Refresh 0.4-0.6 s | - |

The one post-change build after the lockfile changed spent 6.3 min compiling; the next two compiled in 2.2 s and 0.7 s.
It was not a controlled cold build. Re-measure cold and warm on an idle machine.

- `lint` is oxlint (`.oxlintrc.json`); it does not have every React Compiler rule, so `check` still runs ESLint (`lint:full`).
- `typecheck` (and `build`) run `next typegen` then `tsgo` (TypeScript native preview). Without typegen a fresh clone failed.
- `test` runs all files in one process (`--experimental-test-isolation=none`).
- Turbopack filesystem cache for dev and build is already on by default in Next 16.5.
