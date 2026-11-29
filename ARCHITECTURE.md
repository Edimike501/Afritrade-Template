# Architecture

```
apps/web, apps/admin (Next.js) ──► @afritrade/hooks (TanStack Query) ──► @afritrade/ui (API Client)
                                                                               │
                                                                           REST /api/v1
                                                                               ▼
                                                      apps/api (NestJS modular monolith) ──► PostgreSQL
                                                                               │         └──► Cloudflare R2 (KYB + Media)
                                                                               └──► Redis (Token Cache)
```

Shared contracts: `@afritrade/shared` (Zod schemas, domain enums, strict constant maps for `TICKET_REASONS`, `MEASURE_UNIT_CODES`, `VEHICLE_TYPE_CODES`, `PLATFORM_SETTING_SCHEMAS`, error codes, per-actor order/shipment state machine) consumed by all packages and apps.

Full unified target database schema: [AfriTrade-Unified-Schema.md](./AfriTrade-Unified-Schema.md).

## API modules (`apps/api/src/modules`)

| Module              | Responsibility                                                                                                                                                                                                    |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `auth`              | Register (`BUYER` / `SUPPLIER` / `LOGISTICS`; `ADMIN` seeded), login, silent refresh, logout; short-lived access tokens (in-memory) + HttpOnly refresh token rotation & reuse detection via Redis                 |
| `users`             | `GET /users/me`, `PATCH /users/profile`, account trust level (`NEW` / `VERIFIED` / `TRUSTED`) & status, `GET /admin/users` (Admin Users Directory with attached `BusinessProfile`)                                |
| `geo`               | Reference data lookups & admin management: `countries`, `currencies`, `categories` (15–20+ idempotently pre-seeded), `measure-units`, `vehicle-types`                                                             |
| `settings`          | Typed `PlatformSetting` (`key` + `valueJson`) CRUD and read-through Zod validation (`bids.validity_days`, `logistics.assignment_window_hours`, trust thresholds, expiry/warning days, media limits, ticket SLAs)  |
| `business-profiles` | Supplier & Logistics Provider operational details editing (`PATCH /business-profile/me/details`), `BusinessCategory` tags, KYB submission/update (`PUT /business-profile/me/kyb`), private Cloudflare R2 KYB docs & signed URLs, admin review queue |
| `media`             | Unified `MediaAsset` upload/moderation pipeline (Cloudflare R2, max 5 images/post, 5 MB/image) linked via nullable typed FKs (`productId`, `requirementId`, `bidId`) + `sortOrder`                                |
| `catalog`           | Public browse (with `categoryId` filter, `category.name` display, product photos, masked contacts); supplier product CRUD (KYB-gated)                                                                            |
| `requirements`      | Buyer RFQ creation (with photos), trust-based moderation (`PENDING_REVIEW` vs. `OPEN`), expiry countdown warnings (final 4 of 14 days), **Republish / Renew**, public/seller feed                                 |
| `bids`              | Seller bidding on requirements (5-day validity, optional photos); submitting a bid atomically unlocks the buyer's contact (`ContactUnlock`, `sourceType = BID`); buyer one-way acceptance immediately creates `Order` |
| `subscriptions`     | Admin-configurable `SubscriptionPlan` CRUD (Free/Basic/Premium seeded), `Subscription` purchase (snapshots price, quota, 3-stage daily fair-use limits `warn → monitor → block`), append-only `ContactUnlock` ledger |
| `orders`            | Unified `Order` creation (`DIRECT` with `OrderItem[]` or `BID` with 0 `OrderItem` rows + linked `bidId`/`requirementId`), role-scoped reads, seller `PREPARING`/`READY_FOR_PICKUP`, buyer `COMPLETED`            |
| `payments`          | `PaymentProvider` interface, mock + dormant Paystack providers, single provider selector, append-only `PaymentLedgerEntry`; pays either an `Order` OR a `Subscription` (DB `CHECK` constraint)                   |
| `logistics`         | Self-registered `LogisticsProviderProfile` (corridors + `FleetEntry`) & legacy curated partners; platform ranking/suggestions; seller/admin assignment (`48`h window); provider transport status updates + `ShipmentEvent` |
| `tickets`           | `SupportTicket` & `TicketMessage` for reporting any `Order`, `Requirement`, `Bid`, `Product`, `Shipment`, or `User` (explicit nullable FKs, strict `TICKET_REASONS` map, 24h/72h SLAs)                           |
| `notifications`     | In-app `Notification` feed (bid activity, requirement expiry countdown warnings, logistics assignments, ticket updates, admin fair-use monitoring alerts)                                                         |
| `dashboard`         | Role-aware summary endpoint (`GET /dashboard/summary`) supporting all 4 dashboards (`BUYER`, `SUPPLIER`, `LOGISTICS`, `ADMIN`)                                                                                   |
| `health`            | `GET /health` (`VERSION_NEUTRAL`)                                                                                                                                                                                 |

Cross-cutting (`src/common`): global `JwtAuthGuard` (routes are protected by default; `@Public()` opts out),
`RolesGuard` + `@Roles()`, response-envelope interceptor, error filter, deprecation interceptor. Rate limiting via `@nestjs/throttler` (stricter on `/auth`).

HTTP logging is two-tier, built on the NestJS `Logger` (no external log service):

- `HttpLoggerMiddleware` (`common/middleware`, applied to `*` in `AppModule`): runs before guards, so it also logs 404s and 401/403/429 rejections. It resolves or generates `x-request-id` (client IDs must match `[A-Za-z0-9._:-]{1,128}`, otherwise a UUID is generated), echoes it on the response, and writes one access line per request with method, redacted URL, status, `hrtime` latency, size, IP and user agent. Level depends on status: `log` for 2xx/3xx, `warn` for 4xx and client aborts, `error` for 5xx.
- `HttpLoggingInterceptor` (`common/interceptors`, the last `APP_INTERCEPTOR`, so it sits closest to the handler): logs `Controller#handler`, the sanitised query/body and the sanitised raw handler result at `debug`, and handler errors at `warn`. When `debug` is off, it skips sanitising payloads entirely.
- `sanitizePayload` (`common/utils`) redacts credentials, tokens, cookies, card data, KYB identifiers (`taxId`, `registrationNumber`, `nationalId`), signed URLs and `*Base64` blobs (RULES §3). It also truncates long strings, caps depth, handles cycles, and converts `bigint`/`Date`/binary values into forms that are safe to log.

## Rules that keep the "swap later" promises true

1. **Roles & guards at the controller** — never trust the UI. KYB gating lives in `CatalogService.create` and logistics visibility queries; contact visibility is gated strictly behind `ContactUnlock`.
2. **One place picks the payment provider** — `PaymentsService.providerFor()`: `PAYMENTS_MODE=simulated` ⇒ mock; `live` ⇒ `currencies.paymentProvider`.
3. **One per-actor state machine** — `ORDER_STATUS_TRANSITIONS` in `packages/shared` encodes allowed transitions **and allowed actor roles** (`SYSTEM`, `SUPPLIER`, `LOGISTICS`, `BUYER`, plus audited `ADMIN` override); API enforces it and UIs render from it.
4. **Order + Shipment status are written in one transaction** so views never drift. Bid acceptance + order creation + closing competing bids, and bid submission + contact unlock, each run in a single DB transaction.
5. **Money = `BigInt` in DB (integer minor units for all new tables; legacy `Decimal` columns allowlisted until dedicated migration PR), safe integer `Money` object `{ amountMinor, currency }` across API boundary, never float.** Totals are summed per currency, never across currencies.
6. **Reference data & settings are tables, not code** — Countries, currencies, categories (15–20+ idempotently pre-seeded), measure units, vehicle types, subscription plans, and `PlatformSetting` rows live in PostgreSQL. Strict `as const` constant maps + Zod schemas in `packages/shared` prevent developer typos without Postgres enum migration friction.
7. **Styling stack, editable content & UI skill routing** — Tailwind + shadcn/ui + Lucide icons (`lucide-react`). Design tokens remain in ONE place as CSS variables mapped into the Tailwind theme (`design/stitch/DESIGN.md`). Shared components live in `packages/ui` and never fetch data (3-tier rule, section 19). Copy and navigation live in `apps/web/src/config/site.ts`. Stitch is retired: UI work routes through the Strategic UI Skill Routing Matrix in Rule 21 (`kpi-dashboard-design`, `impeccable`, `oil-ui` / `prototype` for optional local HTML previews in `design/previews/`, `design-taste-frontend`, `tailwind-design-system`, `emil-design-eng`, and `break-ui`).
8. **Strict domain error codes** — All errors resolve to a strongly typed `ErrorCode` (`DOMAIN_ENTITY_REASON`) defined in `packages/shared` and mapped via `ApiResponseFilter`. Never generic strings or raw HTTP exception names.
9. **Strict Auth Security** — Access tokens are 15-minute JWTs stored strictly in-memory (JS closure). Refresh tokens are 7-day opaque tokens in `HttpOnly`, `SameSite=Strict`, `Secure` cookies scoped to `Path=/api/v1/auth/refresh`. Never store tokens in `localStorage`. Redis stores SHA-256 token hashes with metadata (`userId`, `familyId`, `userAgent`, `ipAddress`) for rotation and automatic breach reuse detection.
10. **Strict Frontend Data Fetching (TanStack Query)** — UI components (`.tsx`) must never fetch directly or use `useAsync`. Strict 3-tier pipeline: Component (`.tsx`) ➔ Domain Hook (`@afritrade/hooks/src/hooks/<domain>.hooks.ts`) ➔ API Function (`@afritrade/hooks/src/api/<domain>.api.ts`) ➔ Backend.
11. **Backend Module Test Coverage** — Every NestJS module in `apps/api/src/modules/` must maintain its own dedicated `.spec.ts` test file.
12. **OpenAPI / Swagger Documentation-As-Code** — Every endpoint is documented with `@ApiTags`, `@ApiOperation`, and Zod-derived DTOs. Swagger UI serves at `/api/docs` and process build-time CLI exports canonical spec to `docs/openapi.json` via `pnpm run openapi:generate`.
13. **Strategic Engineering Skill Routing (Rule 25)** — Non-UI work routes through the designated installed skills in Rule 25 before execution: `brainstorming`/`good-thinking` (ideation), `writing-plans` (planning), `architecture-patterns` (system design), `postgresql-table-design`/`database-migration` (schema & migrations), `nodejs-backend-patterns`/`api-design-principles` (API & NestJS modules), `typescript-advanced-types` (shared contracts), `test-driven-development` (tests), `systematic-debugging` (bugs), `ai-debt-detector`/`code-review-excellence` (code quality), `security-scan` (security), and `verification-before-completion` (paired with Rule 24).

## API surface (all under `/api/v1`, except `/api/health`)

- **Public:** `GET /health, /countries, /currencies, /categories, /measure-units, /vehicle-types, /subscription-plans, /products, /products/:id, /requirements, /requirements/:id` · `POST /auth/register, /auth/login, /auth/refresh, /auth/logout`
- **Any authenticated role:** `GET /users/me, /users/profile, /dashboard/summary, /orders/:id, /subscriptions/me, /notifications` · `PATCH /users/profile, /users/me/preferences, /notifications/:id/read` · `POST /subscriptions, /subscriptions/:id/pay, /contacts/unlock, /media/upload, /tickets, /tickets/:id/messages` · `GET /tickets, /tickets/:id`
- **Buyer:** `POST /orders, /orders/:id/pay, /orders/:id/confirm-receipt` · `GET /orders` · `GET /payments/verify/:reference` · `POST /requirements, /requirements/:id/renew, /requirements/:id/bids/:bidId/accept` · `GET /buyer/requirements` · `PATCH /requirements/:id`
- **Supplier:** `GET|POST /business-profile(/me)` · `PATCH /business-profile/me/details` · `PUT /business-profile/me/kyb, /business-profile/me/categories` · `POST|DELETE /business-profile/me/documents(/:docId)` · `GET /business-profile/me/documents/:docId/url` · `GET|POST /supplier/products` · `PATCH /supplier/products/:id` · `POST /requirements/:id/bids` · `GET /supplier/bids` · `PATCH /bids/:id/withdraw` · `GET /supplier/orders` · `PATCH /supplier/orders/:id/status` · `GET /orders/:id/logistics-suggestions` · `POST /orders/:id/logistics-assignment`
- **Logistics Provider:** `GET|POST /business-profile(/me)` · `PATCH /business-profile/me/details` · `PUT /business-profile/me/kyb` · `GET|PUT /logistics/profile/me` · `PUT /logistics/profile/me/corridors, /logistics/profile/me/fleet` · `GET /logistics/shipments` · `PATCH /logistics/shipments/:id/assignment` · `PATCH /logistics/shipments/:id/status`
- **Admin:** `GET /admin/users` · `GET /admin/kyb, /admin/kyb/:id, /admin/kyb/documents/:docId/url` · `POST /admin/kyb/:id/decision` · `GET /admin/products, /admin/requirements` · `GET /admin/moderation/requirements` · `POST /admin/moderation/requirements/:id/decision` · `GET /admin/orders` · `POST /admin/orders/:id/logistics-assignment` · `PATCH /admin/orders/:orderId/shipment` (audited override) · `GET|POST|PATCH /admin/logistics-partners, /admin/subscription-plans, /admin/categories, /admin/measure-units, /admin/vehicle-types, /admin/settings` · `GET|PATCH /admin/tickets, /admin/tickets/:id`
