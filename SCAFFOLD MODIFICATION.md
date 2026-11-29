# Scaffold Modifications — AfriTrade Connect

Review of `afritrade-connect.zip` against the updated `RULES.md` and `SCOPE.md` (all currencies pay through the simulated provider; real processing switched on per currency at next launch).

**What was checked:** every source file in `apps/api`, `apps/web`, `packages/shared`, and the docs. I installed dependencies and ran what the sandbox allowed:

| Check                                                      | Result                                                                                                                                                                                                                                         |
| ---------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/shared` build, typecheck, lint, tests            | Pass (4/4 tests)                                                                                                                                                                                                                               |
| `apps/web` typecheck                                       | Pass                                                                                                                                                                                                                                           |
| `apps/api` typecheck                                       | **Could not fully run.** The sandbox blocks the Prisma engine download (403), so `prisma generate` fails and every Prisma-typed line errors. Those errors are environmental and are ignored below. One error is **not** Prisma-related: item 1 |
| API/web tests, `next build`, migrations, seed, running app | Not run                                                                                                                                                                                                                                        |

Treat anything below that says "found by reading" as unverified at runtime.

Priority: **P0** fix before building further, **P1** fix this month, **P2** nice to have.

---

## P0 — Must fix

### 1. `KybDecisionDto` does not compile (verified)

`apps/api/src/modules/business-profiles/dto/kyb.dto.ts`: `createZodDto()` cannot be extended when the schema is a discriminated union (TS2509, and a follow-on TS2345 in the controller).
Fix (keeps §10a: Zod-first, one schema): make the schema a single object and enforce the rule in the schema.

```typescript
// packages/shared/src/schemas/business-profile.schema.ts
export const KybDecisionSchema = z
  .object({
    decision: z.enum(["APPROVE", "REJECT"]),
    reason: z.string().trim().min(3).max(500).optional(),
  })
  .refine((d) => d.decision === "APPROVE" || !!d.reason, {
    message: "reason is required to reject",
    path: ["reason"],
  });
```

Then in the service, a `REJECT` without `reason` is already impossible; narrow with a guard clause.

### 2. Admin can bypass payment (found by reading)

`logistics.service.ts` `updateShipment` validates with `canTransition()` over the full table, so an admin calling `PATCH /admin/orders/:id/shipment` with `PAYMENT_CONFIRMED` on a `PAYMENT_PENDING` order marks it paid with no payment. The only guard is a client-side filter in `ShipmentPanel.tsx` (`SYSTEM_DRIVEN`), which is not enforcement.
Fix:

- `packages/shared/src/types/enums.ts`: add `ADMIN_SHIPMENT_TRANSITIONS` (only `PAYMENT_CONFIRMED → LOGISTICS_ASSIGNED → PICKED_UP → IN_TRANSIT → CUSTOMS → DELIVERED`, plus `CANCELLED` from pre-pickup states) and `canAdminTransition()`.
- `logistics.service.ts`: use `canAdminTransition`.
- `ShipmentPanel.tsx`: render from `ADMIN_SHIPMENT_TRANSITIONS`, delete `SYSTEM_DRIVEN`.
- Add the test required by RULES §15.

### 3. Payment flow is not idempotent or race-safe (found by reading)

`payments.service.ts`:

- `pay()` **upserts** `Payment`, overwriting the previous reference, so history is lost and two concurrent clicks both pass the `PAYMENT_PENDING` check and both run.
- `markPaid()` updates unconditionally; it never re-checks that the order is still `PAYMENT_PENDING`.
- There is no ledger; `Payment.status` is the only record.

Fix:

1. New append-only table (see schema below) `PaymentLedgerEntry` with `@@unique([reference, type])`.
2. Rewrite `pay()` / `markPaid()` as one interactive transaction: lock the order row, assert `PAYMENT_PENDING`, create the `Payment`, insert the ledger entry, then move order and shipment together. The unique constraint makes a duplicate structurally impossible.
3. Funnel all provider results through `applyProviderResult(result)` (RULES §2). `pay()` and, later, a webhook both call it.

```typescript
await this.prisma.$transaction(async (tx) => {
  const [locked] = await tx.$queryRaw<
    { status: string }[]
  >`SELECT status FROM "Order" WHERE id = ${orderId} FOR UPDATE`;
  if (locked?.status !== "PAYMENT_PENDING")
    throw new ConflictException("Order is not awaiting payment");
  // create Payment (SUCCESS), insert ledger entry (CHARGE_SUCCEEDED), update order + shipment
});
```

### 4. Money model contradicts the rules (found by reading)

Scaffold: `Decimal(14,2)` columns, decimal **strings** on the wire, float arithmetic in code. Rules: integer minor units, `Money` type, one shared utility. Float use found in:

- `packages/shared/src/types/money.ts`: `multiplyMoney` (`Math.round(Number(x) * 100)`), `formatMoney` (`Number(amount)`)
- `orders.service.ts`: total built from `multiplyMoney` then `Number(...) * 100`
- `dashboard.service.ts`: `Number(totalAmount)`, `Number(unitPrice) * quantity`, rounding in `sum()`
- `paystack.provider.ts`: `Math.round(Number(input.amount) * 100)`
- `catalog.schema.ts`: price is a regex-validated string

**Do this now, not later:** no migration files are committed yet, so changing column types costs code only. After the first migration it becomes a data migration.

Changes:

- `schema.prisma`: `Product.price`, `Order.totalAmount`, `OrderItem.unitPrice`, `Payment.amount` become `BigInt` (rename with a `Minor` suffix, e.g. `priceMinor`). Add `Currency.minorUnitExponent Int @default(2)`.
- `packages/shared`: add `MoneySchema = { amountMinor: z.number().int().nonnegative(), currency: z.string().length(3) }` and a single `money.ts` utility (add, multiply by integer quantity, parse major string to minor, format). Money never added across currencies.
- Replace every DTO price field with `MoneySchema`. Product form parses the user's typed price once, through the shared utility.
- `Money` component in `apps/web/src/components/ui.tsx` takes `{ money }`.
- Seed: `price: Math.round(...)` becomes an integer minor-unit computation.

### 5. Payment routing: `isLive` becomes per-currency provider + mode switch

Today: `Currency.isLive` plus `PAYMENT_PROVIDER` env, with `providerFor(currencyIsLive)` sending non-live currencies to mock. That already makes ZAR/GHS/USD pay via mock, but it is not the design needed for next launch (one global provider, "live" is a boolean).

Changes:

- `schema.prisma`: remove `Currency.isLive`; add `Currency.paymentProvider PaymentProviderType @default(MOCK)`; add `FLUTTERWAVE` to `PaymentProviderType`.
- `env.validation.ts` / `.env.example`: replace `PAYMENT_PROVIDER` with `PAYMENTS_MODE=simulated|live` (default `simulated`); reject `live` unless `NODE_ENV=production` and keys for every referenced provider exist (RULES §9).
- `payments.service.ts`:

```typescript
private providerFor(currency: { paymentProvider: PaymentProviderType }): PaymentProvider {
  if (this.config.get("PAYMENTS_MODE") !== "live") return this.mock;
  return this.registry[currency.paymentProvider];   // one map: MOCK/PAYSTACK/FLUTTERWAVE
}
```

- `payments.service.ts` `verify()`: choose the provider from `payment.provider`, not from a hardcoded Paystack-or-mock ternary.
- `geo.schema.ts` `CurrencySchema`: drop `isLive`, add nothing the UI should branch on.
- `seed/data/reference.ts`: drop `isLive`; seed `paymentProvider: "MOCK"` for all four.
- Seed `upsert` currently does `update: { isLive }`, so re-running it would reset a currency flipped live. Change to `update: {}` for payment fields.

---

## P1 — Fix this month

### 6. UI labels tied to `isLive` / provider

- `supplier/products/new/page.tsx` labels non-live currencies "(simulated)". Remove; show the currency code only.
- Add a public config endpoint (e.g. `GET /config`, `@Public()`) returning `{ paymentsMode: "simulated" | "live" }`, and show one global "Payments are simulated" banner when `simulated`. `site.ts` `demoNotice` is already worded for this; drive its visibility from the endpoint instead of always showing it.
- `orders/[id]/page.tsx`: `provider === "MOCK" ? "Simulated payment" : "Paystack"` hardcodes two providers. Map from a shared `PAYMENT_PROVIDER_LABELS`.
- `site.ts` how-it-works copy says "pay securely"; reword to match a prototype.
- `OrderForm.tsx` and the order page handle `authorizationUrl` redirects; keep that (needed at next launch) but add a test or comment that mock never returns one.

### 7. Dashboards mix simulated and real money

`dashboard.service.ts` counts anything in `PAID` statuses as trade volume/revenue/spend. At next launch, simulated history would be summed with real. Add `provider` to the query and return `{ simulated, real }` per currency, or exclude `MOCK`. Also convert to integer arithmetic (item 4).

### 8. Cancel after payment leaves money in limbo

`CANCELLED` is reachable from `PAYMENT_CONFIRMED` and `LOGISTICS_ASSIGNED`, but nothing reverses the payment. Add a `REFUND` ledger entry (simulated for MOCK) in the same transaction as the cancellation, and show it on the order page.

### 9. Admin audit log and shipment history missing

RULES §4/§6 require them; the scaffold only stores `lastUpdatedBy` and `kybReviewedBy`.

- Tables: `AdminAuditLog(adminId, action, targetType, targetId, reason, createdAt)` and `ShipmentEvent(shipmentId, fromStatus, toStatus, actorId, createdAt)` (append-only).
- Write to them in `LogisticsService.updateShipment`, `BusinessProfilesService.decide`, and partner create/update.
- `BusinessProfilesService.decide` reads then writes without a transaction; use `updateMany where kybStatus = PENDING` and check `count`.

### 10. Supplier sees other suppliers' lines (found by reading)

`orders.service.ts` `toOrderDto` returns every item, supplier name and the buyer's email to anyone who can see the order. `listForSupplier` matches orders with **any** item from the supplier, and `POST /orders` accepts products from several suppliers in one order. A supplier can therefore see competitors' prices.
Either restrict `CreateOrderSchema` to a single supplier per order (simplest, matches the UI which orders one product) or filter `items` by supplier in the supplier view. Also decide whether the buyer's email should be exposed to suppliers.

### 11. Error codes are class names

`common/filters/api-response.filter.ts` sets `code: exception.name` (e.g. `BadRequestException`). RULES §11 requires stable codes. Add an `ApiErrorCode` enum in `packages/shared`, and let services throw with a code (`new BadRequestException({ code: "ORDER_NOT_AWAITING_PAYMENT", message })`); the filter passes it through.

### 12. Shared DTO rule broken

- `apps/web/src/lib/types.ts` hand-types `ProductDto`, `OrderDto`, `PartnerDto`, `BusinessProfileDto`, `DashboardSummary` mirroring the API. Define them as Zod schemas in `packages/shared` and infer types; have `toOrderDto`/`toProductDto` return those types.
- `AuthResult` (`auth.schema.ts`) and `HealthResponse` are hand-written interfaces; make them `z.infer`.
- `ApiSuccess<T>` is an interface; fine, but the error shape should reuse the `ApiErrorCode` enum above.

### 13. Tests required by RULES §15 do not exist

Currently only: shared `enums.spec.ts`, `mock.provider.spec.ts`, `health.controller.spec.ts`. Add: payments service (all four currencies, double-pay, already-paid), order state machine (every allowed and disallowed transition, including the admin table), KYB transitions (including approving an already-approved profile), orders service (mixed currency rejected, totals in minor units). `mock.provider.spec.ts` uses `amount: "100.00"`; update with item 4.

### 14. Docs that disagree with the new decision

- `SCOPE.md`: replace with the provided file (the existing one says "only NGN is live").
- `AGENTS.md`: "Money is a decimal string" must become "integer minor units + currency" and add: "never branch on a currency code; payment routing lives in `PaymentsService.providerFor`".
- `ARCHITECTURE.md` rule 2 ("non-live currency ⇒ mock") and rule 5 ("Decimal in DB, decimal string over the wire") are stale; update with items 4 and 5.
- `README.md` "Where Phase 1 plugs in": Paystack row should say per-currency `payment_provider` + `PAYMENTS_MODE=live` + keys, not "config only". Add a row for Flutterwave per currency and one for webhooks.
- `docs/OPEN_QUESTIONS.md`: record this decision, and the single-supplier-per-order decision from item 10.
- `docs/product/01-PRD.md`, `02-TRD.md`, `04-Backend-Schemas.md`: remove "only NGN functionally processed" and `isLive`; PRD says admin moderates product listings and the scaffold has no moderation endpoint.
- `CONTRIBUTING.md`: add RULES.md to the "read first" list and one-purpose-per-PR.

### 15. `Paystack` adapter must be fixed before it is ever enabled

It is dormant, so not blocking, but: amount via `Number() * 100` (item 4), no exponent per currency, no webhook handling, `verify` swallows non-success statuses as `PENDING`, and it lives in the module providers unconditionally (so a missing key only fails at call time). Either keep it clearly marked "do not enable", or make `PaymentsModule` register it only when `PAYMENTS_MODE=live`.

---

## P2 — Nice to have

- **Auth:** JWT in `localStorage` (`api-client.ts`) is exposed to XSS; acceptable for a demo, note it. The role is read from the token, so a role change doesn't apply until it expires (7d).
- **Rate limit** `POST /orders/:id/pay` and `POST /orders` more tightly than the global 120/min.
- **`ORDER_PLACED`** exists in the enum and state machine but is never used (orders start in `PAYMENT_PENDING`). Keep, but say so in the state-machine comment or remove it.
- **Mixed-currency carts** are rejected; fine for the MVP. Make sure the product page tells the buyer why, and record the limitation in SCOPE (done).
- **Seed prices** use fixed approximate FX (`reference.ts`); label as sample data in the seed output so nobody reads them as rates.
- **No CI.** Add a GitHub Actions workflow running `pnpm typecheck && pnpm lint && pnpm test` (free tier).
- **No committed migrations.** Generate and commit `init` after items 4 and 5, so the first migration already has the right column types. Do not generate it before.
- **Product update** (`catalog.service.ts update`) does not re-check KYB status, and allows changing currency of a product that already has orders (safe because `OrderItem.unitPrice` is a snapshot, but there is no price history).
- **`apps/web`** `RequireRole` is UX only; correct, the API enforces. Keep that comment.
- **Wallet:** none exists, and none is needed. Do not add one.

---

## Schema changes in one place

```prisma
enum PaymentProviderType { MOCK PAYSTACK FLUTTERWAVE }
enum LedgerEntryType { CHARGE_SUCCEEDED REFUND }

model Currency {
  id                String              @id @default(uuid())
  code              String              @unique
  minorUnitExponent Int                 @default(2)
  paymentProvider   PaymentProviderType @default(MOCK)
  // remove: isLive
}

// Money columns: Product.priceMinor, Order.totalAmountMinor,
// OrderItem.unitPriceMinor, Payment.amountMinor  -> BigInt

model PaymentLedgerEntry {          // append-only: no update/delete anywhere
  id         String          @id @default(uuid())
  orderId    String
  paymentId  String
  type       LedgerEntryType
  amountMinor BigInt
  currencyId String
  reference  String
  reason     String?
  createdAt  DateTime        @default(now())
  @@unique([reference, type])
}

model AdminAuditLog {
  id String @id @default(uuid())
  adminId String
  action String
  targetType String
  targetId String
  reason String?
  createdAt DateTime @default(now())
}

model ShipmentEvent {
  id String @id @default(uuid())
  shipmentId String
  fromStatus OrderStatus
  toStatus OrderStatus
  actorId String?
  createdAt DateTime @default(now())
}
```

Enforce "ledger is append-only" in code (only `PaymentsService` writes it, no `update`/`delete` calls) and, if you want it structural, with a Postgres trigger added in the same migration that raises on `UPDATE`/`DELETE`.

## Suggested order of work

1. Items 1, 2 (small, unblock the build and close the payment bypass)
2. Items 4, 5 together, then generate the first migration
3. Item 3 (transactional payments + ledger) with its tests (item 13)
4. Items 6, 7, 8, 9, 10, 11, 12
5. Docs (item 14) in the same PRs as the code they describe, per RULES §17
