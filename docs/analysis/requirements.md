# Requirements analysis — Integrated Business Management Dashboard

Source: `~/Downloads/Integrated_Business_Management_Dashboard_Requirements.docx` (sections 1–19).
Screens: designed = S01–S03, S05–S54 (`reference/Designed/`), S55 roles (2 images, unnumbered). Not designed: S04 reset password, S56 audit log, S57+ (settings home, setup wizard, import, profile, states board, mobile approvals/capture, Ctrl K).

Role column uses the slugs from §2. `all` = every signed-in role.

## 1. Functional requirements

### Main dashboard (DB) — doc §2

| ID    | Requirement                                                                     | Role                                     |
| ----- | ------------------------------------------------------------------------------- | ---------------------------------------- |
| DB-01 | Company revenue, expenses, gross profit, net profit, losses                     | ceo, finance-manager                     |
| DB-02 | Revenue/expenses split by Real Estate, Events, E-commerce                       | ceo, finance-manager                     |
| DB-03 | Requisition counts by status (pending/approved/rejected/paid/completed)         | ceo, finance-manager, department-manager |
| DB-04 | Outstanding customer, tenant, supplier, landlord payments                       | finance-manager, accountant              |
| DB-05 | Taxes due, paid, upcoming deadlines                                             | finance-manager, accountant              |
| DB-06 | Monthly/quarterly/annual performance                                            | ceo, finance-manager                     |
| DB-07 | Trend + department-comparison charts                                            | ceo                                      |
| DB-08 | Quick links: pending approvals, recent transactions, expiring contracts, alerts | all                                      |

### Real Estate (RE) — doc §3

| ID    | Requirement                                                       | Role                                |
| ----- | ----------------------------------------------------------------- | ----------------------------------- |
| RE-01 | Property record: name, location, type, photos, description        | re-staff                            |
| RE-02 | Owner/landlord + number of units/rooms/spaces                     | re-staff                            |
| RE-03 | Availability, occupancy, vacant units                             | re-staff, department-manager        |
| RE-04 | Rental/sale prices and property expenses                          | re-staff                            |
| RE-05 | Property documents, images, inspections, ownership                | re-staff                            |
| RE-06 | Landlord profiles + contacts                                      | re-staff                            |
| RE-07 | Link landlord ↔ properties                                        | re-staff                            |
| RE-08 | Landlord commission rate, payment terms, conditions               | department-manager                  |
| RE-09 | Landlord payments, amounts due, history                           | accountant                          |
| RE-10 | Landlord statements + commission summaries                        | accountant                          |
| RE-11 | Tenant profiles + contacts                                        | re-staff                            |
| RE-12 | Link tenant → property + unit                                     | re-staff                            |
| RE-13 | Rent amount, frequency, deposit, due dates                        | re-staff                            |
| RE-14 | Rent received, overdue, balances, history                         | re-staff, accountant                |
| RE-15 | Lease start/end, renewals, tenancy status                         | re-staff                            |
| RE-16 | Commission rate or fixed amount per landlord/property/transaction | department-manager                  |
| RE-17 | Auto-calculate commission on qualifying transactions              | system                              |
| RE-18 | Commission earned / paid / outstanding                            | accountant                          |
| RE-19 | Commission payment dates, refs, documents                         | accountant                          |
| RE-20 | Monthly/annual commission reports by landlord & property          | finance-manager                     |
| RE-21 | Rental, sale, commission income shown separately                  | department-manager                  |
| RE-22 | Property expenses: maintenance, utilities, marketing, management  | re-staff, accountant                |
| RE-23 | Landlord payments + outstanding tenant balances overview          | department-manager                  |
| RE-24 | Net result per property and for the department                    | department-manager, finance-manager |

### Events & Ticketing (EV) — doc §4

| ID    | Requirement                                                                          | Role                                |
| ----- | ------------------------------------------------------------------------------------ | ----------------------------------- |
| EV-01 | Event: name, description, date, time, venue, organizer, status                       | events-staff                        |
| EV-02 | Budget, expected attendance, responsible team                                        | events-staff, department-manager    |
| EV-03 | Posters, venue agreements, quotations, permits                                       | events-staff                        |
| EV-04 | Statuses: planning/active/completed/postponed/cancelled                              | events-staff                        |
| EV-05 | Ticket categories (VIP, Regular, Early Bird)                                         | events-staff                        |
| EV-06 | Prices, quantities, sales periods                                                    | events-staff                        |
| EV-07 | Sold / available / cancelled / refunded                                              | events-staff                        |
| EV-08 | Ticket refs/QR + validation at entry                                                 | events-staff (gate)                 |
| EV-09 | Sales by event, category, date, payment method                                       | events-staff, accountant            |
| EV-10 | Ticket + other event income                                                          | accountant                          |
| EV-11 | Event costs (venue, production, marketing, staffing, transport, catering, logistics) | events-staff, accountant            |
| EV-12 | Revenue, expenses, net P/L per event                                                 | department-manager                  |
| EV-13 | Budget vs actual per event                                                           | department-manager, finance-manager |
| EV-14 | Best/worst performing events                                                         | ceo, department-manager             |

### E-commerce (EC) — doc §5

| ID    | Requirement                                                                         | Role                                |
| ----- | ----------------------------------------------------------------------------------- | ----------------------------------- |
| EC-01 | Products: description, images, category, cost, price                                | shop-staff                          |
| EC-02 | Stock quantities + movements                                                        | shop-staff                          |
| EC-03 | Low-stock alerts + stock adjustments                                                | shop-staff                          |
| EC-04 | Suppliers + procurement info                                                        | shop-staff, accountant              |
| EC-05 | Customer records + delivery info                                                    | shop-staff                          |
| EC-06 | Order statuses pending→confirmed→processing→dispatched→delivered/cancelled/returned | shop-staff                          |
| EC-07 | Order lines, qty, discounts, delivery, totals                                       | shop-staff                          |
| EC-08 | Payment status, refunds, customer balances                                          | shop-staff, accountant              |
| EC-09 | Sales by product, category, date, order                                             | department-manager                  |
| EC-10 | COGS, delivery, marketing, refunds, opex                                            | accountant                          |
| EC-11 | Gross + net profit                                                                  | department-manager, finance-manager |
| EC-12 | Sales trends + best sellers                                                         | department-manager                  |

### Requisitions (RQ) — doc §6

| ID    | Requirement                                                    | Role                  |
| ----- | -------------------------------------------------------------- | --------------------- |
| RQ-01 | Unique reference                                               | system                |
| RQ-02 | Department + employee, submit date, needed-by date             | all staff             |
| RQ-03 | Amount + currency                                              | all staff             |
| RQ-04 | Purpose, description, expense category                         | all staff             |
| RQ-05 | Payee/supplier, budget/project ref                             | all staff             |
| RQ-06 | Attachments (quotes, invoices)                                 | all staff             |
| RQ-07 | Save draft / submit                                            | all staff             |
| RQ-08 | Route through configured chain; show current approver + status | system                |
| RQ-09 | Record decisions, comments, timestamps                         | approvers             |
| RQ-10 | Amount approved, paid, payment date, ref                       | accountant            |
| RQ-11 | Record actual spend + receipts (reconciliation)                | requester, accountant |
| RQ-12 | Totals requested/approved/rejected/paid/outstanding            | finance-manager       |
| RQ-13 | 10 statuses Draft…Completed                                    | system                |

### Approvals (AP) — doc §7

| ID    | Requirement                                                    | Role                         |
| ----- | -------------------------------------------------------------- | ---------------------------- |
| AP-01 | Multi-level chain for requisitions, contracts, payments, other | super-admin                  |
| AP-02 | Rules by amount, department, expense type, transaction type    | super-admin, finance-manager |
| AP-03 | Block self-approval unless policy allows                       | system                       |
| AP-04 | Comment required on reject/return                              | approvers                    |
| AP-05 | Approve / reject / request info                                | approvers                    |
| AP-06 | Notify when waiting                                            | system                       |
| AP-07 | Time-stamped approval history                                  | auditor, all                 |
| AP-08 | Delegated approvers (§7 stage 4, §16)                          | ceo, super-admin             |

### Taxes (TX) — doc §8

| ID    | Requirement                                                | Role                         |
| ----- | ---------------------------------------------------------- | ---------------------------- |
| TX-01 | Register of obligations + periods                          | accountant                   |
| TX-02 | Type, basis, rate, due, due date, status                   | accountant                   |
| TX-03 | Calculated / filed / paid / overdue / outstanding          | accountant, finance-manager  |
| TX-04 | Upload declarations, notices, receipts                     | accountant                   |
| TX-05 | Summaries + history by period                              | finance-manager              |
| TX-06 | RRA: VAT, PAYE, WHT, CIT                                   | accountant                   |
| TX-07 | Configurable rates/rules; not every tax applies everywhere | super-admin, finance-manager |

### Finance (FN) — doc §9, §14, §15

| ID    | Requirement                                                                   | Role                     |
| ----- | ----------------------------------------------------------------------------- | ------------------------ |
| FN-01 | Income by department, type, counterparty, date                                | accountant               |
| FN-02 | Invoices issued, received, outstanding, payment methods                       | accountant               |
| FN-03 | Daily/monthly/quarterly/annual revenue summaries                              | finance-manager          |
| FN-04 | Expenses by department, category, supplier, date, method                      | accountant               |
| FN-05 | Expense categories (salaries, transport, …)                                   | super-admin              |
| FN-06 | Link expenses → requisitions, invoices, receipts, contracts                   | accountant               |
| FN-07 | Budgets by department/project/period; budget vs actual                        | finance-manager          |
| FN-08 | Monthly income statement / P&L                                                | finance-manager          |
| FN-09 | Gross profit, opex, net, cash flow                                            | finance-manager          |
| FN-10 | Compare vs previous periods + budget                                          | finance-manager, ceo     |
| FN-11 | Departmental + consolidated reports, drill-down                               | ceo, finance-manager     |
| FN-12 | Export Excel/PDF (authorized)                                                 | finance-manager, auditor |
| FN-13 | Distinguish revenue, receipts, approved reqs, expenses, liabilities, payments | system                   |
| FN-14 | Payment tracking in/out with refs, status                                     | accountant               |
| FN-15 | Bank reconciliation                                                           | accountant               |
| FN-16 | Multi-currency RWF/USD + recorded FX rates                                    | accountant, super-admin  |
| FN-17 | Reporting periods incl. custom                                                | all report users         |
| FN-18 | All module transactions post to central finance                               | system                   |
| FN-19 | Every income/expense has department + account/category                        | system                   |
| FN-20 | Unique refs; duplicate prevention; correction/reversal                        | system                   |
| FN-21 | Bills / supplier payables (implied by §2 "supplier payments")                 | accountant               |

### Contracts (CT) — doc §11

| ID    | Requirement                                                                                         | Role                                |
| ----- | --------------------------------------------------------------------------------------------------- | ----------------------------------- |
| CT-01 | Central register; types: landlord, lease, event/venue/performer, supplier/partner, employee/service | department-manager, accountant      |
| CT-02 | Ref, category, parties + contacts                                                                   | department-manager                  |
| CT-03 | Start, end, renewal date, status                                                                    | department-manager                  |
| CT-04 | Value, payment terms, commission terms, obligations                                                 | department-manager, finance-manager |
| CT-05 | Upload signed contract + docs                                                                       | department-manager                  |
| CT-06 | Review/approval history                                                                             | approvers                           |
| CT-07 | Amendments, renewals, termination, expiry alerts                                                    | department-manager                  |
| CT-08 | Confidential access restriction                                                                     | super-admin                         |

### Documents (DC) — doc §10

| ID    | Requirement                                                | Role        |
| ----- | ---------------------------------------------------------- | ----------- |
| DC-01 | Attach docs to any record (properties…contracts)           | all         |
| DC-02 | PDF, Word, Excel, images                                   | all         |
| DC-03 | Preview + download                                         | all         |
| DC-04 | Search/filter by name, category, date, dept, linked record | all         |
| DC-05 | Uploader, date, version, record ref                        | system      |
| DC-06 | Role-based view/upload/edit/delete                         | super-admin |
| DC-07 | History + delete protection                                | system      |

### Users & security (US) — doc §12

| ID    | Requirement                                             | Role                 |
| ----- | ------------------------------------------------------- | -------------------- |
| US-01 | Individual accounts + secure auth (sign-in, 2FA, reset) | all                  |
| US-02 | RBAC: view/create/edit/approve/export/delete            | super-admin          |
| US-03 | Activate/suspend/update users                           | super-admin          |
| US-04 | Login history + activity log                            | super-admin, auditor |
| US-05 | Restrict sensitive finance/contract data                | system               |
| US-06 | Seven default roles (§12 table)                         | super-admin          |

### Notifications (NT) — doc §13

| ID    | Requirement                                                              | Role                 |
| ----- | ------------------------------------------------------------------------ | -------------------- |
| NT-01 | Requisition submitted / awaiting / approved / rejected / returned / paid | requester, approvers |
| NT-02 | Payment due / overdue / completed                                        | accountant           |
| NT-03 | Contract renewal / expiry                                                | department-manager   |
| NT-04 | Rent overdue / lease expiry                                              | re-staff             |
| NT-05 | Tax deadline                                                             | accountant           |
| NT-06 | Event date near / status change                                          | events-staff         |
| NT-07 | New order / delayed / low stock                                          | shop-staff           |
| NT-08 | Monthly reports ready                                                    | finance-manager, ceo |
| NT-09 | In-dashboard; email/SMS via integrations                                 | all                  |

### Reporting (RP) — doc §9.3, §14

| ID    | Requirement                                                                 | Role             |
| ----- | --------------------------------------------------------------------------- | ---------------- |
| RP-01 | Report catalogue (P&L, cash flow, commission, tax, event, sales)            | finance-manager  |
| RP-02 | Period selector incl. custom                                                | all report users |
| RP-03 | Excel/PDF export                                                            | authorized       |
| RP-04 | Global search (transactions, properties, people, products, docs, contracts) | all              |

### Audit (AU) — doc §14, §15

| ID    | Requirement                                                   | Role                 |
| ----- | ------------------------------------------------------------- | -------------------- |
| AU-01 | Who created/viewed/changed/approved/deleted what, when        | auditor, super-admin |
| AU-02 | Financial records + decisions immutable to unauthorized users | system               |

### Settings & integrations (ST / IN) — doc §16, §19

| ID    | Requirement                                                       | Role                         |
| ----- | ----------------------------------------------------------------- | ---------------------------- |
| ST-01 | Company setup, departments, reporting currency                    | super-admin                  |
| ST-02 | Currencies + FX policy                                            | super-admin, finance-manager |
| ST-03 | Categories / chart of accounts                                    | finance-manager              |
| ST-04 | Approval limits (see AP-02)                                       | super-admin                  |
| ST-05 | Integrations config                                               | super-admin                  |
| IN-01 | Payment methods: MTN MoMo, Airtel Money, banks (§19 "to confirm") | system                       |
| IN-02 | Bank statement import for reconciliation                          | accountant                   |
| IN-03 | Email/SMS gateway                                                 | system                       |
| IN-04 | RRA EBM / e-tax (implied by TX-06)                                | system                       |
| IN-05 | Ticketing/e-commerce provider integration (§19)                   | system                       |
| IN-06 | Data import (initial migration)                                   | super-admin                  |

### Non-functional (NF) — doc §14, §18

| ID    | Requirement                                                             |
| ----- | ----------------------------------------------------------------------- |
| NF-01 | Backup + tested recovery                                                |
| NF-02 | Secure auth, session handling, 2FA                                      |
| NF-03 | Responsive; mobile for gate check-in and approvals on the go            |
| NF-04 | Offline tolerance for check-in (gate connectivity) — inferred           |
| NF-05 | Performance: lists paginate/virtualize; dashboards load fast — inferred |
| NF-06 | Data retention + privacy policy (§19)                                   |
| NF-07 | Accessibility (WCAG AA) — house standard, not in doc                    |

## 2. Roles → slugs and data scope

| Doc role                 | Slug                                                                            | Scope                                                                                  |
| ------------------------ | ------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| Super Admin              | `super-admin`                                                                   | company-wide, all actions incl. config                                                 |
| CEO / Managing Director  | `ceo`                                                                           | company-wide read; final approvals; delegate                                           |
| Finance Manager          | `finance-manager`                                                               | company-wide finance; finance approvals; budgets, reports, export                      |
| Department Manager       | `department-manager`                                                            | own department (RE / EV / EC) records + approvals for that dept                        |
| Accountant               | `accountant`                                                                    | company-wide transactions, payments, tax, reconciliation; no approvals above own limit |
| Operations / Sales Staff | `staff` (department-bound: `re-staff`, `events-staff`, `shop-staff` as presets) | own department operations; own requisitions only                                       |
| Auditor                  | `auditor`                                                                       | company-wide read-only + audit log + export                                            |

Department is an attribute on the user (`departmentId`), so `department-manager` and `staff` are single roles scoped by department rather than 3 roles each. The `*-staff` names in §1 mean `staff` with that department. Gate check-in can be `staff` + the `ticket.check-in` permission. There's no separate role for it.

## 3. Coverage matrix

| Req                        | Screens                                                         |
| -------------------------- | --------------------------------------------------------------- |
| DB-01..08                  | S07 (company), S06 (my work: quick links/approvals)             |
| RE-01, RE-02, RE-04, RE-05 | S10, S11                                                        |
| RE-03                      | S08, S09/S09-alt, S11                                           |
| RE-06, RE-07               | S15 (statement), S11 owner block — **no landlord list/profile** |
| RE-08, RE-16               | S16 (rates), S50/S51 (agreements)                               |
| RE-09, RE-10               | S15                                                             |
| RE-11, RE-12, RE-13, RE-15 | S12, S14                                                        |
| RE-14                      | S13, S14                                                        |
| RE-17..20                  | S16 (S45 for reports)                                           |
| RE-21, RE-23, RE-24        | S08, S11                                                        |
| RE-22                      | S17 (maintenance), S39                                          |
| — (sales)                  | S18 sales pipeline (beyond doc: RE sale deals)                  |
| EV-01..04                  | S21, S22, S20                                                   |
| EV-05, EV-06               | S21                                                             |
| EV-07, EV-09               | S22, S19                                                        |
| EV-08                      | S23 (QR on sale), S24 (mobile check-in)                         |
| EV-10..13                  | S25 close report, S22                                           |
| EV-14                      | S19                                                             |
| EC-01                      | S29                                                             |
| EC-02, EC-03               | S30, S29, S26                                                   |
| EC-04                      | S31 (PO/receive) — **no supplier directory**                    |
| EC-05                      | S28 (inline) — **no customer list/profile**                     |
| EC-06, EC-07, EC-08        | S27, S28, S32                                                   |
| EC-09..12                  | S26                                                             |
| RQ-01..07                  | S34                                                             |
| RQ-08, RQ-09, RQ-12, RQ-13 | S33, S36 — **no requisition detail page** (side panel only)     |
| RQ-10                      | S41/S42 payment, S33                                            |
| RQ-11                      | S35                                                             |
| AP-01..05                  | S36, S37                                                        |
| AP-06                      | S53                                                             |
| AP-07                      | S36, S33 panel; full history S56 (not designed)                 |
| AP-08                      | S37? (delegation not visible) — **gap**                         |
| TX-01..05                  | S48                                                             |
| TX-06                      | S49 (VAT only) — PAYE/WHT/CIT worksheets: **NO SCREEN**         |
| TX-07                      | **NO SCREEN** (settings/tax, S57+)                              |
| FN-01, FN-04, FN-06        | S39                                                             |
| FN-02                      | S40 (+ list via S39) — **no invoice list/detail**               |
| FN-03, FN-09, FN-10        | S38, S46                                                        |
| FN-05, FN-19               | S39 (categorise); config **NO SCREEN**                          |
| FN-07                      | S44                                                             |
| FN-08                      | S46                                                             |
| FN-11                      | S07, S38, S46                                                   |
| FN-12, RP-03               | S45, S46                                                        |
| FN-13, FN-18               | backend                                                         |
| FN-14                      | S41, S42, S39                                                   |
| FN-15                      | S43                                                             |
| FN-16                      | S42 (accounts, currency) — FX rates config **NO SCREEN**        |
| FN-17, RP-02               | S38/S45/S46 period control                                      |
| FN-20                      | backend + reversal action (no screen)                           |
| FN-21                      | S41                                                             |
| — (close)                  | S47 month-end close                                             |
| CT-01..07                  | S50, S51                                                        |
| CT-08                      | S55 (permissions)                                               |
| DC-01..07                  | S52, attachment sections in S11/S22/S34/S51                     |
| US-01                      | S01, S02, S03; S04 reset **not designed**                       |
| US-02, US-06               | S55                                                             |
| US-03                      | S54                                                             |
| US-04                      | S54 (last active) — login history **S56 not designed**          |
| US-05                      | S55                                                             |
| NT-01..09                  | S53 (+ bell in shell)                                           |
| RP-01                      | S45                                                             |
| RP-04                      | **NO SCREEN** (Ctrl K, S65 not designed)                        |
| AU-01, AU-02               | **NO SCREEN** (S56)                                             |
| ST-01..05                  | **NO SCREEN** except approval rules S37                         |
| IN-01                      | S13, S23, S28, S42 (method chips)                               |
| IN-02                      | S43 (import)                                                    |
| IN-03..06                  | backend; import UI S60 not designed                             |
| NF-03                      | S24 mobile; others responsive by layout rules                   |
| NF-04                      | S24 offline banner? — states board S62 not designed             |

## 4. Gap list

### Build later (needs design)

1. AU-01/US-04 audit log + login history (S56)
2. ST-01..05 settings home: company, departments, currencies/FX, categories/chart of accounts, numbering, integrations (S57)
3. TX-07 tax configuration (rates, which taxes apply)
4. TX-06 PAYE / WHT / CIT return worksheets (only VAT S49 exists)
5. RP-04 global search / Ctrl K (S65)
6. IN-06 data import wizard (S60), setup wizard (S59)
7. US-01 reset-password page (S04)
8. AP-08 approval delegation (out-of-office delegate)
9. NF-04 error/offline/403/404 states board (S62)
10. Mobile approvals + receipt capture (S63/S64)
11. Profile & personal notification prefs (S58)

### Can be built with existing screens/sections

1. Landlord list + profile (RE-06/07) — `ListWithSidePanel` (S14) + `DetailPage` (S11) + statement tab from S15
2. Customer list/profile (EC-05) — S14 pattern + order history table from S27
3. Supplier directory (EC-04, FN-04) — same pattern; PO tab from S31
4. Requisition detail page (RQ-08/09) — `DetailPage` + approval timeline from S36 + receipts from S35
5. Invoice list/detail (FN-02) — S41 bills list mirrored; detail = S40 preview read-only
6. Event list of costs / budget vs actual (EV-11/13) — S25 tables reused in S22 tab
7. Commission report per landlord (RE-20) — S45 report page shell + S16 table
8. Tax register detail per obligation (TX-02/04) — S48 row → S49 worksheet shell
9. Cash-flow statement (FN-09) — S46 worksheet layout
10. Tenant profile (RE-11) — S11 DetailPage pattern
11. Accounts list/detail (S42 + ledger S39)

### Backend / integration only

FN-13, FN-18, FN-19, FN-20 (posting rules, unique refs, dedupe, reversals), RE-17 commission engine, AP-03 self-approval guard, AP-06/NT-* event triggers, IN-01 MoMo/Airtel/bank APIs, IN-03 email/SMS, IN-04 RRA EBM, IN-05 provider sync, NF-01 backups, NF-05 performance, AU-02 immutability, US-01 auth/2FA backend. Front end uses dummy data + `lib/permissions` mirroring S55 for all of these.

## 5. Data model sketch

Common fields on every entity: `id`, `ref` (unique, human, e.g. `REQ-2026-0042`), `departmentId?`, `createdBy`, `createdAt`, `updatedAt`. Money = `{ amount: integer minor units, currency }`.

| Entity                   | Key fields                                                                                                            | Relations                                                             |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| Company                  | name, tin, reportingCurrency, fiscalYearStart                                                                         | has Departments, Users                                                |
| Department               | name, slug (`real-estate`, `events`, `shop`, `finance`, `admin`)                                                      | Users, Budgets                                                        |
| User                     | name, email, phone, status (active/suspended/invited), mfa, lastLoginAt                                               | Role, Department                                                      |
| Role                     | slug, name, permissions[] (`resource.action`), scope (company/department/own)                                         | Users                                                                 |
| Session/LoginEvent       | ip, device, at, success                                                                                               | User                                                                  |
| Landlord                 | name, contacts, commissionRate/fixed, paymentTerms, bankDetails                                                       | Properties, Payouts, Contracts                                        |
| Property                 | name, location, type, photos[], description, salePrice?, status                                                       | Landlord, Units, Documents                                            |
| Unit                     | label, type, rent, status (vacant/occupied/maintenance)                                                               | Property, Lease                                                       |
| Tenant                   | name, contacts, idNumber                                                                                              | Leases                                                                |
| Lease                    | start, end, rent, frequency, deposit, dueDay, status, renewalOf?                                                      | Unit, Tenant, Contract                                                |
| RentInvoice              | period, amount, dueDate, status                                                                                       | Lease, RentPayments                                                   |
| RentPayment              | amount, method, paidAt, reference                                                                                     | Lease, RentInvoice, Transaction                                       |
| Commission               | basis, rate, amount, status (earned/paid)                                                                             | Landlord, Property, source Payment/Deal                               |
| Payout                   | gross, commission, deductions, net, paidAt, ref                                                                       | Landlord, Transaction                                                 |
| MaintenanceTicket        | title, priority, status, cost, vendor                                                                                 | Property, Unit, Bill?                                                 |
| Deal (property sale)     | stage, price, buyer, closeDate                                                                                        | Property, Commission                                                  |
| Event                    | name, description, start, end, venue, organizer, status, budget, expectedAttendance, team                             | TicketTypes, Contracts, Budget                                        |
| TicketType               | name, price, quantity, salesStart/End                                                                                 | Event                                                                 |
| Ticket                   | code/QR, status (valid/used/cancelled/refunded), holder                                                               | TicketType, Sale                                                      |
| TicketSale               | qty, total, method, soldAt, channel                                                                                   | Event, Tickets, Transaction                                           |
| CheckIn                  | ticketId, at, gate, deviceId, offlineSynced                                                                           | Ticket                                                                |
| EventCost                | category, amount                                                                                                      | Event, Bill/Expense                                                   |
| Product                  | name, sku, category, cost, price, images[], lowStockAt                                                                | Variants, Supplier                                                    |
| Variant                  | options, sku, stock                                                                                                   | Product                                                               |
| StockMovement            | qty (+/−), reason (sale/receive/adjust/return), at                                                                    | Variant, Order/PO                                                     |
| Customer                 | name, contacts, addresses, balance                                                                                    | Orders                                                                |
| Order                    | status, discount, delivery, total, paymentStatus                                                                      | Customer, OrderLines, Transaction                                     |
| OrderLine                | qty, price, discount                                                                                                  | Order, Variant                                                        |
| Return                   | reason, status, refundAmount                                                                                          | Order, OrderLines, StockMovement                                      |
| Supplier                 | name, contacts, tin, terms                                                                                            | Products, POs, Bills                                                  |
| PurchaseOrder            | status, lines, expectedAt, receivedAt                                                                                 | Supplier, StockMovements, Bill                                        |
| Account                  | name, type (bank/momo/cash), currency, balance                                                                        | Transactions                                                          |
| LedgerAccount (category) | code, name, type (income/expense/asset/liability)                                                                     | Transactions                                                          |
| Transaction              | date, amount, direction, method, reference, status, fxRate                                                            | Account, LedgerAccount, Department, source (polymorphic)              |
| Invoice                  | customer, lines, tax, total, dueDate, status                                                                          | Customer/Tenant, Transactions                                         |
| Bill                     | supplier, total, dueDate, status                                                                                      | Supplier, Requisition?, Transactions                                  |
| Budget                   | period, department/project, lines(category, amount)                                                                   | Department, Transactions                                              |
| Requisition              | amount, currency, purpose, category, payee, neededBy, status (10), approvedAmount, paidAmount                         | Department, User, Budget, Approvals, Receipts, Documents              |
| Receipt                  | amount, date, vendor, file                                                                                            | Requisition, Transaction                                              |
| ApprovalRule             | subject (requisition/contract/payment), conditions[], steps[] (role/user), allowSelfApprove                           | Department                                                            |
| Approval                 | step, approver, decision, comment, decidedAt, delegateOf?                                                             | subject (polymorphic), ApprovalRule                                   |
| Delegation               | from, to, start, end                                                                                                  | Users                                                                 |
| TaxObligation            | type (VAT/PAYE/WHT/CIT), rate, frequency, appliesTo                                                                   | Company                                                               |
| TaxReturn                | period, basis, due, dueDate, status (calculated/filed/paid/overdue), receipt                                          | TaxObligation, Documents, Transaction                                 |
| BankStatementLine        | date, amount, description, matchedTransactionId                                                                       | Account                                                               |
| Reconciliation           | period, opening, closing, difference, status                                                                          | Account                                                               |
| MonthClose               | month, checklist[], status                                                                                            | Company                                                               |
| Contract                 | category, parties[], start, end, renewalDate, value, paymentTerms, commissionTerms, obligations, status, confidential | Landlord/Tenant/Supplier/Event/User, Documents, Approvals, Amendments |
| Document                 | name, category, mime, size, version, uploader, linkedRecord (polymorphic), locked                                     | Versions                                                              |
| Notification             | type, title, body, link, module, readAt                                                                               | User                                                                  |
| AuditEvent               | actor, action (create/view/update/approve/delete), entity, entityId, diff, at, ip                                     | User                                                                  |
| CurrencyRate             | currency, rate, date                                                                                                  | Company                                                               |
