# R2 web: following the Round 2 server changes

Checked with `tsc --noEmit` only. Nothing was run, linted, built or tested.

## Changed
- Lists: column sort reaches `/transactions` (`sort` was dropped; non-sortable columns disabled; demo sorts date/amount). Suppliers table is server paged (`pageSuppliers`, sort name/terms/leadTime, `q`). Other paged tables already used `useCursorList` with matching sort ids.
- Caps: `remote/pages.ts` follows cursors to the end (no 1,000-row cap); document folder lists no longer stop at 100; supplier pickers no longer get only the first page of the now-paged `/suppliers`.
- If-Match: month-close tasks, reconcile actuals, contract owner, setup accounts/company/taxes, role grants `versions`, maintenance status, deal stage, lease end, commission rules, ticket-type pause/quantity, event tasks, order status/rider/delay/note. 409 shows the server's conflict message in the existing error toast.
- Payments: `AccountPicker` ("Auto (default for method)", filtered by method) on rent, landlord payout, commission received, buyer payment. Api mode only; hidden without account access.
- Events: `buyerEmail` sent; email updates enabled; resend SMS (attendees menu, receipt page); budget tab links/unlinks bills (api mode only).
- Reports: exports POSTed to history with `sizeBytes: 0` (browser print has no size; size and download hidden).
- Settings: nav sub-lines from the server org slice; "Last changed by" from the audit log (roles that can read it).

## Already in place
- Inbox `detail` lines and pay-now come from `/approvals/context`; `/approvals/mine` has no web caller; `finalStep`/`canPayNow` are not read (web derives pay-now itself).
- `docVersion` is shown; api mode already accepts any invite domain (demo keeps @pec.rw).
- Home, requisition forms, global search and documents read the server context or are gated; notifications quick approve and rent reminder already call the server.
- Supervisor phone on check-in.

## Server paged since (demo pages the same way through `data/demo/paging.ts`)
- Properties (`/properties/cards`: tab, search, location, landlord, units filters; computed sorts; tab counts, header figures, totals). Table headers no longer sort; the sort menu does.
- Landlords (`/landlords/summaries`: search, name sort). Other headers sort in demo only.
- Arrears, Rent screen tab (`/real-estate/arrears`: bucket, property, counts, total). Overview and property tabs keep their bounded lists.
- Inventory (`/inventory`: tab, search, category, supplier, tab counts).
- Event sales (`/events/:slug/sales`: channel, status, search incl. phone, paid total) and attendees (`/events/:slug/attendees`: screen status, checked-in count).
- CSV export on these fetches every matching page on click.

## Still load every page
- Maintenance and deals: the board needs every open record, and the list view and KPIs share that set.
- Users: the admin guards (last admin) need the whole roster; a company's staff list is small.
- Contracts register header, tax returns, requisition scope lists: client aggregates over short lists.
- Platform lists: no web screens.
- Ledger-account rename, budget PUT, role approval limit, document link: the web never calls these routes.
