# MVP Scope — AfriTrade Connect

Reference: the AfriTrade Connect capstone proposal, its SMART success metrics, `docs/product/01-PRD.md`, and `AfriTrade-Unified-Schema.md`. This file is the single source of truth for what's in and out of scope for this phase. If code starts drifting toward "Out of Scope" items below, that's a scope-change conversation, not a silent addition.

**Context:** Academic/capstone build. No real client, investors, or users yet. Solo developer. Zero infrastructure cost.

## Product shape

A three-sided intra-African B2B trade platform connecting **buyers**, **suppliers (sellers/exporters)**, and **logistics providers**, with an **admin** operating and moderating it across **4 role dashboards** (Buyer, Supplier, Logistics Provider, Admin). Target countries: Nigeria, South Africa, Ghana. Combines **supply-side marketplace listings** with **demand-side trade requirements (RFQs) & bidding**, **data-driven subscription contact gating**, and **logistics fleet matching & tracking simulation** (at the data/flow level, not via external carrier APIs).

## Payments in this phase (decision)

No real money moves in the MVP, so **payments succeed for every supported currency (NGN, ZAR, GHS, USD) through the simulated (mock) provider** — covering both **order payments** and **subscription plan purchases**. No currency is blocked or treated as "inert".

The system is built so the next launch only has to _switch real processing on_, per currency, without reworking orders, subscriptions, or the ledger:

| Concern                       | MVP                                                   | Next launch                                                                   |
| ----------------------------- | ----------------------------------------------------- | ----------------------------------------------------------------------------- |
| Who handles a payment         | `MockPaymentProvider`, all currencies                 | Paystack / Flutterwave per currency                                           |
| How a provider is chosen      | `PAYMENTS_MODE=simulated` (env)                       | `PAYMENTS_MODE=live` + `currencies.payment_provider` per row                  |
| What is recorded              | Payment + append-only ledger entry, `provider = MOCK` | Same shape, real provider reference                                           |
| Historical simulated payments | Flagged by `provider = MOCK`                          | Kept as simulated history, excluded from real reconciliation and real revenue |
| Failure / webhook handling    | Not needed (mock always succeeds)                     | Add provider webhook calling the same `applyProviderResult` path              |

Everything on the buyer, supplier, logistics, and admin screens is labelled as simulated while the mode is `simulated`.

## In Scope (this phase)

**Accounts & access**

- Self-registration and login for **Buyers**, **Suppliers (Sellers/Exporters)**, and **Logistics Providers**; **Admin** is seeded (no self-registration). **Agents** remain deferred.
- Role-based access (`BUYER` / `SUPPLIER` / `LOGISTICS` / `ADMIN`) enforced in the API.
- Strict hybrid auth: short-lived (15m) access tokens in-memory only; revocable 7-day opaque refresh tokens in HttpOnly cookie; Redis stores SHA-256 hashes with session metadata (`userId`, `familyId`, `userAgent`, `ipAddress`) for instant revocation & breach reuse detection.
- Account trust & moderation state (`AccountStatus`, `TrustLevel`: `NEW` → `VERIFIED` → `TRUSTED` after 5 approved posts; demoted back to review at 5 confirmed reports — all thresholds configurable in `PlatformSetting`).

**Subscriptions & contact-unlock gating**

- Fully data-driven, admin-configurable `SubscriptionPlan` rows (no hardcoded prices, durations, or limits) with seeded Free / Basic / Premium defaults and optional role scoping.
- Purchase terms (`priceMinor`, `durationDays`, `contactQuota` where `null` = unlimited, and 3-stage daily fair-use thresholds `dailyUnlockWarnAt`, `dailyUnlockMonitorAt`, `dailyUnlockBlockAt`) are snapshotted onto `Subscription` at purchase; checkout goes through `PaymentProvider` (`MockPaymentProvider` in simulated mode).
- Seeded daily fair-use guardrails: Free = `0`/day; Basic = auto-block at `3`/day; Premium = user warning starts at `10`/day, admin monitoring alert fires at `15`/day, automatic hard block at `20`/day even without admin action.
- Append-only, idempotent `ContactUnlock` ledger (`UNIQUE(unlockerId, targetUserId)`) so re-viewing an already-unlocked contact never charges a second credit. Public and list endpoints show names, descriptions, and photos but never leak phone/email/address.

**Verification (KYB) & Business Profile**

- Suppliers and Logistics Providers submit and edit statutory KYB details and upload KYB supporting documents (stored privately in zero-cost Cloudflare R2 S3-compatible storage and served via short-lived signed URLs with `verification_access_logs` auditing) while unverified (`NOT_SUBMITTED`, `PENDING`, `REJECTED`), with an informational notice that edits reset review queue timestamps.
- Operational business profile details (`contactPhone`, `businessEmail`, `businessAddress`, `website`, `description`, `primaryCategory`, plus `BusinessCategory` tags) editable anytime.
- Manual admin approve / reject with reason and document inspection.
- Product creation and logistics provider marketplace visibility gated on `APPROVED` in the API.

**Unified Media Pipeline (`MediaAsset`)**

- Single `MediaAsset` table with nullable typed foreign keys (`productId`, `requirementId`, `bidId`) + `sortOrder`, stored in zero-cost Cloudflare R2.
- Configurable limits in `PlatformSetting`: max `5` images per post (`media.max_images_per_post`), max `5` MB per image (`media.max_file_mb`).

**Supplier (Seller/Exporter)**

- Product management (create, edit, activate/deactivate) using clean-slate `Category` FK (`categoryId`, displaying `category.name`), up to 5 photos per product, priced in any supported currency.
- Browse open buyer requirements, submit expiring bids (`5` days default, optional photos); submitting a bid atomically unlocks the buyer's contact and consumes 1 credit (idempotent if already unlocked).
- Business profile & KYB management; Supplier dashboard (active products, bids, incoming orders, revenue per currency).
- Fulfilment updates owned by seller: `PREPARING`, `READY_FOR_PICKUP`, and choosing the logistics provider from platform suggestions (or any corridor-eligible provider) within the configurable assignment window (`48` hours).

**Buyer**

- Public marketplace browsing with country / category (`categoryId`) / search filters (100+ seeded products with photos).
- Post trade **Requirements (RFQs)** with standardized `Category`, `MeasureUnit`, destination, and up to 5 photos. New/unverified buyers go to admin review (`PENDING_REVIEW`); `TRUSTED` buyers publish directly to `OPEN`.
- Requirements stay open `14` days (configurable), send daily in-app countdown warnings in the final `4` days, and provide a **Republish / Renew** button to reset the duration.
- Compare seller bids and accept one (**one-way approval**), immediately creating an `Order` (`PAYMENT_PENDING`) from the accepted bid.
- Place direct catalog orders and pay (simulated) in the product's currency; confirm delivery receipt (`COMPLETED`); Buyer dashboard (requirements, orders, spend per currency).

**Logistics Provider (4th Dashboard)**

- Self-registration under `LOGISTICS` role with `BusinessProfile` (shared KYB approval flow), `LogisticsProviderProfile`, `LogisticsCorridor` (`originCountry → destinationCountry`), and `FleetEntry` (`VehicleType` reference data, quantity, max payload kg).
- Legacy admin-curated `LogisticsPartner` rows migrate into `LogisticsProviderProfile` (`isAdminCurated = true`).
- Platform ranks and suggests matching active providers per shipment (corridor match, vehicle/payload fit, track record); seller selects within `48` hours or admin assigns after the window.
- Assigned Logistics Provider views assigned shipments in the **Logistics Dashboard** and updates transport statuses (`PICKED_UP` → `IN_TRANSIT` → `CUSTOMS` → `DELIVERED`), logged in append-only `ShipmentEvent` with `actorRole`.

**Orders, payments & currency**

- Unified `Order` model supporting both `DIRECT` (catalog, with `OrderItem` rows where `productId` is strictly required) and `BID` (requirement/bid, with zero `OrderItem` rows).
- Order/shipment lifecycle driven by one per-actor state machine (`ORDER_STATUS_TRANSITIONS`) in `packages/shared`, enforced on the server.
- An order holds one currency; mixed-currency carts are rejected with a clear message.
- Currencies `NGN`, `ZAR`, `GHS`, `USD` modelled as data, all payable (simulated); totals summed per currency, never across currencies.

**Trust & Safety, Support Tickets & In-App Notifications**

- Users can report issues on any `Order`, `Requirement`, `Bid`, `Product`, `Shipment`, or `User` (explicit nullable FKs on `SupportTicket`, `reason` stored as `String` validated against strict `TICKET_REASONS` map in `packages/shared`).
- Configurable SLAs: `24`h first response, `72`h resolution; threaded `TicketMessage` with optional evidence attachments.
- In-app `Notification` feed (bid received/accepted, requirement expiry countdown warnings, logistics assignment, ticket updates).

**Admin**

- Unified paginated Users Directory (`All Users`) with live role/corridor querying, attached `BusinessProfile` + KYB document inspection drawer, and post-verification KYB status editing (Buyer KYC remains a non-functional placeholder).
- KYB review queue, Requirement/Media moderation queue, Support Ticket resolution workflow, and read-only order/shipment oversight (with audited override and post-window logistics assignment).
- Admin management of `PlatformSetting`, `SubscriptionPlan`, and reference tables (`Category` with 15–20+ idempotently pre-seeded categories, `MeasureUnit`, `VehicleType`, curated logistics partners).
- Audit log of admin actions (`AdminAuditLog`) and verification document access logs (`VerificationAccessLog`).

**Platform**

- English only.
- Countries, currencies, categories, measure units, vehicle types, subscription plans, and platform settings are all data (no hardcoded business limits/durations).
- Editable content in `apps/web/src/config/site.ts`, design tokens at the top of `globals.css`.

## Explicitly Out of Scope (next phase or later: separate scope)

- **Agents** user role and agent workflows (deferred)
- Real payment processing in **any** currency, including real Paystack NGN (Paystack adapter stays dormant)
- Flutterwave integration and payment webhook endpoints (added with the first live provider)
- Automatic FX conversion, exchange-rate feeds, cross-currency carts
- Escrow
- Real logistics/freight APIs, automated carrier tracking, carrier quotes
- Full-featured advanced analytics
- Third-party automated KYC/KYB verification APIs and individual Buyer KYC (KYC screen remains a non-functional placeholder)
- Email/SMS notifications (notifications are strictly in-app in this phase)
- Multi-language
- Native mobile apps
- MongoDB, paid caching/database services (Redis is restricted strictly to zero-cost auth session & token caching in MVP)
- Real regulatory/compliance workflows
- Any feature not listed in "In Scope" above

## Constraints

- Solo developer
- Zero infrastructure and third-party service cost
- Dozens of transactions per month expected
- No data residency constraints identified
- Stitch is retired; UI work uses Rule 21's Strategic UI Skill Routing Matrix (direct design-to-code or optional local HTML previews in `design/previews/`), anchored in `design/stitch/DESIGN.md`

## Success criteria

The SMART metrics in the capstone proposal: working clickable prototype by defense; registration for buyers, suppliers, and logistics providers (+ seeded admin); 100+ sample products; demand-side requirements & bidding; subscription-gated contact unlocks; shipment-tracking simulation in the order flow; testing with 30 users; at least 80% positive usability.

## Open items

- Phase 1 scope is not yet defined; to be drafted after the MVP
- Real logistics partner names to replace the `Partner N (replace)` placeholders in the seed
- Decide the free-tier hosting target (see `docs/INFRA.md`) before the first deploy
- Confirm which provider will handle each currency at next launch (provider currency support must be verified with the provider at that time; this repo does not assume it)
