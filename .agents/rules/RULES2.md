---
trigger: always_on
---

# Engineering Rules — AfriTrade Connect MVP (Part 2: API Contracts, Architecture & Versioning)

## 10. API Contracts

- Every DTO crossing the API boundary is defined once in `packages/shared` and
  imported by both `apps/api` and the frontend apps. No duplicate, hand-typed
  interfaces that mirror a backend shape.
- All endpoints are versioned under `/api/v1/`.
- Every response follows the shared `ApiSuccess<T>` / `ApiError` envelope.
  Errors must use a typed, significant `code` from `packages/shared` (`ErrorCode`
  enum in `DOMAIN_ENTITY_REASON` format, e.g. `AUTH_INVALID_CREDENTIALS`), never
  an arbitrary string, generic code ("ERROR", "BAD_REQUEST"), or bare HTTP exception name.

### 10a. Schema-first validation (Zod) — mandatory, not optional

All request/response validation in `packages/shared` is defined **Zod-first**.
This is the only approach used in this codebase.

- **Define the schema, derive the type.** Every DTO starts as a `z.object`
  schema in `packages/shared`. The TypeScript type is inferred
  (`z.infer<typeof Schema>`), never hand-written separately.
- **Bridge into NestJS via `nestjs-zod`.** Backend DTOs extend
  `createZodDto(SomeSchema)`. No `class-validator` decorators on new endpoints.
- **The same schema drives frontend validation** (e.g. React Hook Form's Zod
  resolver) in every frontend app. A validation rule is written once.
- **Money fields use the shared `Money` schema**, not a bare `z.number()`.
- **Reuse and compose, don't duplicate.** Update schemas are built from the
  create schema (`.partial()`, `.pick()`, `.extend()`), never copy-pasted.

```typescript
// packages/shared/src/schemas/create-listing.schema.ts
import { z } from "zod";
import { MoneySchema } from "../types/money";

export const CreateListingSchema = z.object({
  title: z.string().min(3),
  description: z.string(),
  unitPrice: MoneySchema,
  minimumOrderQuantity: z.number().int().positive(),
});
export type CreateListing = z.infer<typeof CreateListingSchema>;
```

```typescript
// apps/api/.../create-listing.dto.ts
import { createZodDto } from "nestjs-zod";
import { CreateListingSchema } from "@shared/schemas/create-listing.schema";

export class CreateListingDto extends createZodDto(CreateListingSchema) {}
```

### 10b. Mandatory Client & Server Payload Validation on Mutations (POST, PUT, PATCH)

Every mutating request (`POST`, `PUT`, `PATCH`) must enforce end-to-end schema validation:

- **Client-Side (API Functions & Hooks):** Every payload sent to the backend must be validated using `SomeSchema.parse(input)` against the canonical Zod schema from `packages/shared` prior to network dispatch. Invalid inputs fail fast on the client with typed validation errors and never trigger wasteful network roundtrips.
- **Server-Side (Controllers & DTOs):** Every mutation endpoint receives input typed with a `createZodDto` class, validated by the global `ZodValidationPipe`. No route handler may accept `any`, `unknown`, or untyped request bodies.
- **Test Requirement:** Unit/integration tests in `@afritrade/hooks` must verify that client-side mutation functions throw `ZodError` when invoked with malformed or invalid payload fields.

## 11. API Design Conventions

- **Resources, not actions.** Paths are nouns (`/listings`, `/orders`,
  `/shipments`), never verbs. The HTTP method encodes the action.
- **One naming style, everywhere.** Collections are plural; a single resource is
  reached by ID (`/orders/{id}`). Pick one term per concept (`supplier`, `buyer`,
  `logistics-partner`) and use it across every endpoint.
- **HTTP methods mean what they say.** GET never mutates state. POST creates or
  triggers non-idempotent processing. PUT replaces. PATCH updates part. DELETE
  removes. GET, PUT, and DELETE must be idempotent. Order creation and payment
  initiation accept an idempotency key so a retried request cannot double-apply.
- **Status codes are the source of truth for outcome.** Never `200 OK` with an
  error in the body. Use 200/201/202/204 and 400/401/403/404/409/422/429 per
  their standard meaning.
- **Errors are structured and consistent**, always inside the shared `ApiError`
  envelope: `code`, human-readable `message`, and for validation failures the
  specific field(s). Error codes are never generic (banned: `"ERROR"`, `"BAD_REQUEST"`,
  `"FAILED"`, or raw HTTP exception names). Every error code follows the
  `DOMAIN_ENTITY_REASON` taxonomy in `SCREAMING_SNAKE_CASE` (e.g.,
  `AUTH_INVALID_CREDENTIALS`, `ORDER_CROSS_CURRENCY_REJECTED`) and is registered in the
  canonical `ErrorCode` enum in `packages/shared`.
- **Query parameters filter; they never act.** `/listings?country=GH&category=grain`
  is correct. `?action=approve` is not permitted.
- **Breaking changes require a conversation, not a silent ship.** Adding an
  optional field is not breaking. Changing a type/meaning or removing a field is
  — that means `/api/v2/` for that endpoint.
- **One consistent format across every endpoint.** camelCase JSON properties, one
  timestamp format (ISO 8601 UTC), one pagination shape, repo-wide. Use the
  canonical types in `packages/shared`.

### 11a. Native URI Versioning & Standard Deprecation Lifecycle

- **Native URI Versioning Over String Concatenation:** `apps/api` must use NestJS
  built-in URI versioning (`app.setGlobalPrefix('api')`, `VersioningType.URI`, `defaultVersion: '1'`).
  Unversioned routes automatically map to `/api/v1/...`. Unversioned system endpoints (e.g. `/api/health`)
  are explicitly decorated with `VERSION_NEUTRAL`.
- **Strict Auth Cookie Path Anchoring:** The refresh token cookie is strictly anchored
  to `Path=/api/v1/auth/refresh`. `AuthController` must remain permanently pinned to `version: '1'`.
  It must NEVER be set to `VERSION_NEUTRAL` or migrated to `/v2` without an end-to-end security review.
  Client applications must always target `/api/v1/auth/*` for refresh and logout.
- **Route-Level Evolutionary Granularity:** Version only what changes. Unchanged endpoints serve
  multiple versions via `@Controller({ path: 'resource', version: ['1', '2'] })`. Breaking endpoints
  split at the controller level (`@Controller({ path: 'resource', version: '2' })`) or method level
  (`@Version('2')`). Controllers remain thin (§13), delegating to shared services and using version-specific
  DTO mappers rather than duplicating domain business logic.
- **Client-Side Version-Aware Endpoints (`@afritrade/hooks`):** Client API functions declare their
  version prefix explicitly (e.g. `client.get('/v1/orders')` vs `client.get('/v2/orders')`). Domain hooks
  isolate UI components from API version bumps (`Component ➔ Hook ➔ API Function`).
- **IETF Deprecation Lifecycle Standard:** Any v1 endpoint superseded by a v2 endpoint MUST be
  decorated with `@DeprecatedEndpoint({ sunsetDate: string, successorPath: string })`. The global
  `DeprecationInterceptor` automatically attaches standard IETF headers to responses:
  `Deprecation: true`, `Sunset: <RFC 1123 / ISO Date>`, and `Link: <{successorPath}>; rel="successor-version"`.

## 12. Code Quality Standards

- **Guard clauses over nesting.** Check preconditions (auth, existence,
  permission, verification status) first and return/throw early. Keep the main
  path at the top level.
- **Name by meaning, not shape.** Avoid `data`, `result`, `item`, `obj` where a
  concrete name exists — `pendingOrder`, `approvedSupplier`, `shipmentEvent`.
- **External providers stay behind a boundary.** Payment, logistics, and any
  future integration: convert provider data into internal types at one entry
  point, and never let provider field names leak beyond it.
- **Make invalid states unrepresentable.** Don't default to all-optional
  fields. Model real states as distinct types: an `ApprovedSupplier` always has
  a reviewer, decision, and timestamp; an order/shipment status is a closed union
  with an explicit transition table, not a free string. Payment-driven transitions (`PAYMENT_PENDING` →
  `PAYMENT_CONFIRMED`) are reachable only from `PaymentsService`; the admin
  shipment endpoint validates against a separate, smaller
  `ADMIN_SHIPMENT_TRANSITIONS` table, enforced on the server. Hiding a button in
  the UI is not enforcement.
- **Separate decisions from side effects.** Business rules (can this supplier
  list? can this order be paid? is this transition allowed?) live in pure
  functions testable without the DB or any provider. Side effects (ledger writes,
  emails, notifications) happen only after the decision is made.
- **Errors carry a message and a significant code, never just a string.** "Something went
  wrong" or generic codes are not acceptable anywhere. Every failure condition must have a
  distinct code from `ErrorCode` in `packages/shared` so debugging, client error handling,
  and log tracing are immediate and unambiguous. Log enough context to investigate — but per
  §3, never verification data or identifying numbers.
- **One purpose per PR.** A payments-module change, a refactor, a migration, and
  a frontend update are separate PRs. Split before opening if a change spans
  more than one.

## 13. NestJS Architecture & Request Pipeline

### Module structure

- Every feature is a module: a controller, a service, and the module file wiring
  them together — matching the module list in `ARCHITECTURE.md` (the modular
  monolith's seven domain modules).
- A module not imported into `AppModule` (directly or via another module) is
  unreachable. Check this before assuming a new module is "wired up."
- Generate modules/controllers/services via the Nest CLI
  (`nest g module|controller|service|resource`) — don't hand-roll boilerplate.
- Modules talk to each other only through exported services, never by reaching
  into another module's repository or tables. This is what keeps the monolith
  splittable later.

### Controllers

- Controllers are thin: receive the request, delegate to the service, return the
  result. No business logic in a controller.
- Static routes are declared before dynamic ones in the same controller
  (`/orders/mine` before `/orders/:id`).
- Read input via `@Query()`, `@Param()`, `@Body()` — never leave a body parameter
  typed `any`; it must be a Zod-derived DTO (§10a).

### DTOs — create/update relationship

- An update DTO is derived from its create schema by transformation
  (`CreateXSchema.partial()`), never hand-duplicated.

### Dependency injection

- Never instantiate a service with `new Service()` in application code. Inject
  via the constructor.
- Every injectable class is decorated `@Injectable()` and registered in its
  module's `providers`. Treat a missing decorator as a review checkpoint.
- Providers (`PaymentProvider`, `LogisticsProvider`) are bound by injection
  token, so swapping the mock for a real implementation is a one-line module
  change.

### Request pipeline — use each layer for its actual purpose

- **Middleware**: logging and request reshaping only — never access control.
- **Guards**: authentication and role checks (buyer / supplier / admin), run
  just before the handler. Admin and user auth are distinct guards.
- **Pipes**: parsing/coercion (`ParseUUIDPipe`, etc.). Validation is handled by
  the Zod/`nestjs-zod` pipeline per §10a, not by any other approach.
- **Interceptors**: shape the response into the shared `ApiSuccess<T>` envelope
  in one place.
- **Exception filters**: own error formatting.

### Errors

- Throw Nest's built-in exceptions or custom domain exceptions containing an explicit
  `ErrorCode` instead of returning `null` or a bare error object from a service.
- One exception filter (`ApiResponseFilter`) maps all exceptions into the shared `ApiError`
  envelope. Unhandled exceptions or standard Nest exceptions must be mapped to specific
  `ErrorCode` values — raw exception names (like `BadRequestException` or `HttpException`)
  must never leak to the client as error codes.
