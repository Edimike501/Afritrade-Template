---
trigger: always_on
---

# MVP Scope — AfriTrade Connect

Reference: the AfriTrade Connect capstone proposal, its SMART success metrics, and `docs/product/01-PRD.md`. This file is the single source of truth for what's in and out of scope for this phase. If code starts drifting toward "Out of Scope" items below, that's a scope-change conversation, not a silent addition.

**Context:** Academic/capstone build. No real client, investors, or users yet. Solo developer. One month. Zero infrastructure cost.

## Product shape

A three-sided intra-African B2B trade platform connecting **buyers**, **suppliers**, and **logistics partners** (represented as admin-curated data), with an **admin** operating it. Target countries: Nigeria, South Africa, Ghana. Priority: trade volume and logistics integration (at the data/flow level, not via APIs).

## Payments in this phase (decision)

No real money moves in the MVP, so **payments succeed for every supported currency (NGN, ZAR, GHS, USD) through the simulated (mock) provider**. No currency is blocked or treated as "inert".

The system is built so the next launch only has to _switch real processing on_, per currency, without reworking orders or the ledger:

| Concern                       | MVP                                                   | Next launch                                                                   |
| ----------------------------- | ----------------------------------------------------- | ----------------------------------------------------------------------------- |
| Who handles a payment         | `MockPaymentProvider`, all currencies                 | Paystack / Flutterwave per currency                                           |
| How a provider is chosen      | `PAYMENTS_MODE=simulated` (env)                       | `PAYMENTS_MODE=live` + `currencies.payment_provider` per row                  |
| What is recorded              | Payment + append-only ledger entry, `provider = MOCK` | Same shape, real provider reference                                           |
| Historical simulated payments | Flagged by `provider = MOCK`                          | Kept as simulated history, excluded from real reconciliation and real revenue |
| Failure / webhook handling    | Not needed (mock always succeeds)                     | Add provider webhook calling the same `applyProviderResult` path              |

Everything on the buyer, supplier and admin screens is labelled as simulated while the mode is `simulated`.

## In Scope (this phase)

**Accounts & access**

- Registration, login for buyers and suppliers; admin is seeded (no self-registration)
- Role-based access (buyer / supplier / admin) enforced in the API
- Strict hybrid auth: short-lived (15m) access tokens in-memory only; revocable 7-day opaque refresh tokens in HttpOnly cookie; Redis stores SHA-256 hashes with session metadata (userId, familyId, userAgent, ipAddress) for instant revocation & breach reuse detection
- Business profile with country

**Verification (KYB) & Business Profile**

- Supplier submits and edits statutory KYB details and uploads KYB supporting documents (stored privately in zero-cost Cloudflare R2 S3-compatible storage and served via short-lived signed URLs with `verification_access_logs` auditing) while unverified (`NOT_SUBMITTED`, `PENDING`, `REJECTED`), with an informational notice that edits reset review queue timestamps and may extend verification duration
- Supplier edits operational business profile details (`contactPhone`, `businessEmail`, `businessAddress`, `website`, `description`, `primaryCategory`) at any time, separate from personal user account settings
- Manual admin approve / reject with reason and document inspection
- Product creation gated on `APPROVED` in the API

**Supplier**

- Product management (create, edit, activate/deactivate), priced in any supported currency
- Business profile management (operational details editable anytime; KYB credentials & documents locked once `APPROVED`)
- Supplier dashboard (active products, incoming orders, revenue per currency)
- Incoming orders are **read-only** for suppliers; all status changes are admin-driven (decision recorded in `docs/OPEN_QUESTIONS.md`)

**Buyer**

- Public marketplace browsing with country / category / search filters (100+ seeded products)
- Simple buyer dashboard (orders, status, spend per currency)
- Place an order and pay in one step, in the product's currency

**Orders, payments & currency**

- Order lifecycle driven by one state machine in `packages/shared`
- An order holds one currency; mixed-currency carts are rejected with a clear message
- Currencies NGN, ZAR, GHS, USD modelled as data, all payable (simulated)
- Provider interface, mock provider, append-only payment ledger
- Totals and dashboards are summed per currency, never across currencies

**Logistics (manual)**

- Admin-curated partner list (create, edit, deactivate)
- Shipment attached to each order, advanced manually by admin along a restricted transition table
- Shipment history recorded as events

**Admin**

- Unified paginated Users directory (`All Users`) with live role/corridor querying, attached supplier `BusinessProfile` + KYB document inspection drawer, and KYB status editing even after verification
- KYB review queue with signed document inspection, post-verification status editing, order oversight, logistics partner management, platform summary
- Listing moderation (in the PRD; **not yet built in the scaffold**, see `docs/SCAFFOLD_MODIFICATIONS.md`)
- Audit log of admin actions and verification document access logs

**Platform**

- English only
- Countries and currencies are data; adding one is a seed insert
- Editable content in `apps/web/src/config/site.ts`, design tokens at the top of `globals.css`

## Explicitly Out of Scope (next phase or later: separate scope)

- Real payment processing in **any** currency, including real Paystack NGN. The Paystack adapter exists but stays dormant and is not part of the MVP deliverable
- Flutterwave integration
- Webhook endpoints for payment providers (added with the first live provider)
- Automatic FX conversion, exchange-rate feeds, cross-currency carts
- Escrow
- Real logistics/freight APIs, automated tracking, carrier quotes
- Logistics-partner login/dashboard and self-onboarding
- Supplier-driven order status updates (Accepted / Preparing)
- Full-featured buyer dashboard, advanced analytics
- Third-party automated KYC/KYB verification APIs and individual Buyer KYC (KYC screen remains a non-functional placeholder)
- Email/SMS notifications
- Multi-language
- Native mobile apps
- MongoDB, paid caching/database services (Redis is restricted strictly to zero-cost auth session & token caching in MVP)
- Real regulatory/compliance workflows
- Any feature not listed in "In Scope" above

## Constraints

- Solo developer, one-month timeline
- Zero infrastructure and third-party service cost
- Dozens of transactions per month expected
- No data residency constraints identified
- No existing design assets; all UI/UX by the developer

## Success criteria

The SMART metrics in the capstone proposal: working clickable prototype by defense; registration for buyers, suppliers and admin; 100+ sample products; shipment-tracking simulation in the order flow; testing with 30 users; at least 80% positive usability; delivered within one month. No additional metrics defined.

## Open items

- Phase 1 scope is not yet defined; to be drafted after the MVP
- Real logistics partner names to replace the `Partner N (replace)` placeholders in the seed
- Decide the free-tier hosting target (see `docs/INFRA.md`) before the first deploy
- Confirm which provider will handle each currency at next launch (provider currency support must be verified with the provider at that time; this repo does not assume it)

## Timeline

1 month total, solo. Week-by-week breakdown in `docs/product/05-Implementation-Plan.md`.
