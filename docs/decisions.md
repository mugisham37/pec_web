# Decisions that change implementation-plan.md

## P0a platform core

- **Roles:** `ceo` (plan) instead of S55's `ceo-owner`; property/events/store managers are one `department-manager` role + `department`. CEO is Patrick Nshuti, Finance manager Diane Kamanzi, Admin Eric Mugabo (design names Nkurunziza/Kayitesi replaced). Default demo user is the CEO.
- **Permission matrix** (`src/domain/permissions.ts`) follows S55's corrected matrix with the §8 fixes: admin has no money access; auditor can view users and the audit log; finance manager can view users. `department` level = view/create/edit inside own department; a `view` grant can carry a `department` scope (e.g. dept managers see their own department's transactions). Department-bound roles get `none` on other departments' modules. Approve is a flag; amount limit comes from `user.approvalLimit ?? role limit`.
- **Approval route:** climbs department manager (≤2M) → finance manager (≤5M) → CEO and stops at the first role whose limit covers the amount. Finance/admin subjects start at the finance manager. The requester's own role is skipped (self-approval block); a CEO's own request above 5M therefore ends with the finance manager. Refunds ≤200,000 and write-offs ≤100,000 need no approval.
- **Late fee:** 5% of the rent still unpaid once 10 days have passed since the due date, charged once per rent invoice (= once per month), stored as a `late-fee` RentInvoice.
- **Rent is income, payouts are expense:** rent collected books to 4000 and landlord payouts to 5100 (so P&L shows gross rent and payouts). Residential rent carries no VAT.
- **VAT:** shop and ticket prices are VAT-inclusive, invoices and bills VAT-exclusive. Delivery fees are standard-rated. Refunds reduce output VAT in the refund month.
- **Derived, never stored:** unit occupancy (from leases + `hold`), rent invoice status, account balances (opening balance on 1 Jul 2026 + transactions), stock on hand (movements), event actual cost (linked bills), invoice overdue, contract expiring/expired, open tax return amounts (filed returns keep `filedAmount`).
- **Demo ledger starts 1 Jul 2026.** FY2026 budgets = H2 spend + 8% so usage is ≈93% on 21 Dec.
- **Payroll** books gross salaries per department from I&M Payroll; PAYE and RSSB withheld are a liability leg (2100) paid to RRA/RSSB on the 15th. MoMo/Airtel float is swept to BK on the 15th and month end.
- **Persistence:** localStorage key `pec:db:v1` stores only collections that changed (the full seed is ~4 MB JSON). Bump `SEED_VERSION` to discard stored data. Quota errors keep changes in memory.
- **Failure injection:** `localStorage["pec:fail"] = "1"` (always) or `"0.2"` (20%), dev only, default off (plan said 2% always-on; off by default keeps demos clean).
- **CurrencyRate** entity dropped: RWF only. **Requisition statuses** are 9 (draft, pending-approval, changes-requested, approved, rejected, paid, receipts-submitted, reconciled, cancelled); "receipts overdue" is derived.
- **Nav hrefs:** Budgets → `/finance/budgets`, Month-end close → `/finance/close`, Reconciliation → `/finance/reconciliation`, Approval rules → `/settings/approval-rules` (index routes; later phases redirect to the current year/period/flow). Admin group shows Users/Roles to `users:edit` and Approval rules to `settings:edit` (finance manager sees Approval rules).
- **Test script** now quotes the glob (`node --test 'src/**/*.test.ts'`) so Node expands nested folders; the unquoted shell glob only matched one level.

## P0b kit, scaffolds and sections

- **Over-limit approvals forward:** an approver above their limit can endorse a step when a later step exists ("Send for approval (Finance)"); `approvalsFor` and `decideApproval` check the amount only on the last step. Self-approval stays blocked.
- **NumberTicker** only counts up when the value starts below the fold; values visible on first paint never animate.
- **KPI value** uses container units `clamp(1.125rem, 9cqi, 1.75rem)` + `nowrap` instead of `2.2vw`, so it tracks card width, not viewport.
- **Route tabs** are a `<nav>` of links with `aria-current="page"` (not ARIA tabs), arrow keys move focus.
- **Comments** stored as audit events (`diff.comment`) until pec_server has a Comment table.
- **MoMo simulation:** numbers ending 0 decline, 9 time out, others pay after ~3.5 s.
- **LocationPicker:** sector lists for Kigali (all 3 districts), Musanze, Huye, Rubavu; other districts take free-text sector; cell is free text.
- **Stock images:** placeholders for non-property categories (search APIs rate-limited); generated in-house, no third-party rights.
- **ExportMenu:** CSV + Print only (no PDF); CSV escapes formula-like cells; hidden without the module's export flag.

### P1

- **Session:** `pec:session` {userId, expiresAt} in localStorage (12 h, 7 d with "keep me signed in"); replaces dev "view as" default. Server render = "loading"; AppShell renders children hidden while loading (keeps Next instant-navigation validation happy) and SessionProvider remounts per user.
- **Sign-out** sets `pec:signed-out` in sessionStorage so the guard goes to plain `/sign-in`; `startSession` clears it.
- **Seed v2:** `SEED_VERSION` 2; REQ-2026-0061 parked at the CEO step so the CEO always has a decision.
- **Home KPI ranges** are rolling (Today / Last 7 days / Last 30 days, default 7) vs the previous span; calendar week at Monday 09:30 read as "-100%".
- **Home for CEO/finance** after sign-in is `/dashboard`; everyone else `/`. `/dashboard` also open to the auditor (read-only, "Pending decisions").
- **Dashboard queue** lists all open approvals, mine first; others' items open read-only.
- **Demo hints** (password, OTP, reset link) show only in development.
- **Language:** EN only; FR/RW listed but disabled.
- **Auth art** uses a property photo instead of the design's blurred backdrop.

## P2a
- S09 built (not S09-alt): one-line summary strip instead of KPI cards.
- Overview stepper is month-only. Receipt = payment lines sharing one PAY ref. Deposits book to 2600 (liability). No overpayment credit.
- Wizard drafts in localStorage; photos use stock images; landlord payout day/collection mode not persisted; property commission override stored on Property.
- Unit "reserved" is derived from an active lease starting in the future. Tenant inline-create takes only name/phone/TIN.
- Property edit = "Edit details" modal, no full edit page. Payment reference duplicate check skipped.
- Param routes under (app) set `export const instant = false` (AppShell reads usePathname; cacheComponents prerender fails otherwise).

## P2b
- Payouts within the requester's own approval limit are approved directly; otherwise routed via resolveApprovalRoute (Finance ≤5M, CEO above).
- Rent commissions are derived per landlord×period from statements, not stored; only sale commissions live in db.commissions.
- Deal schema/stages replaced: listed → offer → under-contract → completed (+ withdrawn); one step forward, offer→listed allowed.
- Closing a ticket with a vendor cost creates an approved bill; cost above 500K needs an approved requisition.
- New listing is a modal, not a page. Seed bumped to v4 (RNG draw order preserved).

## P3 Events & ticketing
- QR fallback: `jsqr` (smallest pure decoder, lazy-loaded only when `BarcodeDetector` is missing). Camera denied → manual code entry + name/phone search.
- Doors: scans before start−1 h return NOT YET OPEN unless "Open doors now" (sets `doorsOpenedAt`, audited). Demo clock is 21 Dec, jazz night 27 Dec.
- Offline check-in: ticket list cached in localStorage, scans queued per device and synced on reconnect; conflicts flagged + audited. shortcut: localStorage not IndexedDB, upgrade with pec_server. Dev menu "Simulate offline" drives `useOnline()`.
- Offline box office: cash only (other methods hidden); SMS simulated (phone ending 00 fails).
- Order ref = first sale ref; ticket codes `TKT-<initials>-nnnnn` for new sales (seed keeps its codes).
- Cancel event → one refund approval for all orders; single refunds ≤200k immediate, else approval.
- Close checklist: requisitions in receipts-submitted = warning (not blocking); loss or >10% overrun needs a written reason instead of an approval.
- S21 uses its own rail layout (not WizardPage); (the `/edit/[step]` alias was removed in Q6a; nothing linked to it); `/close` redirects to `/report`. Discard draft is a visible danger button with Undo.
- S19 week strip and channel donut dropped (duplicated the list/bars). S20 default tab = Upcoming. Seed v5.
- S23 is a page with sticky summary (no stepper); mixed-category basket; VAT line "incl. VAT 18%".
- Chart kit: `Series.dashed`, null data points allowed, gradient ids sanitised (keys with spaces rendered black).

## P4
- Seed v6: design numbers settled in data — earbuds cost 22,000 → net-of-VAT margin 26% (design's 37% is gross-of-VAT); VAT per line half-up (41,600 → 6,346); orders end at ORD-2026-01033; supplier names kept from the seed; mugs 24,000/12,000; live queue of 22 orders from a separate RNG so older data is unchanged.
- POs within the requester's approval limit go straight to "sent" (same as P2b payouts).
- Staff discount over 10% keeps the order pending and notifies the manager (no Approval record).
- Write-offs are recorded as stock adjustments at cost, not posted as finance transactions. shortcut: no stock-loss ledger entry, add when finance gets an inventory account.
- Product photos: category-tinted icon tiles (ProductThumb). shortcut: no images, swap in StockImage when photos exist.
- Supplier paymentTermsDays 0 is shown as "on receipt".
- No walk-in customer record: the order form needs a customer (create inline).
- Delivery zones A/B/C (2,000/3,000/4,000) live in selectors DELIVERY_ZONES.

## P5
- Requisition paths are `/requisitions/...` (not `/operations/...`); approvals at `/approvals`.
- Approval rules live in the db (seed v7, `approvalRules` + `approvalRuleVersions`). First enabled match wins; the path then climbs the ladder (DM ≤2M → FM ≤5M → CEO) until a limit covers the amount, so a weak rule can't under-approve. Published rules affect new requests only; resubmitting a returned request resets its approval round (history stays in audit).
- Flows: no "budget changes" flow (no budget-change entity); a contracts flow was added. Transfers are instant (no approval).
- Payment books an "out" tx to the category ledger code; a cash return books an "in" tx to the same code so net = actual spend.
- Undo of a decision restores a 15 s snapshot of the collections the decision touched.
- Reconcile is a full page, not a 780 px panel. Accountants and finance see all requisitions.
- Over budget asks for a confirm only (no extra CEO step).
- Approval rules page is gated by the requisitions module; only admin / finance manager / CEO can edit, others see it view-only.

## P6
- Income + expenses are one `/finance/transactions` list (`?view=`); old paths redirect.
- Accounts use `?account=` / `?transfer=1` on `/finance/accounts`, not slug routes. Transfers are instant; bank → MoMo costs a 1,500 RWF fee booked to 5900; everything else is free.
- Bills: `draft` = "to review" (captured from email/upload), `void` = rejected. Approve within the user's limit approves (and pays when an account is picked); above it routes to approvals.
- Reconciliation matches 1 bank line ↔ 1 book line with equal amounts. Difference = (statement closing + outstanding book items) − books balance.
- Month close: auto tasks are computed from data (reconciliations, draft bills, uncategorised lines, missing receipts); manual tasks are ticked. Non-CEO "lock" sends the month to the CEO (in-review); only the CEO locks (type-to-confirm) and reopens (with reason).
- Budget changes apply directly for budgets:edit (finance, CEO); department managers send a notification request to the finance manager.
- Report favourites, schedules and exports live in localStorage per user. shortcut: device-only, move to server user prefs.
- P&L is cash basis; cost of sales = ledger 5000/5100/5300; non-revenue departments roll into "Shared".
- Seed v8 adds 4 uncategorised inbox lines (ledgerCode "") and 2 to-review bills; the seed test allows "" ledger codes.

## P8 Admin
- Routes follow nav (`/settings/users`, `/settings/roles`), not the analysis' `/settings/people/...`. No user detail page: row click opens the edit SidePanel (`?edit=slug`).
- Role edits are stored as `Role.grants` (only cells that differ from `MATRIX`); `permissions.roleGrant()` reads them through `setRoleSource`, registered once in `db.ts`. `check()`/`can()` signatures unchanged, so every guard, nav item and api `authorize()` reflects saves immediately. `useCheck` subscribes to the store.
- Roles are the fixed 8 `RoleSlug`s: no New/duplicate/delete role, no rename. Approval limit in the role panel is read-only (links to approval rules).
- Users & roles and Settings cells are locked for CEO and System admin. Guards (pure, tested): last active System admin can't be demoted/deactivated; the actor can't save a user or matrix change that drops their own `users:edit`.
- Invite phone is optional; invited users have `mfa:false` shown as "Setup pending" (2-step stays required). Invites expire 7 days after `invitedAt` (new optional field, falls back to `createdAt`).

## P7
- Routes are `/taxes`, `/taxes/vat/[period]`, `/contracts/...`, `/documents`, `/notifications` (plan §1, not the analyses' `/compliance/...` prefixes).
- Open PAYE/RSSB/CIT returns show the last filed amount of the same type as an "Estimate"; CIT annual shows "Not yet calculated".
- VAT worksheet input = all approved/paid bills of the month (same as `vatReturn`); only requisition receipts without EBM are shown as "not claimable" (informational, already excluded).
- "Mark ready" needs the month locked (S47); filing is allowed earlier. Paying a return books an out-transaction to its liability ledger (2200/2100/2300/2400/2500).
- ~~Expiring = within 60 days~~ superseded in P9a: Expiring = last 90 days per design (`CONTRACT_EXPIRING_DAYS`).
- Renewal is a ≤6-field modal (not a page): creates the next-term draft linked both ways. Department managers see only their department's contracts; confidential ones only CEO/finance.
- Documents use the seed's folders (Real estate, Events, Contracts, Receipts, Invoices, Tax, HR, Company); retention 10 years for tax/receipts/invoices; locked files can't be deleted or replaced; storage quota fixed 5 GB (shortcut).
- Notification prefs, tax reminders and contract alert toggles live in localStorage per user (shortcut until pec_server). Inline Approve only when it's the user's turn and within limit.
- No seed bump (all new fields optional); new seed notifications appear after "Reset demo data".

## P9a
- Commissions report (P9c) lives at `/print/commissions`, not `/real-estate/commissions/report`: it's a print layout and shares the `/print` shell (no app chrome).
- Desktop SidePanel is non-modal (list stays usable); dirty form panels ask "Discard changes?" via `panel-guard`.
- `/real-estate/leases/*` has no nav row; it highlights Tenants (`NAV_ALIASES` in `lib/nav.ts`).
- Seed v10: contract end dates spread (1 expired, 5 ≤30 d, 3 ≤60 d, 1 ≤90 d, rest later).

## Q0 kit settings
- Settings/profile index is a grouped card at lg+ and one grouped `Select` below lg (plan §4.4), not the S57 tablet scroll-tabs. `SettingsLayout` keeps `items`/`top` for current callers; `groups` opts into the index column.
- `UnsavedChangesBar` gains `variant="inline"` (S57 warning-soft bar, sticky under the header on md+, sticky footer above the safe area on phones) and `summary` ("1 unsaved change · Phone number"); `floating` stays the default.
- `useDirtyForm` (`hooks/use-dirty-form.ts`) reuses `panel-guard`: a dirty page registers the same "Discard changes?" ask, plus `beforeunload`. Settings/Profile nav links intercept via new `hasPanelGuard()`. Shortcut: one guard slot app-wide — a dirty SidePanel on a dirty page replaces it and clears it on close; upgrade to a guard stack if that combination appears.
- `LockedInput` shows plain text (no chips inside, S58 flaw) and is a focusable read-only input with the "why" line as its description.
- `StatusCircle` `skipped` = dashed circle + minus. StepRail: done/skipped use StatusCircle, current/upcoming show the step number; upcoming steps aren't links and say "Finish <current> first".
- SetupLayout "about N minutes left" = 1 min × (current + upcoming) steps, hidden on phone; phone top bar shows "3 of 6" and an overflow menu with "Save & finish later". No auth guard inside SetupLayout (wrap in `FullscreenShell`/route guard).
- `OutOfOfficeCard` delegate picker is a `Select` (lists are short); `today` is a prop to keep render pure. Number patterns: year `YYYY|YY|none`, separator `-`, `/` or none, pad clamped 1–8, overflow never truncates.

## Q0 kit mobile+states

- Atoms live together in `ui/mobile.tsx` (StateIcon, DragHandle, ShutterButton, ScanFrame, OverlayPill); molecules/organisms in `blocks/mobile.tsx`; `ResponsiveSheet` in `blocks/overlays.tsx`. Pure helpers in `lib/mobile.ts` (+ tests).
- `ui/drawer.tsx` default grab bar replaced by `DragHandle`, so every vaul sheet uses the atom.
- Toasts sit above sticky footers via `--toast-offset` (set by `MobileActionBar` with a ResizeObserver) read in the Toaster `offset` / `mobileOffset` (providers.tsx). Desktop stays bottom-right.
- ApprovalCard shows "Waiting N days" (time already waited, not a deadline — fixes the S63 "18 days" ambiguity). Tone: >7 days danger, >2 warning.
- SwipeAction: right = `onSwipeRight` (caller decides instant approve + Undo vs opening the sheet), left = `onSwipeLeft` must open the reject sheet. Always-visible ⋯ (48 px on phone) + long-press 500 ms + right-click open the same menu; reduced motion disables drag.
- ScanFrame (brackets) also replaces the check-in white square; check-in QR now runs on the shared `useCamera` `onFrame` loop (same 200 ms cadence, same 3 s de-dupe).
- CameraCapture file input drops `capture="environment"` so "upload a PDF" can actually pick files (capture forces the camera on Android).
- ErrorState: Try again is primary when there's a Copy secondary or `size="page"`, outline otherwise (existing panel callers unchanged). From 2 failed retries the copy adds "Share the error ID with …".
- NoAccess: `module`/`role`/`adminName`/`onRequest`/`requestedLabel`/`onBack` take plain strings (no domain types); legacy `owner` still works.
- OfflineBanner reads `useOnline` (or `offline` prop); "Send now" is shown disabled while offline (S62 flaw fix). Not yet mounted in AppShell (shell/* owned elsewhere).

## Q0 kit records
- `StatusDot`, `RiskBadge`, `ModuleBadge`, `IssueChip` live in `ui/indicators.tsx`; `Highlight` in `ui/highlight.tsx` (tokenizer `lib/highlight.ts`, no innerHTML). `ModuleBadge` covers the six departments plus operations (info), settings/security (neutral, security with lock), people (brand).
- `DiffRow` (blocks/records) is a standalone before→after line; unchanged values neutral with "(unchanged)". `DiffBlock` in timeline.tsx left as is.
- DataTable already had `groupBy`; added `stickyGroupHeader` and group headers in the phone card list. Sticky needs a max-height scroll container (caller's className).
- `dayGroupLabel` uses Kigali time like `formatDate`.
- `TaxDueSummary` total = `payableTotal` (estimates excluded); the late penalty is shown as "(estimate)" with a note. `PayrollTaxTable` totals are summed from the rows it shows; it computes no tax. `TaxBandsEditor` keeps bands contiguous (lower follows the band above), validates via `bandIssues`, and previews PAYE on 1,200,000 = 324,000.
- `ImportCheckTable` sorts errors → warnings → fixed → ready (`sortByIssue`); "Fix all like this (n)" shows the count before applying. `ImportSummaryTiles` reuse `KpiCard` `tone/selected/onSelect`; clicking a selected tile clears the filter.
- `ColumnMapper`: a PEC field maps to one column (others disabled "used by …"); unmapped = "Don't import".
- `SearchResults` is a self-contained listbox (aria-activedescendant); the palette may keep cmdk and reuse `SearchResultRow`. Shortcuts shown as Ctrl ⇧ Y.
- `SavedViewsMenu` storage is the caller's (shortcut: localStorage, upgrade with server prefs).
- Demo payroll: RSSB pension 6%/6%, maternity 0.3%/0.3%, CBHI 0.5% of net before CBHI (showcase only; rules belong to src/domain).

## Q0 data
- New permission modules `settings.company` and `settings.taxes` (shown on S55 automatically). Defaults: company — CEO/admin edit, finance view, auditor view; taxes — finance manager/CEO edit, admin/accountant/auditor view. `audit-log` is view-only for every role (no edit/delete): CEO/admin/auditor all, finance manager money modules (`auditScope()`/`visibleAuditEvents()` in `domain/audit.ts`), everyone else `view@o` = "My activity". The Audit log nav item is hidden for own-scope roles.
- Audit hash chain uses a hand-written sync SHA-256 (`lib/sha256.ts`, tested against node:crypto) because the seed and `audit()` write synchronously and Web Crypto is async-only. `hash = sha256(prevHash + canonicalJson(event with prevHash, without hash))`; order is `seq`. `audit()` in `api/client.ts` now seals every new event onto the chain. Actor `"system"` is used for bank feed syncs.
- Seed v11 extras use a second RNG (`20261222`) so all v10 data is byte-identical apart from the new fields/collections. Audit: last 30 days only, ~296 events (existing approvals/payments/logins + transfers, requisitions, filings, 30 bank-feed syncs, 3 failed sign-ins for Claudine Kamikazi, Eric Mugabo's role change with reason + affects JB/EH/OM, a payroll export, then views/sign-ins/exports to fill).
- Company stays a singleton (`db.company`), written with new `setCompany()` in `db.ts` (persisted like a collection). `setup.completedAt` is set in the seed so the app isn't hijacked; `resetSetup()` brings the wizard back.
- Departments keep `headId` as the manager; added `code`, `colour` (chart token), `archived`.
- Numbering: `formatDocNumber()` in `domain/settings.ts`; `nextRef()` now formats through it (output unchanged). `DEFAULT_NUMBER_FORMATS` mirror today's prefixes (payout and purchase order both use PO, as the data already does). nextRef does not yet read `db.numberFormats`.
- Payroll: 21 employees (all users except the 2 auditors and 2 invited staff), flat pay for the last 6 months, gross 14,000,000 (the P6 figure). `PAYROLL` is now derived (`payrollTotals`) → PAYE 3,448,000 and RSSB 2,092,352 per month instead of the old hand-typed 2,115,000/1,120,000; no finance test depended on those, so the seed wasn't tuned to the old (inconsistent) numbers. Department salary split in the ledger keeps the P6 headcount shares (changing it would move department P&Ls).
- Tax rates: two versions (2025 with pension 3%+3%, 2026 with 6%+6% flagged `toConfirm`). CBHI = 0.5% of (gross − PAYE − employee pension − employee maternity). RSSB total includes CBHI. Late-filing estimate = 10% + 1.5% per started month (confirm with Finance); never in the Pay amount (`payBreakdown`).
- Delegation: `checkOnBehalf()` uses the absent approver's grant with the lower of the two limits; a stand-in with no limit of their own (e.g. the seeded Diane → Jeanne, an accountant) can't approve anything. Seed delegation left as is; the S58 UI should warn.
- Imports: who = admin/CEO/finance for every type, department managers for their own module's types; opening balances and transactions only admin/CEO/finance (`canImport`). Opening balances set `Account.openingBalance/openingDate` on `company.booksStart` (balances are derived from that, so it's the journal equivalent; there is no "Opening balance equity" ledger code because ledger accounts have no equity type). Transactions become unmatched bank statement lines. Undo: 24 h, keeps records with dependants (matched lines, tenants with leases, products with stock moves, customers with orders).
- Search: people are a light directory for everyone (no `users:view` needed to find a name); every other kind is filtered by `can(view)` with department/owner before ranking and counting.
- `read-excel-file` added; only `lib/excel.ts` imports it, dynamically (`read-excel-file/browser`, `readSheet`).

## Q1
- Unknown URLs under `(app)` are caught by `(app)/[...missing]` calling `notFound()` so the shell stays (root `not-found` renders without the (app) layout). Static routes still win over the catch-all.
- Error boundaries accept both `retry` (Next 16.5) and `reset`.
- Record "not found" uses `NotFoundState` (neutral, no retry), not `ErrorState`.
- Access requests are notifications (`type: system`) to the module owner, linking to `/settings/users?edit=<slug>&module=<module>`; rate limit 1/hour/module.
- Toast stays bottom-right (existing Toaster), not the design's top-right.

## Q3
- Audit API in new `data/api/audit.ts`; PAYE/WHT in `data/api/payroll-tax.ts` (`payrollTaxApi`) to avoid editing compliance.ts in parallel.
- Finance manager may export the audit log of their (money) scope; own-scope roles can't export.
- PAYE + RSSB pay as one approval (subject = PAYE return). Direct pay only for finance manager/CEO within limit; otherwise "Send for approval". Pay requires filed. Penalty is an estimate, never paid.
- "Post payroll" added on the PAYE page (books salaries by line department + withheld), so a month that isn't posted isn't a dead end. Default account BK Main.
- `SERVICE_SUPPLIER_TIN` in seed/finance.ts (KK Security); Umurava left without TIN to show the warning.
- Events "Refunds"/"Promo codes" reports removed (no data page); other non-viewers tagged "Live list".

## Q2
- `/settings` desktop renders index + Company profile in place (no redirect); phone shows the grouped list only. Unbuilt S57 pages (fiscal year, chart of accounts, channels, integrations, backups) are left out of the index rather than linking to ComingNext.
- Departments: edit name/code/manager + archive (blocked with people/open requests); no "Add department" because departments are a fixed enum wired into modules/permissions.
- Company defaults (currency, time zone, formats) are LockedInputs; no schema fields for them.
- Tax settings: saving creates a new version from a future date (never edits past); scheduled versions can be cancelled (also via Undo).
- Notifications page saves as one dirty form (brief: every edit via useDirtyForm), not instant toggles. Out of office uses the kit `OutOfOfficeCard` (its own Save), plus a warning when the delegate's limit is lower/none.
- Number formats: `nextRef(rows, key)` accepts a doc type or the original prefix; changing a prefix needs `next` ≥ last used.

## Q4 setup (S59)
- Setup step id `people` renamed `invite` (URL `/setup/invite` per plan-2 §2); seed marks all steps done.
- Opening balances stay on `Account.openingBalance/openingDate` (dated books start). The trial balance already posts their sum against 3000; Q4 adds 3000 "Opening balance equity" to the chart (`LedgerAccount.type` gains `equity`). Re-saving an account replaces its opening entry, so it is idempotent without a separate journal store. shortcut: no journal entity; add one with accrual journals in pec_server.
- Company step reuses `settingsApi.saveCompanyProfile` + `companyErrors` (same validation as /settings/company) but not its form: the settings form carries dirty/changed markers and an unsaved bar that a wizard step doesn't want. Departments reuse `saveDepartment`/`setDepartmentArchived`, approvals publish through `publishApprovalRules` (requisition flow), invites through `inviteUser`/`inviteErrors`.
- Taxes step stores `company.taxes {paye, wht, vatFiling, rssbNumber}` (additive optional field).
- Session guard lives in `SetupResumeCard` on Home (/ and /dashboard), not in the shell: admin/CEO are sent to /setup once per session until "Save & finish later" (`sessionStorage pec:setup-deferred`). Others see "PEC is still being set up by …".
- `completeSetup` marks untouched steps as skipped; Company and Departments must be done.
- Money step on phone keeps the inline add row (stacked) instead of a bottom sheet. shortcut: add the sheet if the stacked form feels long.
- Dev menu (shell/dev-menu.tsx) gains "Reset setup" (additive, one item).

## Q4 import (S60)
- Per-type fields, aliases and the row checker live in `domain/import-rules.ts` (pure); `data/selectors/import.ts importContext(db)` feeds lookups. The browser and `importsApi.runImport` run the same checker.
- Formatting-only changes are silent (phone reformatted, ID spaces, thousands separators); text in amounts ("1.150.000 Frw"), changed case and non-MTN/Airtel prefixes are warnings with an automatic fix. Errors are skipped unless fixed.
- Tenants: lease columns (property, unit, rent, lease start) are optional as a group; a row with any of them needs all, and creates Tenant + Lease (no rent invoices yet; shortcut: schedule is generated when the lease is opened/renewed in pec_server).
- Sample `public/samples/tenants_kacyiru_2026.csv` is generated by `node scripts/gen-import-samples.ts` from the seed (231/12/5). The seed has only 5 vacant units, so most sample rows are tenants without a lease.
- Suppliers: TIN is required (schema requires it), not a warning as S60 §10 suggested.
- Undo removes records created by the job unless something outside the job depends on them (payments, orders, POs, matched lines, other leases); a tenant's own imported lease goes with it.
- `/events/import` redirects to `/settings/import` (no ticket-sales type).
- Import chunks of 50 extend one ImportJob (`jobId`); skipped = rows in file − created.

## Q5
- One decision UI: `ApprovalDecisionSheet` in `sections/shared/approvals.tsx`. Desktop keeps one-key Approve (A); Reject/Ask now open the sheet instead of the inline-note + ConfirmDialog.
- Quick approve is refused for the final step of payouts, tax returns and refunds (money leaves on approval) — they always get the sheet.
- Delegation: a step is a stand-in's when the absent approver (same role, same department for managers) has an active delegation to them today; `checkOnBehalf` limits apply, and a stand-in with limit 0 can't approve.
- Swipe Undo toast is 6 s; other decision toasts keep 10 s (server undo window 15 s).
- Receipt reminders (requisitions + events bills) share `shared/reminder-modal.tsx`.

- Q6a: buyer payments on sales are held for the seller, so they post to liability 2610 "Buyer funds held for sellers", never income. Contracts above 5,000,000 RWF need the `contract` approval before signing. Auditors get no Users & roles access (S55).
