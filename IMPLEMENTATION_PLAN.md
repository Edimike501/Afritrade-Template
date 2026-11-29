# AfriTrade Connect — Master Implementation Plan

> **Scope & Context**: Single source of truth implementation plan reconciling [SCAFFOLD MODIFICATION.md](file:///Users/okaforfavour/Documents/GitHub/afritrade-connect/SCAFFOLD%20MODIFICATION.md), establishing a strict Swagger/OpenAPI documentation-as-code policy, instituting tight coupling with Jest and GitHub Actions CI/CD (lint, typecheck, unit tests, ephemeral-branch integration tests, smoke tests, and fast-forward production releases), and decoupling the admin portal from `apps/web` into a standalone Next.js application at `apps/admin`.

---

## 1. Executive Summary & Core Pillars

This plan coordinates four foundational engineering pillars for AfriTrade Connect:

1. **Scaffold Modifications Remediation**: Eliminating build blockers (P0), closing security/financial loopholes (admin shipment payment bypass, race conditions in payments), shifting from floating/decimal strings to an append-only `PaymentLedgerEntry` and integer minor-unit `BigInt` money model, and updating multi-currency simulated routing across all canonical docs.
2. **OpenAPI / Swagger Documentation-First Policy**: Automating API contract documentation so no PR merges with undocumented endpoints. NestJS controllers, Zod-derived DTOs (`nestjs-zod`), and `@nestjs/swagger` continuously emit `openapi.json` and serve interactive Swagger UI at `/api/docs`.
3. **Jest, Testing & Ephemeral CI/CD Pipeline**: Establishing tight coupling across linting (`eslint`), typechecking (`tsc`), unit tests (`jest`), integration tests against ephemeral Neon PostgreSQL branches (`test:integration`), production build verification (`verify:prod`), and a single GitHub Actions workflow (`.github/workflows/ci.yml`) managing staging deployments, smoke tests, and manual production releases with Git fast-forward.
4. **Standalone Admin Application (`apps/admin`)**: Decoupling the operations portal from `apps/web/src/app/admin` into an independent Next.js application at `apps/admin` (Port 3031), isolating administrative capabilities from the buyer/supplier marketplace (Port 3030).

```mermaid
flowchart TD
    subgraph Architecture["AfriTrade Connect Architecture"]
        WEB["apps/web (Port 3030)\nBuyers & Suppliers Marketplace"]
        ADMIN["apps/admin (Port 3031)\nPlatform Operations & KYB/Logistics"]
        API["apps/api (Port 4040)\nNestJS Modular Monolith + Swagger"]
        SHARED["packages/shared\nTypeScript Enums, Zod Schemas, DTOs, Money Math, State Machines"]
        UI["packages/ui\nShared UI Components, Design System, API Client & Auth Guards"]
        DB[(PostgreSQL\nPrisma ORM)]

        WEB -->|REST /api/v1| API
        ADMIN -->|REST /api/v1| API
        API --> DB
        SHARED -.->|Shared types & validation| WEB
        SHARED -.->|Shared types & validation| ADMIN
        SHARED -.->|DTOs & validation| API
        UI -.->|Components & API Client| WEB
        UI -.->|Components & API Client| ADMIN
    end
```

---

## 2. Pillar 1: Scaffold Modifications & Documentation Synchronization

### 2.1 Audit & Issue Categorization

| Priority | Item                                               | Component                                                   | Root Problem                                                                                                                  | Corrective Action                                                                                                                                                                                          |
| -------- | -------------------------------------------------- | ----------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **P0**   | 1. `KybDecisionDto` fails compilation              | `apps/api`, `packages/shared`                               | `createZodDto()` fails with TS2509 on `z.discriminatedUnion`.                                                                 | Refactor [business-profile.schema.ts](file:///Users/okaforfavour/Documents/GitHub/afritrade-connect/packages/shared/src/schemas/business-profile.schema.ts) into a single object with `.refine()`.         |
| **P0**   | 2. Admin payment bypass                            | `logistics.service.ts`, `packages/shared`                   | Admin calling `PATCH /admin/orders/:id/shipment` with `PAYMENT_CONFIRMED` marks unpaid order as paid. Client-side guard only. | Introduce `ADMIN_SHIPMENT_TRANSITIONS` in [enums.ts](file:///Users/okaforfavour/Documents/GitHub/afritrade-connect/packages/shared/src/types/enums.ts) disallowing payment transitions; enforce on server. |
| **P0**   | 3. Payment race condition & missing ledger         | `payments.service.ts`, `schema.prisma`                      | `pay()` upserts `Payment`, overwriting reference; no row-locking; no ledger; concurrent calls double-process.                 | Refactor `pay()` to interactive transaction with `SELECT ... FOR UPDATE` lock on `Order`; add append-only `PaymentLedgerEntry` with `@@unique([reference, type])`.                                         |
| **P0**   | 4. Floating-point money arithmetic                 | `schema.prisma`, `packages/shared`, domain services         | Decimal columns, decimal strings, and `Number(...) * 100` float conversions across the codebase.                              | Switch DB money columns to `BigInt` (minor units e.g. `priceMinor`); use shared `Money` object `{ amountMinor, currency }`; zero float arithmetic.                                                         |
| **P0**   | 5. Hardcoded `isLive` payment routing              | `schema.prisma`, `payments.service.ts`, `env.validation.ts` | `Currency.isLive` conflates environment mode with currency support.                                                           | Remove `isLive`; add `Currency.paymentProvider` enum (`MOCK`, `PAYSTACK`, `FLUTTERWAVE`); add `PAYMENTS_MODE=simulated\|live`.                                                                             |
| **P1**   | 6. UI labels tied to `isLive`                      | `apps/web`, `site.ts`                                       | Non-live currencies labeled "(simulated)" inline.                                                                             | Remove inline label; expose `@Public()` `GET /api/v1/config` returning `{ paymentsMode }`; drive global banner.                                                                                            |
| **P1**   | 7. Dashboards mix simulated and real money         | `dashboard.service.ts`                                      | Trade volume sums all paid orders regardless of mock provider.                                                                | Query separates `{ simulated, real }` per currency; convert to integer minor-unit sums.                                                                                                                    |
| **P1**   | 8. Post-payment cancellation leaves money in limbo | `orders.service.ts`, `payments.service.ts`                  | Cancelling paid order does not reverse payment record.                                                                        | Write reversing `REFUND` ledger entry in transaction during cancellation.                                                                                                                                  |
| **P1**   | 9. Missing admin audit logs and shipment events    | `apps/api`, `schema.prisma`                                 | Audit trail required by RULES §4/§6 is missing.                                                                               | Add append-only `AdminAuditLog` and `ShipmentEvent` models; wire to logistics, KYB, and partner updates.                                                                                                   |
| **P1**   | 10. Supplier visibility into competing lines       | `orders.service.ts`                                         | Multi-supplier orders reveal items and buyer info across suppliers.                                                           | Enforce single-supplier constraint per order in `CreateOrderSchema`.                                                                                                                                       |
| **P1**   | 11. Error codes are exception class names          | `api-response.filter.ts`                                    | Exceptions emit `BadRequestException` instead of stable error codes.                                                          | Introduce `ApiErrorCode` enum in `@afritrade/shared`; pass codes through exception filter.                                                                                                                 |
| **P1**   | 12. Hand-typed DTOs in frontends                   | `apps/web/src/lib/types.ts`                                 | Frontends re-declare DTO interfaces manually.                                                                                 | Infer all frontend and backend DTO types directly from `@afritrade/shared` Zod schemas.                                                                                                                    |
| **P1**   | 13. Missing test coverage                          | `apps/api`, `packages/shared`                               | Critical payment, state machine, and KYB transition tests missing.                                                            | Implement mandatory unit and integration test suites per RULES §15.                                                                                                                                        |
| **P1**   | 14. Documentation discrepancies                    | Root & `docs/` markdown files                               | Docs describe old NGN-only live model and single web app.                                                                     | Update all canonical documentation files (see §2.2).                                                                                                                                                       |
| **P1**   | 15. Dormant Paystack adapter cleanup               | `payments/providers/paystack.provider.ts`                   | Float math, unhandled webhooks, unconditionally registered provider.                                                          | Register Paystack adapter conditionally only when `PAYMENTS_MODE=live`.                                                                                                                                    |
| **P2**   | 16. First database migration                       | `apps/api/prisma/migrations`                                | No migration files committed.                                                                                                 | Run `pnpm migrate:dev --name init` after schema types are finalized.                                                                                                                                       |

---

### 2.2 Canonical Documentation Updates Mapping

```
DOCUMENTATION MATRIX
├── SCOPE.md                         <- Replace with canonical multi-currency simulated scope & standalone admin app
├── AGENTS.md                        <- Update money rule (BigInt minor units), OpenAPI policy, standalone admin app
├── ARCHITECTURE.md                  <- 3-app architecture (web, admin, api), BigInt money, OpenAPI /api/docs
├── README.md                        <- Monorepo structure, ports (3030, 3031, 4040), test & CI commands
├── CONTRIBUTING.md                  <- RULES.md enforcement, 1-purpose PRs, test & doc coverage requirements
├── docs/INFRA.md                    <- Vercel deployment for apps/admin alongside apps/web; Neon & Render setup
├── docs/OPEN_QUESTIONS.md           <- Record resolution of Question 3 (two web apps) & single-supplier cart decision
├── docs/product/01-PRD.md           <- Decoupled admin app, simulated multi-currency payments, OpenAPI docs
├── docs/product/02-TRD.md           <- Technical requirements for BigInt money, append-only ledger, admin transitions
└── docs/product/04-Backend-Schemas.md<- Complete Prisma schema update (BigInt, PaymentLedgerEntry, AdminAuditLog, ShipmentEvent)
```

---

### 2.3 Consolidated Database Schema Updates

The Prisma schema at [apps/api/prisma/schema.prisma](file:///Users/okaforfavour/Documents/GitHub/afritrade-connect/apps/api/prisma/schema.prisma) and documentation at [docs/product/04-Backend-Schemas.md](file:///Users/okaforfavour/Documents/GitHub/afritrade-connect/docs/product/04-Backend-Schemas.md) must reflect these exact definitions:

```prisma
enum Role {
  BUYER
  SUPPLIER
  ADMIN
}

enum KybStatus {
  NOT_SUBMITTED
  PENDING
  APPROVED
  REJECTED
}

enum OrderStatus {
  ORDER_PLACED
  PAYMENT_PENDING
  PAYMENT_CONFIRMED
  LOGISTICS_ASSIGNED
  PICKED_UP
  IN_TRANSIT
  CUSTOMS
  DELIVERED
  CANCELLED
}

enum PaymentProviderType {
  MOCK
  PAYSTACK
  FLUTTERWAVE
}

enum PaymentStatus {
  PENDING
  SUCCESS
  FAILED
}

enum LedgerEntryType {
  CHARGE_SUCCEEDED
  REFUND
}

model Country {
  id         String            @id @default(uuid())
  name       String            @unique
  isoCode    String            @unique // "NG", "ZA", "GH"
  users      User[]
  businesses BusinessProfile[]
  createdAt  DateTime          @default(now())
}

model Currency {
  id                String              @id @default(uuid())
  code              String              @unique // "NGN", "ZAR", "GHS", "USD"
  minorUnitExponent Int                 @default(2)
  paymentProvider   PaymentProviderType @default(MOCK)
  products          Product[]
  orders            Order[]
  payments          Payment[]
  ledgerEntries     PaymentLedgerEntry[]
}

model User {
  id              String           @id @default(uuid())
  email           String           @unique
  passwordHash    String
  fullName        String
  role            Role
  countryId       String
  country         Country          @relation(fields: [countryId], references: [id])
  businessProfile BusinessProfile?
  ordersPlaced    Order[]          @relation("BuyerOrders")
  createdAt       DateTime         @default(now())
  updatedAt       DateTime         @updatedAt
}

model BusinessProfile {
  id              String    @id @default(uuid())
  userId          String    @unique
  user            User      @relation(fields: [userId], references: [id])
  businessName    String
  countryId       String
  country         Country   @relation(fields: [countryId], references: [id])
  contactPhone    String?
  kybStatus       KybStatus @default(NOT_SUBMITTED)
  kybReviewedBy   String?   // admin user id
  kybReviewedAt   DateTime?
  kybRejectReason String?
  products        Product[]
  createdAt       DateTime  @default(now())

  @@index([kybStatus])
}

model Product {
  id                String          @id @default(uuid())
  businessProfileId String
  businessProfile   BusinessProfile @relation(fields: [businessProfileId], references: [id])
  name              String
  description       String
  category          String
  priceMinor        BigInt          // Integer minor units (e.g. kobo, cents)
  currencyId        String
  currency          Currency        @relation(fields: [currencyId], references: [id])
  imageUrl          String?
  isActive          Boolean         @default(true)
  orderItems        OrderItem[]
  createdAt         DateTime        @default(now())

  @@index([category])
  @@index([isActive, createdAt])
}

model Order {
  id               String               @id @default(uuid())
  buyerId          String
  buyer            User                 @relation("BuyerOrders", fields: [buyerId], references: [id])
  status           OrderStatus          @default(PAYMENT_PENDING)
  currencyId       String
  currency         Currency             @relation(fields: [currencyId], references: [id])
  totalAmountMinor BigInt               // Integer minor units
  items            OrderItem[]
  payment          Payment?
  shipment         Shipment?
  ledgerEntries    PaymentLedgerEntry[]
  createdAt        DateTime             @default(now())
  updatedAt        DateTime             @updatedAt

  @@index([buyerId])
  @@index([status])
}

model OrderItem {
  id             String  @id @default(uuid())
  orderId        String
  order          Order   @relation(fields: [orderId], references: [id], onDelete: Cascade)
  productId      String
  product        Product @relation(fields: [productId], references: [id])
  quantity       Int
  unitPriceMinor BigInt  // Snapshot at order creation in minor units
}

model Payment {
  id            String               @id @default(uuid())
  orderId       String               @unique
  order         Order                @relation(fields: [orderId], references: [id], onDelete: Cascade)
  provider      PaymentProviderType  @default(MOCK)
  reference     String               @unique
  status        PaymentStatus        @default(PENDING)
  amountMinor   BigInt               // Integer minor units
  currencyId    String
  currency      Currency             @relation(fields: [currencyId], references: [id])
  ledgerEntries PaymentLedgerEntry[]
  createdAt     DateTime             @default(now())
}

model PaymentLedgerEntry {
  id          String          @id @default(uuid())
  orderId     String
  order       Order           @relation(fields: [orderId], references: [id])
  paymentId   String
  payment     Payment         @relation(fields: [paymentId], references: [id])
  type        LedgerEntryType
  amountMinor BigInt
  currencyId  String
  currency    Currency        @relation(fields: [currencyId], references: [id])
  reference   String
  reason      String?
  createdAt   DateTime        @default(now())

  @@unique([reference, type])
}

model LogisticsPartner {
  id              String     @id @default(uuid())
  name            String
  countryCoverage String[]   // ISO codes: ["NG", "ZA", "GH"]
  contactEmail    String?
  contactPhone    String?
  notes           String?
  isActive        Boolean    @default(true)
  shipments       Shipment[]
  createdAt       DateTime   @default(now())
}

model Shipment {
  id                 String            @id @default(uuid())
  orderId            String            @unique
  order              Order             @relation(fields: [orderId], references: [id], onDelete: Cascade)
  logisticsPartnerId String?
  logisticsPartner   LogisticsPartner? @relation(fields: [logisticsPartnerId], references: [id])
  status             OrderStatus       @default(PAYMENT_PENDING)
  lastUpdatedBy      String?           // admin user id
  events             ShipmentEvent[]
  updatedAt          DateTime          @updatedAt
  createdAt          DateTime          @default(now())
}

model ShipmentEvent {
  id         String      @id @default(uuid())
  shipmentId String
  shipment   Shipment    @relation(fields: [shipmentId], references: [id], onDelete: Cascade)
  fromStatus OrderStatus
  toStatus   OrderStatus
  actorId    String?
  createdAt  DateTime    @default(now())
}

model AdminAuditLog {
  id         String   @id @default(uuid())
  adminId    String
  action     String   // e.g. "KYB_APPROVE", "UPDATE_SHIPMENT", "PARTNER_DEACTIVATE"
  targetType String   // e.g. "BUSINESS_PROFILE", "ORDER", "LOGISTICS_PARTNER"
  targetId   String
  reason     String?
  createdAt  DateTime @default(now())
}
```

---

## 3. Pillar 2: Strict OpenAPI / Swagger Documentation-First Policy

To maintain zero drift between the backend API and external/internal documentation, all development must adhere to the following specification.

### 3.1 Policy & Rules Additions (`RULES.md` & `AGENTS.md`)

```markdown
### 10b. OpenAPI / Swagger Documentation-As-Code (Mandatory)

1. Every endpoint must be decorated with:
   - `@ApiTags('Tag')` matching the resource module.
   - `@ApiOperation({ summary, description })`.
   - Explicit response types via `@ApiResponse({ status, type: SomeDto })`.
2. Every DTO must use `createZodDto(SomeSchema)` so Swagger decorators are generated automatically via `patchNestJsSwagger()`.
3. Spec Generation: `pnpm run openapi:generate` outputs `docs/openapi.json` at process build time.
4. Interactive UI: The API exposes interactive Swagger documentation at `/api/docs`.
5. Ingest Compatibility: The exported `openapi.json` is formatted for direct ingestion into Mintlify, GitBook, and SwaggerHub.
6. Documentation Gate: A PR adding or modifying an endpoint without generating the updated `docs/openapi.json` will be rejected by CI (`git diff --exit-code docs/openapi.json`).
```

### 3.2 Technical Implementation

#### Step 1: Install `@nestjs/swagger`

```bash
pnpm --filter api add @nestjs/swagger
```

#### Step 2: Bootstrap Swagger & `patchNestJsSwagger` in `apps/api/src/main.ts`

```typescript
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import { patchNestJsSwagger } from "nestjs-zod";

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  // Patch nestjs-zod to bridge Zod schemas into OpenAPI components
  patchNestJsSwagger();

  const config = new DocumentBuilder()
    .setTitle("AfriTrade Connect API")
    .setDescription("Intra-African B2B Trade & Logistics Platform API")
    .setVersion("1.0.0")
    .addBearerAuth()
    .addTag("auth", "Authentication and Token Issuance")
    .addTag("catalog", "Marketplace and Product Catalog")
    .addTag("orders", "Order Creation and State Lifecycle")
    .addTag("payments", "Payment Processing & Ledger Inquiries")
    .addTag("logistics", "Curated Logistics Partners & Shipments")
    .addTag("business-profiles", "Supplier KYB Verification")
    .addTag("dashboard", "Role-scoped Platform Metrics")
    .build();

  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup("api/docs", app, document, {
    swaggerOptions: { persistAuthorization: true },
  });

  await app.listen(process.env.PORT ?? 4040);
}
```

#### Step 3: Headless CLI Generator `apps/api/src/scripts/generate-openapi.ts`

```typescript
import { NestFactory } from "@nestjs/core";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import { patchNestJsSwagger } from "nestjs-zod";
import * as fs from "fs";
import * as path from "path";
import { AppModule } from "../app.module";

async function generate() {
  patchNestJsSwagger();
  const app = await NestFactory.create(AppModule, { logger: false });

  const config = new DocumentBuilder()
    .setTitle("AfriTrade Connect API")
    .setDescription("Intra-African B2B Trade & Logistics Platform API")
    .setVersion("1.0.0")
    .addBearerAuth()
    .build();

  const document = SwaggerModule.createDocument(app, config);
  const outputPath = path.resolve(process.cwd(), "../../docs/openapi.json");
  fs.writeFileSync(outputPath, JSON.stringify(document, null, 2), "utf-8");
  console.log(`✓ OpenAPI specification exported to ${outputPath}`);

  await app.close();
  process.exit(0);
}

generate().catch((err) => {
  console.error("Failed to generate OpenAPI spec:", err);
  process.exit(1);
});
```

---

## 4. Pillar 3: Tight Coupling with Jest, Testing & CI/CD Pipeline

### 4.1 Scripts Configuration

#### Workspace Root `package.json`

```json
{
  "scripts": {
    "dev": "turbo run dev",
    "build": "turbo run build",
    "lint": "turbo run lint",
    "typecheck": "turbo run typecheck",
    "test": "turbo run test",
    "test:integration": "pnpm --filter api run test:integration",
    "openapi:generate": "pnpm --filter api run openapi:generate",
    "verify:prod": "node scripts/ci/verify-prod.mjs",
    "smoke-test": "node scripts/ci/smoke-test.mjs",
    "migrate:dev": "pnpm --filter api run migrate:dev",
    "migrate:deploy": "pnpm --filter api run migrate:deploy",
    "seed": "pnpm --filter api run seed",
    "clean": "node scripts/clean.mjs",
    "format": "prettier --write \"**/*.{ts,tsx,md,json}\""
  }
}
```

#### Package-Level Scripts

- `packages/shared/package.json`: `"test": "jest --passWithNoTests"`
- `apps/api/package.json`:
  ```json
  "scripts": {
    "test": "jest --config jest.config.ts --passWithNoTests",
    "test:integration": "jest --config jest-integration.config.ts --runInBand",
    "openapi:generate": "tsx src/scripts/generate-openapi.ts"
  }
  ```
- `apps/web/package.json`: `"test": "jest --passWithNoTests"`
- `apps/admin/package.json`: `"test": "jest --passWithNoTests"`

---

### 4.2 Test Suite Matrix (RULES §15 Compliance)

1. **Money Unit Math (`packages/shared/src/types/money.spec.ts`)**:
   - `formatMoney()` formats kobo/cents into display strings with correct currency symbols and decimal places.
   - `parseMajorToMinor()` handles fractional amounts without floating-point artifacts.
   - Adding or comparing values with differing currencies throws an explicit error.
2. **Order Lifecycle State Machine (`packages/shared/src/types/enums.spec.ts`)**:
   - Asserts every allowed transition in `ORDER_STATUS_TRANSITIONS`.
   - Asserts every allowed transition in `ADMIN_SHIPMENT_TRANSITIONS`.
   - Verifies that `ADMIN_SHIPMENT_TRANSITIONS` forbids transitioning from `PAYMENT_PENDING` to `PAYMENT_CONFIRMED`.
3. **Payments & Append-Only Ledger (`apps/api/src/modules/payments/payments.service.spec.ts`)**:
   - Successful mock payment processing for all 4 launch currencies (NGN, ZAR, GHS, USD).
   - Double-submitting the same order payment rejects with `ConflictException`.
   - Re-paying an already confirmed order throws `ConflictException`.
   - Idempotency key duplication produces exactly one payment record and one ledger entry.
   - Post-payment order cancellation generates an append-only `REFUND` ledger entry.
4. **KYB Transition Integrity (`apps/api/src/modules/business-profiles/business-profiles.service.spec.ts`)**:
   - Valid submission sets state to `PENDING`.
   - Approving an already `APPROVED` submission throws `ConflictException`.
   - Rejecting without a reason string fails validation.
5. **Single-Supplier Order Constraint (`apps/api/src/modules/orders/orders.service.spec.ts`)**:
   - Multi-supplier carts throw `BadRequestException`.
   - Mixed-currency carts throw `BadRequestException`.

---

### 4.3 GitHub Actions CI/CD Pipeline (`.github/workflows/ci.yml`)

```yaml
name: CI & Deploy

on:
  push:
    branches: [feature/**, staging]
  pull_request:
    types: [opened, reopened, synchronize]
  workflow_dispatch:
    inputs:
      promote_to_main:
        description: "Promote staging -> production"
        type: boolean
        default: false
      confirm:
        description: 'Type "DEPLOY" to confirm you mean to promote to production'
        type: string
        required: true

concurrency:
  group: ${{ github.event_name == 'workflow_dispatch' && 'production-promote' || format('{0}-{1}-{2}', github.workflow, github.event_name, github.head_ref || github.ref) }}
  cancel-in-progress: ${{ github.event_name == 'pull_request' || startsWith(github.ref, 'refs/heads/feature/') }}

permissions:
  contents: read

jobs:
  checks:
    name: Lint, Typecheck, Unit Tests & OpenAPI Spec Sync
    if: github.event_name == 'push' || github.event_name == 'pull_request'
    runs-on: ubuntu-latest
    permissions:
      contents: read
      pull-requests: read
    outputs:
      api_changed: ${{ steps.filter.outputs.api }}
      web_changed: ${{ steps.filter.outputs.web }}
      admin_changed: ${{ steps.filter.outputs.admin }}
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0

      - name: Detect changed apps
        id: filter
        uses: dorny/paths-filter@v3
        with:
          base: ${{ github.event_name == 'push' && github.ref == 'refs/heads/staging' && github.event.before || '' }}
          ref: ${{ github.sha }}
          filters: |
            shared: &shared
              - 'packages/shared/**'
            api:
              - *shared
              - 'apps/api/**'
            web:
              - *shared
              - 'apps/web/**'
            admin:
              - *shared
              - 'apps/admin/**'

      - uses: pnpm/action-setup@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
          cache: "pnpm"

      - run: pnpm install --frozen-lockfile
      - run: pnpm run lint
      - run: pnpm run typecheck
      - run: pnpm test

      - name: Verify OpenAPI specification is up to date
        if: steps.filter.outputs.api == 'true'
        run: |
          pnpm run openapi:generate
          git diff --exit-code docs/openapi.json || {
            echo "::error::docs/openapi.json is out of sync. Run 'pnpm run openapi:generate' and commit the changes."
            exit 1
          }

      - name: Generate smoke test environments (sandbox/dummy keys)
        run: |
          cat << 'EOF' > apps/api/.env.smoke
          NODE_ENV=production
          PORT=4040
          CORS_ORIGINS=http://localhost:3030,http://localhost:3031
          DATABASE_URL=postgresql://postgres:postgres@localhost:5432/afritrade_smoke?schema=public
          JWT_ACCESS_SECRET=smoke-test-jwt-secret-minimum-32-chars-long
          PAYMENTS_MODE=simulated
          RENDER_GIT_COMMIT=${{ github.sha }}
          EOF

          cat << 'EOF' > apps/web/.env.smoke
          NEXT_PUBLIC_API_URL=http://localhost:4040
          NEXT_PUBLIC_APP_ENV=smoke
          EOF

          cat << 'EOF' > apps/admin/.env.smoke
          NEXT_PUBLIC_API_URL=http://localhost:4040
          NEXT_PUBLIC_APP_ENV=smoke
          EOF

      - name: Verify production builds & runtime boots
        run: pnpm verify:prod --quick

  integration:
    name: Integration Tests (ephemeral Neon branch)
    needs: checks
    if: needs.checks.outputs.api_changed == 'true'
    runs-on: ubuntu-latest
    permissions:
      contents: read
      pull-requests: write
    env:
      NEON_BRANCH: ci/${{ github.run_id }}-${{ github.run_attempt }}
    steps:
      - uses: actions/checkout@v4

      - name: Create Neon ephemeral branch
        id: neon
        uses: neondatabase/create-branch-action@v6
        with:
          project_id: ${{ vars.NEON_PROJECT_ID }}
          parent_branch: ${{ vars.NEON_CI_PARENT_BRANCH }}
          branch_name: ${{ env.NEON_BRANCH }}
          api_key: ${{ secrets.NEON_API_KEY }}

      - uses: pnpm/action-setup@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
          cache: "pnpm"
      - run: pnpm install --frozen-lockfile

      - name: Run migrations on ephemeral branch
        run: pnpm run migrate:deploy
        env:
          DATABASE_URL: ${{ steps.neon.outputs.db_url }}

      - name: Run integration tests
        run: pnpm run test:integration
        env:
          DATABASE_URL: ${{ steps.neon.outputs.db_url }}

      - name: Delete Neon ephemeral branch
        if: always()
        uses: neondatabase/delete-branch-action@v3
        with:
          project_id: ${{ vars.NEON_PROJECT_ID }}
          branch: ${{ env.NEON_BRANCH }}
          api_key: ${{ secrets.NEON_API_KEY }}

  migrate-staging:
    name: Migrate Staging Database
    needs: [checks, integration]
    if: |
      !cancelled() &&
      github.event_name == 'push' && github.ref == 'refs/heads/staging' &&
      needs.checks.result == 'success' &&
      (needs.integration.result == 'success' || needs.integration.result == 'skipped')
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: pnpm/action-setup@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
          cache: "pnpm"
      - run: pnpm install --frozen-lockfile
      - run: pnpm run migrate:deploy
        env:
          DATABASE_URL: ${{ secrets.NEON_STAGING_URL }}

  deploy-staging:
    name: Deploy to Staging (Render & Vercel)
    needs: [checks, migrate-staging]
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - name: Deploy API to Render
        if: needs.checks.outputs.api_changed == 'true'
        env:
          HOOK: ${{ secrets.RENDER_STAGING_DEPLOY_HOOK }}
          SHA: ${{ github.sha }}
        run: curl -fsS -X POST "${HOOK}&ref=${SHA}"

      - name: Deploy Web to Vercel
        if: needs.checks.outputs.web_changed == 'true'
        run: |
          npx vercel pull --yes --environment=preview --token=${{ secrets.VERCEL_TOKEN }} --cwd apps/web
          npx vercel build --token=${{ secrets.VERCEL_TOKEN }} --cwd apps/web
          npx vercel deploy --prebuilt --token=${{ secrets.VERCEL_TOKEN }} --cwd apps/web

      - name: Deploy Admin to Vercel
        if: needs.checks.outputs.admin_changed == 'true'
        run: |
          npx vercel pull --yes --environment=preview --token=${{ secrets.VERCEL_TOKEN }} --cwd apps/admin
          npx vercel build --token=${{ secrets.VERCEL_TOKEN }} --cwd apps/admin
          npx vercel deploy --prebuilt --token=${{ secrets.VERCEL_TOKEN }} --cwd apps/admin

  smoke-test-staging:
    name: Smoke Test Staging
    needs: [migrate-staging, deploy-staging]
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: pnpm/action-setup@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
          cache: "pnpm"
      - run: pnpm install --frozen-lockfile
      - run: pnpm run smoke-test -- --env=staging
        env:
          API_URL: ${{ vars.STAGING_API_URL }}
          WEB_URL: ${{ vars.STAGING_WEB_URL }}
          ADMIN_URL: ${{ vars.STAGING_ADMIN_URL }}
          EXPECTED_COMMIT: ${{ github.sha }}

  resolve-release:
    name: Validate & Pin Release SHA
    if: github.event_name == 'workflow_dispatch'
    runs-on: ubuntu-latest
    outputs:
      sha: ${{ steps.sha.outputs.sha }}
    steps:
      - name: Validate dispatch input
        run: |
          if [ "${{ inputs.promote_to_main }}" != "true" ] || [ "${{ inputs.confirm }}" != "DEPLOY" ]; then
            echo "::error::Set promote_to_main=true and confirm=DEPLOY."
            exit 1
          fi
      - uses: actions/checkout@v4
        with:
          ref: staging
          fetch-depth: 0
      - id: sha
        run: echo "sha=$(git rev-parse HEAD)" >> "$GITHUB_OUTPUT"

  request-production-approval:
    name: Two-Person Manual Production Approval
    needs: resolve-release
    runs-on: ubuntu-latest
    permissions:
      issues: write
    steps:
      - uses: trstringer/manual-approval@v1
        with:
          secret: ${{ github.token }}
          approvers: ${{ vars.PRODUCTION_APPROVERS }}
          minimum-approvals: 1
          issue-title: "Approve production promote of ${{ needs.resolve-release.outputs.sha }}"
          exclude-workflow-initiator-as-approver: true

  deploy-production:
    name: Migrate & Deploy Production
    needs: [resolve-release, request-production-approval]
    runs-on: ubuntu-latest
    environment: production
    steps:
      - uses: actions/checkout@v4
        with:
          ref: ${{ needs.resolve-release.outputs.sha }}
      - uses: pnpm/action-setup@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
          cache: "pnpm"
      - run: pnpm install --frozen-lockfile

      - name: Migrate Production DB
        run: pnpm run migrate:deploy
        env:
          DATABASE_URL: ${{ secrets.NEON_PRODUCTION_URL }}

      - name: Deploy API to Render
        run: curl -fsS -X POST "${{ secrets.RENDER_PRODUCTION_DEPLOY_HOOK }}&ref=${{ needs.resolve-release.outputs.sha }}"

      - name: Deploy Web to Vercel
        run: |
          npx vercel pull --yes --environment=production --token=${{ secrets.VERCEL_TOKEN }} --cwd apps/web
          npx vercel build --prod --token=${{ secrets.VERCEL_TOKEN }} --cwd apps/web
          npx vercel deploy --prebuilt --prod --token=${{ secrets.VERCEL_TOKEN }} --cwd apps/web

      - name: Deploy Admin to Vercel
        run: |
          npx vercel pull --yes --environment=production --token=${{ secrets.VERCEL_TOKEN }} --cwd apps/admin
          npx vercel build --prod --token=${{ secrets.VERCEL_TOKEN }} --cwd apps/admin
          npx vercel deploy --prebuilt --prod --token=${{ secrets.VERCEL_TOKEN }} --cwd apps/admin

      - name: Smoke Test Production (Read-only)
        run: pnpm run smoke-test -- --env=production
        env:
          API_URL: ${{ vars.PRODUCTION_API_URL }}
          WEB_URL: ${{ vars.PRODUCTION_WEB_URL }}
          ADMIN_URL: ${{ vars.PRODUCTION_ADMIN_URL }}
          EXPECTED_COMMIT: ${{ needs.resolve-release.outputs.sha }}

  promote-main:
    name: Fast-Forward main to Released SHA
    needs: [resolve-release, deploy-production]
    runs-on: ubuntu-latest
    permissions:
      contents: write
    steps:
      - uses: actions/checkout@v4
        with:
          ref: ${{ needs.resolve-release.outputs.sha }}
          fetch-depth: 0
          token: ${{ secrets.PROMOTE_TOKEN }}
      - run: git push origin "${{ needs.resolve-release.outputs.sha }}:refs/heads/main"
```

---

## 5. Pillar 4: Decoupling the Admin App (`apps/admin`) & Shared UI Package (`packages/ui`)

### 5.1 Architecture & Separation Matrix

```
WORKSPACE STRUCTURE:
apps/
├── api/             (NestJS Backend - Port 4040)
├── web/             (Marketplace: Buyers, Suppliers, Public - Port 3030)
└── admin/           (Operations: KYB Queue, Shipments, Logistics Partners - Port 3031)
packages/
├── shared/          (TypeScript Enums, Zod Schemas, DTOs, Money Math, State Machines)
└── ui/              (@afritrade/ui - Shared UI Components, Design System, API Client & Auth Guards)
```

| Dimension                | `apps/web` (Marketplace)                                                                     | `apps/admin` (Operations Portal)                                                                                |
| ------------------------ | -------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| **Local Port**           | `3030`                                                                                       | `3031`                                                                                                          |
| **Primary Audience**     | Public visitors, B2B Buyers, Verified Suppliers                                              | Platform Admins & Logistics Operators                                                                           |
| **Allowed Roles**        | `Role.BUYER`, `Role.SUPPLIER` (unauthenticated allowed on catalog)                           | `Role.ADMIN` only                                                                                               |
| **Role Key Definition**  | Strict TypeScript `enum Role` from `@afritrade/shared`                                       | Strict TypeScript `enum Role` from `@afritrade/shared`                                                          |
| **Shared Frontend Code** | Consumes `@afritrade/ui` for UI components & API client                                      | Consumes `@afritrade/ui` for UI components & API client                                                         |
| **Authentication**       | Self-registration (`/register`), login (`/login`)                                            | Pre-seeded credentials only (`/login`); no self-registration                                                    |
| **Core Views**           | Marketplace (`/marketplace`), Order checkout (`/orders`), Supplier dashboard (`/supplier/*`) | Platform Metrics (`/`), KYB Queue (`/kyb`), Logistics Partners (`/logistics`), All Orders Oversight (`/orders`) |
| **Auth Storage**         | In-memory Access Token (15m) + Scoped `HttpOnly` Refresh Cookie (7d)                         | In-memory Access Token (15m) + Scoped `HttpOnly` Refresh Cookie (7d)                                            |

### 5.2 Shared Frontend Package: `@afritrade/ui` (`packages/ui`)

To eliminate code duplication between `apps/web` and `apps/admin`, all shared UI components, API clients, and auth guards are extracted into `packages/ui` (`@afritrade/ui`):

1. **Strict TypeScript Enums (No Union Types)**:
   All domain roles and statuses are exported as TypeScript `enum`s from `@afritrade/shared/src/types/enums.ts`:

   ```typescript
   export enum Role {
     BUYER = "BUYER",
     SUPPLIER = "SUPPLIER",
     ADMIN = "ADMIN",
   }
   export const RoleSchema = z.nativeEnum(Role);

   export enum KybStatus {
     NOT_SUBMITTED = "NOT_SUBMITTED",
     PENDING = "PENDING",
     APPROVED = "APPROVED",
     REJECTED = "REJECTED",
   }
   export const KybStatusSchema = z.nativeEnum(KybStatus);

   export enum OrderStatus {
     ORDER_PLACED = "ORDER_PLACED",
     PAYMENT_PENDING = "PAYMENT_PENDING",
     PAYMENT_CONFIRMED = "PAYMENT_CONFIRMED",
     LOGISTICS_ASSIGNED = "LOGISTICS_ASSIGNED",
     PICKED_UP = "PICKED_UP",
     IN_TRANSIT = "IN_TRANSIT",
     CUSTOMS = "CUSTOMS",
     DELIVERED = "DELIVERED",
     CANCELLED = "CANCELLED",
   }
   export const OrderStatusSchema = z.nativeEnum(OrderStatus);
   ```

   **Strict Enforcement**: No union type (`type Role = 'BUYER' | ...`) is permitted. All code throughout `apps/api`, `apps/web`, `apps/admin`, and `packages/ui` must compare against the enum values (e.g., `user.role === Role.ADMIN`).

2. **Package Contents in `@afritrade/ui`**:
   - **UI Components**: `Button`, `Card`, `Badge`, `Money`, `Table`, `Input`, `Select`, `Alert`, `StatusBadge`.
   - **Domain Views**: `DashboardView` (role-scoped metrics), `ShipmentPanel` (advancement controls checking `ADMIN_SHIPMENT_TRANSITIONS`).
   - **API Client & Auth Utilities**:
     - `createApiClient({ baseUrl, onUnauthorized })`: Universal, type-safe HTTP client wrapper maintaining access tokens in-memory and automatically performing silent 401 refresh token rotation via HttpOnly cookies.
     - `AuthProvider`, `useAuth()`: Context managing in-memory user session, login, logout, and automatic session restoration.
     - `RequireRole({ roles: Role[], fallback, children })`: Role guard checking `roles.includes(user.role)`.
     - `RequireAdmin({ fallback, children })`: Specialized guard strictly asserting `user.role === Role.ADMIN`, redirecting unauthorized users to `/login`.

---

## 6. Coding Agent Directive: Decoupling `apps/admin` & Building `@afritrade/ui`

The prompt below is provided for direct execution by an AI coding agent:

````markdown
# TASK: Decouple Admin Portal into `apps/admin` and Create Shared Frontend Package (`packages/ui`)

You are working in `afritrade-connect`. The admin portal currently lives as sub-routes under `apps/web/src/app/admin`. You must:

1. Ensure all role and status types in `@afritrade/shared` are strict TypeScript `enum`s (no string unions).
2. Create a shared UI and API utilities package (`packages/ui` named `@afritrade/ui`). DO NOT copy-paste UI components and API utilities across frontends.
3. Extract the admin portal into an independent Next.js application at `apps/admin` (Port 3031) consuming `@afritrade/ui` and `@afritrade/shared`.
4. Refactor `apps/web` (Port 3030) to consume `@afritrade/ui` and purge all `/admin` routes.

## Context & Hard Rules

1. Refer to `RULES.md`, `ARCHITECTURE.md`, and `SCOPE.md`.
2. **Type of Role must be an ENUM**: `export enum Role { BUYER = "BUYER", SUPPLIER = "SUPPLIER", ADMIN = "ADMIN" }`. No string union type (`type Role = "BUYER" | ...`) allowed. All role checks must be `user.role === Role.ADMIN`. Similarly, `KybStatus`, `OrderStatus`, `PaymentProviderType`, and `LedgerEntryType` must be TypeScript enums with `z.nativeEnum()`.
3. **No Code Copying Between Frontends**: Do not duplicate UI components or API utilities. Create `packages/ui` (`@afritrade/ui`), install it in both `apps/web` and `apps/admin` via `"@afritrade/ui": "workspace:*"`.
4. `apps/web` is strictly for public visitors, buyers, and suppliers (Port 3030).
5. `apps/admin` is strictly for platform operators and admin staff (Port 3031).
6. Zero new paid dependencies. Reuse existing React 19 / Next.js 16 setup.

---

## Step 1: Ensure Strict TypeScript Enums in `packages/shared`

In `packages/shared/src/types/enums.ts`:

1. Convert all status and role schemas to use native TypeScript enums:
   ```typescript
   export enum Role {
     BUYER = "BUYER",
     SUPPLIER = "SUPPLIER",
     ADMIN = "ADMIN",
   }
   export const RoleSchema = z.nativeEnum(Role);

   export enum SelfRegistrableRole {
     BUYER = "BUYER",
     SUPPLIER = "SUPPLIER",
   }
   export const SelfRegistrableRoleSchema = z.nativeEnum(SelfRegistrableRole);

   export enum KybStatus {
     NOT_SUBMITTED = "NOT_SUBMITTED",
     PENDING = "PENDING",
     APPROVED = "APPROVED",
     REJECTED = "REJECTED",
   }
   export const KybStatusSchema = z.nativeEnum(KybStatus);

   export enum OrderStatus {
     ORDER_PLACED = "ORDER_PLACED",
     PAYMENT_PENDING = "PAYMENT_PENDING",
     PAYMENT_CONFIRMED = "PAYMENT_CONFIRMED",
     LOGISTICS_ASSIGNED = "LOGISTICS_ASSIGNED",
     PICKED_UP = "PICKED_UP",
     IN_TRANSIT = "IN_TRANSIT",
     CUSTOMS = "CUSTOMS",
     DELIVERED = "DELIVERED",
     CANCELLED = "CANCELLED",
   }
   export const OrderStatusSchema = z.nativeEnum(OrderStatus);
   ```
````

2. Rebuild `packages/shared`: `pnpm --filter @afritrade/shared build`.

---

## Step 2: Create Shared Frontend Package (`packages/ui`)

1. Create `packages/ui/package.json`:
   - Name: `@afritrade/ui`
   - Version: `0.0.1`
   - Private: `true`
   - Dependencies: `@afritrade/shared: workspace:*`, `react: ^19.0.0`, `react-dom: ^19.0.0`, `next: ^16.0.0`
   - Scripts: `"build": "tsc --build", "lint": "eslint src", "typecheck": "tsc --noEmit"`
2. Create `packages/ui/tsconfig.json` with React JSX and declaration outputs enabled.
3. Migrate and consolidate shared UI and API code into `packages/ui/src/`:
   - `packages/ui/src/api/client.ts`: Universal API client factory (`createApiClient({ baseUrl, onUnauthorized })`) with in-memory access token storage and silent 401 refresh rotation.
   - `packages/ui/src/auth/AuthContext.tsx`: `AuthProvider`, `useAuth()`, managing in-memory user session and silent refresh session restoration.
   - `packages/ui/src/auth/guards.tsx`:
     - `RequireRole({ roles: Role[], fallback, children })`
     - `RequireAdmin({ fallback, children })`: strictly checks `user?.role === Role.ADMIN`. If unauthenticated or wrong role, redirects to `/login`.
   - `packages/ui/src/components/`:
     - Base primitives: `Button`, `Card`, `Badge`, `Money`, `Table`, `Input`, `Select`, `Alert`.
     - Domain views: `DashboardView` (role-scoped summary), `ShipmentPanel` (advancement controls checking `ADMIN_SHIPMENT_TRANSITIONS`).
4. Export all components and hooks via `packages/ui/src/index.ts`.
5. Add `"@afritrade/ui": "workspace:*"` to `apps/web/package.json`. Refactor `apps/web` imports to use `@afritrade/ui`.

---

## Step 3: Scaffold `apps/admin` (Port 3031)

1. Create `apps/admin/package.json`:
   - Name: `admin`
   - Port: `3031` in dev script (`next dev --port 3031`)
   - Dependencies:
     - `@afritrade/shared: workspace:*`
     - `@afritrade/ui: workspace:*`
     - `next: ^16.0.0`
     - `react: ^19.0.0`
     - `react-dom: ^19.0.0`
   - Scripts: `dev`, `build`, `start`, `lint`, `typecheck`, `test`, `clean`.
2. Copy `tsconfig.json` and `next.config.ts` from `apps/web` into `apps/admin`.
3. Create `apps/admin/.env.example`:
   ```env
   NEXT_PUBLIC_API_URL=http://localhost:4040
   NEXT_PUBLIC_APP_ENV=local
   ```
4. Configure design system in `apps/admin/src/app/globals.css` (reusing CSS variables for consistency).
5. Create root layout `apps/admin/src/app/layout.tsx`:
   - Initialize `AuthProvider` for in-memory session hydration.
   - Render Admin Navigation Header: `Platform Summary` (`/`), `KYB Queue` (`/kyb`), `Logistics Partners` (`/logistics`), `All Orders` (`/orders`), and Logout.
6. Create Admin Views using `@afritrade/ui`:
   - `apps/admin/src/app/login/page.tsx`: Dedicated Admin Login page.
   - `apps/admin/src/app/page.tsx`: Platform summary wrapped in `<RequireAdmin>`.
   - `apps/admin/src/app/kyb/page.tsx`: Supplier verification queue wrapped in `<RequireAdmin>`.
   - `apps/admin/src/app/logistics/page.tsx`: Logistics partners CRUD wrapped in `<RequireAdmin>`.
   - `apps/admin/src/app/orders/page.tsx`: Order oversight & manual shipment controls wrapped in `<RequireAdmin>`.

---

## Step 4: Clean Up `apps/web`

1. Delete directory `apps/web/src/app/admin` completely.
2. In `apps/web/src/config/site.ts`:
   - Remove `ADMIN` entry from `siteConfig.nav`.
   - Ensure nav only serves `public`, `Role.BUYER`, and `Role.SUPPLIER`.
3. In `apps/web/src/components/Header.tsx`: remove all links and conditionals routing to `/admin`.
4. Delete duplicate component files in `apps/web/src/components/` that are now provided by `@afritrade/ui`.

---

## Step 5: Verification & Quality Checks

1. Run `pnpm install` from workspace root.
2. Run `pnpm run typecheck` across all packages (`shared`, `ui`, `api`, `web`, `admin`). Ensure 0 errors.
3. Run `pnpm run lint` across monorepo. Ensure 0 warnings/errors.
4. Run `pnpm run build` to verify production builds of `@afritrade/shared`, `@afritrade/ui`, `api`, `web`, and `admin`.

````

---

## 7. Phased Implementation Roadmap

```mermaid
timeline
    title AfriTrade Connect Execution Phases
    Phase 1 : Documentation Alignment : Governance & Rules Update
    Phase 2 : Core Fixes (P0) : KybDecisionDto Refactor : BigInt Minor Units : Append-Only Ledger
    Phase 3 : OpenAPI & Jest Tooling : @nestjs/swagger : Headless Spec Generator : Unit & Integration Suites
    Phase 4 : Frontend Architecture : Enums Refactor : @afritrade/ui Package : apps/admin Scaffolding
    Phase 5 : CI/CD & Deploy : Ephemeral DB Setup : Pipeline Deployment : Smoke Test Verification
````

### Phase 1: Documentation Alignment (Immediate)

- Update [SCOPE.md](file:///Users/okaforfavour/Documents/GitHub/afritrade-connect/SCOPE.md) to canonical text (4 payable currencies via mock, standalone admin app, shared UI package).
- Update [AGENTS.md](file:///Users/okaforfavour/Documents/GitHub/afritrade-connect/AGENTS.md), [ARCHITECTURE.md](file:///Users/okaforfavour/Documents/GitHub/afritrade-connect/ARCHITECTURE.md), and [README.md](file:///Users/okaforfavour/Documents/GitHub/afritrade-connect/README.md).
- Update [docs/product/04-Backend-Schemas.md](file:///Users/okaforfavour/Documents/GitHub/afritrade-connect/docs/product/04-Backend-Schemas.md) and [docs/OPEN_QUESTIONS.md](file:///Users/okaforfavour/Documents/GitHub/afritrade-connect/docs/OPEN_QUESTIONS.md).

### Phase 2: Schema & P0 Code Fixes

- Fix [business-profile.schema.ts](file:///Users/okaforfavour/Documents/GitHub/afritrade-connect/packages/shared/src/schemas/business-profile.schema.ts) `KybDecisionDto` with single schema + `.refine()`.
- Add `ADMIN_SHIPMENT_TRANSITIONS` to [enums.ts](file:///Users/okaforfavour/Documents/GitHub/afritrade-connect/packages/shared/src/types/enums.ts); wire to `logistics.service.ts`.
- Refactor [schema.prisma](file:///Users/okaforfavour/Documents/GitHub/afritrade-connect/apps/api/prisma/schema.prisma) with `BigInt` minor units, `Currency.minorUnitExponent`, `PaymentLedgerEntry`, `AdminAuditLog`, and `ShipmentEvent`.
- Run initial migration: `pnpm migrate:dev --name init`.
- Refactor `PaymentsService.pay()` into an interactive transaction with row locking and append-only ledger entries.

### Phase 3: OpenAPI Documentation & Jest Tooling

- Install `@nestjs/swagger` in `apps/api`; configure `patchNestJsSwagger()` in `apps/api/src/main.ts`.
- Create `apps/api/src/scripts/generate-openapi.ts` and add `openapi:generate` script.
- Configure `jest.config.ts` and `jest-integration.config.ts`.
- Implement unit tests for money math, order state transitions, and payment ledger idempotency.
- Create `.github/workflows/ci.yml`.

### Phase 4: Enums Refactoring, `@afritrade/ui`, & `apps/admin` Decoupling

- Refactor all status and role types in `packages/shared` into first-class TypeScript `enum`s (no union types).
- Create `packages/ui` (`@afritrade/ui`) housing shared primitives, `createApiClient`, `AuthProvider`, `RequireRole`, and `RequireAdmin`.
- Scaffold `apps/admin` on Port 3031 importing `@afritrade/ui` and `@afritrade/shared`.
- Purge `/admin` routes from `apps/web` and wire `apps/web` to consume `@afritrade/ui`.
- Validate builds across `apps/web` (Port 3030) and `apps/admin` (Port 3031).

### Phase 5: Verification & Deployment

- Run `pnpm run lint && pnpm run typecheck && pnpm test`.
- Run `pnpm run verify:prod --quick`.
- Deploy staging environment and verify with automated smoke tests.
