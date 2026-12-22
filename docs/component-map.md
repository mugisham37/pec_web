# PEC front-end component map

Built from the generated designs (`reference/Designed/`, S01–S54) and the planned screens (S55–S65).
Each layer only uses layers below it. Names are the intended file/component names.

```mermaid
flowchart BT
  T[0 · Tokens<br/>colour, type, radius, spacing, shadow, motion, icons]
  A[1 · Atoms<br/>Button, Input, Chip, Avatar, Icon, ProgressBar …]
  M[2 · Molecules<br/>Field, SearchInput, StatTile, MoneyRow, StepDot …]
  O[3 · Organisms<br/>DataTable, SidePanel, Modal, KpiCard, Chart, Tracker …]
  P[4 · Patterns<br/>ListWithPanel, Wizard, ReviewQueue, Checklist, Ledger …]
  L[5 · Layouts / templates<br/>AuthLayout, AppShell, SettingsLayout, MobileLayout, PrintLayout]
  S[6 · Sections<br/>route-specific blocks: CashByAccount, RenewalCard …]
  R[7 · Routes<br/>app/(auth), app/(app)/…, mobile, print]
  T --> A --> M --> O --> P --> L --> S --> R
```

Rule of thumb: if it appears on **two or more screens** it lives in layers 1–4 (`src/components/ui`, `src/components/patterns`). If it appears on **one** screen it is a section (layer 6) next to its route.

```
src/
  app/                      7 routes
  components/
    ui/                     1 atoms + 2 molecules
    blocks/                 3 organisms
    charts/                 3 organisms (charts)
    patterns/               4 patterns
    shell/                  5 layouts (sidebar, top bar, settings strip)
  features/<module>/        6 sections per module (real-estate, events, ecommerce, finance, …)
  lib/                      format, nav, dates, permissions
```

---

## 0 · Tokens (foundations)

Already in `src/app/globals.css`.

| Group               | Values                                                                                                                                 |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Colour: brand       | primary `#4F46E5`, hover `#4338CA`, tint `#EEF2FF`, ring `#E0E7FF`, light `#A5B4FC`, disabled `#C7D2FE`                                |
| Colour: ink         | `#0F172A` `#334155` `#475569` `#64748B` `#94A3B8`                                                                                      |
| Colour: surfaces    | canvas `#F4F5F8`, surface `#FFF`, subtle `#F8FAFC`, line `#E2E8F0`, line-strong `#CBD5E1`, divider `#F1F5F9`                           |
| Colour: status      | success, warning, danger, info, neutral (solid + tint each)                                                                            |
| Colour: departments | Real Estate indigo, Events `#DB2777`, E-commerce `#0284C7`, Finance `#16A34A`, Admin neutral, Tax amber                                |
| Type                | Inter (UI, tabular numerals), Fraunces (page titles, greetings, document headings), mono (references: REQ-, INV-, TIN, hashes)         |
| Type scale          | 11 caps label · 12 meta · 13 secondary · 14 body · 15 card title · 18 panel title · 24 stat · 28 KPI · 32 page title · 40 amount input |
| Radius              | control 10 · card 16 · panel 20 · dialog 24 · chip 999 · paper 8                                                                       |
| Spacing             | 8 px grid (4 for tight inline)                                                                                                         |
| Elevation           | card (border only), raised (hover card), panel (side panel), dialog, popover, toast                                                    |
| Motion              | panel slide-in from right, modal fade-scale, toast slide-up, skeleton shimmer; respect `prefers-reduced-motion`                        |
| Icons               | outline, 1.5 px stroke, 16/20/24 (one icon set, e.g. Lucide)                                                                           |
| Breakpoints         | desktop 1440 (design), laptop 1280, tablet 1024, mobile 390 (check-in, approvals, capture)                                             |

---

## 1 · Atoms

Single-purpose, no business knowledge.

| Atom                                               | Variants / notes                                                                                                                     | Seen in                         |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------- |
| `Button`                                           | primary, secondary (outline), ghost, danger, danger-ghost, link; sizes sm/md/lg; icon-left/right; loading; disabled + tooltip reason | every screen                    |
| `IconButton`                                       | ghost, outline; with badge                                                                                                           | top bar, tables, viewers        |
| `Icon`                                             | wrapper for the icon set                                                                                                             | all                             |
| `Input`                                            | text, email, password (show/hide), number, money (RWF suffix, tabular), phone (+250)                                                 | forms                           |
| `Textarea`                                         | with counter (40/80, 93/200)                                                                                                         | S34, S54                        |
| `Select` (native-look trigger)                     |                                                                                                                                      | forms                           |
| `Checkbox`, `Radio`, `Switch` (36×20)              |                                                                                                                                      | settings, filters, invoice send |
| `Label`, `HelperText`, `ErrorText`, `RequiredMark` |                                                                                                                                      | forms                           |
| `Chip` / `Badge`                                   | status (success/warning/danger/info/neutral), department, count pill, outline, removable; 22 px                                      | everywhere                      |
| `CountBadge`                                       | red dot/number on nav and bell                                                                                                       | sidebar, bell                   |
| `Dot`                                              | status dot, legend dot, unread dot                                                                                                   | tables, notifications           |
| `Avatar`                                           | initials circle; sizes 24/32/36/40; group stack                                                                                      | users, trails                   |
| `InitialsSquare`                                   | supplier/party/logo placeholder (KC, RC, SP)                                                                                         | bills, contracts                |
| `FileTypeIcon`                                     | PDF/XLSX/CSV/JPG/DOCX tinted squares                                                                                                 | documents, exports              |
| `Kbd`                                              | keyboard hint (A, R, I, Ctrl K, /)                                                                                                   | approvals, search               |
| `Spinner`, `Skeleton` (line, block, circle)        |                                                                                                                                      | loading states                  |
| `ProgressBar`                                      | thin 8 px; with year-pace tick; overflow notch (>100%); segmented                                                                    | budgets, close, storage         |
| `Divider`                                          |                                                                                                                                      | all                             |
| `Tooltip`                                          |                                                                                                                                      | disabled buttons, info icons    |
| `Link`                                             | inline, with arrow                                                                                                                   | cards                           |
| `Money`                                            | formats RWF, sign colour (+green / − red), tabular                                                                                   | all money                       |
| `DateText` / `RelativeTime`                        | "21 Dec", "10 min", "2 days overdue"                                                                                                 | lists                           |
| `MonoRef`                                          | reference text with copy button                                                                                                      | IDs                             |
| `Logo`                                             | PEC mark + wordmark                                                                                                                  | shell, auth, documents          |
| `Sparkline`                                        | tiny line                                                                                                                            | KPI cards                       |
| `StatusCircle`                                     | done ✓ / half / empty / blocked ✗ / lock                                                                                             | checklist                       |
| `VisuallyHidden`, `FocusRing`                      | a11y helpers                                                                                                                         | all                             |

---

## 2 · Molecules

Two or more atoms with one job.

| Molecule                         | Description                                                                | Seen in                              |
| -------------------------------- | -------------------------------------------------------------------------- | ------------------------------------ |
| `FormField`                      | Label + control + helper/error + "auto" tag + low-confidence (amber) state | all forms, S41                       |
| `MoneyField`                     | Input + RWF + quick-amount chips + Max                                     | S42, S13                             |
| `OtpInput`                       | 6 boxes, paste, resend timer                                               | S02                                  |
| `PasswordField`                  | with strength meter + rules list                                           | S01, S04                             |
| `DateField` / `DateRangeField`   | calendar popover; presets "This month"                                     | filters, forms                       |
| `Combobox`                       | searchable select with avatar/initials rows, create-new                    | customer, supplier, tenant pickers   |
| `MultiSelectChips`               | chips inside input ("is any of")                                           | S37 conditions, recipients           |
| `SegmentedControl`               | Month/Quarter/Year, Invoice/Email/SMS, Income/Expense/Transfer, List/Grid  | S38, S40, S43, S52                   |
| `Tabs`                           | underline tabs with counts                                                 | detail pages, settings               |
| `FilterChipGroup`                | "All 42 · Draft 1 · Pending …"                                             | every list                           |
| `FilterDropdown`                 | "Department ▾" button + menu                                               | lists                                |
| `SearchInput`                    | icon + placeholder + Kbd hint                                              | top bar, lists                       |
| `Breadcrumb`                     |                                                                            | top bar                              |
| `Pagination`                     | "1–8 of 72" + pages                                                        | tables                               |
| `StatTile`                       | label + value + delta chip (inline, no card)                               | summary strips                       |
| `DeltaChip`                      | ▲ +12% green / ▼ amber                                                     | KPIs                                 |
| `MoneyRow`                       | label · amount, optional old → new, sign                                   | breakdowns, booking preview          |
| `TotalRow`                       | bold total with top rule / double rule                                     | tables, invoices                     |
| `KeyValueRow` / `DefinitionList` | label/value pairs                                                          | detail panels                        |
| `PersonCell`                     | avatar + name + email/meta                                                 | tables                               |
| `PartyCell`                      | initials square + name + ref                                               | bills, contracts                     |
| `CheckItem`                      | ✓ / ⚠ / ✕ row with text + link                                             | "Ready to decide?", "Ready to file?" |
| `PermissionItem`                 | can ✓ / can't ✕ line                                                       | S54 invite preview                   |
| `DateTile`                       | "15 Jan" tile + text + days chip                                           | tax deadlines, renewals              |
| `FileRow`                        | type icon + name + size + eye/download                                     | attachments                          |
| `UploadDropzone`                 | dashed area, drag/drop, progress                                           | receipts, documents, import          |
| `StepDot`                        | numbered/checked/current/locked dot + label + date                         | trackers                             |
| `SectionHeading`                 | numbered circle + title (form sections)                                    | S34, S40                             |
| `LegendItem`                     | colour dot + label + value                                                 | charts                               |
| `EmptyHint`                      | small inline "nothing here"                                                | lists                                |
| `ActionMenu`                     | ⋯ button + menu items (danger item)                                        | rows, headers                        |
| `ToggleRow`                      | label + description + switch                                               | preferences, alerts                  |
| `ConditionRow`                   | field · operator · value · trash                                           | S37 rules                            |
| `ConfidenceTag`                  | "auto" / "96% match"                                                       | S39, S41                             |
| `ToastItem`                      | icon + message + undo + progress                                           | global                               |
| `Banner`                         | info / warning / danger / success strip with action                        | many                                 |
| `Callout`                        | tinted note with icon inside panels                                        | panels                               |
| `InlineEditTitle`                | editable heading with ×                                                    | S37 rule title                       |
| `NotificationRow`                | type icon + title + body + time + module chip + actions                    | S53, bell                            |
| `QuickAmountChips`               | 500k / 1M / 2M / Max                                                       | S42                                  |
| `DenominationRow`                | note × count = total                                                       | petty cash count                     |

---

## 3 · Organisms

Self-contained blocks reused across modules.

### Navigation & shell

| Organism                        | Notes                                                                                                         |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `Sidebar`                       | logo, workspace switcher, sections, exactly one active row, badges, bottom Settings/Help, user card, collapse |
| `WorkspaceSwitcher`             | FN/RE/EV/EC/CEO workspaces                                                                                    |
| `TopBar`                        | breadcrumb, global search, + New ▾, tasks, bell, settings, avatar menu                                        |
| `SettingsNav`                   | section strip (Company · Money · Workflow · People · Data)                                                    |
| `UserMenu`                      | profile, sign out                                                                                             |
| `NewMenu`                       | quick create (transaction, invoice, request, event, order…)                                                   |
| `CommandPalette`                | Ctrl K global search & actions (S65)                                                                          |
| `BellDropdown`                  | top notifications (S53-a)                                                                                     |
| `MobileTabBar` / `MobileHeader` | mobile screens                                                                                                |

### Data display

| Organism                                                 | Notes                                                                                                                                                                                                    |
| -------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `DataTable`                                              | sortable header, sticky header/first column, selection checkboxes, row hover actions, selected row (indigo bar), day/group headers, expandable rows, total row, density, empty/loading/error, pagination |
| `GroupedMoneyTable`                                      | section rows + subtotals + double-rule result (P&L, VAT, budgets)                                                                                                                                        |
| `MatrixGrid`                                             | roles × permissions, budget planning months × departments                                                                                                                                                |
| `KpiCard`                                                | icon, label, value, delta, sparkline / bar                                                                                                                                                               |
| `KpiRow`                                                 | 4-up responsive                                                                                                                                                                                          |
| `SummaryStrip`                                           | joined stat cells with operators (− = ) (S43, S49)                                                                                                                                                       |
| `ListCard`                                               | card with title, rows, "View all" link (needs decision, recent exports)                                                                                                                                  |
| `ActivityFeed` / `Timeline`                              | trail with avatars + quotes (approval trail, activity, audit)                                                                                                                                            |
| `Tracker`                                                | horizontal step tracker (requisition lifecycle)                                                                                                                                                          |
| `VerticalPath`                                           | approval path dots (S34, S37 test)                                                                                                                                                                       |
| `Calendar`                                               | month grid with today ring + event dots; list mode                                                                                                                                                       |
| `KanbanBoard`                                            | columns, cards, counts, drag (maintenance S17, sales pipeline S18)                                                                                                                                       |
| `EntityHeader`                                           | icon/initials, serif title, ref subline, chips, actions, tabs                                                                                                                                            |
| `DetailGrid`                                             | key terms / details list card                                                                                                                                                                            |
| `DiffBlock`                                              | before → after rows (audit, publish rules, budget move)                                                                                                                                                  |
| `CardGrid`                                               | gallery of cards (reports, products, properties)                                                                                                                                                         |
| `PropertyCard`, `EventCard`, `ProductCard`, `ReportCard` | media/preview top + title + meta + footer actions                                                                                                                                                        |

### Charts (`src/components/charts`)

| Chart                               | Used for                                     |
| ----------------------------------- | -------------------------------------------- |
| `BarChart` (grouped) + line overlay | income vs expenses (S38)                     |
| `StackedBar` (single, horizontal)   | income by department, ticket types, aging    |
| `AgingBar`                          | receivables/payables buckets                 |
| `LineChart` / `AreaChart`           | net profit trend, cash, sales over time      |
| `Waterfall`                         | P&L chart view, cash flow                    |
| `Donut`                             | close readiness, occupancy (≤ 4 slices only) |
| `Gauge` (half donut)                | occupancy %, capacity                        |
| `BulletBar`                         | budget vs actual with pace tick              |
| `ComparisonBars`                    | sales vs costs (event money)                 |
| `Sparkline` (atom)                  | KPI cards                                    |
| `ChartTooltip`, `ChartLegend`       | shared                                       |

### Overlays & feedback

| Organism                                                             | Notes                                                                                                                            |
| -------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `SidePanel`                                                          | right sheet 480/520/560/760/780 px; header (label + title + chips + actions + ×), scroll body, sticky footer; two-column variant |
| `Modal` / `Dialog`                                                   | radius 24; confirm, danger-confirm (type name), form modal                                                                       |
| `Popover`                                                            | anchored small form (create entry from bank line)                                                                                |
| `DropdownMenu`                                                       |                                                                                                                                  |
| `Toaster`                                                            | global toasts with undo                                                                                                          |
| `ProcessingState`                                                    | spinner + "Processing payment…" (REF_10)                                                                                         |
| `SuccessReceipt`                                                     | check, amount, refs, delivery chips, actions (REF_11, S40-b, S42-a)                                                              |
| `EmptyState`                                                         | illustration + title + text + actions                                                                                            |
| `ErrorState`, `OfflineState`, `NoAccessState` (403), `NotFoundState` | system states board (S62)                                                                                                        |
| `StickyFooterBar`                                                    | form/panel footer with left & right action groups                                                                                |
| `UnsavedChangesBar`                                                  | "2 unsaved · Discard · Save"                                                                                                     |
| `BulkActionBar`                                                      | floating "5 selected · …"                                                                                                        |

### Documents & media

| Organism                           | Notes                                                                                      |
| ---------------------------------- | ------------------------------------------------------------------------------------------ |
| `DocumentViewer`                   | paper preview, page n/N, zoom, rotate, search, download, thumbnails strip, highlight boxes |
| `ReceiptViewer`                    | receipt + R1/R2/R3 thumbs + auto-check chips                                               |
| `InvoicePreview` / `PaperDocument` | A4 paper: logo, parties, items, totals, how to pay, QR                                     |
| `AttachmentList`                   | FileRows + add                                                                             |
| `PhotoGallery`                     | property / return photos                                                                   |
| `QrScanner`                        | camera view + result (check-in)                                                            |
| `CameraCapture`                    | edge-detect frame + shutter (receipt/bill snap)                                            |
| `QrCode`                           | pay QR, ticket QR                                                                          |

### Forms

| Organism                      | Notes                                                                      |
| ----------------------------- | -------------------------------------------------------------------------- |
| `LineItemsEditor`             | description · qty · unit price · VAT · total · trash; add item; totals     |
| `ComparisonTable`             | planned vs actual / paid vs actual / ordered vs received with check column |
| `RuleBuilder`                 | IF conditions + THEN approval step cards                                   |
| `ApprovalStepCards`           | numbered horizontal steps with role/person                                 |
| `PaymentMethodPicker`         | Bank / MoMo / Cash / Card chips + details                                  |
| `AccountTransferCard`         | From / swap / To cards                                                     |
| `AddressBlock`, `PartyPicker` | tenants, suppliers, customers                                              |
| `RecipientPicker`             | people chips + add                                                         |
| `ScheduleForm`                | frequency, day, time, format, recipients                                   |

---

## 4 · Patterns (screen-level compositions reused across modules)

| Pattern               | Composition                                                       | Screens                                     |
| --------------------- | ----------------------------------------------------------------- | ------------------------------------------- |
| `ListWithSidePanel`   | header + chips + filters + DataTable (dimmed) + SidePanel         | S09, S14, S27, S33, S35, S39, S41, S54      |
| `ReviewQueue`         | queue list + review pane + decision footer + keyboard + auto-next | S36, S39 (categorise next), S41             |
| `DetailPage`          | EntityHeader + tabs + 2–3 columns + rail                          | S11, S22, S51                               |
| `FormPageWithSummary` | numbered sections + sticky summary rail + footer                  | S10, S21, S28, S34, S40                     |
| `Wizard`              | step header + step body + back/next                               | S12 lease, S21 event, S59 setup, S60 import |
| `DashboardGrid`       | greeting + KPI row + chart + cards rows                           | S06, S07, S08, S19, S26, S38                |
| `Checklist`           | grouped tasks + progress + rail + gated final action              | S25, S47, S59                               |
| `Ledger`              | day-grouped transactions + summary strip                          | S39, S56                                    |
| `SideBySideMatch`     | two columns + connectors + difference strip                       | S43                                         |
| `Worksheet`           | GroupedMoneyTable + checks rail + gated submit                    | S46, S49                                    |
| `Gallery`             | filter column + card grid + rail                                  | S29, S45, S52                               |
| `Board`               | KanbanBoard + filters                                             | S17, S18                                    |
| `PaymentFlow`         | action modal → processing → success receipt                       | S13, S15, S23, S42, S41-a                   |
| `SettingsPage`        | SettingsNav + content + save bar                                  | S37, S54, S55, S57                          |
| `InboxPage`           | tabs + type chips + grouped rows + prefs rail                     | S53                                         |

---

## 5 · Layouts / templates

| Layout             | Used by                                         |
| ------------------ | ----------------------------------------------- |
| `AuthLayout`       | split card over painted art (S01–S04)           |
| `OnboardingLayout` | welcome / setup (S05, S59)                      |
| `AppShell`         | Sidebar + TopBar + main (all workspaces)        |
| `SettingsLayout`   | AppShell + SettingsNav                          |
| `MobileLayout`     | 390 px, header + tab bar (S24, S63, S64)        |
| `PrintLayout`      | A4 for invoices, statements, reports PDF        |
| `FullscreenLayout` | command palette, document focus, check-in kiosk |

---

## 6 · Sections (single-screen blocks, live in `features/<module>/`)

**Auth**: SignInCard, TwoStepCard, ForgotPasswordCard, SetPasswordCard, WelcomeHero.

**Home / company**: MyWorkTasks, TodayAgenda, CompanyKpis, NeedsYourDecision, DepartmentPerformance.

**Real Estate**: PortfolioKpis, OccupancyCard, RentCollectionCard, PropertyHeader, UnitsTable, LeaseTimeline, TenantProfile, RentPaymentForm, LandlordStatement, PayoutBreakdown, CommissionsTable, MaintenanceCard, SalesDealCard.

**Events**: EventKpis, EventCard, TicketTypesEditor, SalesByTypeChart, SellTicketForm, CheckInScanner, CheckInCounter, CloseEventReport, EventMoneyCard.

**E-commerce**: StoreKpis, OrderRow, OrderBuilder, ProductForm, StockAdjustForm, LowStockList, PurchaseOrderReceive, ReturnInspection, CustomerProfile.

**Operations**: RequestFundsForm, RequisitionTracker, ReceiptsReconcile, ApprovalReviewPane, ApprovalDecisionFooter, RuleList, TestARequest.

**Finance**: CashByAccount, IncomeVsExpenses, MoneyInOut, TaxDeadlinesCard, ReceiptsWaitingStrip, TransactionPanel, BestMatchCard, InvoiceEditor, InvoicePreview, BillCapturePanel, BatchPayModal, AccountCards, TransferModal, PettyCashCount, ReconcileColumns, CreateEntryPopover, BudgetDepartmentTable, EventBudgetDetail, ReportsGallery, ScheduledReports, PnlTable, DrillDownPanel, CloseChecklist, SignOffCard.

**Compliance & records**: TaxKpis, TaxCalendar, TaxRegister, VatWorksheet, ReadyToFile, ContractsRegister, RenewalsTimeline, ContractKeyTerms, RenewalDecisionCard, ContractPayments, FolderTree, FileList, FilePreviewPanel, RetentionBlock, AuditList, AuditDetail.

**Settings / people**: UsersTable, InvitePanel, RolesMatrix, RoleSummary, CompanyProfileForm, DepartmentsList, NotificationPrefs, ImportMapper.

---

## 7 · Routes

`(auth)` and `(app)` are Next.js route groups. Workspace changes the sidebar, not the URL.

| Route                                                                                                                                                                | Screen                                       | Layout                 |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------- | ---------------------- |
| `/sign-in`                                                                                                                                                           | S01                                          | AuthLayout             |
| `/sign-in/verify`                                                                                                                                                    | S02 two-step                                 | AuthLayout             |
| `/forgot-password`                                                                                                                                                   | S03                                          | AuthLayout             |
| `/reset-password/[token]`                                                                                                                                            | S04 _(not generated)_                        | AuthLayout             |
| `/accept-invite/[token]`                                                                                                                                             | invite acceptance _(future)_                 | AuthLayout             |
| `/welcome`                                                                                                                                                           | S05                                          | OnboardingLayout       |
| `/setup`                                                                                                                                                             | S59 setup wizard _(future)_                  | OnboardingLayout       |
| `/`                                                                                                                                                                  | S06 My work / S38 Finance overview (by role) | AppShell               |
| `/company`                                                                                                                                                           | S07 CEO dashboard                            | AppShell               |
| `/real-estate`                                                                                                                                                       | S08                                          | AppShell               |
| `/real-estate/properties` · `/new` · `/[id]`                                                                                                                         | S09, S10, S11                                | AppShell               |
| `/real-estate/leases` · `/new`                                                                                                                                       | S14, S12                                     | AppShell               |
| `/real-estate/payments/new`                                                                                                                                          | S13 (panel/modal)                            | AppShell               |
| `/real-estate/landlords` · `/[id]`                                                                                                                                   | S15                                          | AppShell               |
| `/real-estate/commissions`                                                                                                                                           | S16                                          | AppShell               |
| `/real-estate/maintenance`                                                                                                                                           | S17                                          | AppShell               |
| `/real-estate/sales`                                                                                                                                                 | S18                                          | AppShell               |
| `/events` · `/list` · `/new` · `/[id]`                                                                                                                               | S19, S20, S21, S22                           | AppShell               |
| `/events/[id]/sell`                                                                                                                                                  | S23                                          | AppShell               |
| `/events/[id]/check-in`                                                                                                                                              | S24                                          | MobileLayout           |
| `/events/[id]/close`                                                                                                                                                 | S25                                          | AppShell               |
| `/shop` · `/orders` · `/orders/new`                                                                                                                                  | S26, S27, S28                                | AppShell               |
| `/shop/products` · `/inventory` · `/purchase-orders` · `/returns` · `/customers`                                                                                     | S29–S32                                      | AppShell               |
| `/requisitions` · `/new` · `/[id]`                                                                                                                                   | S33, S34, S35                                | AppShell               |
| `/approvals`                                                                                                                                                         | S36                                          | AppShell               |
| `/income` · `/expenses`                                                                                                                                              | S39                                          | AppShell               |
| `/invoices` · `/new` · `/[id]` · `/bills`                                                                                                                            | S40, S41                                     | AppShell               |
| `/accounts` · `/[id]`                                                                                                                                                | S42                                          | AppShell               |
| `/reconciliation` · `/[accountId]` · `/close/[month]`                                                                                                                | S43, S47                                     | AppShell               |
| `/budgets` · `/plan/[year]`                                                                                                                                          | S44                                          | AppShell               |
| `/reports` · `/[slug]`                                                                                                                                               | S45, S46                                     | AppShell / PrintLayout |
| `/taxes` · `/[type]/[period]`                                                                                                                                        | S48, S49                                     | AppShell               |
| `/contracts` · `/new` · `/[id]`                                                                                                                                      | S50, S51                                     | AppShell               |
| `/documents` · `/[folder]`                                                                                                                                           | S52                                          | AppShell               |
| `/notifications`                                                                                                                                                     | S53                                          | AppShell               |
| `/audit-log`                                                                                                                                                         | S56                                          | AppShell               |
| `/settings` + `/company` `/departments` `/tax` `/accounts` `/categories` `/approval-rules` `/numbering` `/notifications` `/users` `/roles` `/import` `/integrations` | S37, S54, S55, S57, S60                      | SettingsLayout         |
| `/profile`                                                                                                                                                           | S61 _(future)_                               | AppShell               |
| `/m/approvals` · `/m/capture`                                                                                                                                        | S63, S64 _(future)_                          | MobileLayout           |
| `not-found`, `error`, `forbidden`, `loading`                                                                                                                         | S62                                          | any                    |

Route-level files per segment: `page.tsx`, `loading.tsx` (skeleton of that page's pattern), `error.tsx`, and `@panel` parallel/intercepted routes so side panels have shareable URLs (`/requisitions/REQ-2026-0051` opens the panel over the list).

---

## Cross-cutting (not visual, but every layer needs them)

- `lib/format`: RWF, %, dates (Africa/Kigali), relative time, file sizes.
- `lib/permissions`: `can(user, action, resource)` hides/disables UI; mirrors the roles grid (S55).
- `lib/nav`: one nav config per workspace; exactly one active row.
- Keyboard shortcuts registry (A/R/I, Ctrl K, /, ?).
- Form schema validation shared with `pec_server` (Zod).
- States every data component must support: loading (skeleton), empty, error, no access, offline, stale ("synced 08:10").
- Accessibility: focus rings, `aria-current`, labelled icon buttons, AA contrast, reduced motion.

## Build order

1. Tokens → atoms → `FormField`, `Chip`, `Money`, `Avatar`
2. `AppShell` (Sidebar, TopBar), `DataTable`, `SidePanel`, `Modal`, `KpiCard`, `EmptyState`
3. Patterns `ListWithSidePanel`, `FormPageWithSummary`, `DashboardGrid`, `PaymentFlow`
4. Charts (bar, stacked, line, donut, bullet)
5. Remaining organisms (DocumentViewer, LineItemsEditor, RuleBuilder, Kanban, Calendar, Matrix)
6. Sections + routes, module by module

## Theme (warm stone + orange)

Source: `reference/index.html` + screenshot. All values live in `src/app/globals.css`; components use tokens only.

- **Orange means "act here"**: primary buttons, focus ring, active step, one hero chart series. Fill `--brand` #F04E0A; orange text uses `--brand-ink` #C2410C (AA).
- **Neutrals are warm**: ink #26251E → #A8A39A, canvas #F3F2EE with a faint 24 px grid, cards white, headers `--sunken`.
- **Status sits apart from orange**: success green, warning amber (`--warning-fill` for bars), danger **rose** #BE123C, info blue.
- **Charts**: `--viz-1..5` = orange, navy, blue, teal, sand (`seriesPalette` in `lib/tones.ts`).
- **Depth**: 1 px edge + gradient fill + inner highlight on buttons; warm layered shadows (`shadow-xs/button/raised/dialog`, `shadow-glow` on primary).
- **Motif**: `PixelMark` (2×2 squares) in the logo, workspace switcher and every card/chart title; `.eyebrow` (Doto) for sidebar section labels only.
- **Guard**: `src/lib/contrast.test.ts` fails if any text token drops below 4.5:1.
