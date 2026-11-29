# AfriTrade Connect

B2B marketplace + simple logistics layer for intra-African trade (Nigeria, South Africa, Ghana).
**Stage:** academic capstone MVP · **Team:** solo · **Budget:** zero infrastructure cost.

> Product docs live in [`docs/product/`](docs/product) (PRD, TRD, App Flow, Backend Schemas, Implementation Plan).
> What is and isn't in this phase: [`SCOPE.md`](SCOPE.md). Unresolved decisions: [`docs/OPEN_QUESTIONS.md`](docs/OPEN_QUESTIONS.md).

## Stack

| Layer    | Choice                                                                                               |
| -------- | ---------------------------------------------------------------------------------------------------- |
| Monorepo | pnpm workspaces + Turborepo                                                                          |
| API      | NestJS modular monolith · Prisma · PostgreSQL · Redis · JWT + bcrypt · Zod validation · OpenAPI / Swagger (`/api/docs`) |
| Web      | Next.js (App Router, Port 3030) — public marketplace, buyer & supplier dashboards, Trust Center       |
| Admin    | Next.js (App Router, Port 3031) — platform operations, KYB review queue, logistics, orders oversight, users group |
| Shared   | `packages/shared` — Zod schemas, enums, order state machine, BigInt minor-unit money math             |
| UI       | `packages/ui` (`@afritrade/ui`) — Shared Tailwind v4 tokens, shadcn/ui design system primitives, Lucide icons (`lucide-react`) |
| Hooks    | `packages/hooks` (`@afritrade/hooks`) — 3-tier TanStack Query domain hooks & validated client API    |
| Payments | `PaymentProvider` interface → `MockPaymentProvider` (default, all currencies) / `Paystack` (live mode) |

## Starting & Testing Your Server Locally

### 1. Prerequisites & Environment Setup

Make sure **Node.js >= 22**, **pnpm 10**, and **Docker** (for PostgreSQL 16 and Redis 7) are installed, then install dependencies and copy the example env files:

```bash
pnpm install
cp apps/api/.env.example apps/api/.env          # set JWT_ACCESS_SECRET (32+ chars)
cp apps/web/.env.example apps/web/.env.local
cp apps/admin/.env.example apps/admin/.env.local
```

Generate a cryptographically secure `JWT_ACCESS_SECRET` (64 hex chars) and paste it into `apps/api/.env`:

```bash
openssl rand -hex 32
# or cross-platform with Node:
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

### 2. Start Databases, Migrate & Seed

```bash
pnpm db:up                                     # starts PostgreSQL (:5432) & Redis (:6379) via Docker
pnpm --filter @afritrade/shared build          # builds @afritrade/shared types & Zod schemas
pnpm migrate:deploy                            # applies all Prisma migrations (incl. platform expansion)
pnpm seed                                      # seeds countries, currencies, categories, units, vehicle types, plans, settings & demo users
```

### 3. Start the Servers

- **Start all apps (recommended):**
  ```bash
  pnpm dev
  ```
  - **API (NestJS):** `http://localhost:4040` (Swagger docs at `http://localhost:4040/api/docs`, health check at `http://localhost:4040/api/health`)
  - **Web Portal (`apps/web`):** `http://localhost:3030` (Buyer, Supplier & Logistics portals)
  - **Admin Console (`apps/admin`):** `http://localhost:3031`
- **Start only the API server:**
  ```bash
  pnpm --filter api dev
  ```

### 4. Test the Server Locally

```bash
# 1. Run all unit, integration, and cross-role E2E tests across all 6 workspaces
pnpm test

# 2. Run policy checks, ESLint, and TypeScript checks
pnpm policy && pnpm lint && pnpm typecheck

# 3. Run the full production build + local throwaway-DB boot & smoke test (requires `pnpm db:up`)
pnpm verify:prod
```

- **Quick API health check** (while the server is running):
  ```bash
  curl -i http://localhost:4040/api/health
  ```
- **Interactive API testing:** Open `http://localhost:4040/api/docs` in your browser for Swagger UI.

## Quick start (local, no paid services)

```bash
pnpm install
cp apps/api/.env.example apps/api/.env          # edit JWT_ACCESS_SECRET
cp apps/web/.env.example apps/web/.env.local
cp apps/admin/.env.example apps/admin/.env.local
pnpm db:up                                     # local Postgres & Redis via Docker
pnpm --filter @afritrade/shared build          # build shared package once
pnpm migrate:dev -- --name init                # creates the first migration + tables
pnpm seed                                      # countries, currencies, admin, 12 suppliers, 120 products, partners
pnpm dev                                       # API :4040  ·  Web :3030  ·  Admin :3031
```

No Docker? Create a free Postgres on Neon or Supabase and paste its URL into `DATABASE_URL`.

### Demo accounts (after `pnpm seed`)

| Role     | Login                                                                                                    |
| -------- | -------------------------------------------------------------------------------------------------------- |
| Admin    | `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` from `.env` (default `admin@afritrade.test` / `ChangeMe123!`) |
| Buyer    | `buyer@afritrade.test` / `Demo12345!`                                                                    |
| Supplier | `<name>@supplier.afritrade.test` / `Demo12345!` (e.g. `lagos-agro-exports-ltd@supplier.afritrade.test`)  |

New supplier sign-ups start in KYB `PENDING` — approve them from the admin KYB queue.

## Demo script (the full trade journey)

1. Register as **Supplier** → submit business details → status `PENDING`.
2. Log in as **Admin** → KYB queue → approve.
3. Supplier lists a product (KYB gate is enforced by the API).
4. Register/log in as **Buyer** → Marketplace → product → **Place order & pay** (mock = instant).
5. **Admin** → All orders → open the order → assign a logistics partner → advance status (Picked up → In transit → Customs → Delivered).
6. Buyer and supplier both see the updated status on their order pages.

## Where Phase 1 plugs in

| Phase 1 item              | Plug-in point                                                  | Change needed                           |
| ------------------------- | -------------------------------------------------------------- | --------------------------------------- |
| Real Paystack NGN         | `PAYMENT_PROVIDER=paystack` + `PAYSTACK_SECRET_KEY`            | Config only (adapter already written)   |
| Flutterwave / others      | New class implementing `PaymentProvider`                       | One file + one line in `PaymentsModule` |
| Escrow                    | Add hold/release to `PaymentProvider` + state to `Payment`     | Extend interface; `Payment` shape stays |
| Carrier APIs              | Replace `LogisticsService.updateShipment` with webhook/adapter | Schema + UI unchanged                   |
| New country / currency    | Insert rows in `countries` / `currencies` (seed or admin tool) | Data only — no code change              |
| Team content/design edits | `apps/web/src/config/site.ts` + tokens at top of `globals.css` | Later swap config for a DB table        |

## Useful commands
 
```bash
pnpm typecheck && pnpm lint && pnpm test     # all workspaces via Turbo
pnpm run openapi:generate                     # export OpenAPI spec to docs/openapi.json
pnpm prepush                                 # run full pre-push verification (turbo + policy + migrations)
pnpm policy                                  # check compliance with RULES.md and AGENTS.md
pnpm --filter api exec prisma studio         # browse the DB
pnpm clean                                   # remove dist/.next/.turbo (asks before node_modules)
```
