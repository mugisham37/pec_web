# PEC — Implementation plan, batch 2 (S56–S65)

Second design batch, built into the existing system from atoms up. This plan extends `implementation-plan.md`; everything there (layers, data, URL state, permissions, responsive rules, messages, pop-up vs page) still applies. Per-screen detail lives in `docs/analysis/S56.md … S65.md` (sections 1–10 each). This file is the merged, de-duplicated decision layer on top of them.

**Screens**

| #   | Screen                                        | Design image                      | Replaces                     |
| --- | --------------------------------------------- | --------------------------------- | ---------------------------- |
| S56 | Audit log + login history                     | `Designed/DES_S56_audit-log.jpeg` | `/audit-log` ComingNext stub |
| S57 | Settings home + company profile               | `DES_S57_settings-home.jpeg`      | `/settings` link index (P8)  |
| S58 | My profile, security, out of office           | `DES_S58_profile.jpeg`            | `/profile` stub              |
| S59 | First-run setup wizard                        | `DES_S59_setup-wizard.jpeg`       | new                          |
| S60 | Data import wizard                            | `DES_S60_import.jpeg`             | `/settings/import` stub      |
| S61 | PAYE & RSSB return (+ tax settings, WHT)      | `DES_S61_paye-return.jpeg`        | "Estimate" rows on `/taxes`  |
| S62 | System states (404, 403, offline, 500, empty) | `DES_S62_states-board.jpeg`       | ad-hoc states across the app |
| S63 | Mobile approvals                              | `DES_S63_mobile-approvals.jpeg`   | phone layout of `/approvals` |
| S64 | Mobile receipt capture                        | `DES_S64_receipt-capture.jpeg`    | new (feeds S35 reconcile)    |
| S65 | Ctrl K search + results page                  | `DES_S65_search.jpeg`             | basic command palette        |

Only the main board of each image exists. Variants named in the prompts (reject sheet, swipe undo, import done, mobile states, empty search, etc.) are specified in the analysis files and built from the same kit; they are reviewed against the nearest drawn screen.

---

## 1. Design leadership (how quality is held)

A **design lead** role owns visual consistency for this batch. It is the main session, plus one review agent per phase that never wrote the code it reviews.

1. **Theme translation, not copy.** Images are indigo. The app is warm stone + one orange accent (`globals.css`). Mapping, applied everywhere:

| Design                    | App token                                                    |
| ------------------------- | ------------------------------------------------------------ |
| Indigo primary / buttons  | `--brand` gradient button (`Button` default)                 |
| Indigo text / links       | `text-brand-ink`                                             |
| Indigo tint row (#EEF2FF) | `bg-brand-tint` + 3 px `--brand` left bar (existing nav row) |
| Slate text ramp           | ink ramp (`--ink-1..5`)                                      |
| #F4F5F8 / #F8FAFC         | `--canvas` / `--subtle`                                      |
| Green / amber / red / sky | success / warning / danger / info tokens                     |
| Serif display titles      | Geist page title (the app does not use a serif)              |
| Mono IDs                  | Geist Mono (`font-mono tabular-nums`)                        |
| Module chips (colours)    | department tokens via `lib/tones.ts`                         |

Never introduce indigo. The contrast test (`src/lib/contrast.test.ts`) must still pass. 2. **Names and numbers come from the seed, never the image.** Diane **Kamanzi**, Patrick **Nshuti**, Eric **Mugabo**. The company TIN comes from the company profile. Tax amounts are computed (§6). 3. **Every new part goes into `/dev/ui`** in all its states before a page uses it. 4. **Design gate per screen** (mandatory, same as phase-brief): screenshots at 1440, 1024 and 390, opened side by side with the DES image. Fix, then re-shoot. A screen isn't done until the review agent signs it off. 5. **One look for states.** S62 becomes the single source of truth for empty, error, offline, no-access and loading. All 154 existing `EmptyState` uses are audited (§5.4).

---

## 2. Routes and slugs

| Route                                                                                                  | Screen | Notes                                                                                        |
| ------------------------------------------------------------------------------------------------------ | ------ | -------------------------------------------------------------------------------------------- |
| `/audit-log?person=&module=&action=&risk=&range=&q=&event=`                                            | S56    | `event=<id>` opens the detail panel; saved views in URL                                      |
| `/settings`                                                                                            | S57    | Desktop: index column + Company profile. Phone: index list only                              |
| `/settings/company`                                                                                    | S57    | Company profile form                                                                         |
| `/settings/departments`                                                                                | S57-a  | Departments table + panel                                                                    |
| `/settings/numbering`                                                                                  | S57-b  | Document numbering                                                                           |
| `/settings/taxes`                                                                                      | S61-a  | Tax rates and bands with effective dates                                                     |
| `/settings/import`                                                                                     | S60    | Import hub: type tiles + history                                                             |
| `/settings/import/[type]?step=upload\|match\|check\|run`                                               | S60    | `type` ∈ tenants, properties, products, customers, suppliers, opening-balances, transactions |
| `/settings/import/history/[jobId]`                                                                     | S60-b  | Job detail, undo within 24 h                                                                 |
| `/profile` → `/profile/security`                                                                       | S58    | Profile layout                                                                               |
| `/profile/notifications`, `/profile/out-of-office`, `/profile/display`, `/profile/activity`            | S58    | Activity = audit log filtered to me                                                          |
| `/setup/[step]`, `/setup/done`                                                                         | S59    | New `(setup)` route group, focus layout, no sidebar                                          |
| `/taxes/paye/[period]`                                                                                 | S61    | e.g. `/taxes/paye/2026-11`; tabs employees, rates, payments, history                         |
| `/taxes/wht/[period]`                                                                                  | S61-b  | Withholding tax return                                                                       |
| `/approvals`, `/approvals/[type]/[ref]?act=approve\|reject\|ask`                                       | S63    | Same routes, phone layout; `act` opens the sheet                                             |
| `/requisitions/[reqRef]/receipts`                                                                      | S64    | Receipts for a request                                                                       |
| `/requisitions/[reqRef]/receipts/scan?line=`                                                           | S64    | Full-screen capture                                                                          |
| `/search?q=&scope=`                                                                                    | S65    | "Show all results" and phone search                                                          |
| `app/not-found.tsx`, `(app)/not-found.tsx`, `(app)/error.tsx`, `global-error.tsx`, `(app)/loading.tsx` | S62    | Check the Next 16.5 docs in `node_modules/next/dist/docs` first                              |
| `/dev/states`                                                                                          | S62    | Dev-only gallery of every state                                                              |

Settings URLs stay flat (`/settings/users`, `/settings/roles` already exist); the COMPANY / MONEY / WORKFLOW / PEOPLE / DATA groups are visual only.

---

## 3. Roles and permissions (decisions where images disagree with S55)

| Topic                                   | Decision                                                                                                                                |
| --------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| Company profile, departments, numbering | System admin + CEO edit. Finance views (images show Finance editing; the roles design wins)                                             |
| Tax settings                            | Finance manager edits (money scope). Admin views                                                                                        |
| Audit log                               | CEO, system admin and auditor see everything. Finance sees money modules only. Others see only "My activity"                            |
| PAYE "Pay" button                       | Accountant prepares and **sends for approval**. Finance manager or CEO pays within their limit                                          |
| Import                                  | Admin and Finance for every type. Department manager for their own department's types. Uses `create` (shortcut: no `import` action yet) |
| Setup wizard                            | Shown after sign-in to admin/CEO only while `company.setup.completedAt` is empty                                                        |
| Out-of-office delegate                  | Stand-in approves **up to the lower** of the two limits; never their own requests (separation of duties)                                |
| Search results                          | Filtered by `can()` **before** counting, so counts never reveal hidden records                                                          |
| People in search                        | Staff see a light directory (name, role, department); full user records need `users:view`                                               |

New permission keys: `audit:view` (scoped), `settings.company:edit`, `settings.taxes:edit`. All added to the S55 matrix with defaults, so the roles page shows them.

---

## 4. Design system additions (atoms → sections)

De-duplicated across all ten analyses. **Extend** means change an existing part; prefer that over a new one.

### 4.1 Atoms (`components/ui`)

| Part                                                      | Kind                   | Used by       | Notes                                          |
| --------------------------------------------------------- | ---------------------- | ------------- | ---------------------------------------------- |
| `Kbd` / `KbdGroup`                                        | reuse                  | S65, S62      | already exist; used for key hints              |
| `StatusDot`                                               | extend `ui/indicators` | S56, S58, S64 | tones: success, warning, danger, neutral, live |
| `RiskBadge` (high/medium/low)                             | new                    | S56           | built on `Badge`                               |
| `ModuleBadge`                                             | new                    | S56, S65      | colour from department tones                   |
| `LockedInput`                                             | new                    | S57, S58, S54 | sunken fill + lock icon + "why" helper         |
| `ChangedMarker`                                           | new                    | S57, S58      | dot + "changed" on dirty fields                |
| `Highlight`                                               | new                    | S65           | bolds matched words, safe for any text         |
| `StateIcon`                                               | new                    | S62           | icon inside a tinted circle, tone prop         |
| `IssueChip` (error/warning/fixed)                         | new                    | S60           |                                                |
| `DragHandle`, `ShutterButton`, `ScanFrame`, `OverlayPill` | new                    | S63, S64      | phone-only atoms                               |
| `StatusCircle` `skipped` state                            | extend                 | S59           |                                                |
| `KpiCard` `tone`, `selected`, `onSelect`                  | extend                 | S60, S38      | clickable summary tiles                        |

### 4.2 Molecules (`components/blocks`)

| Part                                          | Used by              |
| --------------------------------------------- | -------------------- |
| `SettingsNavItem` (icon, label, hint, badge)  | S57, S58             |
| `SettingRow` (label + value + action)         | S58, S57             |
| `SessionItem` (device, place, IP, last seen)  | S58, S54 user detail |
| `VerifiedField` (input + "Verified with RRA") | S57                  |
| `LogoUploader`                                | S57                  |
| `NumberPatternPreview`                        | S57-b                |
| `DateRangeField`                              | S58, S56             |
| `IntegritySeal` (hash + chain verified)       | S56                  |
| `MetaList` (who / where / when rows)          | S56, S65 preview     |
| `DiffRow` (before → after)                    | S56                  |
| `StackedMoneyCell` (employee / employer)      | S61                  |
| `SummaryLine` + `TaxDueSummary`               | S61, VAT S49, WHT    |
| `StepHeading` (eyebrow, title, subline)       | S59, S60             |
| `InlineAddRow`                                | S59                  |
| `ValidatedCell` (inline edit + issue)         | S60                  |
| `ColumnMapRow`                                | S60-a                |
| `ApprovalCard` (phone inbox card)             | S63                  |
| `ReasonChips`                                 | S63-a                |
| `ReadFieldRow` (value + "read from receipt")  | S64                  |
| `ReceiptLineCard`                             | S64                  |
| `SearchResultRow`, `ScopeTabs`, `KeyHintBar`  | S65                  |

### 4.3 Organisms (`components/blocks`, `patterns`)

| Part                                                                                                                                                                                      | Used by                | Notes                                                    |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------- | -------------------------------------------------------- |
| `ResponsiveSheet` (vaul Drawer on phone, Modal from md)                                                                                                                                   | S63, S64, S58          | one sheet for every phone confirm                        |
| `SwipeAction` (motion drag, long-press fallback)                                                                                                                                          | S63-b                  | never rejects on swipe; undo 6 s                         |
| `CameraCapture` + `useCamera`                                                                                                                                                             | S64, S24 check-in      | extracted from `sections/events/check-in.tsx` and shared |
| `StepRail` (vertical, progress, help card)                                                                                                                                                | S59                    | horizontal `Tracker` stays for S60                       |
| `SettingsNav` (grouped index)                                                                                                                                                             | S57                    | replaces the P8 card index                               |
| `ProfileNav`                                                                                                                                                                              | S58                    |                                                          |
| `UnsavedChangesBar` + `useDirtyForm`                                                                                                                                                      | S57, S58, S61-a        | share the P9a `panel-guard` "Discard changes?" logic     |
| `SessionList`                                                                                                                                                                             | S58, S54               |                                                          |
| `OutOfOfficeCard`                                                                                                                                                                         | S58                    |                                                          |
| `AuditFilterBar`, `AuditEventDetail`, `SavedViewsMenu`                                                                                                                                    | S56 (menu on any list) |                                                          |
| `DataTable` day grouping (`groupBy` + sticky group header)                                                                                                                                | S56, S53               | extension                                                |
| `PayrollTaxTable`, `TaxBandsEditor`, `RateVersionTable`                                                                                                                                   | S61                    |                                                          |
| `ColumnMapper`, `ImportCheckTable`, `ImportSummaryTiles`                                                                                                                                  | S60                    |                                                          |
| `SearchResults`, `SearchPreview` (one renderer per kind)                                                                                                                                  | S65                    |                                                          |
| `CoverageCard`, `UploadQueueList`                                                                                                                                                         | S64                    |                                                          |
| States: `NotFoundState`, `NoResultsState`, `OfflineBanner`, `OfflineNote`; extend `ErrorState` (`errorId`, copy, retrying) and `NoAccess` (`module`, `role`, `adminName`, request access) | S62, app-wide          |                                                          |

### 4.4 Layouts (`components/shell`)

- `SetupLayout` + `FocusTopBar`: no sidebar, step count, "Save & finish later".
- `SettingsLayout`: gains the index column at `lg+`; it becomes a select on phone.
- `ProfileLayout`: same shape as SettingsLayout.

### 4.5 Sections (`components/sections`)

- `records/audit-log.tsx`
- `admin/{company-profile,departments,numbering,tax-settings,settings-home}.tsx`
- `profile/{security,notifications,out-of-office,display,activity}.tsx`
- `setup/{setup-flow,company,departments,money,taxes,approvals,invite,done}.tsx`
- `admin/import/{hub,flow,upload,match,check,run,done,history,job-detail}.tsx`
- `compliance/{paye-return,wht-return}.tsx`
- `operations/{approval-decision-sheet,mobile-approval-detail,receipts-page,receipt-capture,receipt-check-sheet}.tsx`
- `shared/{global-search,search-results-page,request-access-modal}.tsx`

---

## 5. Cross-cutting rules for this batch

### 5.1 Responsive

Same rules as plan 1 §5, plus:

- S63 and S64 are **phone-first**. Desktop keeps the current approvals layout. Sheets become modals from `md`.
- Touch targets ≥ 48 px. Sticky footers sit above the safe area (`env(safe-area-inset-bottom)`). Toasts never cover the sticky footer: offset them by the footer height.
- S65 is a centred palette from `md`. On phone, Ctrl K opens `/search` full screen.
- S59 hides the step rail below `lg` and shows "Step 3 of 6" with a progress bar.

### 5.2 Messages and toasts

Wording follows S62: say what happened, what's safe, and the one next step. Never blame the user.

| Event                   | Message                                                           | Type           |
| ----------------------- | ----------------------------------------------------------------- | -------------- |
| Save settings           | "Company profile saved"                                           | success toast  |
| Discard dirty form      | "Discard changes?" confirm                                        | ConfirmDialog  |
| Swipe approve           | "Approved · Undo" (6 s)                                           | toastUndo      |
| Receipt saved           | "Receipt saved · Undo"                                            | toastUndo      |
| Receipt unreadable      | "We couldn't read the total. Type it in." (amber banner in sheet) | warning banner |
| Offline capture         | "You're offline. 2 receipts will upload when you're back."        | OfflineBanner  |
| Import done             | "243 tenants imported · Undo (24 h)"                              | success + link |
| Sign out other sessions | "Signed out of 2 other sessions"                                  | success toast  |
| PAYE sent for approval  | "Sent to Diane Kamanzi for approval"                              | success toast  |
| Request access          | "Request sent to Eric Mugabo"                                     | success toast  |

### 5.3 Pop-up vs page

| Thing                                              | Choice                                      |
| -------------------------------------------------- | ------------------------------------------- |
| Audit event detail                                 | Docked panel (desktop), page sheet (phone)  |
| Change password, sign out everywhere, backup codes | Modal                                       |
| Department edit                                    | SidePanel                                   |
| Approve / reject / ask on phone                    | ResponsiveSheet                             |
| Receipt check                                      | Sheet over the camera                       |
| Import steps, setup steps                          | Pages (URL per step)                        |
| Search                                             | Palette (desktop), page (phone, "Show all") |

### 5.4 State clean-up (S62 applied everywhere)

- Each of the 154 `EmptyState` uses is classified as first-time or no-results. Filtered ones become `NoResultsState` with "Clear filters".
- Ad-hoc offline notices move onto `OfflineNote` / `OfflineBanner`. These live in `unit-panel.tsx`, `property-wizard.tsx`, `request-funds.tsx`, `notifications.tsx`, `events/overview.tsx` and the auth `OfflineNotice`.
- Every `NoAccess` caller passes `module`, so the message names it.
- Every `EmptyState` keeps exactly one primary action. Contracts drops "Import from Excel", because contracts aren't an import type.

---

## 6. Data, rules and tests

### 6.1 Domain and seed (seed version bump to 11)

| Area        | Addition                                                                                                                                                                                |
| ----------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Audit       | `AuditEvent` gains `module`, `risk`, `ip`, `device`, `sessionId`, `before`, `after`, `reason`, `prevHash`, `hash`. Hash chain via SHA-256 (Web Crypto). ~300 seeded events over 30 days |
| Sessions    | `Session` (user, device, place, ip, startedAt, lastSeenAt, trusted)                                                                                                                     |
| Company     | `Company` (legal name, trading name, TIN, RDB code, VAT since, contact, address, logo, books start, fiscal year, `setup.completedAt`)                                                   |
| Departments | Editable list with colour, manager, archived flag (archive only when no open records)                                                                                                   |
| Numbering   | `NumberFormat` per document type; `formatDocNumber()` replaces the scattered reference generators                                                                                       |
| Preferences | Per-user notification matrix, display (language, start page, density, reduce motion), out-of-office (from, to, delegate, notify) — stored in db, not only localStorage                  |
| Payroll     | `PayrollLine` per employee per month (gross, allowances). The P6 hard-coded `PAYROLL` figure becomes derived from these                                                                 |
| Tax rates   | `TaxRateVersion` with `effectiveFrom`: PAYE bands, RSSB pension, maternity, CBHI, occupational hazards, WHT 15%, VAT 18%                                                                |
| Imports     | `ImportJob` (type, file name, rows, mapping, results, createdIds, undoUntil)                                                                                                            |
| Receipts    | `Receipt` gains optional `tin`, `vat`, `ebm`, `source` (scan/upload), `readConfidence`, `proofKind`                                                                                     |
| Search      | No stored index; `selectors/search.ts` builds from the store with `useMemo`                                                                                                             |

### 6.2 Rules (pure functions + tests)

| Rule                | Detail                                                                                                                                                                                                        | Test file                       |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------- |
| PAYE                | Monthly bands 0% to 60,000; 10% to 100,000; 20% to 200,000; 30% above. Whole RWF. **The image's figures are wrong**: 1,200,000 gross gives 324,000, not 296,000. Computed, never copied                       | `domain/payroll.test.ts`        |
| RSSB                | Pension, maternity (0.3% + 0.3%), CBHI 0.5% of net, occupational hazards 2% employer. Rates are versioned with dates. **Pension rate must be confirmed with Finance** (the analysis assumed 6% + 6% for 2026) | same                            |
| Late penalty        | Shown as an estimate, never added to the "Pay" amount; paid only once RRA assesses it                                                                                                                         | same                            |
| WHT                 | 15% on service payments to suppliers; certificate list                                                                                                                                                        | `domain/payroll.test.ts`        |
| Audit chain         | Each event's hash covers its data + `prevHash`; editing any event breaks verification                                                                                                                         | `domain/audit.test.ts`          |
| Import normalisers  | Phone → `+250 7XX XXX XXX`; national ID 16 digits with checks; dates day-first + Excel serials; "1.150.000 Frw" → 1150000 (warning, auto-fixed); duplicates within the file and against the store             | `domain/import.test.ts`         |
| Import undo         | Within 24 h; removes only untouched records; reverses the opening-balance journal                                                                                                                             | `api/imports.test.ts`           |
| Opening balances    | Dated on books start; blocked in closed periods; post to "Opening balance equity"                                                                                                                             | same                            |
| Transactions import | Go into the reconciliation inbox, never posted directly                                                                                                                                                       | same                            |
| Receipt validation  | TIN 9 digits; EBM `SDC-dddd-dddddd` (format to confirm with Finance); VAT = total × 18/118 ± 1; date inside the payment window; total ≤ line + 5%; EBM already used on another receipt blocks saving          | `lib/receipt.test.ts`           |
| Quick approve       | Swipe works only if every check passes, the amount is within the limit and there's no "pay now" choice                                                                                                        | `domain/rules.test.ts`          |
| Delegation          | Lower limit wins; self-approval blocked; actions logged "on behalf of"                                                                                                                                        | `api/requisitions-flow.test.ts` |
| Search ranking      | Exact ref/TIN > title prefix > word prefix > substring > keyword; boost open and recent; permission filter before counting                                                                                    | `selectors/search.test.ts`      |
| Setup               | Wizard shows only while incomplete; "Reset setup" in the dev menu                                                                                                                                             | `api/setup.test.ts`             |

### 6.3 Dependencies

| Need            | Decision                                                                                                                                                                                                                                              |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Excel import    | **Proposed:** `read-excel-file`, loaded only on the upload step (SheetJS on npm is stale with security notices; exceljs is too heavy). Fallback without it: CSV only, plus "Save as CSV" help. CSV parsing is hand-written in `lib/csv.ts` either way |
| OCR             | None. A `ReceiptReader` interface with a simulated reader for the demo. `shortcut: demo reader returns fixed values for stock receipt photos, replace with server-side OCR in pec_server`                                                             |
| Offline queue   | IndexedDB (browser built-in), no library                                                                                                                                                                                                              |
| Everything else | cmdk, vaul, motion and jsqr are already installed                                                                                                                                                                                                     |

---

## 7. Design flaws fixed (from the images)

- **S56:** the unchanged "Approval limit" row is tinted red. Unchanged rows are neutral.
- **S57:** the text "← ACTIVE" is printed on the row. Show the highlight only.
- **S58:** the typo "Kayitest" in the helper text. Locked fields explain who can change them.
- **S59:** the admin's name is wrong ("Mugisha"). A step can be skipped but never loses entered data.
- **S60:** "B-077" typo. Errors are listed first, and the "Fix all like this" scope is shown before applying.
- **S61:**
  - wrong PAYE, wrong TIN, "Audit log" missing from the sidebar
  - "Finance & Admin" grouped as one department, though they are separate
  - the Accountant pays directly
  - the late penalty is added to the total
  - all of these are fixed per §3 and §6
- **S62:** photo avatars and the path printed twice. Every state has exactly one primary action.
- **S63:** "18 days" is ambiguous, so it becomes "Waiting 18 days". The Submitted step has no chip.
- **S64:** the toast covers the footer; the "Matches supplier" tick doesn't say what it matched against.
- **S65:** the "Ctrl ⇧ P" shortcut clashes with Firefox, so it becomes **Ctrl ⇧ Y**. The garbled background isn't built.

---

## 8. Phases

Sequential where parts are shared, parallel where they don't overlap. Every phase follows `docs/phase-brief.md`, with a design gate at 1440, 1024 and 390, and test + typecheck + lint + build. Review agents run on a synced copy with their own port (never `next dev` twice in the repo).

| Phase                       | Scope                                                                                                                                                                         | Runs                       | Done when                                                                                                      |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------- | -------------------------------------------------------------------------------------------------------------- |
| **Q0 Kit**                  | Every atom, molecule, organism and layout in §4.1–4.4; `/dev/ui` + `/dev/states` entries; domain types + seed v11 + rules and tests (§6); permission keys                     | alone, first               | Every new part is shown in all its states; all rule tests pass; contrast test passes                           |
| **Q1 States (S62)**         | Next `not-found`/`error`/`loading` files; NoAccess/ErrorState/Offline upgrades; audit of the 154 `EmptyState` uses and offline notices                                        | parallel with Q2 + Q3      | Every route shows the right state on forced error, offline, 403 and 404                                        |
| **Q2 Settings & profile**   | S57 (+ departments, numbering), S58 (+ notifications, display, OOO, activity), S61-a tax settings                                                                             | parallel                   | Settings and profile edits persist, dirty guard works, permissions per §3                                      |
| **Q3 Records & tax**        | S56 audit log (+ "My activity" feed), S61 PAYE return, S61-b WHT return; derived payroll                                                                                      | parallel                   | Chain verifies; PAYE totals match tests and the books; send for approval → pay                                 |
| **Q4 Setup & import**       | S59 wizard (6 steps + done), S60 hub, flow, history, undo, for all 7 types                                                                                                    | after Q2 (shares settings) | A fresh "Reset setup" runs end to end; importing the sample tenants file gives 231/12/5; undo works            |
| **Q5 Mobile & search**      | S63 phone approvals + sheets + swipe; S64 capture, check, receipts, offline queue, linked to S35; S65 palette, preview, `/search`, empty and no-results states                | parallel with Q4           | At 390: approve with undo; capture → reconcile; Ctrl K finds every seeded record kind and respects permissions |
| **Q6 Integration & polish** | Nav and link wiring (sidebar, user menu → profile, notifications → audit), Ctrl K actions for new pages, keyboard/a11y/reduced motion, full screenshot pass of all 65 screens | alone, last                | All checks green; every S56–S65 screen signed off by the design review; `progress.md` updated                  |

**Parallel safety:** only Q0 edits shared code (`ui`, `blocks`, `patterns`, `shell`, `domain`, seed). Later phases that need a shared change ask the main session, which routes it to one owner.

---

## 9. Open questions (with the default I'll use if you don't answer)

1. **RSSB pension rate for 2026.** Default: stored with an effective date; seed uses 6% + 6% and says "confirm with Finance".
2. **EBM receipt number format** (`SDC-dddd-dddddd`). Default: as designed, with a warning and no block when it doesn't match.
3. **Excel import dependency** (`read-excel-file`). Default: add it. Without approval, CSV only.
4. **Sending receipts to Finance** when receipts plus returned cash cover the payment. Default: allowed.
5. **Department managers importing for their own department.** Default: allowed.
6. **`/settings` on desktop.** Default: shows the index + Company profile; phone shows the index only.
7. **Late penalty in "Pay".** Default: shown as an estimate, not paid until assessed.

---

## 10. Risks

- **Tax figures are legal numbers.** PAYE and RSSB rates must be checked by Finance before real use. The code keeps them in versioned data, not constants.
- **Camera access** needs HTTPS and a permission prompt. The upload fallback is always shown.
- **The hash chain is demo-grade** (client side). The real guarantee belongs in pec_server.
- **154 `EmptyState` edits** touch many files. Q1 runs while other phases edit sections, so its edits are limited to the state lines.
- **Next 16.5** may have changed `global-error` and route-group `not-found`. Q1 reads the bundled docs before writing them.
- Still from batch 1: no real backend; images other than properties are placeholders; 2-step sign-in is off (`MFA_ON = false`).
