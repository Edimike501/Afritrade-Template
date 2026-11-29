# Master Monorepo Architecture Blueprint & Setup Guide

> **A Comprehensive Reference Guide for Building Enterprise TypeScript Monorepos**  
> Inspired by the architecture of **AfriTrade Connect**: featuring **Turborepo**, **pnpm workspaces**, **NestJS** (Modular Monolith), **Next.js** (App Router), **Prisma ORM**, **Redis**, and a **Strict 3-Tier Shared Package Pipeline**.

---

## Table of Contents

1. [High-Level Architectural Overview](#1-high-level-architectural-overview)
2. [Monorepo Workspace Topology](#2-monorepo-workspace-topology)
3. [The Three Shared Packages (Deep Dive)](#3-the-three-shared-packages-deep-dive)
   - [3.1 `@scope/shared`: The Single Source of Truth](#31-scopeshared-the-single-source-of-truth)
   - [3.2 `@scope/ui`: Headless / Styled Design System](#32-scopeui-headless--styled-design-system)
   - [3.3 `@scope/hooks`: 3-Tier Unidirectional Data Fetching](#33-scopehooks-3-tier-unidirectional-data-fetching)
4. [The Applications (Deep Dive)](#4-the-applications-deep-dive)
   - [4.1 `apps/api`: NestJS Modular Monolith](#41-appsapi-nestjs-modular-monolith)
   - [4.2 `apps/web`: Customer-Facing Next.js Portal](#42-appsweb-customer-facing-nextjs-portal)
   - [4.3 `apps/admin`: Operational Backoffice](#43-appsadmin-operational-backoffice)
5. [The Golden Engineering Rules](#5-the-golden-engineering-rules)
   - [Rule 1: Money & Currency Representation](#rule-1-money--currency-representation)
   - [Rule 2: Strict Hybrid Token & Auth Architecture](#rule-2-strict-hybrid-token--auth-architecture)
   - [Rule 3: Schema-First Validation (Client & Server)](#rule-3-schema-first-validation-client--server)
   - [Rule 4: State Machine Isolation](#rule-4-state-machine-isolation)
   - [Rule 5: Zero-Cost Infrastructure Baseline](#rule-5-zero-cost-infrastructure-baseline)
6. [Toolchain, Scripts & CI/CD Pipelines](#6-toolchain-scripts--cicd-pipelines)
7. [Step-by-Step Manual Reproduction Guide](#7-step-by-step-manual-reproduction-guide)
8. [Automated Scaffolding via CLI](#8-automated-scaffolding-via-cli)

---

## 1. High-Level Architectural Overview

This architecture is optimized for **speed, type safety, modular maintainability, and zero infrastructure cost**:

```mermaid
graph TD
    subgraph Frontend Applications
        Web["apps/web (Next.js 16)"]
        Admin["apps/admin (Next.js 16)"]
    end

    subgraph Shared Monorepo Packages
        Hooks["@scope/hooks<br/>(TanStack Query + API Client)"]
        UI["@scope/ui<br/>(Tailwind + shadcn Components)"]
        Shared["@scope/shared<br/>(Zod Schemas + Domain Types + Error Codes)"]
    end

    subgraph Backend Services
        API["apps/api (NestJS Modular Monolith)<br/>Native URI Versioning: /api/v1"]
    end

    subgraph Data Stores
        PG[("PostgreSQL 16<br/>(Prisma ORM)")]
        Redis[("Redis 7<br/>(Token Hashes & Session Metadata)")]
    end

    Web --> Hooks
    Web --> UI
    Admin --> Hooks
    Admin --> UI

    Hooks --> Shared
    UI --> Shared
    API --> Shared

    Hooks -.->|REST /api/v1 (with credentials)| API
    API --> PG
    API --> Redis
```

### Key Tenets
1. **Zod as the Single Source of Truth:** Schemas define data shapes once in `@scope/shared`. Types are derived via `z.infer`. NestJS backend DTOs inherit via `createZodDto`. Frontend mutation APIs validate via `Schema.parse()` before sending over HTTP.
2. **Unidirectional 3-Tier Client Pipeline:** UI components never fetch data directly or use ad-hoc `fetch`. Components call React Query Hooks (`@scope/hooks/src/hooks`), which call pure API functions (`@scope/hooks/src/api`), which validate input and dispatch network requests.
3. **Hybrid In-Memory Auth + Refresh Token Rotation (RTR):** Short-lived access tokens (15m) exist solely in JavaScript memory. Refresh tokens (7d) live in `HttpOnly`, `SameSite=Strict`, `Secure` cookies scoped strictly to `Path=/api/v1/auth/refresh`. Redis tracks token families with SHA-256 hashes to immediately detect reuse and prevent token hijacking.
4. **Monolith Splittable by Design:** Backend domain modules only communicate through exported NestJS services—never by directly querying foreign database tables.

---

## 2. Monorepo Workspace Topology

```
├── .agents/                    # Agent guidelines, rules, and scope documents
├── .github/workflows/          # GitHub Actions CI/CD workflows
├── apps/
│   ├── api/                    # NestJS backend API (Port 4040)
│   ├── web/                    # Main buyer/user portal (Port 3000)
│   └── admin/                  # Backoffice management dashboard (Port 3001)
├── packages/
│   ├── shared/                 # Canonical schemas, DTOs, types, error codes
│   ├── ui/                     # Design tokens, Tailwind preset, reusable UI components
│   └── hooks/                  # TanStack React Query hooks & authenticated API client
├── scripts/
│   ├── ci/                     # CI validation (policy checks, smoke tests, drift checks)
│   ├── db/                     # DB bootstrap, seeders, and migration helpers
│   ├── clean.mjs               # Zero-dependency monorepo cleaner
│   ├── verify-prod.sh          # Full quality gate verification suite
│   └── scaffold-monorepo.mjs   # Interactive project generator
├── docker-compose.yml          # Postgres, Redis, Adminer service configuration
├── package.json                # Root package manager & workspace script definitions
├── pnpm-workspace.yaml         # PNPM workspace definition
├── turbo.json                  # Turborepo task pipeline & caching rules
└── tsconfig.base.json          # Root TypeScript configuration
```

---

## 3. The Three Shared Packages (Deep Dive)

### 3.1 `@scope/shared`: The Single Source of Truth

Located at `packages/shared`, this package is compiled with `tsup` into dual CJS/ESM modules with `.d.ts` declaration maps. It has zero runtime dependencies except `zod`.

#### Responsibilities
1. **Domain Enums & Error Taxonomy:**
   ```typescript
   // packages/shared/src/types/error-codes.ts
   export enum ErrorCode {
     AUTH_INVALID_CREDENTIALS = 'AUTH_INVALID_CREDENTIALS',
     AUTH_TOKEN_EXPIRED = 'AUTH_TOKEN_EXPIRED',
     AUTH_TOKEN_INVALID = 'AUTH_TOKEN_INVALID',
     AUTH_REFRESH_TOKEN_REUSED = 'AUTH_REFRESH_TOKEN_REUSED',
     ORDER_CROSS_CURRENCY_REJECTED = 'ORDER_CROSS_CURRENCY_REJECTED',
     VALIDATION_FAILED = 'VALIDATION_FAILED',
     // ...
   }
   ```
2. **Canonical Zod Schemas:**
   ```typescript
   // packages/shared/src/schemas/create-listing.schema.ts
   import { z } from 'zod';
   import { MoneySchema } from '../types/money';

   export const CreateListingSchema = z.object({
     title: z.string().min(3),
     description: z.string(),
     unitPrice: MoneySchema,
     minimumOrderQuantity: z.number().int().positive(),
   });

   export type CreateListingInput = z.infer<typeof CreateListingSchema>;
   ```
3. **State Machine Transition Tables:**
   ```typescript
   // Closed union transition maps ensuring illegal state jumps are impossible
   export const ORDER_STATUS_TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]> = {
     ORDER_PLACED: ['PAYMENT_PENDING', 'CANCELLED'],
     PAYMENT_PENDING: ['PAYMENT_CONFIRMED', 'PAYMENT_FAILED', 'CANCELLED'],
     PAYMENT_CONFIRMED: ['LOGISTICS_ASSIGNED'],
     // ...
   };
   ```

---

### 3.2 `@scope/ui`: Headless / Styled Design System

Located at `packages/ui`, this package bundles reusable atomic components built on top of Tailwind CSS and Lucide icons.

#### Key Principles
- **No Direct Data Fetching:** UI components are purely presentational. They receive data through props and emit user interactions via callbacks.
- **Design Tokens as CSS Variables:** All colors, radii, and typography scales are defined once in CSS variables (`globals.css`) and referenced in `tailwind.preset.ts`.
- **Reusable Utility:** Exports the canonical `cn()` helper (`clsx` + `tailwind-merge`).

---

### 3.3 `@scope/hooks`: 3-Tier Unidirectional Data Fetching

Located at `packages/hooks`, this package encapsulates all client-side network communication and cache state.

#### The 3-Tier Unidirectional Flow
```
1. Component (.tsx)
       │  Invokes custom hook
       ▼
2. Domain Hook (e.g. useCreateOrder)
       │  Wraps TanStack useMutation / useQuery
       ▼
3. API Function (e.g. createOrderApi)
       │  1. Runs CanonicalZodSchema.parse(input) (Client-Side Fail-Fast)
       │  2. Calls apiClient() with in-memory Bearer token
       ▼
4. Backend REST API (/api/v1/...)
```

#### Client Implementation Highlights
- **In-Memory Access Token Closure:** Access tokens are stored inside a JS closure (`setAccessToken`), never in `localStorage` or `sessionStorage`.
- **Automatic Refresh Hydration:** When cold-reloading a browser page, the app calls `POST /api/v1/auth/refresh` with `credentials: "include"`. The browser sends the scoped cookie and receives a fresh in-memory access token.
- **Client Validation Enforcement:**
  ```typescript
  export async function createOrder(input: CreateOrderInput) {
    // Fail-fast validation before network dispatch
    const payload = CreateOrderSchema.parse(input);
    return apiClient<OrderDto>('/v1/orders', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }
  ```

---

## 4. The Applications (Deep Dive)

### 4.1 `apps/api`: NestJS Modular Monolith

A high-performance backend structured as isolated domain modules:

| Module | Core Responsibility |
|---|---|
| `auth` | Register, login, silent refresh, logout, Redis token family hashing |
| `users` | Profile retrieval, user management, admin directory |
| `geo` | Country & currency reference data resolution |
| `catalog` | Products, inventory, search filtering, moderation |
| `orders` | Order creation, transition validation, shipment binding |
| `payments` | Provider interface (`PaymentProvider`), ledger entries, mock/live routing |
| `logistics`| Shipping partner administration, dispatch event history |
| `health` | System health probes (`/api/health`) |

#### NestJS Request Pipeline Architecture
1. **Global Prefix & Native URI Versioning:**
   ```typescript
   app.setGlobalPrefix('api');
   app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });
   ```
2. **DTO Bridge with `nestjs-zod`:**
   ```typescript
   export class CreateListingDto extends createZodDto(CreateListingSchema) {}
   ```
3. **Global Envelope & Exception Filter:**
   - Responses are mapped to `{ success: true, data: T }`.
   - Errors are intercepted by `ApiResponseFilter` and mapped to `{ success: false, error: { code: ErrorCode, message } }`.
4. **Auth Guards:**
   - Routes are authenticated by default via global `JwtAuthGuard`.
   - Public endpoints explicitly opt-out with `@Public()`.
   - Role-based access control is enforced with `@Roles(Role.ADMIN)`.

---

### 4.2 `apps/web`: Customer-Facing Next.js Portal

- Next.js (App Router, running Next.js 16 & React 19).
- Wrapped with `QueryProvider` from `@scope/hooks`.
- Consumes shared UI components and domain hooks.
- Static copy and navigation declared in `src/config/site.ts`.

---

### 4.3 `apps/admin`: Operational Backoffice

- Dedicated backoffice application for internal operations, customer support, moderation, and audits.
- Shares the identical UI system and backend API contracts, completely isolated from user-facing web routing.

---

## 5. The Golden Engineering Rules

### Rule 1: Money & Currency Representation
- **Integers in Minor Units Only:** All monetary amounts are integers in the currency's minor units (e.g. cents for USD, kobo for NGN). Never floating-point numbers or `DECIMAL` columns.
- **Explicit Currency Envelope:**
  ```typescript
  export interface Money {
    amountMinor: number; // safe integer
    currency: 'USD' | 'EUR' | 'NGN' | 'ZAR' | 'GHS';
  }
  ```
- **Cross-Currency Prevention:** Different currencies are never summed directly. Conversions are explicit, named operations.

### Rule 2: Strict Hybrid Token & Auth Architecture
- **Zero Browser Storage:** No tokens in `localStorage` or `sessionStorage`.
- **15-Minute Access Tokens:** Stored in-memory in client state.
- **7-Day Opaque Refresh Tokens:** Stored in `HttpOnly`, `SameSite=Strict`, `Secure` cookies pinned to `Path=/api/v1/auth/refresh`.
- **Redis Family Hashes & Reuse Detection:**
  - Refresh tokens are hashed using SHA-256 before caching in Redis: `auth:token:<hash>`.
  - Every token belongs to a `familyId`.
  - If an expired or already-spent token is submitted, the backend immediately purges the entire token family from Redis, invalidating all sessions across all devices.

### Rule 3: Schema-First Validation (Client & Server)
- **POST / PUT / PATCH:** Every mutating payload is parsed against its canonical Zod schema before leaving the browser, and verified by `ZodValidationPipe` on the server.

### Rule 4: State Machine Isolation
- State transitions (Orders, Shipments, Moderation) are defined in `@scope/shared`.
- API endpoints strictly reject transitions not listed in the canonical transition map.

### Rule 5: Zero-Cost Infrastructure Baseline
- Local development runs on Docker with free images (`postgres:16-alpine`, `redis:7-alpine`, `adminer`).
- Cloud deployments target free tiers (Render, Vercel, Supabase, Cloudflare R2).

---

## 6. Toolchain, Scripts & CI/CD Pipelines

### Turborepo Configuration (`turbo.json`)
```json
{
  "$schema": "https://turbo.build/schema.json",
  "globalEnv": ["DATABASE_URL", "REDIS_URL", "NODE_ENV", "JWT_ACCESS_SECRET"],
  "tasks": {
    "build": { "dependsOn": ["^build"], "outputs": ["dist/**", ".next/**", "!.next/cache/**"] },
    "dev": { "dependsOn": ["^build"], "cache": false, "persistent": true },
    "lint": { "dependsOn": ["^build"] },
    "typecheck": { "dependsOn": ["^build"] },
    "test": { "dependsOn": ["^build"] },
    "test:cov": { "dependsOn": ["^build"], "outputs": ["coverage/**"] },
    "test:integration": { "dependsOn": ["^build"], "cache": false }
  }
}
```

### Essential Root Scripts
- `pnpm dev`: Runs all applications concurrently with cached dependent builds.
- `pnpm build`: Performs topological compile across all packages and apps.
- `pnpm db:up`: Starts PostgreSQL, Redis, and Adminer containers.
- `pnpm migrate:dev`: Applies Prisma migrations locally.
- `pnpm seed`: Re-builds `@scope/shared` and runs the database seeder.
- `pnpm verify:prod`: Runs the comprehensive quality gate (lint, typecheck, tests, build, and production smoke tests).

---

## 7. Step-by-Step Manual Reproduction Guide

If you are creating a new monorepo by hand without a generator, execute the following steps in sequence:

### Phase 1: Workspace Initialization
1. Create root folder: `mkdir my-platform && cd my-platform`
2. Initialize root `package.json` with `"packageManager": "pnpm@10.0.0"`.
3. Create `pnpm-workspace.yaml`:
   ```yaml
   packages:
     - "apps/*"
     - "packages/*"
   ```
4. Create `tsconfig.base.json` with `moduleResolution: "Bundler"`, `target: "ES2022"`, and `strict: true`.
5. Create `turbo.json` defining pipeline tasks (`build`, `dev`, `lint`, `typecheck`, `test`).

### Phase 2: Docker & Database Services
1. Create `docker-compose.yml` defining `postgres:16-alpine` (port 5432) and `redis:7-alpine` (port 6379).
2. Start containers: `pnpm db:up` (or `docker compose up -d`).

### Phase 3: Packages Setup
1. **`packages/shared`**:
   - `mkdir -p packages/shared/src/{schemas,types}`
   - Setup `tsup.config.ts` to output CJS and ESM bundles.
   - Define error code enums, Money schema, and auth input schemas.
2. **`packages/ui`**:
   - `mkdir -p packages/ui/src/{components,lib}`
   - Install `clsx`, `tailwind-merge`, `class-variance-authority`, `lucide-react`.
   - Export `cn` helper and base button components.
3. **`packages/hooks`**:
   - `mkdir -p packages/hooks/src/{api,hooks}`
   - Setup `QueryProvider.tsx` using `@tanstack/react-query`.
   - Implement `client.ts` with in-memory access token closure.
   - Write API functions parsing with Zod before fetching.

### Phase 4: Backend API (`apps/api`)
1. Scaffold NestJS application in `apps/api`.
2. Install `@prisma/client`, `prisma`, `ioredis`, `nestjs-zod`, `@nestjs/swagger`, `cookie-parser`.
3. Initialize Prisma: `npx prisma init`.
4. Configure `main.ts` with URI versioning (`/api/v1`), Swagger, and cookie parser.
5. Create `ApiResponseFilter` and register global `ZodValidationPipe`.

### Phase 5: Frontend Applications (`apps/web` & `apps/admin`)
1. Create Next.js apps (Next.js 16 or 15) in `apps/web` and `apps/admin`.
2. Add workspace dependencies to `package.json`:
   ```json
   "@scope/shared": "workspace:*",
   "@scope/ui": "workspace:*",
   "@scope/hooks": "workspace:*"
   ```
3. Wrap root layout with `<QueryProvider>`.
4. Configure Tailwind content paths to include `../../packages/ui/src/**/*.{ts,tsx}`.

---

## 8. Automated Scaffolding via CLI

To instantly generate a new, fully configured monorepo using this project setup as a guide, run the included interactive scaffolding CLI:

```bash
# From the root of this project:
node scripts/scaffold-monorepo.mjs
```

### Interactive Prompts:
1. **Project Name:** (e.g. `novatrade-core`)
2. **Package Scope:** (e.g. `@novatrade`)
3. **Description:** Brief overview of your platform.
4. **Target Directory:** Destination path on your filesystem.
5. **Port Allocation:** API, Web, Admin, and Database ports.

The generator will construct the entire directory structure, installable packages, Docker services, Prisma models, and TypeScript configs in seconds!
