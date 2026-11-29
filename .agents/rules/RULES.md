---
trigger: always_on
---

# Engineering Rules — AfriTrade Connect MVP (Part 1: Core Domain, Money, Data & Infra)

These are hard constraints, not style preferences. Anything touching money,
payments, or KYC/KYB data follows these without exception. If a rule and a
deadline conflict, the rule wins — raise it, don't route around it.


## 1. Money & Currency

- All monetary amounts are **integers in the currency's minor unit** (kobo for
  NGN, cents for ZAR/USD, pesewas for GHS). Never a float, never a decimal
  column used for arithmetic, anywhere: DB, DTOs, business logic, display
  calculations. Major units are derived only at the final display step.
- An amount is never a bare number. The `Money` shared type
  (`packages/shared/src/types/money.ts`) is `{ amountMinor: integer, currency }`
  and is the only way an amount crosses an API boundary. `currency` is an
  enum of the supported set: `NGN | ZAR | GHS | XOF | USD`.
- Different currencies are never added, compared, or summed. Any cross-currency
  operation is an explicit, named conversion function using a stored rate
  (with source and timestamp). The MVP has no automatic FX; display-only
  conversion, if ever shown, is labelled as indicative.
- Currency math (minor <-> major, formatting, per-currency exponent) happens in
  exactly one shared utility. It is never re-implemented in a frontend component.
- **Every supported currency (NGN, ZAR, GHS, XOF, USD) is fully processable in the
  MVP**, because every payment goes through the simulated provider (§2). No
  currency is "inert" or special-cased. There is no `if (currency === 'NGN')`
  anywhere in business code.
- Each currency's minor-unit exponent is data on the `currencies` table, not a
  constant in code. All five launch currencies use exponent 2, but the shared
  money utility reads the exponent rather than assuming it.
- Storage: DB columns for money are `BigInt` (minor units). The API/domain layer
  uses a safe integer, converted at one boundary that throws if a value is not
  a safe integer. Prisma `Decimal` is not used for money.

## 2. Payments & Ledger

- All payment processing goes through the `PaymentProvider` interface. In the
  MVP **every payment, in every currency, is handled by `MockPaymentProvider`
  and succeeds**: no real money moves, so nothing is blocked per currency. Real
  providers (Paystack, Flutterwave) are later implementations of the same
  interface. Swapping providers must require zero changes to order or ledger code.
- **Provider selection happens in exactly one place**
  (`PaymentsService.providerFor`) using two inputs:
  1. `PAYMENTS_MODE` (env): `simulated` (default) or `live`. In `simulated`,
     the mock handles everything and any live-provider config is ignored.
     Staging and local are never `live` (§9).
  2. `currencies.payment_provider` (data): which provider handles that
     currency once mode is `live`. Going live for a currency is a data change
     plus keys, not a code change; currencies can go live one at a time.
- Everything the mock records is stored exactly as a real provider's result
  would be (reference, status, amount, currency, provider), with
  `provider = MOCK`. At go-live, historical MOCK payments are never rewritten
  or converted: they stay as simulated history and are excluded from real
  reconciliation and real revenue figures (§2, last bullet).
- The mock's default behavior is "always succeeds", for demo reliability.
  Failure, pending, timeout and duplicate-delivery behavior exists only as
  test-time options on the mock, used to exercise the payment state machine.
  It is never reachable from a running environment.
- Provider result handling funnels through one method
  (`PaymentsService.applyProviderResult`). Today the mock calls it
  synchronously; a future provider's webhook calls the same method, so no
  second code path exists to forget about.
- `payment_ledger_entries` is the source of truth for money movement.
  It is **append-only**: no `UPDATE`, no `DELETE`, ever — not in application
  code, not manually in any environment. Corrections are new entries with a reason.
- Any cached/derived totals (e.g. order paid amount) are a cache, updated only
  together with the ledger entry inside one DB transaction.
- Only `PaymentsModule` may write to `payments` or `payment_ledger_entries`.
  No other module imports the payments repository directly.
- Every payment-affecting write uses the provider reference or an equivalent
  idempotency key with a **unique DB constraint** — a retried or duplicated
  callback must be structurally incapable of double-recording a payment.
- Simulated and real money are never mixed in a total. Dashboards, trade-volume
  and revenue figures either exclude `provider = MOCK` payments or show them as
  a clearly labelled separate "simulated" figure. Once any currency is live,
  mixing the two in one number is a bug.
- Cancelling an already-paid order writes a reversing ledger entry
  (`REFUND`, simulated for MOCK). It never edits or deletes the original entry.
- No escrow logic in this phase. Do not model held/released funds beyond the
  deliberate extension points named in `ARCHITECTURE.md`.

## 3. KYC / KYB & Personal Data

- Verification in the MVP is **manual admin approval**. No third-party
  verification API is called or scaffolded.
- Business documents (registration certificates, IDs, etc.) are stored as
  private objects only, and served only via short-lived signed URLs. No public
  URLs, no exceptions.
- Every document access (admin viewing a file) is written to
  `verification_access_logs` — who, what, when.
- Identifying numbers (national ID, company registration number, tax ID) are
  never logged. If de-duplication is needed, store a hash separately from the
  raw value.
- No verification data — not even in redacted form — appears in application
  logs, error messages, or error-tracking breadcrumbs.
- Even though there is no real regulatory exposure at this academic stage,
  the code is written as if there were. Don't build habits you'd have to undo.

## 4. Admin Actions

- Every admin action that changes a user's/organisation's verification status,
  a listing's moderation status, a payment, or a shipment is written to
  `admin_audit_logs` with admin ID, action, target, and reason.
- There is no code path for a manual/direct edit of payment or ledger data
  outside the ledger. A correction is a new ledger entry with a reason.

## 5. Callbacks, Webhooks & External Data

- The mock provider has no inbound webhooks, so no webhook endpoint exists in
  the MVP. The moment a provider with callbacks is enabled, its endpoint must
  verify the signature **before** any payload field is read or processed, and
  store the raw payload as received (`raw_webhook_payload`) before any internal
  mapping happens. Do not add the endpoint before then.
- External provider payloads (payment, logistics, any future integration) are
  never assumed to match an internal shared type. Map explicitly, field by field.

## 6. Logistics

- Logistics is accessed through a `LogisticsProvider` adapter interface. The MVP
  implementation is a **manual/curated** provider: partners are listed by an
  admin and shipment status is updated by hand (admin, and supplier where
  `SCOPE.md` allows).
- No freight/carrier API integration in this phase. Do not scaffold HTTP
  clients, SDKs, or tracking-polling jobs for them.
- Shipment status is a defined state machine (see §12, invalid states). Status
  changes are recorded as an append-only `shipment_events` history, not just an
  overwritten column.

## 7. Multi-Country Design

- Country is **data, not code**. Target countries (Nigeria, South Africa, Ghana)
  are rows/config: supported currencies, tax/ID field labels, phone formats,
  allowed payment capabilities. Adding a country must not require a new
  `if (country === ...)` branch in business logic.
- Country-specific behavior lives behind a single config/strategy lookup, never
  scattered through modules.
- English only in this phase. No i18n framework, but user-facing strings should
  not be concatenated in ways that make later extraction painful.

## 8. Database

- Schema changes only happen through versioned migrations, run as an explicit
  step. No manual schema edits against any environment.
- Every payment- or order-state-affecting operation is wrapped in a DB
  transaction with appropriate row-level locking to prevent concurrent-write
  races (e.g. two simultaneous confirmations of the same order).
- Foreign keys and unique constraints are used to enforce rules the database
  can enforce. Don't rely on application code alone for uniqueness.

## 9. Environments, Secrets & Cost

- **Zero infrastructure cost for this phase.** Free tiers and local/open-source
  tooling only. Any new paid service requires a scope-change conversation first.
- `PAYMENTS_MODE=simulated` is the default and the only value used in this
  phase. No environment holds live payment-provider keys. Boot validation
  rejects `PAYMENTS_MODE=live` unless `NODE_ENV=production` and the keys for
  every provider referenced by a currency row are present. Staging and local
  can never run live, enforced by validation, not by discipline.
- All required environment variables are validated at process boot (fail fast,
  don't fail silently at runtime). See `apps/api/src/config`.
- Secrets are never committed. `.env` is gitignored; `.env.example` holds keys
  with no values.
