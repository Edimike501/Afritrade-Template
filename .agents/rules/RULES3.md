---
trigger: always_on
---

# Engineering Rules — AfriTrade Connect MVP (Part 3: Security, Frontend, Testing & Governance)

## 14. Scope Discipline

- No feature outside `SCOPE.md`'s "In Scope" list is implemented without an
  explicit scope-change conversation first. This applies to the AI coding agent
  as much as to a human contributor — see `AGENTS.md`.
- Real payment processing, escrow, logistics API integration, and anything in
  `SCOPE.md`'s "Out of Scope" list are not scaffolded beyond the deliberate
  extension points named in `ARCHITECTURE.md` (the provider interfaces are the
  extension points).

## 15. Testing

Pragmatic given a one-month solo build, but hard where money and state are involved.

- The payments/ledger module requires unit tests for every state transition,
  plus an integration test for the full order-to-payment-confirmed flow against
  the mock provider and a throwaway DB. This includes: paying every supported
  currency (NGN, ZAR, GHS, USD) successfully, a double-submitted pay request
  producing exactly one ledger entry, and an already-paid order rejecting a
  second payment. No payments-module PR merges without these.
- The mock provider has its own contract tests (including its test-time failure
  and pending options), so a future real provider can be held to the same contract.
- A test asserts that no admin route can move an order into or out of a
  payment state (see §12, state machines).
- Verification (KYB) status transitions (submit → approve/reject) require test
  coverage for every transition, including invalid ones (e.g. approving an
  already-approved submission).
- Order and shipment state machines require a test for every allowed transition
  and for the disallowed ones.
- Pure decision functions (§12) are tested without mocks. Don't skip these —
  they're the cheapest tests in the codebase.

## 16 (amended) Styling stack

- Tailwind + shadcn/ui + Lucide icons (`lucide-react`). Design tokens remain in ONE place as CSS variables mapped into the Tailwind theme.
- Shared components live in packages/ui and never fetch data (3-tier rule, section 19).
- Update ARCHITECTURE.md rule 7 and docs/INFRA.md in the same PR (section 17).
- All UI/UX is built by one person for now but must be **easy for a future team
  to edit**: design tokens (color, spacing, type) in one place, a shared
  component library, no one-off inline styles or magic values in pages.
- A new component is added to the shared library only if it is used (or clearly
  about to be used) more than once.
- Currency/number formatting uses the shared utility from §1, never inline.

## 17. Documentation Stays in Sync With the Build

- Documentation is not a follow-up task. A change that alters architecture,
  schema, scope, infra, or a hard rule updates the relevant doc **in the same
  PR** as the code.
- Which doc, by change type:
  - New/changed table, column, or constraint → `docs/product/04-Backend-Schemas.md`
  - New module, changed data flow, new architectural decision → `ARCHITECTURE.md`
  - New environment variable, deploy step, or infra component → `docs/INFRA.md`
  - Anything touching what's in/out of scope → `SCOPE.md` (flag first, per §14)
  - A new hard constraint or changed practice → `RULES.md` itself
  - A new page/route in a frontend app → the route list in `ARCHITECTURE.md` (API) or the nav in `apps/web/src/config/site.ts` (web)
- A PR that changes behavior covered by an existing doc, without updating that
  doc, is incomplete. Treat a stale doc the same as a failing test.

## 18. Authentication & Token Security Architecture

- **Strict Zero Browser Storage for Tokens:** Access tokens and refresh tokens
  must **never** be stored in `localStorage`, `sessionStorage`, or accessible
  cookies. Storing tokens in HTML5 Web Storage is an immediate security review failure.
- **Short-Lived Access Tokens:** Access tokens are standard JWTs with a maximum
  lifetime of **15 minutes**. They are held strictly **in-memory** within a
  JavaScript closure / application state and transmitted via standard
  `Authorization: Bearer <token>` headers.
- **Revocable Opaque Refresh Tokens:** Refresh tokens are high-entropy,
  cryptographically secure random strings (256-bit entropy via `crypto.randomBytes(32)`).
  They are transmitted **exclusively** via an `HttpOnly`, `SameSite=Strict`,
  `Secure` (in production) cookie scoped strictly to `Path=/api/v1/auth/refresh`.
  The browser only sends this cookie on renewal requests, shielding the rest of the
  API from CSRF exposure.
- **Server-Side Token Caching (Redis) & Hash Storage:**
  - Raw refresh tokens are never persisted in plaintext.
  - The API hashes the refresh token using **SHA-256** and stores the hash in Redis
    alongside session metadata: `{ userId, familyId, userAgent, ipAddress, createdAt }`.
  - Refresh tokens have a strict 7-day TTL in Redis (`auth:token:<tokenHash>` and
    `auth:family:<familyId>`).
- **Refresh Token Rotation (RTR) & Automatic Reuse Detection:**
  - Refresh tokens are strictly single-use. Every invocation of `POST /api/v1/auth/refresh`
    invalidates the old refresh token and issues a new access token and a new refresh token.
  - If a refresh request arrives with an already-spent, revoked, or mismatched token hash
    for a given `familyId`, the system assumes token theft / breach. It **immediately
    purges the entire token family from Redis**, clears the client cookie, and returns
    `AUTH_TOKEN_INVALID` (403 Forbidden), requiring full re-login across all active devices.
- **Cold Reload Session Hydration:**
  - Because access tokens reside in memory only, page reloads wipe JS state.
  - On application boot, the client invokes `POST /api/v1/auth/refresh` with
    `credentials: "include"`. The browser automatically sends the scoped `refreshToken` cookie,
    and the API responds with a fresh in-memory access token and user record.
- **Immediate Revocation on Logout:**
  - `POST /api/v1/auth/logout` deletes the token and its associated family from Redis,
    and instructs the browser to clear the `refreshToken` cookie (`maxAge: 0`).

## 19. Frontend Data Fetching: TanStack React Query & 3-Tier Hook Architecture

- **Strict Ban on Ad-hoc Component Fetching:** UI components (`.tsx`) must
  **never** invoke `api.get`, `api.post`, or ad-hoc custom async wrappers (e.g.
  `useAsync`) directly in component bodies or inline effects. Bypassing the query
  cache creates un-cacheable requests, data tearing, and untestable components.
- **Unidirectional 3-Tier Data Pipeline:** All client network operations strictly
  adhere to the flow:
  `Component (.tsx)` ➔ `Custom Hook (@afritrade/hooks/src/hooks/<domain>.hooks.ts)` ➔ `API Function (@afritrade/hooks/src/api/<domain>.api.ts)` ➔ `API Server (/api/v1/...)`.
- **Domain-Specific Separation:** Hooks and API functions must be organized strictly
  per domain:
  - Hooks: `user.hooks.ts`, `orders.hooks.ts`, `catalog.hooks.ts`, `logistics.hooks.ts`, `kyb.hooks.ts`, `dashboard.hooks.ts`, `geo.hooks.ts`.
  - API functions: `user.api.ts`, `orders.api.ts`, `catalog.api.ts`, `logistics.api.ts`, `kyb.api.ts`, `dashboard.api.ts`, `geo.api.ts`.
- **TanStack React Query as Single State of Server Truth:**
  - Queries handle data caching, background revalidation, stale-while-revalidate,
    and optimistic updates.
  - Mutations handle side effects and must invalidate the relevant query keys on
    success (e.g. `queryClient.invalidateQueries({ queryKey: ['logistics', 'partners'] })`).
- **Backend Test Coverage Requirement:** Every NestJS module in `apps/api/src/modules/`
  must have its own dedicated `.spec.ts` test file testing controllers and services
  under standard, edge, and error conditions.

## 20. Mandatory Mutating Payload Validation (POST, PUT, PATCH)

- **Strict Client-Side Schema Enforcement:** UI components and custom hooks must never transmit raw, unvalidated JSON payloads. In the API layer (`@afritrade/hooks/src/api/<domain>.api.ts`), every function executing a `POST`, `PUT`, or `PATCH` request must parse the input through its canonical Zod schema (`Schema.parse(input)`) from `@afritrade/shared`.
- **Fail-Fast Client Architecture:** Schema parsing throws a `ZodError` immediately on the client if required fields are missing, malformed, or out of range, preventing useless network roundtrips and providing clean, immediate client validation feedback.
- **Backend Pipe Enforcement:** On the NestJS backend, all mutating handlers (`@Post`, `@Put`, `@Patch`) must consume a DTO created via `createZodDto(Schema)` validated through the global `ZodValidationPipe`. Unvalidated bodies or `any`-typed bodies are strictly prohibited.
- **Verification:** Unit tests in `@afritrade/hooks` must verify that mutating API functions reject invalid payloads with `ZodError`.

## 21. Design-first (Stitch) - standing rule
- Any new screen or significant UI change is designed in Stitch and approved BEFORE any implementation code. Source of truth: design/stitch/DESIGN.md.
- No ad-hoc visual decisions in code. A new component must exist in DESIGN.md first.

## 22. Order tracker
- Horizontal stepper now. At the first major launch it becomes map-like.
- Tracker work must keep the status data model (shared ORDER_STATUS_TRANSITIONS) unchanged so the visual can swap without touching logic.

## 23. Scope guard for new admin screens
- Admin "Users" group (Buyers, Suppliers, KYB, KYC placeholder) is DESIGN-ONLY until SCOPE.md is updated. KYC is a non-functional placeholder; no KYC logic, upload, or API.

## 24. Mandatory Post-Implementation Verification & Quality Gates

- **Strict Verification Cycle:** After ANY implementation or modification of code, no matter how small, the full verification chain must be executed and all errors resolved before completing the task, unless explicitly directed otherwise by the user:
  1. **Lint:** `pnpm -r lint`
  2. **Typecheck:** `pnpm -r typecheck` (or `tsc --noEmit` across affected packages)
  3. **Unit & Integration Tests:** `pnpm test` (or `pnpm -r test`)
  4. **Build:** `pnpm build`
  5. **Production Verification Suite:** `bash scripts/verify-prod.sh` (or `pnpm verify:prod`)
- **Fix Errors Immediately:** Any lint errors, compiler/type errors, failing tests, or runtime smoke probe failures surfaced during these verification gates must be actively diagnosed, debugged, and fixed. The agent must never leave failing quality gates or broken builds behind unless specifically instructed otherwise by the user.

