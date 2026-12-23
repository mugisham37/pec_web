# V2 web foundation

## Hosts (`src/proxy.ts`, logic in `src/lib/hosts.ts`)

| Env (web)                  | Default                | Behaviour                                                                         |
| -------------------------- | ---------------------- | --------------------------------------------------------------------------------- |
| `SITE_HOST`                | `site.localhost:3000`  | Public URLs are rewritten to `app/(site)/site/*`; `/account/*` is `app/(account)` |
| `ADMIN_HOST`               | `admin.localhost:3000` | Rewritten to `app/(admin)/admin/*`                                                |
| (any other)                | `localhost:3000`       | Console. `/site`, `/admin` give 404; `/account/*` redirects to the site host      |
| `NEXT_PUBLIC_COMPANY_SLUG` | unset                  | Sent as `x-company` and in sign-in/contact bodies (contact falls back to `pec`)   |

There is no `CONSOLE_HOST` check: the console is the default host.
Rewrites to `API_ORIGIN`: `/api/{v1,public/v1,account/v1,platform/v1,hooks}`, `/api/health`, `/api/ready`.

**Server env needed:** `CORS_ORIGINS` must include the site origin (account sign-in refuses unknown `Origin`).
`APP_ORIGIN/account/activate?invite=` works (console host redirects to the site).

## Design system

Tokens: `src/styles/tokens/{colors,public}.css`. Primitives: `src/components/site/{primitives,chrome}.tsx`.
Forms and query states: `src/components/blocks/{auto-form,loadable}.tsx`. Showcase: console `/design` (S66, not in the nav).

## API status

`ok` = the server route exists in `pec_server` source (nothing was run against it). `missing` = the screen calls it and shows an error/not-found state until it is built.

### Public (`/api/public/v1`)

| Screens       | Page                                                                              | Endpoint                                                               |                                   |
| ------------- | --------------------------------------------------------------------------------- | ---------------------------------------------------------------------- | --------------------------------- |
| S67 home      | `/`                                                                               | listings, `events`, `catalog/products`                                 | partly ok                         |
| S68, S71      | `/about`, 404                                                                     | none                                                                   |                                   |
| S69           | `/contact`                                                                        | `POST contact`                                                         | ok                                |
| S70           | `/legal/[doc]`                                                                    | `GET legal/:doc`                                                       | missing                           |
| S72, S73, S79 | `/rentals`, `/rentals/search`, `/rentals/sale`                                    | `GET listings`                                                         | missing                           |
| S74, S75      | `/rentals/property/[id]`, `/rentals/unit/[id]`                                    | `GET properties/:id`, `units/:id`                                      | missing                           |
| S76           | `.../viewing`                                                                     | `GET units/:id/viewing-slots`, `POST units/:id/viewings`               | missing                           |
| S77, S78      | `.../apply`, `/rentals/applications/[ref]`                                        | `POST units/:id/applications`, `GET applications/:ref`                 | missing                           |
| S80           | `/rentals/list-property`                                                          | `POST leads/landlord`                                                  | missing                           |
| S81-S83       | `/tickets`, `/tickets/events[/slug]`                                              | `GET events`, `events/:slug` (filtered in the browser)                 | ok; `events/:slug/notify` missing |
| S84           | `.../select`                                                                      | `GET events/:slug/seats`, `POST checkout/hold`                         | ok                                |
| S85           | `.../queue`                                                                       | `POST/GET queue/:slug`                                                 | ok                                |
| S86, S87      | `/tickets/checkout/[token]`, `/tickets/order/[token]`                             | `POST checkout/price`, `checkout/orders`, `GET checkout/orders/:token` | ok                                |
| S88           | `/tickets/t/[code]`                                              | `GET tickets/:code`                                                    | missing                           |
| S89-S93       | `/shop`, `/shop/products`, `/shop/product/[slug]`, `/shop/cart`, `/shop/checkout` | `catalog/*`, `checkout/price                                           | hold                              | release | orders` | ok  |
| S94           | `/shop/order/[token]`                                                             | `GET checkout/orders/:token`                                           | ok                                |
| S95           | `/shop/track/[code]`                                                              | `GET track/:code`                                                      | missing                           |
| S96           | `/sign-in`, `/account/activate`                                                   | account `auth/request-code`, `verify-code`                             | ok                                |
| S97           | `/pay/[token]`                                                                    | `GET checkout/orders/:token` (no public retry)                         | ok                                |

### Account (`/api/account/v1`)

ok: `auth/me`, `auth/sign-out`, `GET payments[/:id]`, `POST payments/:id/pay`, `GET/POST support-tickets[/:id]`, `GET signatures`, `POST signatures/:id/sign`.

Missing: `POST profile` (S99), `GET messages` (S100), `auth/me.urgent` (S98), and every role section. Contract the screens assume
(`src/components/account/sections.ts` lists columns, forms and actions):
`GET /{area}/{section}` -> `{items,nextCursor}`, `GET /{area}/{section}/:id` (+ optional `actions: string[]`),
`POST /{area}/{section}` (create), `POST /{area}/{section}/:id/{verb}` (-> optional `{paymentId}` or `{redirectUrl}`).

| Area (role)                       | Sections                                                                                                                          |
| --------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| tenant                            | rent (pay, payment-plan), receipts, lease (sign, renew), maintenance (create, sign-off), move-out (create, inspection), utilities |
| landlord                          | portfolio, statements (approve, query), approvals (approve, reject), documents, tax                                               |
| buyer                             | tickets (transfer, refund), transfers, waitlist (cancel)                                                                          |
| customer, business-customer       | orders (return), returns, loyalty, addresses (create, remove), business (accept)                                                  |
| supplier, contractor              | purchase-orders (confirm), deliveries (create), quotes (submit)                                                                   |
| artist, promoter, sponsor, vendor | contracts (sign), settlements (approve, query), deliverables (complete)                                                           |

Pages: `/account`, `/account/profile`, `/account/{messages,support,payments,documents}[/id]`, `/account/{area}[/section[/id]]`.

### Platform console (admin host, S150-S157)

| Page                                 | Endpoint                                               |                            |
| ------------------------------------ | ------------------------------------------------------ | -------------------------- |
| `/sign-in`                           | staff `/api/v1/auth/*` with a platform user and 2-step | ok                         |
| `/`, `/companies`, `/companies/[id]` | `/api/v1/platform/companies[/:id[/admins               | status]]`, `impersonation` | ok; `PUT companies/:id/modules` missing, company has no `modules` field |
| `/providers`                         | `/api/platform/v1/providers[/test                      | /calls]`                   | ok                                                                      |
| `/users`                             | `/api/v1/platform/users[/:id/status]`                  | ok                         |
| `/audit`, `/announcements`           | `/api/v1/platform/audit`, `announcements[/:id]`        | missing                    |
| `/health`                            | `/health`, `/ready`; `platform/health/queues`          | ok; queues missing         |

`PLATFORM_BASE` in `src/data/platform` moves companies/users when the server moves them. S158 (billing) not built (plan §19 decision).

### Field (console `/field`)

`GET /api/v1/work-items?mine=true` (ok). Manifest `public/field.webmanifest`, worker `public/sw.js`,
outbox `src/lib/outbox.ts` (flushes when online; no screen queues writes yet). Door tile opens `/events/check-in`;
caretaker, till, rider and stock-count screens are not built.

## Limits

- Not run in a browser or `next build`; only `next typegen`, `tsc`, `pnpm lint`, and tests for hosts, outbox, contrast.
- Rentals map is an OpenStreetMap link per property (no map library installed).
- No photo/document upload in maintenance or applications.
- SEO: titles only; no sitemap, structured data or OG images. English only.
- Offline field pages work only after one online visit, and only in production over HTTPS or localhost.
