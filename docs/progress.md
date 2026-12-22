# Build progress log

Each phase agent appends: what was built (files), decisions that deviate from implementation-plan.md (also add to decisions.md), known gaps, and verification results.


## P0a

Platform core: domain, rules, permissions, clock, seed, store, api, selectors, URL state, nav, session, feedback. No pages built.

### Files

- `src/domain/` common, people, real-estate, events, ecommerce, finance, operations, compliance (zod schemas + types), `index.ts`, `rules.ts` (+test), `permissions.ts` (+test)
- `src/data/clock.ts` (+test), `schema.ts` (DB type), `db.ts`, `session.ts`
- `src/data/seed/` rng, ledger, people, real-estate, events, ecommerce, finance, operations, compliance, records, `index.ts` (+`seed.test.ts`)
- `src/data/selectors/` finance, real-estate, events, ecommerce, operations, compliance, names (+`selectors.test.ts`)
- `src/data/api/` client, use-query, real-estate, events, ecommerce, finance, operations, compliance, people, index
- `src/components/auth/session.tsx`; `src/components/shell/dev-menu.tsx`; shell `layouts.tsx`/`app-sidebar.tsx`/`top-bar.tsx` updated
- `src/lib/nav.ts` (rewritten, +`nav.test.ts`), `url-parsers.ts` (+test), `url-state.ts`, `feedback.ts`; `lib/money.ts` now delegates to `domain/rules`

### Public APIs later phases must use

- Clock: `today(): "YYYY-MM-DD"`, `now(): Date`, `nowIso()`, `at(date, "HH:MM")`, `addDays`, `addMonths`, `daysBetween`, `weekday`, `periodOf`, `lastPeriods(n)`, `periodEnd(p)` — never `new Date()` for "now".
- Rules: `vatOnNet`, `grossFromNet`, `netFromGross`, `invoiceTotals(lines)`, `inclusiveTotals(lines)`, `orderTotal(o)`, `orderVat(o)`, `withholding(n)`, `withinLimit(role, amount)`, `resolveApprovalRoute({subject, amount, department, requesterRole}): RoleSlug[]`, `lateFee(outstanding, dueDate, asOf)`, `rentSchedule(lease)`, `commission(basis, bps)`, `payoutFor(collected, bps, deductions)`; constants `APPROVAL_LIMITS`, `REFUND_THRESHOLD`, `STOCK_WRITE_OFF_THRESHOLD`.
- Permissions: `can(user, module, action, {amount, department, ownerId, requesterId}?)`, `check(...)` → `{ok} | {ok:false, reason, limit?}`, `MATRIX`, `MODULES`, `MODULE_LABELS`, `LEVELS`.
- Session (client): `<SessionProvider>`, `useSession() → {user, viewAs}`, `useCan(module, action, ctx)`, `useCheck(...)`, `<Can module action ctx fallback>`, `<RequirePermission module action>` (renders NoAccess with the owner to ask), `useAccessOwner(module)`.
- Store: `getDb()`, `mutate(db => patch)`, `insert/update/remove(collection, …)`, `resetDemoData()`, `nextRef(rows, "REQ")`; hook `useDb()`.
- API: `import { realEstateApi, eventsApi, ecommerceApi, financeApi, operationsApi, complianceApi, peopleApi, useQuery, useMutation, ApiError } from "@/data/api"`. `useQuery(() => financeApi.listInvoices(), []) → {data, error, loading, retry}`; refetches when the store changes. Mutations check permissions and throw `ApiError` with user-facing text (code network/forbidden/not-found/invalid/conflict) and write audit events.
- Selectors (`@/data/selectors`): `occupancy`, `unitStatus`, `rentInvoiceBalance`, `arrearsAging`, `rentCollection`, `leasesExpiring`, `accountBalance`, `cashPosition`, `profitAndLoss(from,to,dept?)`, `monthlySeries`, `receivables`, `payables`, `vatReturn(period)`, `whtForPeriod`, `budgetVsActual`, `invoiceState`, `eventSummary`, `stockByVariant`, `productStock`, `salesKpis`, `orderPipeline`, `openApprovals`, `approvalsFor(db, user)`, `requisitionTotal`, `taxReturnAmount`, `taxState`, `contractState`, `entityName(db, segment)`.
- URL state: `useQueryState(key, {...parseAsEnum([...]), default, history?})`, `useQueryStates(spec)`; parsers `parseAsString/Integer/Boolean/Enum/ArrayOf/Period`. Pages using them need a `<Suspense>` boundary.
- Nav: `navFor(workspace, user, badges)`, `allNavFor(user)`, `workspacesFor(user)`, `workspaceFromPath(path)`, `defaultWorkspace(user)`, `activeHref`, `WORKSPACE_HOME`.
- Feedback: `notify.success(msg, desc?)`, `notify.error(msg, {description, retry})`, `notify.info`, `notify.promise(p, {loading, success, error})`, `toastUndo(msg, onUndo)` (10 s), `errorText(e)`.
- Shell: `<AppShell>` takes only children; user, nav, badges, breadcrumbs (entity names), notifications and the dev "View as"/"Reset demo data" menu come from the store.

### Seed counts (deterministic, PRNG seed 20261221)

users 25 (all 8 roles) · properties 12 · units 140 (130 occupied, 6 vacant, 3 maintenance, 1 reserved) · tenants/leases 130 · rent invoices 637 · rent payments 626 · commissions 38 · payouts 30 · maintenance 20 · deals 10 · landlords 6 · events 10 · ticket types 21 · ticket sales 1,718 · tickets 3,388 · check-ins 2,309 · products 60 / variants 85 · stock movements 610 · customers 80 · orders 300 · returns 12 · POs 15 · suppliers 10 · accounts 6 · transactions 2,930 · invoices 25 · bills 101 · budgets 5 · requisitions 40 · receipts 13 · approvals 45 (11 open) · approval rules 9 · tax returns 27 · contracts 25 · documents 68 · notifications 39 · audit events 67.

### Verification

`pnpm test` 50 pass / 0 fail · `pnpm typecheck` clean · `pnpm lint` clean · `pnpm build` succeeds · `/` and `/dev/ui` render (dev server 200).

### Known gaps

- Seed is built in the browser (~120 ms, adds the generator to the client bundle). shortcut: fine for the demo, move to a JSON snapshot or pec_server later.
- Refs in the seed don't reproduce the designs' exact numbers (e.g. REQ-2026-0066); names and amounts do where it was consistent.
- Mutations cover the flows later phases need first (rent payment + undo, maintenance/deal moves, ticket sale, check-in, order status, write-off, return, invoice draft/issue/pay, bill pay, transfer, requisition create, approval decide, tax file, notifications read/unread). Add more in `src/data/api/*` per phase.
- No bank statement lines outside BK December; no lease history before the current lease; event tickets are per-seat records only for 10 events.

## P0b

Kit upgrades, page scaffolds, shared sections, stock assets, "Designed next" routes. `/dev/ui` has a Sections area (`src/app/(app)/dev/ui/sections-showcase.tsx`) with each section in default / loading / empty / error.

### Files

- Kit: `blocks/data-table.tsx` (mobileCard, pageSize / controlled pageCount+page+onPageChange, skeletonRows), `ui/link-tabs.tsx` (new), `blocks/entity-header.tsx` (PageHeader `tabs`, `kpis`), `blocks/overlays.tsx` (SidePanel `fullPageOnMobile`), `lib/url-state.ts` (`usePanelParam`), `blocks/cards.tsx` (NumberTicker, KpiCard clamp/container units), `ui/identity.tsx` (PeopleStack, avatar text size), `ui/button.tsx` (asChild + Slot crash fix), `ui/combobox.tsx` (Create closes the popover), `ui/stock-image.tsx` (new)
- Pure logic + tests: `lib/allocation.ts`, `lib/csv.ts`, `lib/period.ts`, `lib/due.ts`, `lib/momo.ts`, `domain/rwanda.ts`, `data/media.ts`
- Scaffolds `src/components/sections/scaffold/`: `overview-page.tsx`, `list-page.tsx`, `detail-page.tsx`, `wizard-page.tsx`, `kanban-page.tsx`
- Shared `src/components/sections/shared/`: `approvals.tsx`, `lists.tsx`, `payments.tsx`, `party-picker.tsx`, `checklists.tsx`, `files.tsx`, `activity.tsx`, `export-menu.tsx`, `location-picker.tsx`, `choice-tiles.tsx`, `coming-next.tsx`
- Routes: `/audit-log`, `/settings`, `/settings/import`, `/profile` → `ComingNext`
- Data: `approvalsFor`/`decideApproval` allow over-limit endorsement when a later step exists (`nextStep`); `peopleApi.addComment` + `commentOf`

### Section APIs (one line each)

- `ListPage({title,count,description,actions,kpis,tabs,toolbar,banner,children,bulkBar,panel,error,onRetry})`
- `ListToolbar({search,chips,filters[],sort,view,exportMenu,resultCount,noun})` (active filters as removable chips + Clear)
- `DetailPage({header,tabs:LinkTab[],tabsLabel,banner,children,aside,mobileActions})` · `DetailPanelHeader({refText,title,status,tags,tracker,actions})`
- `WizardPage({title,back,steps:WizardStep[],step,onStepChange,aside,draft,onFinish,finishing,finishLabel,done})` · `useAutosave(value, save, delay) → DraftState` · `DraftStatus({state})`
- `OverviewPage({header,period,kpis,children})` + `OverviewPage.Item span` · `PanelBoundary({loading,error,onRetry,isEmpty,empty,skeleton,framed})` · `LinesSkeleton` · `PeriodBar({value:PeriodValue,onChange,compare,onCompareChange,grains,extra})`
- `KanbanPage({columns,items,onMove(id,col),renderCard,empty,...async})` · `MoveToMenu`
- `DecisionQueue({approvals,...async})` · `ApprovalRow({approval})` (calls `operationsApi.decideApproval`; "Send for approval (Finance)" over limit; self-approval disabled + tooltip; reject needs reason)
- `ApprovalPathTimeline({steps})` + `pathFromApprovals(approvals,nameOf)` / `pathFromRoute(roles)` · `BudgetImpactBar({label,budget,spent,committed,request})` · `SignOffCard({statement,signerRole,signedBy,blockedReason,onSign})`
- `DeadlineList({items:Deadline[],variant:"list"|"calendar"})` · `AlertList` · `NeedsAttentionList` · `RankedList({title,items,format,money})` · `QuickActionCard` · `SetupChecklist` · `TaskList({tasks,onToggle})` · `WeekStrip({start,counts,selected,onSelect})` · `NotificationItem({n,onOpen,onToggleRead})`
- `RecordPaymentForm({payer,items:Allocatable[],defaultAmount,allowCredit,methods,onSubmit})` · `AllocationPreview({allocation})` · `PaymentCollector({amount,methods,onCollected,pushDelayMs})` (MoMo: number ending 0 declines, 9 times out) · `SendRemindersModal({open,onOpenChange,recipients,onSend})`
- `PartyPicker({kind,parties,value,onChange,onCreate})` · `ReadinessChecklist({checks})` · `CloseChecklist({tasks})` · `EquationStrip({left,right,result,note})` · `PeriodLockBanner({period,lockedBy,reopened,onRequestReopen})`
- `DocumentPreviewPane({file:PreviewFile})` · `FilePreviewPanel({file,open,onOpenChange})` · `ReceiptViewer({receipts})` · `UploadModal({open,onOpenChange,accept,maxSize,onUpload})` · `PhotoUploader({photos,onChange,max})`
- `ActivityPanel({entity,entityRef})` · `LinkedEntities({items})` · `ExportMenu({title,rows,columns,module,noun})` · `LocationPicker({value,onChange,errors})` · `ChoiceTileGroup({label,options,value,onChange,columns,error})` · `ComingNext({title,description,back})`
- Media: `STOCK[category]`, `imageFor(category,id)`, `galleryFor(category,id,n)`; `<StockImage src alt ratio fit>`

### Assets

`public/stock/` 43 files (3.4 MB). properties ×14 are real CC/PD photos from Openverse with `CREDITS.md`. repairs ×4, events ×8, products ×12, receipts ×4, auth ×1 are generated placeholders (Openverse/Wikimedia rate-limited, and the few downloaded repair/event shots were off-subject or lost their licence metadata). Swap files in place later; names must stay.

### Verification

`pnpm test` 65/0 · typecheck clean · lint clean · build ok · `/dev/ui` screenshotted at 1440 and 390 (`/tmp/claude-1000/shots-p0b/`); fixed: Button asChild crash, PeopleStack clipping, avatar text size, Kanban skeleton invisible, counts shown in error states.

### Known gaps

- Most stock categories are placeholders (see Assets). `ImportWizard` not built (import is designed next).
- Comments are audit events (no Comment entity). MoMo push is simulated.

## P1

### Routes

`/sign-in` (S01) · `/sign-in/verify` (S02, `?method=backup`) · `/forgot-password` (S03) · `/reset-password/[token]` + `/invite/[token]` (S04) · `/?welcome=1` (S05) · `/` My work (S06) · `/dashboard` (S07, `?period&date&from&to&months&approval`)

### Sections

- auth: `SignInForm` · `VerifyForm` · `ForgotPasswordForm` · `SetPasswordForm({mode:"reset"|"invite",token})` · parts `AuthHeader`, `LanguageSelect`, `ContactAdmin`, `PasswordRules`, `useCountdown`
- home: `MyWorkPage` (per-role plan from `myWorkPlan(user)`) · `MyTasksPanel` · `UpcomingEventsPanel` · `MyRequestsPanel` · `RecentActivityPanel` · `WelcomeModal` · `TourModal` · `LogTaskModal` · `TwoStepSetupModal`
- company: `CompanyDashboard` · `DecisionQueuePanel` · `ApprovalDetailPanel` (SidePanel, `?approval=`) · `BusinessUnitCard`
- operations: `RequisitionStatusChip`, `RequestProgress`
- shared: `ApprovalRow` gained `stacked`; `KpiCard.valueTitle`; `BarLineChart.onSelect`; `DashboardGrid.Item` spans 5/7

### APIs / selectors

- `authApi`: signIn, verifyCode, requestPasswordReset, checkResetToken, resetPassword, checkInvite, acceptInvite, signOut, pendingSignIn
- `homeApi`: getMyKpis, listMyTasks, listUpcomingEvents, listMyRequests, listMyActivity, getCompanyOverview, getCompanySeries, listDecisionQueue
- selectors `home.ts` (myWorkPlan, homeKpis, myTasks, requisitionProgress, greeting…) and `company.ts` (companyKpis, companySeries, unitResults, requisitionGroups, taxDeadlines, companyAlerts); pure auth rules in `data/auth.ts` (tested)

### Mutations

authApi.* · eventsApi.setTaskDone/createTask/removeTask (Undo) · operationsApi.cancelRequisition (ConfirmDialog) · operationsApi.decideApproval via ApprovalRow (limits, forward, reject reason) · peopleApi.enableTwoStep

### Verification

test 80/0 · typecheck · lint · build ok. Shots in `/tmp/claude-1000/shots-p1/`: S01/S02/S03/S04 (reset, expired, invite), S05 1440/390, S06 for CEO, finance, RE manager, e-com manager, events staff, door staff, auditor, admin (+390), S07 1440/1024/390 + SidePanel + no-access. Flows driven headless: redirect→sign-in→wrong password (tries left)→OTP→home; invite accept→welcome; CEO approves REQ-2026-0061 in panel (toast, queue updates); sign-out→/sign-in. No console errors.

### Gaps

- Links to later-phase routes (requisitions, reports, taxes, users…) 404 until those phases land.
- Auth guard is client-side; real `proxy.ts` comes with pec_server. Passwords aren't stored (any seed user + demo password).
- 30-min inactivity sign-out not built. FR/RW disabled. Tour is a 4-step modal, not anchored callouts. Profile setup step completes on click.
- Lockout timers use real time (not the fixed clock).

### Ideas

Decision queue keyboard shortcuts (A/R/J/K); dashboard PDF via server render; per-user pinned KPIs on My work.

## P2a Real estate core

### Routes
`/real-estate` (S08) · `/real-estate/properties` (S09, summary strip) · `/properties/new` (S10 wizard, drafts) · `/properties/[slug]` + `units|leases|money|maintenance|documents` (S11; `?unit=` UnitPanel, `&pay=1` record rent, `?newLease=1&step=` lease panel) · `/real-estate/leases/new` (S12 phone) · `/real-estate/leases/[leaseRef]` · `/real-estate/rent` (payments/overdue, `?month=all`) · `/real-estate/rent/payments/[paymentRef]` (receipt, Finance reverse) · `/print/receipts/[paymentRef]` (PrintLayout).

### Sections (src/components/sections/real-estate)
status (UnitStatusChip, LeaseStatusBadge, LeaseProgressCell, DaysOverdueChip) · PropertyCard · OccupancyBreakdown · MaintenanceSummary · UnitMap{rows,view,onUnitClick} · ArrearsTable{rows,onRecordPayment,limit,viewAllHref} (+SendRemindersModal) · UnitPanel{propertySlug,unitLabel,pay} · UnitsEditor/generateUnits · LeaseTermsForm/LeaseSummaryAside · NewLeaseFlow{variant} · RealEstateOverview · PropertiesList · PropertyWizard · PropertyDetailShell + tabs · RentReceipt/ReceiptPage/PrintReceipt · LeaseDetail/NewLeasePage · RentList.

### Mutations
realEstateApi: createProperty, updateProperty, setPropertyArchived, addUnits, updateUnit, removeUnit/restoreUnit (Undo), createLandlord, createTenant, createLease (deposit + schedule invoices, clash check), recordLeasePayment (oldest-first, one PAY ref, Undo), reverseReceipt (ConfirmDialog), sendRentReminders. draftsApi (localStorage).

### Verification
test 85/0 · typecheck · lint · build ok. Shots `/tmp/claude-1000/shots-p2a/` (S08–S13 at 1440, 390 for S08/S11/S12, 1024 units tab); no console errors. Fixed: property header photo overflow, duplicate "All properties" link, rent month logic.

### Known gaps / ideas
Map view (no map lib); photos not persisted; quarter/year stepper; Rent "Payments" tab count is all-time; leases-ending list clusters on 31 Dec (seed).

## P2b

Routes: /real-estate/tenants, /tenants/[tenantSlug], /landlords, /landlords/[landlordSlug], /landlords/[landlordSlug]/statement?period=, /commissions, /maintenance?view=board|list, /maintenance/[ticketRef], /sales?view=pipeline|list, /sales/[dealRef].

Sections (src/components/sections/real-estate): tenants-list, tenant-detail, lease-actions (renew/end), landlords (list, detail, payout card, statement doc), commissions, maintenance (board, ticket page, assign/close/report modals), sales (pipeline, deal detail, stage/payment/listing modals); status.tsx tenancy chips.
APIs (src/data/api/real-estate-ops.ts): listTenancies, getTenantDetail, renewLease, endLease, listLandlordSummaries, getLandlordStatement, requestPayout, payPayout, getCommissions, markCommissionReceived, listTickets, getTicket, reportIssue, updateTicket, restoreTicket, moveTicket, closeTicket, requestTicketApproval, listSales, getDeal, moveDealStage, recordBuyerPayment, createListing. Selectors: src/data/selectors/real-estate-ops.ts.
Mutations wired E2E (tests in real-estate-ops.test.ts): lease renew/end; payout request → approval (>5M CEO, within own limit direct) → pay → 5100 transaction; ticket close with cost → landlord statement deduction + bill; deal stage guards → completed creates commission → mark received (4010 tx).
P2a leftovers: Payments tab count, KpiCard sparkline wraps instead of squeezing, lease end dates spread, DataTable mobile card no longer nests buttons (hydration error on S08).
Gaps: commission detail side panel/adjust/monthly report, tenant import (S09), statement stepper month-only, buyer payments tracked not booked to ledger.
Ideas: SMS reminders from tenant detail, vendor directory for maintenance, deal document checklist.

## P3 Events & ticketing
Routes: `/events` (S19), `/events/list?status=&view=` (S20), `/events/new`, `/events/[slug]/setup/[step]` (S21), `/events/[slug]` + tickets/sales/attendees/budget/tasks/documents/history (S22), `/events/sell?event=&category=&comp=1`, `/events/sell/receipt/[orderRef]`, `/events/sell/shift`, `/print/tickets/[orderRef]` (S23), `/events/check-in`, `/events/[slug]/check-in?gate=` fullscreen (S24), `/events/[slug]/report` (S25), `/events/import` (ComingNext), redirects `/edit/[step]`, `/close`.
Sections (src/components/sections/events/): parts (EventStatusBadge, TicketSplitBar, EventPoster, BudgetVsActualList, ActionInbox, ChannelBreakdown, OfflineSyncBadge, CountdownTiles), event-card, overview, events-list, event-detail (EventHeader, EventDetailShell, useEventDetail), event-tabs, event-actions (useEventActions), setup (TicketCategoryEditor{categories,onChange,capacity,eventDate,free,priceChips,sold}, EventPreviewCard, validateCategories), box-office (SellPage, OrderReceiptPage, PrintTickets, ShiftSummaryPage), check-in (CheckInScreen, CheckInPicker, QrScanner), report (ProfitLossStatement, ReceiptReminderModal, EventReportPage).
Mutations (eventsApi): createEventDraft, saveEventSetup, publishEvent, discard/restore/duplicate/postpone/cancelEvent, sendUpdateToHolders, setCategoryPaused, addCategoryQuantity, sellOrder, refundSale, markSalePaid, checkIn, syncCheckIns, undoCheckIn, openDoors, attachReceipt, sendReceiptReminder, markIncomeReceived, addLesson, closeEvent, task CRUD, addEventDocument.
test 93/0 (events-flow: create→publish→sell→VAT→all verdicts→refund→offline conflict→close lock) · typecheck · lint · build. Shots `/tmp/claude-1000/shots-p3/` (1440 + 390 all screens; S24 valid/used/wrong-gate/wrong-event). Fixed: chart gradient ids with spaces, null points, setup server import of client const, tab pages need `instant = false`.
Gaps: stock photos are placeholders; Torch button; supervisor PIN for overrides (role check only); thermal 80 mm print; promo codes; IndexedDB cache.
Ideas: live gate dashboard, re-entry policy per category, corporate invoice receivable.

## P4

Routes: /ecommerce (S26) · /ecommerce/orders (?status ?view=table|board ?order= panel) · /orders/new → /orders/[ref]/edit (S28 draft) · /orders/[orderRef] · /products (?cat ?view=grid|table ?page ?product= ?new=1) · /products/[sku] · /inventory (?tab) · /purchases (?status ?view=orders|bills ?po=) · /purchases/new · /purchases/[poRef] · /purchases/[poRef]/receive · /returns (?status ?ret= ?new=ORD) · /returns/[returnRef] · /customers · /customers/[customerSlug] · /suppliers · /suppliers/[supplierSlug].

Sections (src/components/sections/ecommerce/):
- parts.tsx: ProductThumb, Order/Payment/Return/Po status chips, OrderProgressDots, StockChip, MarginChip, ProductCell, maskPhone.
- stock.tsx: QtyStepper, StockPositionPanel, StockImpactCallout, StockMovementList, StockAdjustDialog(target), QuickPoModal(target, suppliers).
- overview.tsx: EcommerceOverview; exports EtaCell, OrderMobileCard.
- orders.tsx: OrdersList, OrderBody(orderRef, moves), OrderPage, CollectModal(v, deliver?).
- new-order.tsx: NewOrderStart, OrderDraftForm(orderRef).
- products.tsx: ProductsList, ProductCard, ProductBody(sku), ProductPage, ProductFormModal(product?).
- inventory.tsx: InventoryPage. purchases.tsx: PurchasesList, PoBody, PoPage, ReceivePo, NewPurchaseOrder.
- returns.tsx: ReturnsList, ReturnBody(retRef), ReturnPage. parties.tsx: CustomersList, CustomerDetail, SuppliersList, SupplierDetail.

Mutations (ecommerceApi): createDraftOrder/saveDraft/discardDraft/placeOrder, setOrderStatus/restoreOrder (Undo), collectPayment, assignRider, reportDelay, setOrderNote, cancelOrder, sendPaymentLink; create/update/restore/duplicate/setProductArchived; adjustStock/undoAdjustment; createCustomer; create/submit/cancel/receivePurchaseOrder, reportSupplierProblem; createReturn/approveReturn/receiveReturn/completeReturn/rejectReturn; applyEcommerceApproval (via operations.decideApproval).
Flows covered by src/data/api/ecommerce-flow.test.ts (order→MoMo→deliver→return→refund/restock, PO receive→bill in finance, adjustments + approval, staff price → approval).

Shared fixes: SidePanel widths now beat the Sheet's data-[side=right]:sm:max-w-sm (all panels were 384 px wide); Tracker step min width 72 px; filter chips don't wrap; PaymentCollector `onPushChange`.

Known gaps: product photos are icon tiles; Import/Stock count/Manage table/History & comment not built; product panel has no tabs (sections stacked); returns "refunded this month" is 0 in the seed (refunds dated before December); KPI rows stack 1-per-row on phone (shared KpiRow).
Ideas: barcode scan in search; printable picking list / delivery note; rider app view; supplier price history.

## P5

Routes: `/requisitions?scope=mine|department|all&req=` (S33 list + SidePanel), `/requisitions/[reqRef]` (full page), `/requisitions/new` → `/requisitions/[reqRef]/edit` (S34 autosaved draft, `?step=` on phone), `/requisitions/[reqRef]/reconcile` (S35), `/approvals?type=` and `/approvals/[type]/[ref]` (S36), `/settings/approval-rules` → `/settings/approval-rules/[flow]` and `/[flow]/history` (S37).

Sections (src/components/sections/operations/):
- requisitions-list.tsx: RequisitionsList, RequisitionPage(reqRef).
- requisition-parts.tsx: RequisitionBody(d), RequisitionActions(d), RecordPaymentModal (Modal → ConfirmDialog), ReturnInfoModal, requisitionPath, copyLink.
- request-funds.tsx: NewRequisitionStart, RequisitionDraftForm(reqRef) — live BudgetImpactBar, route preview from resolveApprovalRoute with db rules.
- reconcile.tsx: ReconcilePage(reqRef) — ReceiptViewer ↔ lines, computed checks, cash return card, UploadReceipts for requester.
- approvals-inbox.tsx: ApprovalsInbox(selType, selRef) — R/I/A + Undo + auto-advance, J/K, batch approve ≤ 200,000 RWF; covers requisition, payout, PO, price change, write-off, refund, bill, contract.
- approval-rules.tsx: ApprovalRulesPage(flow), ApprovalRulesHistory(flow) — RuleBuilder cards (switch, move up/down + drag, duplicate, delete), condition/step editors, RuleTester, publish Modal with change note.
Selectors: data/selectors/requisitions.ts (rows, KPIs, stages, reconcileView, inboxItem, routePreview, requisitionErrors).
Mutations (operationsApi): createDraftRequisition/saveRequisitionDraft/submitRequisition/discardRequisitionDraft, decideApproval/batchApprove/undoDecision, cancel/returnRequisition, recordRequisitionPayment, sendReceiptReminder, addReceipts, setReconcileActual/acceptReceipt/requestNewReceipt/rejectReceipts/recordCashReturn/completeReconciliation, publishApprovalRules. Domain: rules.ts matchRule/resolveApprovalRoute(input, rules) — rules from db, used by RE, events, e-commerce too.
Flows covered by src/data/api/requisitions-flow.test.ts (create → DM approves ≤2M → over-limit to FM → pay → receipts → reconcile + cash return → closed; rule publish changes new route; inbox for every subject; events refund).

Known gaps: payout rejection leaves the payout pending; reminders/escalation hours are stored but no scheduler runs them; receipt images are rendered thermal "paper", not photos.
Ideas: approval delegation while on leave; per-rule SLA analytics; OCR prefill of receipts.

P5 follow-up: payout rejection now sets `rejected` (new Payout status; excluded from landlord statements so the amount can be raised again; test added). /approvals auto-opens the first item at ≥1024 (URL synced; phone stays list-first); fixed phone list overflow (min-w-0). Keyboard handler uses useEffectEvent (lint clean). S36 detail: one KPI strip, items/checks stack below 2xl, duplicate "Over budget" check removed. S34: payee + files side by side from xl. S35: check text and "Accept anyway" on separate lines, Paid column folds under the line name on phone, double info icons removed. S37: fallback shows "Can't be deleted or moved".
Remaining gaps: S35 lines table still scrolls sideways at 390 (Check column); the S33 SidePanel is modal (list blurred) where the design keeps the list visible; detail shows "Approved" chip on the Submitted step.

## P6

Routes: `/finance` (S38, `?grain=&period=`) · `/finance/transactions?view=&q=&from=&to=&tx=` (S39, income+expenses merged; `/finance/income|expenses` redirect) · `/finance/transactions/[txRef]` · `/finance/invoices?status=&q=&inv=` · `/finance/invoices/new` → `/finance/invoices/[ref]/edit` (autosaved draft, EBM-lock confirm on issue) · `/finance/invoices/[invoiceRef]` (S40) · `/finance/bills?status=&bill=` (S41) · `/finance/accounts?account=&transfer=1` (`/finance/accounts/transfer` redirects) (S42) · `/finance/reconciliation` → `/finance/reconciliation/[accountSlug]/[period]?view=&q=&side=` (S43) · `/finance/budgets` → `/finance/budgets/[fiscalYear]?expand=&change=` (S44) · `/finance/close` → `/finance/close/[period]` (S47) · `/reports?category=&q=&schedule=` (S45) · `/reports/profit-loss?period=&compare=&split=&pct=&line=&col=` (S46) · `/reports/[slug]` (not-built-yet page).

Sections (src/components/sections/finance/):
- parts.tsx: SimpleSelect, DEPT_OPTIONS, categoryOptions, Tx/Invoice/Bill/Budget status chips, AccountIcon, CashByAccountList, DepartmentSplitBar, AccountCard.
- overview.tsx FinanceOverview · transactions.tsx TransactionsPage/TransactionBody/TransactionPage (+ split & mark-as-transfer modals) · invoices.tsx InvoicesList/NewInvoiceStart/InvoiceEditor/InvoicePaper/InvoicePage · bills.tsx BillsList/BillPanel · accounts.tsx AccountsPage/TransferModal/AddAccountModal · reconciliation.tsx ReconciliationList/ReconciliationWorkspace (equation strip, bank|books, 1↔1 match, create entry, unmatch Undo, import, finish) · budgets.tsx BudgetsPage/BudgetChangeModal · close.tsx ClosePage (checklist, readiness, sign-off, reopen) · reports.tsx ReportsGallery/ScheduleModal/ReportComingNext/ProfitLossPage (GroupedMoneyTable + drill SidePanel).
Selectors: data/selectors/finance-views.ts (transactionRows, matchCandidates, financeOverview, bill views + duplicateCheck, reconWorkspace, budgetOverview + commitments, pnlByDepartment/pnlDrill, closeView, transferFee) · data/selectors/reports.ts (38 REPORTS).
Mutations (financeApi): match/categorise/markAsTransfer/exclude/splitTransaction, undoFinance(token); create/save/discard/issue(sentVia)/void/recordInvoicePayment; saveBill/rejectBill/schedule/unschedule/approveBill(payFrom)/payBill/approveBills; transfer/reverseTransfer, createAccount; matchStatementLine/unmatchStatementLine/createEntryFromLine/importStatement/finishReconciliation; changeBudget; startClose/setCloseTask/lockPeriod/reopenPeriod. reportsApi: toggleFavourite/markOpened/saveSchedule/setScheduleActive/recordExport. Locked months reject every write (assertOpen).
Tests: src/data/api/finance-flow.test.ts (fee, budget status, P&L sums, match/undo, BK recon −15,500 → 0, transfer + fee + reverse, bill approve/route, close lock rules).

Known gaps: S44 event-money card (sales vs costs per event) not built; petty-cash count modal not built (manual tick only); depreciation task absent; P&L is cash basis only (no accrual toggle); report viewers exist only for P&L (others open the live page or a "designed next" page); exports are print() of the page; reconciliation is 1↔1 only (no many-to-one); SidePanels are modal (list blurred) like P5.
Ideas: bank-feed rules engine from "suggest this category" ticks; accrual P&L; close pack PDF; budget re-forecast.

## P7

Routes: `/taxes?year&type&q&due&cal&month` (S48) · `/taxes/vat/[period]?line=&panel=history` (S49) · `/contracts?type&status&dept&owner&q&page` (S50) · `/contracts/new` · `/contracts/[contractRef]` + `/document` `/payments` `/activity` `?renew=as-is|new-price` (S51) · `/documents?folder&file&q&tag&view` (S52) · `/notifications?tab&type` (S53).

Sections:
- compliance/tax-parts.tsx: `TaxFiledChip({r,state})`, `TaxPaidChip({r})`, `MarkFiledModal({taxReturn,open,onOpenChange})`, `PayReturnModal(...)`.
- compliance/taxes.tsx: `TaxesHub()` (KPIs, deadline month grid with day popovers + "Next month: n deadlines", list, reminder switch, register with Estimate badges, proof Ack/Receipt → FilePreviewPanel, Record a return modal).
- compliance/vat-return.tsx: `VatReturnPage({period})` (EquationStrip, GroupedMoneyTable worksheet, line drill SidePanel, readiness, compare, How to file with one dynamic next step, history panel, ask suppliers modal, CSV worksheet).
- compliance/contracts.tsx: `ContractsRegister()`, `ContractStatusChip({contract,state})`, `valueText(row)`, `ChangeOwnerModal`, `NewContractPage()`.
- compliance/contract-detail.tsx: `ContractDetail({contractRef,tab})` (renewal decision card, renew modal, let-it-end ConfirmDialog + Undo, payments, rendered agreement + versions, upload amendment, archive/duplicate/owner).
- records/documents.tsx `DocumentsPage()`, `linkOf`; records/notifications.tsx `NotificationsPage()`, `ChannelPreferencesMatrix`. Shared `NotificationItem` gained `action`/`menu`/`tag` slots.

Selectors: compliance.ts `TAX_LABEL`, `TAX_GROUP`, `taxPeriodLabel`, `taxEstimate`, `taxRows`, `taxKpis`, `vatWorksheet(db,period)` (totals == `vatReturn`, tested), `CONTRACT_TYPE_LABEL`, `CONTRACT_TAB`, `contractMonths`, `contractMonthly`, `contractPayments`, `contractKpis`; records.ts (folders, retention, visibility, missing docs, notification views).
Mutations: complianceApi getTaxesHub, getVatReturn, markVatReady (month must be locked), markTaxFiled (validated, ack doc, optional payment tx to the tax liability ledger), payTaxReturn, askSuppliersForEbm, listContracts (dept-scoped), getContract, archive/restoreContract (Undo), changeContractOwner, letContractEnd/undoLetEnd, startRenewal (draft next term), createContract, markContractSigned, resendForSignature, duplicateContract, uploadContractDocument (version+1), revealContact; `fileReturnErrors`, `renewalErrors`, `contractErrors`. recordsApi: upload/replace/move/delete(+restore)/shareLink documents, snooze/done notifications.
Tests: `src/data/api/compliance-flow.test.ts` (worksheet = VAT return, estimates, KPIs, mark filed validation + payment + ack, lock gate, renewal/archive/scoping), `selectors/records.test.ts`. Suite 130/0 · typecheck · lint clean.

Shots `/tmp/claude-1000/shots-p7/` (+`m/`): S48 and S49 at 1440/390 compared with the designs (fixed register overflow: Filed+Paid merged into one Status chip; exempt tooltip per line). S52/S53 at 1440 compared. S50/S51 and S53-390 re-shots failed: the shared dev server (only one `next dev` per project) was restarted by another agent and served unstyled pages under load ~50 — not visually verified.

Known gaps: PAYE/RSSB/CIT have no worksheet (amount = last filed as Estimate; Mark filed asks for it); `/taxes/vat/[period]` only for VAT; seed bills carry no EBM numbers so the "not claimable" row comes only from requisition receipts; no seeded expired contract; contract payments are derived by link/supplier name; contact reveal not surfaced (no contact on Contract); Tax settings links to `/settings` (designed next); document downloads are toasts; reminders/alerts toggles are device-only.
Ideas: PAYE return from payroll, penalty/interest calculator, tax clearance expiry tracking, e-signature for contracts, spend-vs-value chart per contract, WhatsApp notifications.

## P8

Admin: users, roles & permissions matrix, settings index.

### Routes
- `/settings` (settings index: cards for every settings page the user can open + "coming next" list; replaces ComingNext)
- `/settings/users?status=&dept=&role=&q=&invite=1&edit=<slug>` (S54)
- `/settings/roles?role=<slug>` (S55)

### Sections (`src/components/sections/admin/`)
- `settings-nav.tsx`: `SETTINGS_PAGES`, `useSettingsPages()`, `<AdminSettingsLayout>` (SettingsLayout strip; approval rules now uses it too)
- `users.tsx`: `<UsersPage/>` list + `InvitePanel` + `EditUserPanel` (role, department, reports-to, auditor end date) + deactivate/revoke ConfirmDialogs
- `roles.tsx`: `<RolesPage/>` MatrixGrid of level menus, unsaved banner, loss ConfirmDialog, `RolePanel` (members, limit, export toggle; per-module Selects on phone)
- `permission-bits.tsx`: `LEVEL_TEXT`, `MODULE_GROUPS`, `<LevelChip level scoped/>`, `<PermissionPreview firstName role department/>`, `<GuardNote text/>`
- `settings-home.tsx`: `<SettingsHome/>`

### Domain / data
- `permissions.ts`: `RoleGrants`, `setRoleSource(fn)`, `roleGrant(role, module)` (saved cell ?? MATRIX), `userChangeError(users, actorId, targetId, {role?,status?})`, `matrixChangeError(nextGrants, actor)`, `LAST_ADMIN`, `SELF_LOCKOUT` (+ `admin-guards.test.ts`)
- `people.ts`: `Role.grants?`, `User.invitedAt?`. `db.ts` registers `setRoleSource(() => getDb().roles)`; `useCheck` subscribes to the store; AppShell workspace/palette memos depend on `db.roles` → View-as and nav reflect saves live.
- `peopleApi`: `inviteUser`, `updateUser`, `setUserStatus` (Undo), `resendInvite`, `revokeInvite` + `restoreUser` (Undo), `saveRoleGrants`; pure `inviteErrors(input, users, selfId?)`, `inviteExpiry(u)`, `needsDepartment(role)`. All audit-logged.

### Verification
test green (4 new tests) · typecheck/lint clean for P8 files · shots `/tmp/claude-1000/shots-p8/` (users, invite, roles, unsaved banner, loss confirm, auditor read-only, settings home at 1440; users, invite, roles list, role panel, settings home at 390). Shared dev server (3611) kept restarting, so shots came from a production build of a copy on 3108.

### Known gaps
- No user detail page (sessions, devices), no bulk CSV invite, no transfer-ownership on deactivate, no "Reset 2-step", no per-user approval-limit override UI.
- Fixed 8 roles: no new/duplicate/delete/rename role, no "compare with last version" (audit log has the diff), role approval limit read-only.
- Department managers (users: view@dept) see every user, not only their department.
- Approval rules link shows only to roles with requisitions:view (System admin doesn't see it — matches the page's own guard from P5).
- SidePanel `fullPageOnMobile` leaves a left gap at 390 in headless shots (kit-level).

### Could be better
Role chips in invite instead of a Select; effective-permissions tab per user; time-boxed acting roles; approve flag shown in matrix cells.

## P9a

Hardening (shared kit + S01–S12, S33–S37).

- SidePanel: non-modal on desktop (no overlay/blur, outside clicks don't close, list stays usable; Esc/X close); phone keeps modal. `fullPageOnMobile` left gap fixed (`w-full!` beats the Sheet's `data-[side=right]:w-3/4`).
- Approval path: `PathStep.word` (null hides the chip); requisition "Submitted" step no longer shows "Approved".
- `SEED_VERSION` 8 → 9 (P7 notifications show without a manual reset).
- Landlord payout card: an approver's "ask for info" shows a distinct "Info requested" chip + the comment, tracker step blocked (was "Awaiting approval").
- S35 at 390: lines table becomes a per-row grid (line / actual + receipt / check), totals wrap; no sideways scroll.
- S33 at 390: KPI cards are a snap-scroll strip (was 5 stacked cards). Top bar: dangling vertical separator hidden on phone, centred on desktop.
- Contracts: `CONTRACT_EXPIRING_DAYS = 90` (was 60); contracts filter label + records "expiring" follow; test added.
- A11y: stretched-link cards (property, event) and stock stepper input had `outline-none` with no focus style; now show a focus ring. Icon buttons all labelled (scan); money formatting: no raw toLocaleString on money (only counts, en-US). Global `:focus-visible` and reduced-motion rules already in place; Radix dialogs trap focus (desktop SidePanel deliberately doesn't, it's non-modal).

Shots `/tmp/claude-1000/shots-p9a/` (prod build of a copy on 3201): S01 S02 S03 S05–S12 and S33 (list + panel), S35 at 1440/390.
Gaps: S33 design has row "…" actions and Amount/Current-approver filters, not built; S02 only reachable mid sign-in (shot shows redirect to sign-in); S12 on phone is the `/real-estate/leases/new` page, not shot; S34/S36/S37 not re-shot this phase.

### P9a follow-up
- Dirty-form guard: `SidePanel dirty` + `src/lib/panel-guard.ts` (`guardPanel(go)`). `usePanelParam` open/close and the panel's own close go through it, so a dirty panel shows "Discard changes?" before it swaps or closes. Wired on Users → edit panel (row click, row menu). Detail-only panels are unchanged. Verified: change role → click another row → confirm shows.
- S33: per-row "…" menu (Open, Open full page, Reconcile receipts when paid, Copy link). New URL-backed filters `amt` (4 RWF buckets) and `with` (current approver). Age column hidden below 2xl so the menu fits at 1440 without a sideways scroll (`DataTable` meta `hideBelow` now also takes "2xl"). Phone KPI strip snaps with padding (`scroll-px-4`).
- Re-shot S34, S36, S37 at 1440/390, S33 (filters, menu) and S12 on phone (`/real-estate/leases/new`): no layout breaks found.
- Gaps: phone S33 card rows have no "…" menu (tap opens the panel); InvitePanel isn't wired to the dirty guard; S12 phone shows "0 × 0 / Commission (0%)" placeholders before a unit is picked.

## P9b Hardening S38–S55

Fixes:
- Phone KPI strips (S38 overview, S40 invoices, S46 P&L): 2-column compact grid via `KPI_STRIP` + `usePhoneMoney()` (finance/parts.tsx) — compact figures (84.64M) with full value on hover, no sparklines on phone, odd last card spans both columns. S39 In/Out/Net strip: no more clipped "Net" or stray separator marks at 390.
- S46 at 1024: tighter cells and wrapping line labels below xl; fits through the compare column, only "Change" scrolls (Line column sticky).
- S41: desktop (≥1280) auto-opens the first "To review" bill once per visit (closing sticks).
- S44: "Event money" card beside the Events budget lines (next event: ticket sales vs spent+committed, break-even gap, days to event, Open event) from `eventMoney`.
- S47: petty-cash count modal (ticking "Count petty cash" opens it). `financeApi.countPettyCash(period, counted)` posts the shortage (5800 Supplies) / overage (4300) to the cash box, ticks the task, chip shows "Done · short 2,000 posted". Tested.
- Settings: Approval rules guarded by `settings:view` (nav + routes) — System admin now sees it (the API already required settings:view). `peopleApi.listUsers` is department-scoped for `users: view@d` (department managers see only their department). Tested.
- S54 invite/edit: role picker is a button radiogroup instead of a Select.
- Panel guard (P9a `dirty` + `guardPanel`): wired into Invite people (draft differs from empty), Bill review panel (any field edited) and Transaction panel (manual categorise open); row clicks go through `guardPanel`; Bill/Transaction bodies are keyed by ref so state no longer leaks between rows. Verified: editing a bill then clicking another row asks "Discard changes?". Contracts/documents/taxes forms are Modals, not SidePanels; roles' panel edits feed the page-level unsaved banner.
- "—" not 0 for unfilled amounts on the invoice paper (unit price, total, subtotal, VAT, amount due); "Issue & send" drops "0 RWF".
- S52: documents linked to bills/invoices show "Bill · Supplier REF" / "Invoice · ref" with a link instead of the raw type "bill".

Shots `/tmp/claude-1000/shots-p9b/` (prod build of a copy on 3202): S38/S39/S40 list/S40 detail/S43 list/S46/S50/S51/S52 preview/S53 at 390; S41, S44 (events expanded), S46 1024, S47 count modal, S50/S51 1440, S54 invite, settings as admin, users as dept manager.

Known gaps:
- KpiCard keeps `min-w-[10rem]` on its value block; KPI_STRIP undoes it with `max-sm:[&_div]:min-w-0` (shortcut: kit-level prop would be cleaner, P9a owns cards.tsx).
- Seed: every seeded contract shows "Expires in 10 d" (17 of 23 expiring in 90 days) — seed owner.
- S51 at 1440 shows the document in its own tab, the design has a 3-column overview with the document inline.
- S46 still scrolls the "Change" column at 1024.
- Role radiogroup has no arrow-key roving (Tab + click/Enter work).
- Transaction panel counts as dirty as soon as "Or categorise manually" is opened, even before a change.
- New-invoice editor line "Amount 0" comes from the shared line-items editor (blocks/forms.tsx), which P9a owns.
- Petty-cash expected balance is the cash box balance at min(period end, today); no denomination breakdown.

## P9c Hardening: real estate, events, e-commerce

Routes added: `/real-estate/commissions?com=<ref>` opens a commission detail SidePanel (560) · `/print/commissions?period=&range=` is the printable monthly commission report (opened from the "Monthly report" button on S16).

Sections: in commissions.tsx, `CommissionPanel` (calculation, agreement, source payments by property, status, Mark received for sale fees, link to the statement or sale) and `CommissionReport` (PrintLayout, earned/received/outstanding, rent and sale tables with totals).

Fixes:
- Property and event detail on phone: sub-tabs hide the photo/poster and stats strip, so tab content shows above the fold.
- Receipt document reflows on phone instead of scrolling sideways.
- Tenant payments list: no truncated dates.
- Pluralisation: "1 property" on landlords, "1 property sale" on commissions, products/POs on the suppliers card. The suppliers card says "owed" and no longer uses a mono font.
- Statement amount no longer wraps.
- Deal page on phone: a single primary action (in the sticky footer).
- Events list: KPI tiles no longer truncate on phone.
- Check-in picker: gate buttons go full width under the event name.
- Order mobile card: ETA aligned.
- Product price strip: smaller RWF unit.
- PO lines: the qty × cost column is hidden on phone.
- Properties table: occupancy cell no longer wraps.
- S12: the lease summary shows "—" until a unit or rent is picked, and the commission % appears only when it is known.
- Unsaved-panel guard: `dirty` is set on UnitPanel (payment form) and EndLeasePanel (reason). Unit switching on the property goes through `guardPanel`. NewLeaseFlow autosaves drafts, so it has no guard.

Verification: test 133/0 · typecheck · lint. Shots of 60 routes at 1440 and 390 are in `/tmp/claude-1000/shots-p9c/`, with no console errors.

Gaps:
- Commission Adjust (needs an approval entity) and the commission rules page are not built.
- Shared issues are left for P9a:
  - Phone SidePanel `fullPageOnMobile` renders about 75% wide (S13 unit panel).
  - ChoiceTileGroup's radio overlaps the label in 4 columns (S10).
  - DeltaChip shows "−0%" with a down icon.
  - KpiRow stacks one per row on phone.
  - The nav highlights Overview on /real-estate/leases/new.
  - Most property and event stock photos are placeholders.
- The PO "Expected delivery" field stays a native date input, because IsoDatePicker has no `min`.

### P9a round 3
- SidePanel `fullPageOnMobile` at 390: verified 100% wide in the current build (S13 unit panel `?unit=B-09`); the 75% report predates the `w-full!` fix.
- ChoiceTileGroup `columns={4}`: at lg the tiles stack (icon, then label) and the radio sits in the corner, so nothing overlaps (S10).
- `formatDelta` rounds before signing (no "−0%"); DeltaChip shows a neutral "0%" with no icon when it rounds to 0. Tested.
- KpiRow: 2 columns on phone, a lone last card spans both. KpiCard value lost `min-w-[10rem]` (now `min-w-0`), and the finance `KPI_STRIP` workaround was removed.
- Nav: `/real-estate/leases/*` highlights Tenants (no Leases row exists) via `NAV_ALIASES`. Test added.
- IsoDatePicker/DatePicker take `min`/`max` (calendar disables days outside them); the new-PO "Expected delivery" uses IsoDatePicker with `min=today`.
- Line-items editor shows "—" for empty lines instead of "0".
- Seed v10: contract end dates spread out (1 expired, 5 ≤30 d, 3 ≤60 d, 1 ≤90 d, 13 later).
- Transaction panel is dirty only when the manual ledger/department differs from what's booked.
- decisions.md: commissions report at `/print/commissions`; 60-day "expiring" rule superseded by 90 days.
- Shots: S13 unit panel 390, S10 1440, leases/new nav 390, S08 390/1440.

## Q0 Kit (batch 2)

Galleries: `/dev/ui` (now also renders `Q0SettingsShowcase`, `Q0RecordsShowcase`, `Q0MobileShowcase` from `src/app/(app)/dev/ui/q0-*-showcase.tsx`) · `/dev/states` (`src/app/(app)/dev/states/{page,states-gallery}.tsx`). Shots: `/tmp/claude-1000/shots-q0/` (1440 + 390, prod build of a copy on :3301; no console errors besides a stand-in image 404).

### Atoms
- `ui/field-state.tsx`: `LockedInput({value, why?} & input props)` · `ChangedMarker({was?})`
- `ui/indicators.tsx`: `StatusCircle` + `skipped` state · `StatusDot({tone?: success|warning|danger|neutral|live, label?, srLabel?})` · `RiskBadge({level: high|medium|low, long?})` · `ModuleBadge({module, label?})` · `IssueChip({kind: error|warning|fixed, children?})`
- `ui/highlight.tsx`: `Highlight({text, query})` (logic `lib/highlight.ts` `highlightParts`)
- `ui/mobile.tsx`: `StateIcon({tone?, size?: sm|md|lg, children})` · `DragHandle` (used by `ui/drawer.tsx`) · `ShutterButton({onPress, busy?, disabled?, label?})` · `ScanFrame({tone?, shape?: receipt|square, dim?})` · `OverlayPill({tone?, icon?, children})`
- `blocks/cards.tsx` `KpiCard` + `tone` (success|warning|danger|info|neutral), `selected?`, `onSelect?` (button, aria-pressed)

### Molecules
- `blocks/settings.tsx`: `SettingsNavItem(SettingsNavEntry{href,label,icon?,hint?,badge?} & {active?,onClick?})` · `SettingRow({icon?,title,meta?,status?,action?})` · `SessionItem({session: SessionInfo, onSignOut?, signingOut?})` · `VerifiedField(input & {status: idle|checking|verified|failed})` · `LogoUploader({src?, onChange(file|null), onReject?, maxBytes?, accept?})` · `NumberPatternPreview({pattern:{prefix,sep,year,pad}, next, year})` (`lib/number-pattern.ts`) · `DateRangeField({from?,to?,onChange,min?,error?,required?})`
- `blocks/steps.tsx`: `StepHeading({eyebrow?,title,description?,headingRef?})` · `InlineAddRow({children,onAdd,canAdd,addLabel?})`
- `blocks/records.tsx`: `IntegritySeal({hash, state: verified|broken|checking, entry?})` · `MetaList({items:{label,value,icon?}[]})` · `DiffRow({field,before?,after,unchanged?})`
- `blocks/tax.tsx`: `StackedMoneyCell({employee,employer,showTags?})` · `SummaryLine({label,sub?,amount,estimate?,hint?})` · `TaxDueSummary({title?,lines,totalLabel?,notice?,footer?})` (estimates never in total)
- `blocks/import.tsx`: `ValidatedCell({value,issue?,label,onCommit?,numeric?})` · `ColumnMapRow({mapping,fields,takenBy,onChange})`
- `blocks/search.tsx`: `SearchResultRow({hit,query,active?,onSelect?,onHover?})` · `ScopeTabs<T>({scopes,value,onChange})` · `KeyHintBar({hints,note?})` (Ctrl ⇧ Y)
- `blocks/mobile.tsx`: `ApprovalCard({title,department?,amount,waitingDays,status?,icon,href?,onOpen?})` · `ReasonChips({options,value?,onChange,otherOption?,note?,onNoteChange?,minNote?})` · `ReadFieldRow({label,value,onChange?,confidence?,edited?,status?,error?})` · `ReceiptLineCard({name,amount,state: covered|needs|queued,proof?,thumbSrc?,onScan?,onOpen?})` · `MobileActionBar({children,hint?})` (sets `--toast-offset`; Toaster offsets by it)

### Organisms
- `blocks/steps.tsx`: `StepRail({steps: RailStep[], help?})` · `StepCount({steps, compact?})`
- `blocks/settings.tsx`: `SettingsNav({groups,activeHref?})` (Select below lg, guarded) · `ProfileNav({person,items,activeHref?})` · `SessionList({sessions,onSignOut?,onSignOutOthers?})` · `OutOfOfficeCard({value,delegates,today,onSave,saving?})` + `outOfOfficeErrors`
- `blocks/bars.tsx`: `UnsavedChangesBar` + `summary?`, `variant?: floating|inline`, `saveLabel?` · `DiscardChangesDialog({guard})`; `hooks/use-dirty-form.ts` `useDirtyForm(initial, labels?)` (`lib/dirty-form.ts`, `panel-guard` `hasPanelGuard()`)
- `blocks/records.tsx`: `AuditFilterBar({query,onQueryChange,options,value,onChange,onClear})` · `AuditEventDetail({event,onClose?,onOpenRecord?,onCopyLink?})` · `SavedViewsMenu({views,activeId?,onSelect,onSave?,onDelete?})`
- `blocks/data-table.tsx`: `groupBy` + new `stickyGroupHeader?`, group headers in phone cards
- `blocks/tax.tsx`: `PayrollTaxTable({groups,onRowClick?})` · `TaxBandsEditor({bands,onChange?,effectiveFrom?,readOnly?,sampleGross?})` · `RateVersionTable({versions,onView?})`
- `blocks/import.tsx`: `ColumnMapper({mappings,fields,onChange})` · `ImportCheckTable({columns,rows,onEdit?})` (errors first, "Fix all like this (n)") · `ImportSummaryTiles({counts,selected?,onSelect?})`
- `blocks/search.tsx`: `SearchResults({groups,query,activeId?,onActiveChange,onSelect,onShowAll?,empty?})` · `SearchPreview({data,actions?})`
- `blocks/overlays.tsx`: `ResponsiveSheet({...OverlayProps, footnote?, dismissible?, size?})` (vaul phone, Dialog md+)
- `blocks/mobile.tsx`: `SwipeAction({children,onSwipeRight?,onSwipeLeft?,actions,threshold?,disabled?})` (left never rejects; menu/long-press fallback) · `CameraCapture({title,onClose,onCapture,onUpload,...})` + `hooks/use-camera.ts` `useCamera({facing?,enabled?,onFrame?,paused?})` (check-in refactored onto it) · `CoverageCard({paid,covered,returned?,due?})` · `UploadQueueList({items,onRetry?})`
- `blocks/states.tsx`: `StateBlock` exported (+`secondary?`,`meta?`,`size?: page|panel`) · `NotFoundState({path?,homeHref?,onSearch?})` · `NoResultsState({what?,onClear?})` · `OfflineBanner({offline?,queued?,onSendNow?})` · `OfflineNote` · `ErrorState` + `errorId?,onCopy?,retrying?,failures?,supportName?` · `NoAccess` + `module?,role?,adminName?,onRequest?,requestedLabel?,onBack?`
- Helpers: `lib/mobile.ts` (`swipeOutcome, waitingLabel, waitingTone, coverage, confidenceLevel, errorId`), `lib/records-kit.ts` (`dayGroupLabel, groupRuns, payableTotal, sortByIssue, bandIssues, bandTax`)

### Layouts
- `shell/focus-layout.tsx`: `FocusTopBar({title,meta?,actions?,user?})` · `SetupLayout({steps,user?,onSaveLater?,help?,footer?,children})`
- `shell/layouts.tsx`: `SettingsLayout` + `groups?` (index column lg+, `items` optional, old callers unchanged) · `ProfileLayout({person,items,children})`

### Data (seed v11)
- Permissions: modules `settings.company`, `settings.taxes`; audit view-only, `view@o` (My activity) for accountant/dept/door staff; nav hides Audit log for own-only roles.
- Domain: `audit.ts` (`auditHash, chainAll, verifyChain, auditRisk, auditScope, visibleAuditEvents`), `settings.ts` (`formatDocNumber, DEFAULT_NUMBER_FORMATS, SETUP_STEPS, needsSetup, UserPreferences, isAway`), `payroll.ts` (`payeFor, ratesAt, payrollLine, payrollTotals, whtFor, latePenaltyEstimate, payBreakdown, TAX_RATES_2026`), `import.ts` (`normalisePhone, checkNationalId, parseDate, parseAmount, findDuplicates, canImport`), `delegation.ts` (`lowerLimit, checkOnBehalf`), `rules.ts` `canQuickApprove`; `AuditEvent`/`Company`/`Department`/`Receipt` extended; `Session` type.
- Lib: `sha256.ts` (sync), `receipt.ts` (`validateReceipt, canSaveReceipt, matchLine, receiptCoverage`), `csv.ts` `parseCsv`, `excel.ts` `readXlsx` (lazy `read-excel-file`).
- Data: collections `sessions, preferences, numberFormats, payrollLines, taxRates, importJobs`; `db.setCompany`; `audit()` chains every event; `setupApi` (`getSetup, updateCompany, setSetupStep, completeSetup, resetSetup`), `importsApi` (`listImportJobs, recordImportJob, importOpeningBalances, importTransactions, undoImport`); `selectors/search.ts` (`buildSearchIndex, searchDocs` — permission filter before counting).
- Seed: 296 chained audit events, 24 sessions, 25 preferences, 16 number formats, 126 payroll lines, 2 tax versions, 2 import jobs. `PAYROLL` derived: PAYE 3,448,000 / RSSB 2,092,352 per month (old hand-typed figures were wrong).

Verification: test 188/0 · typecheck · lint · build.

Known gaps (for Q1–Q5):
- `/audit-log` page must use `visibleAuditEvents()` (door/dept staff could otherwise see all).
- Seeded delegate (Jeanne, no approval limit) can approve nothing under lower-limit rule; S58 should warn.
- `nextRef` doesn't read `db.numberFormats`; hard-coded generators remain (RI-, BILL-, TX-, TKT, events).
- No "Opening balance equity" account; imports for tenants/properties/products/customers/suppliers need Q4 UI + `recordImportJob`; sessions/preferences/delegation/requestAccess APIs and IndexedDB receipt queue not built.
- `OfflineBanner` not mounted in AppShell; S62 Next files, `RequestAccessModal`, 154 EmptyState audit → Q1. Search parts not yet wired into `command-palette.tsx` → Q5.
- One app-wide unsaved guard (dirty panel on dirty page replaces it). Clickable KpiCard nests blocks in `<button>`. AuditFilterBar phone filters expand inline (no drawer). Receipt "hold still" auto-capture not built.

## Q1 States (S62)

Routes/files: `app/not-found.tsx` (outside shell), `app/error.tsx`, `app/global-error.tsx` (own html/body + globals.css), `(app)/not-found.tsx`, `(app)/error.tsx`, `(app)/loading.tsx`, `(app)/[...missing]/page.tsx` (Suspense + `notFound()`, `instant = false`: unknown URLs 404 **inside the shell**, since root not-found renders outside the (app) layout), `(app)/dev/throw` (dev: throws after mount → in-shell 500).

Sections / parts:
- `shell/route-states.tsx`: `NotFoundPage({shell?})` (path meta, "Search instead" opens palette) · `RouteErrorPage({error, retry?, reset?, supportName?})` (Next 16.5 `retry` with `reset` fallback, spinner, failures → "Still failing…", Copy error details JSON, Error ID from digest) · `ShellErrorPage` (names the system admin) · `RouteLoading` (header + 6 rows, fades in after 300 ms) · `OPEN_PALETTE_EVENT`/`openPalette()` · `useBackOnlineToast()`.
- `auth/access-denied.tsx`: `AccessDenied({module, label?, title?, description?, size?})`: role-aware 403, "Ask for access" Modal (prefilled "Hi <owner>, I need to see <module> for …") → notification to the module owner, "Requested · x ago" for an hour, Back (history or `/`), meta "Access is set by your system admin · <name>". `RequirePermission` now renders it.
- `AppShell`: `OfflineBanner` under the top bar (useOnline + dev "Simulate offline"), "Back online" toast, listens to `OPEN_PALETTE_EVENT`.
- `StateBlock` meta wraps on words (`overflow-wrap:anywhere`), not mid-word.

Data: `accessApi` (`data/api/access.ts`): `accessOwner(module)`, `lastAccessRequest(userSlug, module)`, `requestAccess(module, message)` (1/hour/module).

State audit: filtered lists → `NoResultsState` + Clear filters (properties, tenants, rent, sales, landlords, commissions, maintenance, transactions, reports, requisitions, contracts, events, documents, products ×2, orders, purchases, returns, customers, suppliers); first-time branches keep one primary. 13 detail "not found" branches moved from `ErrorState` (danger, retry) to `NotFoundState`; invoice detail too. Every `NoAccess` caller passes `module`. Offline notices on `OfflineNote`: unit-panel, property-wizard, request-funds, notifications, events overview, auth `OfflineNotice`. 404 links fixed: reconcile "View in account" → `/finance/accounts?account=`, seed auditor notification → `/settings/users?edit=mutoni-sandrine`.

Shots: `/tmp/claude-1000/shots-q1/` (prod copy on :3311, CDP script `/tmp/claude-1000/shoot.mjs`).

Known gaps: palette not prefilled with the last path segment (palette is Q5's); `OfflineBanner` shows no queued count (no queue yet, Q5); "Try again" for offline not wired (nothing to flush); inventory tab "No products match" and a few panel-level empties still use `EmptyState`; `usersApi` doesn't read `&module=` from the request link; `NotFoundState` in side panels uses page size.
Ideas: per-module `loading.tsx` with list/detail-shaped skeletons; a request-access inbox for admins; telemetry for error IDs.

## Q3 Records & tax

Routes: `/audit-log?range&from&to&person&module&action&risk&q&view&event` (S56; own-scope roles get "My activity") · `/taxes/paye/[period]?tab=employees|rates|payments|history&employee=` (S61) · `/taxes/wht/[period]` (S61-b) · `/reports/trial-balance`, `/reports/balance-sheet` (fork; `/reports/[slug]` now redirects, ComingNext gone).

Sections: records/audit-log.tsx `AuditLogPage()` (AuditFilterBar md+, phone search + filter sheet, SavedViewsMenu with built-ins + localStorage "Mine", day-grouped DataTable, docked detail ≥1024 / SidePanel full page below, Verify chain, Export CSV) · compliance/paye-return.tsx `PayeReturnPage({period})`, `monthName`, `usePayAccounts` · compliance/wht-return.tsx `WhtReturnPage({period})` · finance/statements.tsx `TrialBalancePage`, `BalanceSheetPage`.
Selectors: `selectors/audit.ts` (auditGroup, AUDIT_ACTION_LABEL, auditSpan, filterAuditEvents, maskIp, auditRecordLink) · `selectors/payroll-tax.ts` (payeLines, payrollBooks, taxApproval, payeReturnView, whtLines) · `compliance.ts` `taxReturnHref`; `taxReturnAmount` computes PAYE/RSSB from payroll lines · `selectors/statements.ts` (trialBalance, balanceSheet).
APIs: `auditApi` (listAuditEvents → visibleAuditEvents, getAuditEvent, verifyAuditChain, exportAuditCsv — audited, >5,000 rows "emailed") · `payrollTaxApi` (getPayeReturn, postPayroll, sendPayeForApproval, markPayeFiled, payPayeReturn, updateEmployeeRssb, getWhtReturn, issueWhtCertificate, canPayDirect) · financeApi getTrialBalance/getBalanceSheet.
Approvals: `tax-return` ApprovalSubject (inbox tab "Tax payments", rules flow "Tax payments", fallback rule → finance manager, ladder adds CEO above 5M; inboxItem case with books/filed/RSSB checks).
Register: PAYE/RSSB/WHT rows "Prepare"/"Pay" link to their pages; deadline notifications and document links deep-link via taxReturnHref.
Tests: `api/records-tax-flow.test.ts` (audit scope per role, read-only API, export audited + chain verifies; PAYE totals = rules = books; post → send → FM + CEO approve → file → pay; WHT + certificates) · `selectors/statements.test.ts`. Suite 203/0 · typecheck · lint clean.
Shots `/tmp/claude-1000/shots-q3/` (prod copy :3313, no console errors).

Known gaps: breadcrumb shows "Paye › 2026 12" (shell); phone action bar on a paid return holds only Download; balance-sheet Change column scrolls at 390; no trial-balance drill; Excel worksheet is CSV; seed tax returns for Nov already paid so the full flow is demoed on Dec (Post payroll first).
Ideas: payslips from the same lines, penalty assessment entry when RRA notifies, auto-issue WHT certificates on bill payment.

## Q2 Settings & profile (batch 2)

Routes: `/settings` (phone: grouped index list; lg+: index + Company profile, or page cards for roles without company view) · `/settings/company` · `/settings/departments` · `/settings/numbering` · `/settings/taxes` · `/profile` → `/profile/security` · `/profile/{notifications,out-of-office,display,activity}` (shared `profile/layout.tsx` = ProfileShell). Users, roles, approval rules, import now sit in the same grouped index (`AdminSettingsLayout` → `SettingsLayout groups`).

Sections:
- `admin/settings-nav.tsx`: `SETTINGS_PAGES` (group, guard, live `hint(db)`), `useSettingsPages()`, `useSettingsGroups()`, `AdminSettingsLayout`
- `admin/settings-parts.tsx`: `useLastChanged(types)`, `SettingsHeader({title,description,types,module})` (last changed + audit link), `ChangedInput`, `SettingsSkeleton`
- `admin/company-profile.tsx` `CompanyProfile` · `admin/departments.tsx` `DepartmentsPage` · `admin/numbering.tsx` `NumberingPage` · `admin/tax-settings.tsx` `TaxSettingsPage` · `admin/settings-home.tsx` `SettingsHome`
- `profile/profile-shell.tsx` `ProfileShell`, `departmentLabel(u)` · `profile/security.tsx` `ProfileSecurity` (+ change password, backup codes, 2-step, trusted devices, welcome callout on `?welcome=1`/new invitees), `toSessionInfo` · `profile/out-of-office.tsx` `OutOfOfficePanel({compact})`, `OutOfOfficePage`, `delegateNote` · `profile/notifications.tsx` · `profile/display.tsx` · `profile/activity.tsx`

APIs: `settingsApi` (`getCompany, saveCompanyProfile, companyErrors, verifyTin, departmentUsage, saveDepartment, setDepartmentArchived, NUMBERED, numberingState, numberFormatErrors, updateNumberFormat, listTaxRates, bandsError, addTaxRateVersion, cancelTaxRateVersion`) · `profileApi` (`preferencesOf, getMyPreferences, updateMyDetails, detailsErrors, changePassword, newPasswordError, revealBackupCodes, backupCodesLeft, mySessions, listMySessions, signOutSession, signOutOtherSessions, untrustSession, saveNotificationPrefs, saveDisplay, startPages, delegateChoices, saveOutOfOffice (syncs db.delegations), myActivity`). All writes audited (TIN/VAT/rates high risk). db.ts: `nextRef` now reads `db.numberFormats` (key = doc type or original prefix), plus `nextRefs, refFormat, refPattern, lastRefNumber`; RI/TX/MT hand-rolled generators replaced; payouts use `"payout"` (no PO clash). Domain: `UserPreferences.security?` (passwordChangedAt, backupCodes). Tests: `data/api/settings-profile-flow.test.ts` (6).

Verification: test/typecheck/lint green; prod build of a copy on :3312; shots `/tmp/claude-1000/shots-q2/` (1440/1024/390), no console errors.

Known gaps:
- Top-bar breadcrumb shows nav section ("Finance"/"Company"), not "Settings / Company"; admin sidebar has no "Settings" row (shell/nav = Q6).
- Display prefs (density, reduce motion, start page, language) are stored but the shell/`homeFor` don't read them yet (Q6).
- Delegation saved + `db.delegations` kept in step, but approvals don't route "on behalf of" yet (`checkOnBehalf` unused in api).
- Departments can't be added (fixed `DepartmentId` enum); company defaults (currency/tz/formats) locked.
- Demo password never really changes (shared demo password); TRF transfer refs still hand-rolled (use `reference`, not `ref`).
- Ideas: settings search in Ctrl K; fiscal year, payment channels, integrations pages; admin view of others' sessions on user detail.

## Q4 Setup & import (batch 2)

Built (not yet type-checked, linted or tested — final pass pending):
- `(setup)` group: `/setup` entry redirect, `/setup/[step]` (company, departments, money, taxes, approvals, invite), `/setup/done`; `SetupFrame` on `SetupLayout`/`StepRail` (phone "Step n of 6" + progress), Back · Skip · Continue, Save & finish later, skipped-steps confirm. Steps write through `settingsApi`/`setupApi`/`peopleApi.inviteUser`/`publishApprovalRules`; Money step posts opening balances to 3000 "Opening balance equity".
- Home + dashboard `SetupResumeCard`: redirects admin/CEO to `/setup` once per session while `company.setup.completedAt` is empty; others see a "being set up" banner. Dev menu "Reset setup" → `setupApi.resetSetup`.
- Import: `/settings/import` hub (tiles + history, `ImportGate` per plan-2 §3), `/settings/import/[type]?step=upload|match|check|run` for all 7 types, `/settings/import/history/[jobId]` with 24 h undo (untouched only, reverses opening-balance journal); transactions → reconciliation inbox. `lib/csv.ts`, `lib/excel.ts` (lazy `read-excel-file`), templates in `public/templates/`, sample `public/samples/tenants_kacyiru_2026.csv` (231/12/5). `/events/import` redirects to the hub.
- Tests written: `src/data/api/{import-flow,setup-flow,imports-setup-flow}.test.ts`, `src/domain/import{,-rules}.test.ts`.
- Fixed properties empty-state link to `/settings/import/properties`.

Unfinished / to verify in the final pass: run typecheck/lint/tests; screenshot 390/1024/1440 for S59/S60.

## Q5 Mobile & search

Routes: `/approvals`, `/approvals/[type]/[ref]?act=approve|reject|ask` (S63 phone layouts, same routes) · `/requisitions/[reqRef]/receipts` · `(fullscreen)/requisitions/[reqRef]/receipts/scan?line=` (S64) · `/search?q=&scope=` (S65).

S63:
- `sections/shared/approvals.tsx`: `ApprovalDecisionSheet({approval, mode, onOpenChange, onDone?, initialNote?})` (ResponsiveSheet; reject = required reason chip, "Other" ≥10 chars; ask = required question; approve offline-blocked, footnote limit / "on behalf of"), `useDecisionRights(a)`, `REJECT_REASONS`. The one decision UI: inbox (phone `?act=`, desktop R/I), notifications (old `ApproveModal` removed), `ApprovalRow` reject (old reason Modal removed).
- `operations/approvals-inbox.tsx`: phone card list (`ApprovalCard` in `SwipeAction`: right = quick approve + 6 s Undo when allowed, else opens approve sheet; left = reject sheet; long-press/⋯ menu), phone detail hero + Checks with OK/Check/Failed pills + vertical Approval path ("Your step") + `MobileActionBar`; items fold Qty/Unit price on phone; desktop bar keeps A direct, R/I open the shared sheet.
- Data: `selectors/operations.ts` `onBehalfFor(db, user, a)`; `approvalsFor` includes delegated steps; `decideOne` accepts stand-ins (lower limit, no self-approval) and audits `onBehalfOf` + reason. `selectors/quick-approve.ts` `quickApproveFor(db, user, a)` (payout/tax-return/refund final steps need the sheet). `operationsApi.quickApprove(id)` enforces it server-side. `toastUndo(msg, onUndo, duration?)`.
- Tests: `data/api/approvals-mobile.test.ts` (quick-approve rules via API + undo; delegation lower limit, own request blocked, audit on behalf of, no-limit stand-in sees nothing).

S64 (receipts): `operations/receipts-page.tsx` (`RequisitionReceiptsPage`, `ReceiptsWork` reused by S35 reconcile in place of the raw dropzone, `ReceiptReminderButton` on shared `shared/reminder-modal.tsx` — also used by events), `receipt-capture.tsx` (CameraCapture/useCamera + upload fallback), `receipt-check-sheet.tsx` (ReadFieldRow, Q0 validation, line match, dup EBM block). `receiptsApi` (`data/api/receipts.ts`: save/undo/send to Finance/reminder), `lib/receipt-reader.ts` (simulated, shortcut), `lib/receipt-queue.ts` (IndexedDB queue, retry), `hooks/use-receipt-queue.ts` (`useReceiptQueueSync` → AppShell `OfflineBanner queued`). Tests: `data/api/receipts-flow.test.ts`, `lib/receipt.test.ts`.

S65 (search): `shell/command-palette.tsx` on `sections/shared/global-search.tsx` (`GlobalSearch`, scope tabs with counts, grouped rows + Highlight, preview per kind, entity actions Ctrl ⇧ Y, KeyHintBar, empty query = recent / waiting for you / quick actions, no-results); phone opens `/search`. `shared/search-results-page.tsx`, `hooks/use-global-search.ts`, `hooks/use-recent-searches.ts`, `shell/quick-actions.tsx` (`useQuickActions`, role-filtered). `selectors/search.ts` `extraPages`/`pageDocs` (settings, profile, audit, PAYE, import). 404 "Search instead" prefills the last path segment (`openPalette(lastSegmentQuery)`). Tests: `data/selectors/search.test.ts`.

Verification: per the user's new rule, build/lint/test/typecheck are deferred to the final pass (Q5 tests written; the S63 tests passed before the rule changed; S63 phone screens shot once at 390/1440 in `/tmp/claude-1000/shots-q5/`).

Known gaps: `MobileBottomNav` still not mounted (Q6); "Pay now" checkbox in the approve sheet not built (pay stays on the payment step); no "Asked for info" segmented tab (existing type chips kept); `ApprovalCard` ⋯ button needs bottom padding (card is taller than the design); S64/S65 not yet screenshot-reviewed.

## Q6b Shell + approvals integration

Built (not yet type-checked, linted, tested or screenshot — final pass pending, per the build-first rule):
- Phone bottom nav: `MobileBottomNav` (shell/layouts.tsx) rewritten to take `BottomNavItem` (link or action tab, badge 99+, `match`), `data-bottom-nav`, safe-area, one active tab. Mounted in AppShell via `PhoneNav`: My work (also lights on /dashboard) · Approvals (badge = waiting) or the workspace's first page for roles without approvals · New (ResponsiveSheet of the role's NEW_ITEMS, dropped if none) · Notifications (unread badge) · More (opens the sidebar drawer).
- `--bottom-nav` (globals.css, `html:has([data-bottom-nav])` below md): main gets bottom padding; Toaster `mobileOffset` adds it; fixed/sticky phone bars moved from `bottom-0` to `bottom-(--bottom-nav)` in bars.tsx, mobile.tsx (MobileActionBar), focus-layout, scaffold/detail-page, reconciliation, reconcile, invoices, approval-rules, request-funds, events/report, vat-return, taxes. Not touched (Q6a's area): `compliance/contracts.tsx` phone bar — change its `fixed inset-x-0 bottom-0` to `bottom-(--bottom-nav)`.
- Breadcrumbs: `crumbsFor` gives settings → "Settings / Company / …" and profile → "My profile / Display" (AREA_ROOTS labels, then entity names).
- Nav: Admin group gets "Settings" (/settings; guard any of settings/settings.company/settings.taxes view); longest-href keeps Users/Roles/Approval rules active on their own pages. Settings index adds "Company setup" (/setup) and "Audit log". Profile stays in the user menu (Profile · Settings).
- Display prefs: `useDisplayPrefs` in AppShell sets `html[data-density=compact]` (table cells 2.5rem) and `html[data-reduce-motion]` (CSS kill-switch) and wraps the shell in `MotionConfig reducedMotion="always"`. Start page: `data/start-page.ts` `startPageFor(db, user)` = saved preference (if still allowed by `startPages`) else `homeFor`; used by sign-in api `finish` and the signed-in redirect on the sign-in form. Language stored only; Display page helper says "English only for now…" when not English.
- Approve sheet: `payNowOption(db, user, a)` (shared/approvals.tsx) → "Pay now from <institution – account>" checkbox on the final approve step of requisitions (needs transactions:edit, account of the request's method with enough balance) and landlord payouts (transactions:create; `payPayout`). Default off (no auto-pay rule exists). Pays after the approval; failure keeps the approval and says so.
- Inbox: `listInbox` returns `asked` (my "changes-requested" with no open step on the subject); INBOX_TYPES gets `contracts` and `asked`. Phone shows the S63 segmented control Waiting · Asked for info · Done (type chips desktop only for deciders); history views (decided/asked) never swipe or batch.
- Contract approvals: `inboxItem` `case "contract"` (parties, dates, owner, scope, value/notice metrics, linked documents, checks) → appears in inbox, detail and the shared decision sheet once contract approvals exist (Q6a).
- `/settings/import/[type]`: dropped `generateStaticParams`, whole tree in one Suspense, `instant = false`.
- Ctrl K: merged the shadowed `shell/quick-actions.tsx` into `quick-actions.ts` (the .ts won module resolution); added Check in guests, Review approvals, Company setup, PAYE & RSSB (last month), Audit log, My profile, Settings; Import uses settings:edit.

To verify in the final pass: typecheck (BottomNavItem filter, `payNowOption` types, InboxType additions), 390 px shots of bottom nav + fixed bars + toasts, inbox segments, settings crumbs.
Known gaps: payout "Pay now" label guesses the account by kind (payPayout picks its own account); quick-action PAYE period computed at module load; `asked` items don't show the question text in the phone card.

## Q6a Flow fixes

Built only (no typecheck/lint/test/screenshots — final pass pending).
- E-commerce "by invoice": `placeOrder(ref, "invoice")` raises an issued Finance invoice (`orderInvoice`, 14-day terms, EBM no., `customer.link = order`, totals exactly the order via `netForGross` in rules.ts + 0–1 RWF zero-rated rounding line). `Order.invoiceId` added. Shows in /finance/invoices + receivables aging. `recordInvoicePayment` also marks the order paid (same tx); `collectPayment` on an invoiced order marks the invoice paid; `cancelOrder` voids an unpaid order invoice. Links both ways (order detail → "Invoice INV-…"; invoice Payment panel → order). New-order toast names the invoice.
- Print: `/print/invoices/[ref]` (`PrintInvoice`, invoice page Print opens it) and `/print/orders/[ref]` (`PrintOrder`: the tax invoice if invoiced, else sales receipt/order summary) on `PrintLayout`; "Print receipt/invoice" link on order detail.
- Sale buyer payments post to the books: `recordBuyerPayment(id, amount, ref, method)` writes a cleared in-transaction to new ledger 2610 "Buyer funds held for sellers" (liability, not income), source `deal`; returns `receipt` (tx ref). Sale detail lists the payments linked to /finance/transactions.
- Payment forms: new shared `LedgerPaymentModal` (shared/payments.tsx; fixed or capped amount + opt-in account/method/date/reference/note/proof, inline API error) next to `RecordPaymentForm` (which stays the allocation/collection form — different job). Used by tax `PayReturnModal`, landlord partial payout (old `PartialPayoutModal` deleted), sale `BuyerPaymentModal`, invoice Record payment. Behaviour per caller kept.
- `ProgressRing` (components/ui/progress-ring.tsx) replaces the two `Ring` copies (event detail, event report, property detail).
- Decisions panels: not merged — My work's panel is the shared `DecisionQueue` block over *my* approvals; dashboard's `DecisionQueuePanel` is the company queue with the approval side panel. Different data, no duplicate code.
- Deleted alias routes `/events/[eventSlug]/edit/[step]`, `/finance/accounts/transfer`, `/finance/expenses`, `/finance/income` (0 links).
- Dead API removed: finance `payBill`, `listAccounts`, `listTransactions` (+`TransactionFilter`), `getProfitAndLoss`, `getAging`, `getBudget`; real-estate `recordRentPayment`, `undoRentPayment`, `getProperty`, `getArrears`; people `getUser`; compliance `revealContact`, `touchDocument`. Kept `listBills` (test uses it). Wired `sendPaymentLink` → order "Send payment link" (unpaid MoMo/Airtel orders with a phone).
- Contract approvals (data): `CONTRACT_APPROVAL_THRESHOLD` 5,000,000 RWF in `approvalThreshold("contract")`; `createContract` above it creates `contract` approvals via `resolveApprovalRoute` + rules, status `pending-approval`; `markContractSigned` refuses until `contractApproved(id)`. Create toast says so.
- Permissions: door staff `homeFor` → `/events/check-in`; Dashboard nav guard includes auditor; auditor `users: none` (S55) so /settings/users RequirePermission blocks. Report "Live list" labels already done (Q3).
- Downloads: shared `downloadDocument` (shared/files.tsx) used by property documents, contract viewer and /documents (were toast-only). shortcut: stand-in file, no stored bytes.
- Phone bars above `--bottom-nav`: compliance/contracts.tsx, ecommerce orders detail bar, new-order bar.
- Tests (not run): netForGross exact split; order→invoice→paid in Finance; buyer payment ledger 2610; homeFor door staff; auditor users denied; contract threshold.

Left for Q6b / later (Q5 areas or out of scope):
- `decideApproval` contract effect: on reject, move the contract back to `draft` and notify the owner (signing is already blocked until approved).
- Requisition `RecordPaymentModal` (operations/requisition-parts.tsx) → `LedgerPaymentModal` (account + method + date + reference + proof + confirm step).
- D3 one `ReminderModal` (events/report vs operations sendReceiptReminder).
- operations dead API `createRequisition` (test-only), `listOpenApprovals`.
- Commission Adjust + rules page; month-close petty-cash count modal and depreciation task.

## Q6b round 2

Built only (no typecheck/lint/test/screenshots — final pass pending).
1. Contract approvals in `decideOne` (operations.ts): rejected / sent back → contract `draft`; approved stays `pending-approval` so `contractApproved` unlocks "Mark signed". Owner notified either way ("approved · ready to sign" / "back to draft") with a link to the contract.
2. Requisition `RecordPaymentModal` now renders the shared `LedgerPaymentModal` (fixed amount, Pay from account with balances, method, date, reference ≥4, optional proof). Behaviour change: the separate confirm dialog is gone — the submit button reads "Pay <amount>" and the description names the 7-day receipts rule; balance/date errors come from the API inline. Unused Select/Input/DatePicker/Dropzone imports removed.
3. Reminder modals: both callers (events `ReceiptReminderModal`, operations `ReceiptReminderButton`) already render `shared/reminder-modal.tsx`; they're thin data adapters, no duplicate UI left.
4. Removed `createRequisition` + `NewRequisition` and `listOpenApprovals`. `requisitions-flow.test.ts` now uses `submitNew` = `createDraftRequisition` → `saveRequisitionDraft` → `submitRequisition` (draft takes the requester's home department).
5. Commissions: `commission-adjustment` ApprovalSubject (labels, icons, audit module map, inbox "Payouts & commissions" tab, `inboxItem` case with current/new/rate checks). `Commission.pendingAdjustment`. `realEstateApi.requestCommissionAdjustment(id, amount, reason)` → one step to the finance manager (CEO when the FM asks); `decideOne` applies or drops it. Commission panel: "Adjust" (stored commissions, outstanding, none pending) → `AdjustCommissionModal`; pending adjustment shown as a notice. Rates page `/real-estate/commissions/rules` (`CommissionRulesPage`): landlord default + property overrides, inline % editors, edit only for finance manager / CEO (`canEditCommissionRules`), `setCommissionRate` audited (medium risk). "Rates" link on Commissions header.
6. Month-end close: auto "Depreciation" task in Adjustments. shortcut: there's no fixed-asset register or journal model (equipment expensed to 5950), so it reports "No fixed assets on the books" and is done; turns "not-started" if 15xx–18xx asset ledgers appear. Real straight-line posting needs an asset register + journal entries. Petty-cash count kept.
7. Sweep: ComingNext only in the dev UI showcase (component kept for it). No `#` hrefs. Toast-only: finance reports "Download" export now uses `downloadDocument`. Phone bars moved onto `--bottom-nav`: contracts form footer, both ecommerce purchases footers, `UnsavedBar` inline (bars.tsx). Left on `bottom-0` on purpose: transactions/bills side-panel footers (inside overlays above the nav), desktop-only inbox bar, the nav itself, ui sheet/drawer.

Tests to add in the final pass: commission adjustment approve/reject, contract reject → draft, setCommissionRate guard.
