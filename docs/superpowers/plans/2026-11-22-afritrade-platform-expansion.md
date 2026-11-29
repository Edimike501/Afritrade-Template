# AfriTrade Connect — 5-Phase Platform Expansion Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use `subagent-driven-development` (recommended) or `executing-plans` to implement this plan step-by-step. Load the designated Rule 21 / Rule 25 skills for each phase before writing code. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Expand AfriTrade Connect into a three-sided intra-African B2B trade platform with 4 role dashboards (Buyer, Supplier, Logistics Provider, Admin), data-driven subscriptions with 3-stage daily fair-use contact gating, demand-side Requirements & Bidding with photos, unified R2 media, actor-owned logistics suggestions & tracking, and explicit-FK Support Tickets.

**Architecture:** Extend the existing NestJS modular monolith (`apps/api`), PostgreSQL + Prisma schema, `@afritrade/shared` Zod-first contracts, `@afritrade/hooks` 3-tier TanStack Query pipeline, and Next.js frontends (`apps/web` with `@buyer`/`@supplier`/`@logistics` parallel dashboard slots + `apps/admin`). All thresholds, durations, plans, and reference tables live in PostgreSQL; application code uses strict `as const` maps + Zod schemas in `@afritrade/shared`.

**Tech Stack:** TypeScript, pnpm/Turborepo, NestJS (`nestjs-zod`), Prisma + PostgreSQL 16, Redis 7 (auth sessions only), Cloudflare R2, Next.js App Router, TanStack Query v5, Tailwind CSS + shadcn/ui + Lucide, Jest/Playwright.

**Specs:**
- [AfriTrade-Unified-Schema.md](../../../AfriTrade-Unified-Schema.md)
- [SCOPE.md](../../../SCOPE.md) / [.agents/rules/SCOPE.md](../../../.agents/rules/SCOPE.md)
- [ARCHITECTURE.md](../../../ARCHITECTURE.md)
- [AGENTS.md](../../../AGENTS.md) & [RULES3.md](../../../.agents/rules/RULES3.md)

## Global Constraints
- **Zero paid infrastructure:** Local Docker Postgres 16 + Redis 7, free-tier Cloudflare R2 only; no email/SMS providers in MVP (in-app `Notification` only).
- **Money (`RULES §1–2`):** New tables store integer minor units as `BigInt` (`Money` `{ amountMinor, currency }` across API); every payment (Order or Subscription) routes through `PaymentsService.providerFor` (`MockPaymentProvider` in `PAYMENTS_MODE=simulated`) and writes to append-only `PaymentLedgerEntry`.
- **Schema-first validation (`RULES §10a–b, §20`):** Every DTO is defined once in `packages/shared` via Zod, parsed client-side in `@afritrade/hooks/src/api/*.api.ts`, and validated server-side via `createZodDto`.
- **Strict 3-tier frontend fetching (`RULES §19`):** `.tsx` components never call `api.*` or `useAsync` directly — always `Component ➔ Hook ➔ API ➔ Backend`.
- **Strict domain error codes (`RULES §10–11`):** Every failure returns a registered `DOMAIN_ENTITY_REASON` `ErrorCode` from `packages/shared`.
- **No hardcoded limits/durations/prices:** Seeded in `PlatformSetting` (`bids.validity_days=5`, `logistics.assignment_window_hours=48`, `trust.trusted_min_approved_posts=5`, `trust.demote_on_confirmed_reports=5`, `requirements.default_expiry_days=14`, `requirements.expiry_warning_days_before=4`, `media.max_images_per_post=5`, `media.max_file_mb=5`, `tickets.first_response_hours=24`, `tickets.resolution_hours=72`) and `SubscriptionPlan` (`FREE: 0/0`, `BASIC: $50/365d/5 quota/block@3`, `PREMIUM: $100/365d/unlimited/warn@10/monitor@15/block@20`).
- **One `.spec.ts` per NestJS module (`RULES §19`)** and **Rule 24 verification gate** (`lint`, `typecheck`, `test`, `build`, `verify:prod`) at the end of every phase.

## Review Focus (5 High-Risk Edge Cases Pinned by Tests)
1. **Contact Leakage via Indirect Endpoints:** Buyer/supplier phone, email, or street address leaking through public `/products`, `/requirements`, `/bids`, or OpenAPI examples without a `ContactUnlock` row — pinned in **Step 2.5** & **Step 5.4**.
2. **Concurrent Bid Acceptance / Double Credit Deduction Race:** Two simultaneous buyer clicks accepting different bids on the same requirement, or two simultaneous bid/unlock calls bypassing the 5-credit quota or 3/20 daily block — pinned via DB transactions + `UNIQUE(Order.bidId)` + `UNIQUE(unlockerId, targetUserId)` + row locking in **Step 2.5** & **Step 3.2**.
3. **Orphan / Cross-Attached Media or Invalid Polymorphic FKs:** Uploading >5 photos, >5 MB files, or attaching one `MediaAsset` to both a `Product` and a `Requirement` (or creating a `SupportTicket` with all target FKs null) — pinned via Postgres `CHECK` constraints and service tests in **Step 1.2**, **Step 2.3**, & **Step 3.5**.
4. **Duplicate Daily Requirement Expiry Warnings & Renewal Reset:** Cron/job sending multiple "4 days left" notifications on the same day, or failing to reset `lastExpiryWarningDay` when the buyer clicks **Republish / Renew** — pinned in **Step 3.1**.
5. **Actor-Role Privilege Escalation on Order/Shipment Transitions:** Supplier attempting to mark `DELIVERED`, Logistics Provider attempting to confirm payment, or Admin bypassing audit reason on override — pinned via per-actor `ORDER_STATUS_TRANSITIONS` tests in **Step 1.4**, **Step 3.3**, & **Step 3.4**.

---

## Phase 1: Database Schema, Reference Data & Shared Contracts Foundation
**Designated Skills (Rule 25):** `postgresql-table-design`, `database-migration`, `typescript-advanced-types`, `test-driven-development`

- [ ] **Step 1.1: Author Unified Prisma Schema & Raw SQL Constraints**
  - **Files:** Modify `apps/api/prisma/schema.prisma`.
  - **Scope:** Implement all enums and models from [AfriTrade-Unified-Schema.md](../../../AfriTrade-Unified-Schema.md): `Category`, `MeasureUnit`, `VehicleType`, `PlatformSetting`, clean-slate `Product` (`categoryId` required + `category` relation; drop legacy `Product.category`), unified `MediaAsset` (nullable `productId`, `requirementId`, `bidId` + `sortOrder`), `Requirement` (with `renewedAt`, `renewalCount`, `lastExpiryWarningDay`), `Bid`, updated `Order` (`source`, `sellerId`, `requirementId`, `bidId`), `OrderItem` (required `productId`, used for `DIRECT` orders only), `Payment` (`purpose`, optional `orderId`/`subscriptionId`), `SubscriptionPlan` + `Subscription` (with `dailyUnlockWarnAt`, `dailyUnlockMonitorAt`, `dailyUnlockBlockAt` + snapshots), `ContactUnlock`, `LogisticsProviderProfile`/`LogisticsCorridor`/`FleetEntry`/`ShipmentAssignment`, `SupportTicket` (explicit FKs `orderId`, `requirementId`, `bidId`, `productId`, `shipmentId`, `reportedUserId`, `reason String`), `TicketMessage`, and `Notification`.
  - **Verify:** `pnpm --filter @afritrade/api exec prisma validate` exits `0`.

- [ ] **Step 1.2: Create Versioned Migration, Data Backfill & Schema Sanity Guard**
  - **Files:** Create `apps/api/prisma/migrations/<timestamp>_platform_expansion/migration.sql`; modify `apps/api/test/schema-sanity.int-spec.ts`.
  - **Scope:** Backfill `Order.sellerId` from `OrderItem -> Product`, migrate existing `LogisticsPartner` rows into `LogisticsProviderProfile` (`isAdminCurated = true`), map existing `Product.category` strings to `Category` slugs → `Product.categoryId`, drop legacy `Product.category` and `LogisticsPartner`, and add raw SQL `CHECK` constraints (`-- safe-migration:`):
    - `Payment`: `("orderId" IS NOT NULL) <> ("subscriptionId" IS NOT NULL)`
    - `MediaAsset`: `num_nonnulls("productId", "requirementId", "bidId") <= 1`
    - `SupportTicket`: `num_nonnulls("orderId", "requirementId", "bidId", "productId", "shipmentId", "reportedUserId") >= 1`
  - **Verify:** `pnpm --filter @afritrade/api exec prisma migrate deploy` and `schema-sanity.int-spec.ts` pass.

- [ ] **Step 1.3: Build Idempotent Deploy Seeders (Categories, Units, Vehicles, Plans, Settings)**
  - **Files:** Modify/Create seed modules under `apps/api/prisma/seed/` (`categories.seed.ts`, `reference-data.seed.ts`, `plans.seed.ts`, `settings.seed.ts`, `index.ts`).
  - **Scope:** Confirm-before-insert / idempotent `upsert` on every deploy for:
    - Minimum **18–20 intra-African B2B categories** (`slug`, `name`, `sortOrder`, `isActive`).
    - Canonical `MeasureUnit` rows (`TONNE`, `KG`, `BAG`, `CARTON`, `PALLET`, `LITRE`, `PIECE`, `CONTAINER_20FT`, `CONTAINER_40FT`).
    - Canonical `VehicleType` rows (`FLAT_BODY`, `SIDED_BODY`, `VANAGON`, `BUS`, `TRUCK`, `MINI_TRUCK`, `REFRIGERATED_TRUCK`, `TANKER`).
    - Default `SubscriptionPlan` rows (`FREE`, `BASIC`, `PREMIUM` with exact price, duration, quota, and 3-stage daily limits).
    - All 10 `PlatformSetting` keys with confirmed seed `valueJson` defaults.
  - **Verify:** Run seed twice back-to-back; confirm row counts remain identical and existing admin edits are not overwritten.

- [ ] **Step 1.4: Expand `@afritrade/shared` Enums, Strict Constant Maps, Error Codes & Per-Actor State Machine**
  - **Files:** Modify `packages/shared/src/types/enums.ts`, `packages/shared/src/types/error-codes.ts`, `packages/shared/src/types/enums.spec.ts`; create `packages/shared/src/constants/reference-maps.ts` and `packages/shared/src/constants/platform-settings.ts`.
  - **Scope:** Add strict `as const` maps (`TICKET_REASONS`, `MEASURE_UNIT_CODES`, `VEHICLE_TYPE_CODES`, `NOTIFICATION_TYPES`), typed `PLATFORM_SETTING_SCHEMAS` Zod registry, domain `ErrorCode` values (`UNLOCK_QUOTA_EXHAUSTED`, `UNLOCK_DAILY_FAIR_USE_BLOCKED`, `BID_EXPIRED`, `BID_ALREADY_ACCEPTED`, `REQUIREMENT_NOT_OPEN`, `MEDIA_LIMIT_EXCEEDED`, `ORDER_ACTOR_FORBIDDEN`, `TICKET_TARGET_REQUIRED`, etc.), and per-actor `ORDER_STATUS_TRANSITIONS` + pure helper `canActorTransitionOrder(from, to, role)`.
  - **Verify:** Unit tests cover every allowed/disallowed actor transition and every setting schema parse/reject case.

- [ ] **Step 1.5: Author Canonical Zod Schemas in `@afritrade/shared` & Run Phase 1 Gate**
  - **Files:** Create `settings.schema.ts`, `media.schema.ts`, `subscriptions.schema.ts`, `requirements.schema.ts`, `bids.schema.ts`, `tickets.schema.ts`, `notifications.schema.ts`; update `auth.schema.ts`, `catalog.schema.ts` (`categoryId`), `geo.schema.ts`, `logistics.schema.ts`, `orders.schema.ts`, `payments.schema.ts`, `dashboard.schema.ts`, `index.ts` under `packages/shared/src/`.
  - **Scope:** Zod-first create/update/query/response schemas using `MoneySchema` and strict constant maps; export inferred TypeScript types only.
  - **Verify:** `pnpm --filter @afritrade/shared test && pnpm -r typecheck && pnpm -r lint`.

---

## Phase 2: Core Backend — Auth, Reference Data, Settings, Media & Subscriptions
**Designated Skills (Rule 25):** `nodejs-backend-patterns`, `api-design-principles`, `auth-implementation-patterns`, `billing-automation`, `test-driven-development`

- [ ] **Step 2.1: Extend `auth`, `users` & `geo` Modules for `LOGISTICS` Role, Trust Level & Reference CRUD**
  - **Files:** Modify `apps/api/src/modules/auth/*`, `apps/api/src/modules/users/*`, `apps/api/src/modules/geo/*` + respective `.spec.ts` files.
  - **Scope:** Permit `LOGISTICS` self-registration (never `ADMIN`), expose `status`/`trustLevel`/`emailVerifiedAt`/`phoneVerifiedAt` on user DTOs, add public `GET` + admin `POST`/`PATCH` endpoints for `/categories`, `/measure-units`, and `/vehicle-types` ordered by `sortOrder`.
  - **Verify:** `auth.spec.ts`, `users.spec.ts`, and `geo.spec.ts` pass.

- [ ] **Step 2.2: Build `settings` Module (`PlatformSetting` Service & Admin API)**
  - **Files:** Create `apps/api/src/modules/settings/{settings.module.ts,settings.service.ts,settings.controller.ts,settings.dto.ts,settings.spec.ts}`; register in `AppModule`.
  - **Scope:** Provide typed `SettingsService.get<K>(key)` validating `valueJson` against `PLATFORM_SETTING_SCHEMAS[key]` with safe caching + invalidation on write; add `@Roles(Role.ADMIN)` `GET/PATCH /admin/settings` recording `AdminAuditLog`.
  - **Verify:** `settings.spec.ts` verifies invalid JSON types are rejected with typed `ErrorCode` and valid edits invalidate cache.

- [ ] **Step 2.3: Build Unified `media` Module (Cloudflare R2 + Moderation Pipeline)**
  - **Files:** Create `apps/api/src/modules/media/{media.module.ts,media.service.ts,media.controller.ts,media.dto.ts,media.spec.ts}`; register in `AppModule`.
  - **Scope:** Upload images to Cloudflare R2 (re-encode/strip EXIF, validate MIME + `media.max_file_mb` = 5 MB), attach up to `media.max_images_per_post` = 5 ordered assets to `productId`, `requirementId`, or `bidId` (never >1 parent), inherit `APPROVED` vs `PENDING` moderation status from `User.trustLevel`, and expose admin moderation helper.
  - **Verify:** `media.spec.ts` tests size cap, 5-image cap, ownership enforcement, and moderation states.

- [ ] **Step 2.4: Build `subscriptions` Module & Extend `payments` for Plan Purchases**
  - **Files:** Create `apps/api/src/modules/subscriptions/{subscriptions.module.ts,subscriptions.service.ts,subscriptions.controller.ts,subscriptions.dto.ts,subscriptions.spec.ts}`; modify `apps/api/src/modules/payments/*` + `payments.spec.ts`.
  - **Scope:** Public `GET /subscription-plans`, admin `POST/PATCH /admin/subscription-plans`, user `POST /subscriptions` (snapshots `priceMinor`, `durationDays`, `contactQuota`, `dailyUnlockWarnAt`, `dailyUnlockMonitorAt`, `dailyUnlockBlockAt` onto `Subscription`), and `POST /subscriptions/:id/pay` routing through `PaymentsService` (`purpose = SUBSCRIPTION`, `MockPaymentProvider` in simulated mode, append-only `PaymentLedgerEntry`).
  - **Verify:** Unit + integration tests confirm paying `BASIC`/`PREMIUM` across `NGN`, `ZAR`, `GHS`, `USD`, double-pay idempotency, and snapshot immutability when an admin edits a plan later.

- [ ] **Step 2.5: Implement `ContactUnlockService` (Quota + 3-Stage Daily Fair-Use Ladder) & Contact Masking**
  - **Files:** Create `apps/api/src/modules/subscriptions/contact-unlock.service.ts` + tests in `subscriptions.spec.ts`; update `catalog` & `users` response mappers.
  - **Scope:**
    - Single unlock entry point `unlockContact(unlockerId, targetUserId, sourceType, sourceId, tx?)` inside a DB transaction:
      1. If `UNIQUE(unlockerId, targetUserId)` already exists → return contact with `alreadyUnlocked: true` (0 credits used).
      2. Verify active `Subscription` with `remainingQuota > 0` (or `contactQuotaSnapshot === null`).
      3. Count unlocks in the last 24h:
         - `>= dailyUnlockBlockAtSnapshot` (Free: 0, Basic: 3, Premium: 20) → throw `UNLOCK_DAILY_FAIR_USE_BLOCKED` (429) automatically without admin intervention.
         - `>= dailyUnlockMonitorAtSnapshot` (Premium: 15) → allow unlock, return fair-use warning, AND create an admin monitoring `Notification` / `AdminAuditLog` event.
         - `>= dailyUnlockWarnAtSnapshot` (Premium: 10) → allow unlock and include `fairUseWarning` payload in response.
    - Strip `phone`, `email`, `businessEmail`, `contactPhone`, `businessAddress` from all public/list DTOs unless unlocked.
  - **Verify:** Full test matrix for Free/Basic/Premium thresholds (3, 10, 15, 20), idempotency on repeat unlock, and zero contact leaks; run Rule 24 checks (`lint`, `typecheck`, `test`, `build`).

---

## Phase 3: Demand-Side Trade Engine — Requirements, Bidding, Unified Orders & Logistics
**Designated Skills (Rule 25):** `architecture-patterns`, `nodejs-backend-patterns`, `postgresql-table-design`, `test-driven-development`, `openapi-spec-generation`

- [ ] **Step 3.1: Build `requirements` Module (Moderation Queue, Trust Auto-Publish, 14-Day Expiry Warnings & Renew)**
  - **Files:** Create `apps/api/src/modules/requirements/{requirements.module.ts,requirements.service.ts,requirements.controller.ts,requirements.dto.ts,requirements.expiry.job.ts,requirements.spec.ts}`; register in `AppModule`.
  - **Scope:** Buyer RFQ CRUD with `categoryId`, `unitId`, up to 5 photos, and free-text contact-leak validator (blocks emails/phones in title/description). `TRUSTED` buyers publish directly to `OPEN` (`expiresAt = now + requirements.default_expiry_days`); `NEW`/`VERIFIED` start in `PENDING_REVIEW` (admin approves → `OPEN`; auto-promotes to `TRUSTED` once approved posts `>= 5` and confirmed reports `< 5`). Daily expiry job sends countdown `Notification` at 4, 3, 2, 1 days left using `lastExpiryWarningDay` deduplication and transitions expired posts to `EXPIRED`. `POST /requirements/:id/renew` resets `expiresAt`, sets `renewedAt`, increments `renewalCount`, clears `lastExpiryWarningDay`, and re-opens.
  - **Verify:** `requirements.spec.ts` covers trust promotion, contact-leak rejection, non-duplicate countdown notifications, and renew/republish.

- [ ] **Step 3.2: Build `bids` Module (Auto-Unlock on Bid + Transactional One-Way Order Creation)**
  - **Files:** Create `apps/api/src/modules/bids/{bids.module.ts,bids.service.ts,bids.controller.ts,bids.dto.ts,bids.spec.ts}`; register in `AppModule`.
  - **Scope:**
    - `POST /requirements/:id/bids`: KYB-approved supplier submits bid (`unitPriceMinor`, `quantity`, `totalMinor`, `currencyId`, `leadTimeDays`, optional up to 5 photos, `validUntil = now + bids.validity_days`). Inside the **same DB transaction**, calls `ContactUnlockService.unlockContact(..., UnlockSource.BID, bid.id, tx)` so bidding unlocks the buyer's contact and consumes 1 credit (0 if already unlocked).
    - `PATCH /bids/:id/withdraw` (supplier before acceptance) and `PATCH /bids/:id/reject` (buyer).
    - `POST /requirements/:id/bids/:bidId/accept` (buyer, **one-way approval**): transactional lock + `@unique Order.bidId` marks bid `ACCEPTED`, competing bids `NOT_SELECTED`, requirement `AWARDED`, and creates `Order` (`source = BID`, `status = PAYMENT_PENDING`, 0 `OrderItem` rows) + `Shipment` (`assignmentDueAt` set once paid).
  - **Verify:** `bids.spec.ts` tests Free user blocked, Basic user spends 1 credit & sees contact, repeat bid on same buyer spends 0 extra credits, expired bid rejected, and concurrent double-accept race rejected cleanly.

- [ ] **Step 3.3: Upgrade `catalog` & `orders` Modules (Clean-Slate Category FK & Per-Actor Transitions)**
  - **Files:** Modify `apps/api/src/modules/catalog/*` and `apps/api/src/modules/orders/*` + `.spec.ts` files.
  - **Scope:** Switch `Product` create/update/filter cleanly to `categoryId` + `include: { category: true, images: true }` (no legacy text column). Update `OrdersService` to serve both `DIRECT` (`OrderItem[]`) and `BID` (linked `bid` + `requirement`, `items: []`) orders, and enforce `canActorTransitionOrder()` for `PATCH /supplier/orders/:id/status` (`PREPARING`, `READY_FOR_PICKUP`) and `POST /orders/:id/confirm-receipt` (`COMPLETED`).
  - **Verify:** `catalog.spec.ts` and `orders.spec.ts` verify clean `categoryId` filtering, bid-order reads with 0 items, and server-side rejection of forbidden role transitions.

- [ ] **Step 3.4: Upgrade `logistics` & `business-profiles` (Self-Onboarding, Fleet, Suggestions & Transport Tracking)**
  - **Files:** Modify `apps/api/src/modules/logistics/*` and `apps/api/src/modules/business-profiles/*` + `.spec.ts` files.
  - **Scope:** Support `BusinessCategory` tags for suppliers; add Logistics Provider onboarding (`PUT /logistics/profile/me`, `/corridors`, `/fleet` using `VehicleType`), `GET /orders/:id/logistics-suggestions` (ranks active KYB-approved + curated providers by corridor match, vehicle/payload fit, and completed-shipment track record), `POST /orders/:id/logistics-assignment` (seller picks suggested or any corridor-eligible provider within 48h; admin picks after `assignmentDueAt` expires), and `PATCH /logistics/shipments/:id/status` (`PICKED_UP` → `IN_TRANSIT` → `CUSTOMS` → `DELIVERED` logged in `ShipmentEvent` with `actorRole`). Keep audited Admin override (`AdminAuditLog` reason required).
  - **Verify:** `logistics.spec.ts` verifies ranking order, seller off-suggestion pick within corridor, admin post-48h fallback, and strict actor-role enforcement.

- [ ] **Step 3.5: Build `tickets` & `notifications` Modules, 4-Role `dashboard` & Regenerate OpenAPI**
  - **Files:** Create `apps/api/src/modules/tickets/*` and `apps/api/src/modules/notifications/*`; modify `apps/api/src/modules/dashboard/*`; regenerate `docs/openapi.json`.
  - **Scope:** `SupportTicket` CRUD with explicit FKs (`orderId`, `requirementId`, `bidId`, `productId`, `shipmentId`, `reportedUserId`), `TICKET_REASONS` validation, 24h/72h SLA timestamps from `SettingsService`, `TicketMessage` with optional `mediaAssetId` evidence, automatic `User.trustLevel` demotion to `VERIFIED` at `trust.demote_on_confirmed_reports` (`5`), in-app `Notification` list/read endpoints, and 4-role `GET /dashboard/summary` (adding `LOGISTICS`).
  - **Verify:** `tickets.spec.ts`, `notifications.spec.ts`, `dashboard.spec.ts`, `pnpm run openapi:generate`, and full Rule 24 backend gate pass.

---

## Phase 4: Pre-UI Brand/Theme Overhaul, Hooks, Shared UI & Web App (Buyer, Supplier & 4th Logistics Dashboard)
**Designated Skills (Rule 21):** `brand-identity`, `tailwind-design-system`, `visual-design-foundations`, `impeccable`, `kpi-dashboard-design`, `oil-ui` / `prototype`, `web-component-design`, `ask-sonner`, `emil-design-eng`

- [ ] **Step 4.0: Pre-UI Brand Refresh, Tailwind v4 CSS Architecture & Layout Overhaul (GATE BEFORE ANY NEW UI)**
  - **Designated Skills:** `brand-identity`, `tailwind-design-system`, `visual-design-foundations`, `impeccable`, `ask-sonner`.
  - **Files:** Modify `packages/ui/src/styles/tokens.css`, `packages/ui/src/components/{Brand.tsx,Sheet.tsx,Modal.tsx}`, `apps/web/src/app/globals.css`, `apps/admin/src/app/globals.css`, `apps/web/next.config.js`, `apps/admin/next.config.js`, `apps/web/src/config/site.ts`, `apps/web/src/components/{Providers.tsx,CurrencySelector.tsx,SidebarNav.tsx}`, `apps/web/src/app/(dashboard)/layout.tsx`, `design/stitch/DESIGN.md`; remove dead v3 `tailwind.config.ts` / `tailwind.preset.ts` (or convert cleanly).
  - **Scope (Fixes ALL Frontend Lapses Before Building New Screens):**
    1. **Fix Tailwind v4 & Dark Mode:** Add `@custom-variant dark (&:where(.dark, .dark *));` in `tokens.css`, migrate fully to CSS-first `@theme` (retire dead v3 `tailwind.config.ts` / `tailwind.preset.ts`), and eliminate `:root { --font-sans: system-ui }` overrides in `globals.css` so `Bricolage Grotesque` + `Noto Sans` (`next/font/local`) actually apply.
    2. **Strip 1,000-Line Legacy `globals.css`:** Remove duplicate `:root` token blocks, unlayered `.container`/`.card`/`.btn`/`.grid`/`.row` specificity traps, hardcoded light-mode hexes (`.alert.error`, `table th`), and global `h1–h3`/`p` bottom margins so Tailwind utilities never silently lose.
    3. **Brand Refresh (`Brand.tsx` + `opengraph-image.tsx` + `DESIGN.md`):** Use `React.useId()` in `BrandMark` (eliminates duplicate SVG gradient/filter IDs when sidebar + mobile drawer render together), align brand palette/tokens in `tokens.css` & `DESIGN.md`, and update `site.ts` copy/nav for all 3 self-serve roles (`BUYER`, `SUPPLIER`, `LOGISTICS`) + Requirements + Subscriptions + Tickets.
    4. **Rendering, Media & Layout Shell:** Configure `images: { remotePatterns }` (R2/media domains) and `@afritrade/hooks` in `next.config.js`; replace inline `style={{}}` in `Sheet.tsx`, `Modal.tsx`, `CurrencySelector.tsx` with semantic Tailwind/token classes; wire `sonner` `<Toaster />` in `Providers.tsx`; upgrade `(dashboard)/layout.tsx` with `@logistics` parallel slot, persistent top utility bar (`NotificationBell`, `ThemeToggle`, `CurrencySelector`), and skeleton loading state.
  - **Verify:** `pnpm --filter @afritrade/ui typecheck && pnpm --filter web build && pnpm --filter admin build` with zero font/dark-mode/cascade regressions.

- [ ] **Step 4.1: Build Complete 3-Tier `@afritrade/hooks` Layer & Zod Mutation Tests**
  - **Files:** Create/update `packages/hooks/src/api/{settings,media,subscriptions,requirements,bids,tickets,notifications,catalog,logistics,orders,geo,dashboard}.api.ts` and matching `hooks/*.hooks.ts` + `.spec.ts` files.
  - **Scope:** Every `POST`/`PUT`/`PATCH` function calls `Schema.parse(input)` before network dispatch (Rule 20); every mutation invalidates affected TanStack Query keys; update catalog filters/mutations to send `categoryId`.
  - **Verify:** `pnpm --filter @afritrade/hooks test` confirms malformed payloads throw `ZodError` client-side with zero network calls.

- [ ] **Step 4.2: Build Shared `packages/ui` Components, Optional Local Previews & Sync `DESIGN.md`**
  - **Files:** Create shared presentational components in `packages/ui/src/components/` (`ImageUploader.tsx`, `ContactUnlockGate.tsx`, `FairUseBanner.tsx`, `BidComparisonCard.tsx`, `ReportTicketDrawer.tsx`, `NotificationBell.tsx`, `CategoryBadge.tsx`); optional previews in `design/previews/*.html` via `oil-ui`; update `design/stitch/DESIGN.md`.
  - **Scope:** Pure presentational components (zero data fetching, Rule 19), styled strictly with CSS variable tokens + Tailwind + shadcn/ui + Lucide.
  - **Verify:** `pnpm --filter @afritrade/ui typecheck && pnpm --filter @afritrade/ui lint`.

- [ ] **Step 4.3: Upgrade Auth, Public Marketplace & Public Requirements Feed (`apps/web`)**
  - **Files:** Modify `apps/web/src/app/register/*`, `apps/web/src/app/marketplace/*`, `apps/web/src/config/site.ts`; create `apps/web/src/app/requirements/{page.tsx,[id]/page.tsx}`.
  - **Scope:** Add **Logistics Provider** registration role; update Marketplace & Product Detail to filter by `categoryId`, display `product.category.name`, render 5-photo galleries, mask seller contact details behind `ContactUnlockGate`, and add public Requirements Feed & Detail pages (with photos, `MeasureUnit` badge, "Report a problem" notice, and Bid/Unlock CTA).
  - **Verify:** All pages render via `@afritrade/hooks` with zero direct API calls.

- [ ] **Step 4.4: Build Buyer & Supplier Dashboard Workflows (`apps/web`)**
  - **Files:** Modify/create pages under `apps/web/src/app/(dashboard)/@buyer/*`, `@supplier/*`, and shared dashboard views (`/subscriptions`, `/tickets`, `/notifications`).
  - **Scope:**
    - **Buyer:** Post Requirement (with 5-photo upload & `MeasureUnit`/`Category` selectors), My Requirements list with 4-day expiry countdown warning + **Republish / Renew** button, Bid comparison & **Accept Bid** (one-way → Pay), Confirm Delivery Receipt.
    - **Supplier:** Multi-image Product Create/Edit (`categoryId` dropdown), Open Requirements browser + **Submit Bid** drawer (clearly showing automatic 1-credit buyer contact unlock), Order fulfilment (`PREPARING`, `READY_FOR_PICKUP`), **Logistics Suggestion Picker** (ranked suggestions + corridor-eligible search + 48h countdown).
    - **Shared:** Subscription Plans & Billing page (Free/Basic/Premium comparison, simulated checkout, remaining quota & daily fair-use meter) + Support Tickets thread view.
  - **Verify:** Typecheck, lint, and manual/test walkthrough of Buyer & Supplier flows.

- [ ] **Step 4.5: Build the 4th Dashboard — Logistics Provider (`apps/web/src/app/(dashboard)/@logistics`)**
  - **Files:** Create `apps/web/src/app/(dashboard)/@logistics/{page.tsx,onboarding/page.tsx,fleet/page.tsx,shipments/page.tsx,shipments/[id]/page.tsx}`; update `apps/web/src/app/(dashboard)/layout.tsx` and `apps/web/src/config/site.ts`.
  - **Scope:** Build with `kpi-dashboard-design` + `emil-design-eng`: KPI overview (assigned shipments, active corridors, fleet capacity, KYB status), Business Profile & KYB document upload, Corridor manager (`origin → destination`), Fleet manager (`VehicleType`, quantity, max payload kg), and Assigned Shipments console (accept/decline assignment + status progression `PICKED_UP` → `IN_TRANSIT` → `CUSTOMS` → `DELIVERED`).
  - **Verify:** Run Rule 24 web verification (`lint`, `typecheck`, `test`, `build`).

---

## Phase 5: Admin Console, UI Hardening, Security Audit & Production Gate
**Designated Skills (Rule 21 & Rule 25):** `kpi-dashboard-design`, `break-ui`, `accessibility-compliance`, `ai-debt-detector`, `security-scan`, `e2e-testing-patterns`, `verification-before-completion`

- [ ] **Step 5.1: Build Admin Moderation & Support Tickets Consoles (`apps/admin`)**
  - **Files:** Create `apps/admin/src/app/moderation/page.tsx`, `apps/admin/src/app/tickets/{page.tsx,[id]/page.tsx}`; update `apps/admin` nav/layout.
  - **Scope:** Pending Requirements & `MediaAsset` review queue (approve/reject with reason + `AdminAuditLog`), Support Tickets queue displaying 24h/72h SLA indicators, direct deep-links to linked `Order`/`Requirement`/`Bid`/`Product`/`Shipment`/`User`, admin replies with evidence, and confirmed-report resolution triggering trust demotion check.
  - **Verify:** Admin moderation & ticket actions log to `AdminAuditLog` and invalidate queries cleanly.

- [ ] **Step 5.2: Build Admin Settings, Plans, Reference Data & Logistics Fallback UI (`apps/admin`)**
  - **Files:** Create `apps/admin/src/app/settings/page.tsx`, `apps/admin/src/app/plans/page.tsx`, `apps/admin/src/app/reference-data/page.tsx`; update `apps/admin/src/app/orders/*` and `apps/admin/src/app/logistics/*`.
  - **Scope:** Typed `PlatformSetting` editor, `SubscriptionPlan` CRUD (prices, durations, total quota, 3-stage daily fair-use thresholds `warn/monitor/block`), `Category` (with `sortOrder`), `MeasureUnit`, and `VehicleType` managers, plus Admin Logistics fallback picker (active after 48h window) and audited status override modal.
  - **Verify:** All admin mutations use `@afritrade/hooks` + Zod validation and pass typecheck/lint.

- [ ] **Step 5.3: Pre-Ship UI Stress-Test (`break-ui`) & WCAG 2.2 Accessibility Audit**
  - **Files:** Affected components across `packages/ui`, `apps/web`, `apps/admin`, and `design/stitch/DESIGN.md`.
  - **Scope:** Run `break-ui` across all 4 dashboards and key flows (long titles/emails, 0 items, 5 images, max daily unlock blocked state, expired requirements, narrow mobile screens) + `accessibility-compliance` (keyboard navigation, ARIA roles/labels, contrast, focus management); persist visual taste fixes via `learn-taste` if any arise.
  - **Verify:** Zero overflow/clipping defects and zero critical WCAG 2.2 violations.

- [ ] **Step 5.4: Code Quality (`ai-debt-detector`), Security Audit (`security-scan`) & Full E2E Suite**
  - **Files:** Create/update E2E tests under `test/` / `apps/api/test/` covering full cross-role trade journeys.
  - **Scope:** Audit generated code with `ai-debt-detector`, `security-scan`, and `secrets-scan` (verify zero PII/contact leaks, strict role guards, zero `localStorage` token usage, idempotent unlocks/payments/accepts, no hardcoded limits). Write automated E2E tests for:
    1. Buyer posts Requirement (with photos) → Admin approves → Trusted auto-publish on 5th post.
    2. Supplier upgrades to Basic (mock pay) → Bids on Requirement (auto-unlocks buyer contact, decrements quota) → Buyer accepts bid → Order created & paid (mock) → Seller picks suggested Logistics Provider → Logistics updates `PICKED_UP` → `DELIVERED` → Buyer confirms `COMPLETED`.
    3. Premium 3-stage fair-use ladder (warn@10 → admin alert@15 → hard block@20) + Ticket raised on Order/Product/Shipment.
  - **Verify:** All unit, integration, and E2E tests pass with zero skipped assertions.

- [ ] **Step 5.5: Mandatory Rule 24 Verification Gate & Documentation Sync (Rule 17)**
  - **Files:** Update `docs/product/04-Backend-Schemas.md`, `docs/INFRA.md`, and `docs/openapi.json`.
  - **Scope:** Run `verification-before-completion` + full Rule 24 quality chain and resolve every error before declaring completion:
    1. `pnpm -r lint`
    2. `pnpm -r typecheck`
    3. `pnpm -r test`
    4. `pnpm build`
    5. `bash scripts/verify-prod.sh` (or `pnpm verify:prod`)
  - **Verify:** Every command exits `0` with fresh, verified output and all docs match shipped behavior.
