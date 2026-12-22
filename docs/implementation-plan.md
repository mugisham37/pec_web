# PEC: Pages, Sections and Routes Implementation Plan

Status: **draft for approval**. Nothing in this plan is built yet.
Inputs:

- 56 design images (`reference/Designed`, S01–S55)
- the per-screen analysis in `docs/analysis/SNN.md`; **read the matching file before building each screen**
- `docs/analysis/requirements.md`: 186 requirement IDs and the data model
- the finished foundation (`src/components/{ui,blocks,charts,patterns,shell}`, theme in `globals.css`)

Rules:

1. **Build only designed screens (S01–S55).** S04 is also in scope because S03.md specifies it. Undesigned screens (S56 Audit log, S57+ settings home, setup wizard, import, profile, states board, mobile approvals and capture, Ctrl K results, PAYE/WHT/CIT returns) get a route that shows `EmptyState "Designed next"` so links never 404.
2. **The images are layout and content references only.** Their purple colours are ignored; the warm-stone and orange theme is the source of truth. Every flaw listed in section 8 of each analysis file is **fixed, not copied**.
3. **Layering is strict:** route `page.tsx` → _section_ (domain, reusable) → _block / pattern_ (generic) → _ui atom_. Pages only compose sections and hold no markup logic beyond layout.
4. **Iterate.** After each screen: screenshot at 1440, 1024 and 390, compare with the design image, list what could be better, fix it, then move on. The plan may change when implementation shows a better way; changes are recorded in `docs/decisions.md`.

---

## 1. Information architecture and routes

### 1.1 Final route map

Where agents disagreed, these are the decisions:

- **Short top-level URLs.** No `/operations`, `/compliance` or `/records` prefixes; sidebar groups don't need URL segments.
- **`/ecommerce`, not `/shop`**, so the URL matches the label users see.
- **Income and Expenses merge into `/finance/transactions`.** The old links redirect with `?type=`.

| Area          | Route                                                                                                                                                                                                                                 | Screen          | Notes                                                                   |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------- | ----------------------------------------------------------------------- |
| Auth          | `/sign-in` · `/sign-in/verify` · `/forgot-password` · `/reset-password/[token]` · `/invite/[token]`                                                                                                                                   | S01 S02 S03 S04 | AuthLayout; `?next=` is kept through 2-step verification                |
| Home          | `/` (My work) · `/?welcome=1`                                                                                                                                                                                                         | S06 S05         | Welcome modal is URL-driven; My work is configured per department       |
| Company       | `/dashboard?period=&date=`                                                                                                                                                                                                            | S07             | CEO and Finance only                                                    |
| Real estate   | `/real-estate`                                                                                                                                                                                                                        | S08             |                                                                         |
|               | `/real-estate/properties` · `/new?step=&draft=`                                                                                                                                                                                       | S09 S10         | List state lives in the URL; wizard autosaves a draft                   |
|               | `/real-estate/properties/[propertySlug]` + `/units` `/leases` `/money` `/maintenance` `/documents` · `?unit=A-102`                                                                                                                    | S11             | Tabs are child routes; unit opens a SidePanel                           |
|               | `?newLease=1&step=` on property/unit · `/real-estate/leases/new` (phone) · `/real-estate/leases/[leaseRef]`                                                                                                                           | S12             | 780 SidePanel on desktop, page on phone                                 |
|               | `?unit=…&pay=1` · `/real-estate/rent` · `/real-estate/rent/payments/[paymentRef]`                                                                                                                                                     | S13             | Payment receipt has its own URL                                         |
|               | `/real-estate/tenants` · `/tenants/[tenantSlug]`                                                                                                                                                                                      | S14             |                                                                         |
|               | `/real-estate/landlords` · `/landlords/[landlordSlug]` · `/statement?period=`                                                                                                                                                         | S15             | List and profile are composed from existing sections (no design needed) |
|               | `/real-estate/commissions?period=&tab=`                                                                                                                                                                                               | S16             |                                                                         |
|               | `/real-estate/maintenance?view=board` · `/maintenance/[ticketRef]`                                                                                                                                                                    | S17             |                                                                         |
|               | `/real-estate/sales?view=pipeline` · `/sales/[dealRef]`                                                                                                                                                                               | S18             |                                                                         |
| Events        | `/events` · `/events/list?status=&view=` · `/events/new` → `/events/[eventSlug]/setup/[step]`                                                                                                                                         | S19 S20 S21     |                                                                         |
|               | `/events/[eventSlug]` + `/tickets` `/sales` `/attendees` `/budget` `/tasks` `/documents` `/history`                                                                                                                                   | S22             |                                                                         |
|               | `/events/sell?event=` · `/events/sell/receipt/[orderRef]`                                                                                                                                                                             | S23             | Full page (box office)                                                  |
|               | `/events/[eventSlug]/check-in?gate=`                                                                                                                                                                                                  | S24             | Fullscreen, offline-capable                                             |
|               | `/events/[eventSlug]/report`                                                                                                                                                                                                          | S25             |                                                                         |
| E-commerce    | `/ecommerce` · `/ecommerce/orders?order=` · `/orders/new` → `/orders/[orderRef]`                                                                                                                                                      | S26 S27 S28     |                                                                         |
|               | `/ecommerce/products?product=` · `/products/[sku]` · `/ecommerce/inventory` · `/ecommerce/purchases` · `/purchases/[poRef]/receive` · `/ecommerce/returns` · `/returns/[returnRef]` · `/ecommerce/customers` · `/ecommerce/suppliers` | S29–S32         | Customers and suppliers use the list scaffold (no design needed)        |
| Operations    | `/requisitions?scope=mine\|department\|all` · `/requisitions/new` · `/requisitions/[reqRef]` · `/requisitions/[reqRef]/reconcile`                                                                                                     | S33 S34 S35     |                                                                         |
|               | `/approvals?type=` · `/approvals/[type]/[ref]`                                                                                                                                                                                        | S36             |                                                                         |
| Finance       | `/finance` · `/finance/transactions?type=` · `/finance/invoices` · `/invoices/new` · `/invoices/[invoiceRef]`                                                                                                                         | S38 S39 S40     |                                                                         |
|               | `/finance/bills?bill=` · `/finance/accounts` · `/accounts/transfer`                                                                                                                                                                   | S41 S42         | Transfer opens as a modal over the accounts page                        |
|               | `/finance/reconciliation/[accountSlug]/[period]` · `/finance/budgets/[fiscalYear]` · `/finance/close/[period]`                                                                                                                        | S43 S44 S47     |                                                                         |
| Reports       | `/reports?category=` · `/reports/profit-loss?period=&compare=&split=`                                                                                                                                                                 | S45 S46         |                                                                         |
| Compliance    | `/taxes` · `/taxes/vat/[period]` · `/contracts` · `/contracts/[contractRef]` + tabs                                                                                                                                                   | S48–S51         |                                                                         |
| Records       | `/documents?folder=&file=` · `/notifications?tab=`                                                                                                                                                                                    | S52 S53         |                                                                         |
| Admin         | `/settings/users?invite=1` · `/settings/users/[userSlug]` · `/settings/roles?role=` · `/settings/approval-rules/[flow]`                                                                                                               | S54 S55 S37     | SettingsLayout                                                          |
| Designed next | `/audit-log` · `/settings` · `/settings/import` · `/profile`                                                                                                                                                                          | –               | EmptyState                                                              |

### 1.2 Navigation

- **Workspace switcher** (already built): Company · Real estate · Events · E-commerce · Finance. Each workspace has its own top sidebar group, filtered by role.
- **Shared groups always below:** Operations (Requisitions, Approvals with a count badge), Compliance (Taxes, Contracts), Records (Documents, Notifications), Admin (Users, Roles, Approval rules; admins only).
- **Exactly one active row** (`activeHref`). This fixes the "two items highlighted" flaw seen in about ten designs. The workspace is inferred from the URL, so deep links land in the right workspace.
- **Breadcrumb:** workspace › section › entity name (from data, not the slug).
- `src/lib/nav.ts` becomes `navFor(workspace, role)`.

### 1.3 URL state

- Everything shareable lives in the query string: filters, tabs, period, open panel (`?unit=`, `?bill=`), wizard step.
- One small hook, `useQueryState(key, parse, serialize)`, in `src/lib/url-state.ts`. No new dependency.
- Back and Forward close panels.

---

## 2. Roles and permissions

Reconciled from `S55.md` and `requirements.md`:

| Role               | Slug                                                                    | Scope                                        | Approval limit (RWF) |
| ------------------ | ----------------------------------------------------------------------- | -------------------------------------------- | -------------------- |
| CEO / Owner        | `ceo`                                                                   | all                                          | unlimited            |
| System admin       | `system-admin`                                                          | system settings and people; no money actions | –                    |
| Finance manager    | `finance-manager`                                                       | all finance, read others                     | 5,000,000            |
| Accountant         | `accountant`                                                            | finance; prepares, cannot approve            | –                    |
| Department manager | `department-manager` + `department: real-estate \| events \| ecommerce` | own department                               | 2,000,000            |
| Department staff   | `department-staff` + department                                         | department operations, own requisitions      | –                    |
| Door staff         | `door-staff`                                                            | `ticket.check-in` and `ticket.sell` only     | –                    |
| Auditor            | `auditor`                                                               | all, read-only, has an end date              | –                    |

- **Access levels:** `none < view < own < department < edit < full`, plus action flags `approve`, `export`, `delete`. The matrix is in `S55.md` and becomes `src/domain/permissions.ts`.
- **API:** `can(user, "invoices", "approve", { amount, department })` (pure, unit-tested), a `<Can>` wrapper, and `useCan()`.
- **Route guard:** a page the user can't see renders `NoAccess` with the owner to ask. Actions the user can't take are **hidden when that is obvious** and **disabled with a Tooltip saying why** when the user expects them (for example "Above your 2,000,000 limit: sends to Finance").
- **Self-approval is blocked everywhere.**
- **Dev "View as" switcher** in the user menu (dev builds only) so every role can be demoed. The default demo user is the CEO.

---

## 3. Data layer (dummy data, built to be replaced)

- **`src/domain/*.ts`:** zod schemas and types for the 43 entities in `requirements.md` §5 (Property, Unit, Tenant, Lease, RentPayment, Landlord, Payout, Commission, MaintenanceTicket, Deal; Event, TicketType, Ticket, TicketSale, CheckIn; Product, Variant, StockMovement, Order, OrderLine, Customer, Supplier, PurchaseOrder, Return; Account, Transaction, Invoice, Bill, Budget, Requisition, Receipt, Approval, ApprovalRule, TaxReturn, Contract, Document, User, Role, Notification, AuditEvent, Period…).
- **`src/data/seed/*.ts`:** **one deterministic source**. Many design flaws are numbers that contradict across screens, so every figure is derived, never typed twice:
  - KPI totals are computed from records
  - weekdays come from dates
  - "today" is fixed at **Mon 21 Dec 2026, Africa/Kigali** (`src/data/clock.ts`)
  - Rwandan sample content: Kacyiru, Kimihurura and Nyarutarama properties; BK Arena and Kigali Convention Centre events; MTN MoMo, Airtel Money, BK and Equity; real-looking TINs
- **`src/data/db.ts`:** an in-memory store with `useSyncExternalStore` and localStorage persistence (versioned key, "Reset demo data" in the dev menu). Mutations (approve, record payment, adjust stock) change state, so flows feel real across pages.
- **`src/data/api/<module>.ts`:** async functions with ~300 ms simulated latency and a 2% failure flag in dev, so loading and error states actually show. When pec_server endpoints exist, only this folder changes.
- **`src/domain/rules.ts`:** business rules in one place.
  - VAT 18%, rounded per line, half-up; prices are stored VAT-inclusive for shop and tickets and VAT-exclusive for invoices, with a clear helper.
  - Withholding 15%.
  - Approval thresholds: Department manager 2M, Finance 5M; stock write-off over 100,000; refund over 200,000.
  - Late fee rule, commission rules, and lease and rent schedule generation.
  - Each rule gets unit tests.
- **Money is RWF only.** Every currency picker in the designs is removed.

---

## 4. Section layer (reusable domain components)

`src/components/sections/<domain>/`. Each section takes data via props, has a loading skeleton and empty and error states, and documents which screens use it. Duplicates proposed by different agents are merged here.

### 4.1 Page scaffolds (`sections/scaffold`)

| Section                                                                                                                        | Merges                                             | Used by                                                                          |
| ------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------- | -------------------------------------------------------------------------------- |
| `ListPage` (header, KPI strip, tabs, `ListToolbar`, DataTable or card list, pagination, BulkActionBar, empty and error states) | ListPageScaffold, EntityListPanel, ListToolbar     | S09 S14 S16 S20 S27 S29–S33 S39 S41 S50 S52 S54, customers, suppliers, landlords |
| `ListToolbar` (search, FilterChipGroup, FilterDropdowns, sort, view toggle, active chips, result count, ExportMenu)            |                                                    | every list                                                                       |
| `DetailPage` (EntityHeader, route-tab nav `LinkTabs`, main and aside columns, sticky actions on phone)                         | PropertyHeader, EventHeader                        | S11 S14 S15 S18 S22 S51 S54, lease and order pages                               |
| `DetailPanelHeader` (ref, status, tags, tracker, ⋯ menu)                                                                       | EntityDetailPanelHeader                            | S27 S29 S31–S36 S39 S41                                                          |
| `WizardPage` (StepFlow, aside preview or summary, `DraftStatus` autosave)                                                      | WizardLayout, AutosaveStatus                       | S10 S12 S21 S28 S34 S40                                                          |
| `OverviewPage` (PeriodBar, KpiRow, DashboardGrid, panels that load and fail on their own)                                      |                                                    | S07 S08 S19 S26 S38                                                              |
| `PeriodBar` (Month/Quarter/Year/Custom, picker, compare)                                                                       | PeriodToolbar, DashboardFilterBar, ReportFilterBar | overviews, S15 S16 S46                                                           |
| `KanbanPage` (board on desktop, grouped list on phone, plus a "Move to…" menu for keyboard users)                              |                                                    | S17 S18, orders board                                                            |

### 4.2 Cross-domain sections (`sections/shared`)

| Section                                                                                                                                        | Used by                             |
| ---------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------- |
| `DecisionQueue` and `ApprovalRow` (inline approve/reject, threshold-aware)                                                                     | S07 S08 S19 S26 S36 S38 home        |
| `DeadlineList` (due-soon list; a variant renders as a calendar card)                                                                           | S06 S07 S14 S48 S50 S51 S53         |
| `AlertList`, `NeedsAttentionList`                                                                                                              | overviews, S11                      |
| `RankedList` (top N with bars)                                                                                                                 | S08 S16 S19 S26                     |
| `QuickActionCard`, `SetupChecklist`, `TaskList`, `WeekStrip`                                                                                   | S05 S06 S22 S25                     |
| `RecordPaymentForm` + `AllocationPreview` + `PaymentCollector` (MoMo push request with waiting/paid/declined/timeout states, cash, bank, card) | S13 S14 S18 S23 S27 S28 S32 S33 S41 |
| `SendRemindersModal`                                                                                                                           | S08 S11 S13 S14                     |
| `PartyPicker` (Combobox with inline create; tenant, customer, supplier, payee)                                                                 | S12 S13 S28 S31 S34 S40 S41         |
| `ApprovalPathTimeline` (preview, current, skipped and comment steps)                                                                           | S33–S37                             |
| `BudgetImpactBar`                                                                                                                              | S33–S36 S44                         |
| `ReadinessChecklist`, `CloseChecklist`                                                                                                         | S25 S34 S35 S47 S49                 |
| `SignOffCard`                                                                                                                                  | S36 S47 S49 S51                     |
| `EquationStrip` (A − B = C)                                                                                                                    | S43 S47 S49                         |
| `LinkedEntities`                                                                                                                               | S11 S36 S51 S52                     |
| `DocumentPreviewPane`, `FilePreviewPanel`, `ReceiptViewer`, `UploadModal`                                                                      | S35 S40 S41 S48 S51 S52             |
| `ActivityPanel` (history and comments)                                                                                                         | every detail page                   |
| `NotificationItem`                                                                                                                             | S53, bell popover, S06              |
| `PeriodLockBanner`                                                                                                                             | S39 S46 S48 S49                     |
| `ImportWizard`, `ExportMenu`                                                                                                                   | lists (import is designed next)     |
| `PhotoUploader`, `LocationPicker` (district, sector, cell)                                                                                     | S10 S21 S29                         |
| `ChoiceTileGroup`                                                                                                                              | S10 S12 S21                         |

### 4.3 Domain sections

- **Real estate:** `PropertyCard`, `OccupancyBreakdown`, `UnitMap` (plus a list alternative, with status shown by icon and label, not colour alone), `UnitPanel`, `UnitsEditor`, `LeaseTermsForm`, `LeaseSummaryAside`, `LeaseStatusBadge`, `LeaseProgressCell`, `ArrearsTable`, `PayoutWaterfall`, `PayoutActionCard`, `MaintenanceSummary`, `TicketCard`, `ReportIssueModal`, `DealCard`, `StageMoveModal`, `RenewalDecisionCard`
- **Events:** `EventCard`, `EventStatusBadge`, `TicketSplitBar`, `TicketCategoryEditor`, `EventPreviewCard`, `RevenueProjection`, `BudgetVsActualList`, `ChannelBreakdown`, `EventMoneyPanel`, `CategoryTilePicker`, `BuyerFields`, `CheckoutSummary`, `ScanResultPanel` (8 verdicts, each with icon, word and colour), `OfflineSyncBadge`
- **E-commerce:** `ProductCard`, `ProductPicker`, `CustomerSummaryCard`, `OrderSummaryPanel`, `OrderProgressDots`, `DeliveryCard`, `StockPositionPanel`, `StockMovementList`, `StockAdjustDialog`, `StockImpactCallout`, `ReceiveLinesTable`, `RefundComposer`, `StockAlertList`
- **Finance:** `AccountCard`, `CashByAccountList`, `TransactionList` (table on desktop, card list on phone), `BookingPreview`, `MatchSuggestionCard`, `DualLedgerMatcher`, `CaptureReviewPanel`, `PayFromToRow`, `BudgetUsageTable`, `BreakEvenCard`, `DepartmentSplitBar`, `PaymentInstructions`, `ReportCard`, `ScheduleReportModal`, `DrillDownPanel`, `TaxWorksheetTable`, `RuleCard`, `RuleTester`
- **Admin:** `InvitePersonForm`, `PermissionMatrix`, `AccessLevelMenu`, `RoleSummaryPanel`, `PermissionPreview`, `ChannelPreferencesMatrix`, `FolderNav`

### 4.4 Kit upgrades needed first

- **DataTable:**
  - `mobileCard` render prop (switches to a card list below 768)
  - built-in pagination and a server-style `pageCount`
  - column visibility per breakpoint, which already exists as `hideBelow`
  - skeleton row count
- **`LinkTabs`:** route-based tabs with a scrollable overflow on phone.
- **`PageHeader`:** a slot for tabs and the KPI strip.
- **SidePanel:** `fullPageOnMobile` (deep content becomes a page on phone, not a sheet) and `?param` sync.
- **`MoneyText` sizing:** `clamp()` so big KPI values shrink instead of overflowing. This fixes the "64,250,…" truncation.
- **NumberTicker:** render the final value on the server and animate only on mount in view (no "0" flash).
- **PeopleStack:** fix the overlap clipping.
- **`toastUndo(message, onUndo)`** helper; see §6.

---

## 5. Responsive rules (applied everywhere)

| Width     | Layout                                                                                                                                                                                                                                                                                    |
| --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ≥1280     | Full sidebar; DashboardGrid 12 columns; list beside panel; 3-column detail (main, aside)                                                                                                                                                                                                  |
| 1024–1279 | Sidebar collapses to the icon rail by default; detail aside drops under main; KPI 4-up becomes 2-up                                                                                                                                                                                       |
| 768–1023  | Rail or drawer; tables hide low-priority columns (`hideBelow`); SidePanel 480 overlays                                                                                                                                                                                                    |
| <768      | Drawer nav + MobileBottomNav for door staff and approvers; tables become card lists; SidePanel becomes a bottom sheet (or a page when `fullPageOnMobile`); wizards show one step per screen with a sticky footer; charts get a summary-first header and horizontal scroll for wide charts |

- **Sizes shrink as well as reflow:**
  - page title 30 → 24 px
  - KPI value `clamp(22px, 2.2vw, 28px)`
  - card padding 20 → 16 px
  - gaps 24 → 16 px
  - tap targets at least 40 px on touch
- **Every drag interaction has a menu alternative,** for keyboard and touch.

---

## 6. Messages, states and feedback (one system)

| Situation            | Component                                         | Tone and colour                    | Wording rule                                                                                                             |
| -------------------- | ------------------------------------------------- | ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Action succeeded     | sonner `toast.success`                            | success green                      | Past tense, names the thing: "Payment of 450,000 RWF recorded for Unit A-102". Adds **Undo** when reversible within 10 s |
| Long action          | `toast.promise`                                   | neutral, then success or danger    | "Sending 12 reminders…" → "12 reminders sent"                                                                            |
| Action failed        | `toast.error` + retry                             | danger rose                        | What failed + why + what to do: "Couldn't record payment. MoMo timed out. Try again or record as cash."                  |
| Form field invalid   | FormField `error`                                 | danger, inline, on blur and submit | Specific: "Amount can't be more than the 1,200,000 RWF owed"                                                             |
| Page-level risk      | Banner                                            | warning or danger, persists        | "Period Nov 2026 is locked. Changes need the CEO to reopen it."                                                          |
| Info and tips        | Callout                                           | info blue                          | Optional, dismissible                                                                                                    |
| Destructive action   | ConfirmDialog (type-to-confirm when irreversible) | danger                             | States the consequence and count                                                                                         |
| Above approval limit | Button label changes + Tooltip                    | brand                              | "Send for approval (Finance)" instead of "Approve"                                                                       |
| Loading              | Skeletons shaped like the content; per-panel      | –                                  | Never a full-page spinner                                                                                                |
| Empty                | EmptyState: icon + one line why + one primary CTA | –                                  | "No tenants yet. Add the first lease to start collecting rent."                                                          |
| Error                | ErrorState with retry; panels fail independently  | danger                             |                                                                                                                          |
| No access            | NoAccess + who to ask                             | neutral                            |                                                                                                                          |
| Offline              | OfflineState / OfflineSyncBadge                   | warning                            | Only check-in and cash ticket sales work offline                                                                         |

All copy lives in each section and is reviewed against the "exact wording" lists in `docs/analysis/SNN.md` §6.

---

## 7. Pop-up or page: decision rules

- **Page:** anything with a table, more than 6 fields, a multi-step flow or a printable artifact, or anything someone may share. Examples: wizards, statements, reports, reconciliation, the check-in scanner, the box office.
- **SidePanel (560 or 780):** a record opened from a list where the list context matters. It has a URL param and becomes a page on phone when it is deep. Examples: bill, order, product, transaction, unit.
- **Modal:** a short form of 6 fields or fewer, or a decision. Examples: record stock adjustment, transfer, schedule report, mark filed, invite.
- **ConfirmDialog:** destructive or irreversible actions. Examples: delete, void, lock period, issue invoice (EBM lock), let a contract end.
- **Popover:** reveal-only details. Examples: match explanation, permission description.
- **Inline:** quick edits with Undo. Examples: InlineEditTitle, status chips, snooze.

The per-screen choices are in each `SNN.md` §5 and follow these rules.

---

## 8. Cross-cutting design fixes (from all 55 analyses)

1. One active nav row; no "Dashboard + Overview" duplicates.
2. All numbers come from one seed, so KPIs equal their lists and percentages add to 100.
3. Weekdays come from dates (the designs get Sunday 27 Dec 2026 wrong).
4. No currency pickers: RWF only.
5. VAT maths is defined once: inclusive vs exclusive, per-line rounding, exempt lines.
6. Status is never shown by colour alone: icon + word + colour.
7. Typos and garbled demo names are replaced by the seed.
8. Only one primary button per view; Discard and Cancel are never the loudest.
9. Disabled buttons explain why (Tooltip).
10. Drag always has a menu alternative.
11. Self-approval is blocked; thresholds come from `rules.ts`.
12. The Finance manager can't manage users (S54 is demoed as `system-admin`).

---

## 9. Images and assets

- **`public/stock/`:** about 45 curated free-licence photos (Unsplash or Pexels), downloaded once and served locally through `next/image`, with `public/stock/CREDITS.md`. Subjects:
  - Kigali-style apartment blocks, villas, offices and plots (16:9, ×14)
  - repair photos (×4)
  - concerts, stages, conferences and event posters (×8)
  - products: electronics, home goods and drinks on plain backgrounds (×12)
  - receipts and a delivery note (×4)
  - one auth and welcome art piece
- **No people photos:** avatars stay initials only (decided earlier).
- **Every image slot also has a generated fallback** (PixelMark pattern on `--sunken`), so a missing file never breaks the layout. These are swapped later for brand-generated images.

---

## 10. Phases (each ends with check + build + 3-width screenshots compared to the design)

| Phase                             | Scope                                                                                                                                                                                                                                         | Done when                                                                                                                 |
| --------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| **P0 Platform**                   | Domain types, seed and clock, db store, api layer, rules + tests, permissions + `<Can>` + View-as, URL-state hook, `navFor` + workspaces, kit upgrades (§4.4), scaffolds (§4.1), shared sections (§4.2), stock assets, "Designed next" routes | `/dev/ui` shows every section in all its states; rule and permission tests pass                                           |
| **P1 Access and home**            | S01 S02 S03 S04 S05 S06 S07                                                                                                                                                                                                                   | Sign-in → verify → My work works for each role; CEO dashboard drills into pages                                           |
| **P2 Real estate**                | S08–S18 + landlords list and profile                                                                                                                                                                                                          | Add property → assign lease → record rent → statement → payout is one connected flow on the seed                          |
| **P3 Events**                     | S19–S25                                                                                                                                                                                                                                       | Create event → sell → check in (offline mock) → close report                                                              |
| **P4 E-commerce**                 | S26–S32 + customers and suppliers lists                                                                                                                                                                                                       | Order → MoMo collect → fulfil → return → restock; PO receive creates a bill                                               |
| **P5 Requisitions and approvals** | S33–S37                                                                                                                                                                                                                                       | Request → approve within limits → pay → reconcile receipts; rule tester works                                             |
| **P6 Finance**                    | S38–S47                                                                                                                                                                                                                                       | Transactions, invoice issue (EBM mock), bills, transfer, reconciliation, budgets, reports, P&L drill-down, month-end lock |
| **P7 Compliance and records**     | S48–S53                                                                                                                                                                                                                                       | Tax calendar, VAT return filing flow, contracts register and detail, documents, notifications                             |
| **P8 Admin**                      | S54 S55                                                                                                                                                                                                                                       | Invite, roles matrix, View-as reflects permissions everywhere                                                             |
| **P9 Hardening**                  | Cross-screen audit: keyboard pass, axe a11y, reduced motion, Lighthouse, consistency of numbers and copy, "what could be better" iteration list                                                                                               | Zero critical a11y issues; every screen reviewed at 3 widths                                                              |

Order rationale: P0 makes every later page mostly composition. P1 proves the shell and roles. Then the modules follow the order they were designed.

---

## 11. Room to grow after the designed scope

Logged as the next design and build round, not built now:

- **Real estate:** tenant portal link, lease e-signature, utility meter readings, deposit refunds, occupancy forecast
- **Events:** seat maps, promo codes, sponsor contracts, door-sales reconciliation per gate
- **E-commerce:** storefront and online payments, delivery rider app, product variants matrix, loyalty
- **Finance:** cash-flow statement, balance sheet, multi-entity, FX
- **Tax:** PAYE, WHT and CIT returns
- **Platform:** audit log (S56), settings (S57), setup wizard, import, profile, Ctrl K results, mobile approvals and receipt capture

Each needs a design image first, following the same prompt workflow as before.

---

## 12. Risks and open questions

- The QR scanner (S24) needs a camera library: `BarcodeDetector` first, with a fallback if the browser lacks it. **One new dependency**, pending approval.
- There is no map library, so the S09 map view is hidden until one is chosen.
- Withholding tax on landlord payouts (S15) and VAT on commissions need the rules confirmed by Finance.
- localStorage demo data is per browser. That is fine for demos and is replaced by pec_server.
- S22 is flagged for a redo, and the S04/S22 images are still owed. S22 is built from its analysis, with the image's flaws fixed.
