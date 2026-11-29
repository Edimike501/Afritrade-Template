# AfriTrade Connect — Week 4: Dashboards, Polish, Testing & Defense Prep Implementation Plan

> **Timeline**: Week 4 of 4 (5-Phase Execution Plan)  
> **Discipline**: Every week ends with something demoable — never a week of invisible plumbing.  
> **Definition of Done (DoD)**: A fully polished, responsive, and cohesive intra-African trade platform with complete, dedicated dashboards for Buyers, Suppliers, and Admins; currency-isolated spend, revenue, and trade-volume metrics clearly labelled as simulated; full compliance with the 3-tier data fetching architecture; usability testing protocol for 30 users toward the 80% positive benchmark; and a comprehensive capstone defense demo script with provider-abstraction documentation.

---

## 1. Architectural Principles & Constraints Checklist

Before executing any phase of Week 4, verify that all implementations comply strictly with the project's non-negotiable architectural rules (`RULES.md`, `RULES2.md`, `RULES3.md`, `AGENTS.md`, `SCOPE.md`, `ARCHITECTURE.md`):

- [x] **Zero Infrastructure Cost (RULES §9 / AGENTS.md)**: No paid services, paid Redis, MongoDB, or external SaaS. Local dev uses Docker (`redis:7-alpine`, `postgres:16-alpine`); hosted deployments use free tiers (Vercel, Render/Railway, Supabase/Neon).
- [x] **Strict Currency Isolation & Minor Units (RULES §1)**: Monetary amounts crossing API boundaries adhere strictly to the shared `Money` type (`{ amountMinor: integer, currency }`) or safe integer minor units. No cross-currency addition or arithmetic. Totals and dashboards are summed **per currency, never across currencies**.
- [x] **Simulated Money Visibility Invariant (RULES §2 / SCOPE.md)**: Simulated and real money are never mixed in a total. Dashboards, trade-volume, and revenue figures either exclude `provider = MOCK` payments or display them with a clearly labelled, prominent "Simulated" badge.
- [x] **Supplier Order Read-Only Principle (AGENTS.md / PRD §5 / SCOPE.md)**: Incoming orders are strictly **read-only** for suppliers in this phase; all fulfillment milestone transitions are admin-driven. The supplier dashboard provides full tracking visibility without mutation controls.
- [x] **Admin Scope Guard for Users & KYC (AGENTS.md Rule 23)**: Admin "Users" group (Buyers, Suppliers, KYB, KYC placeholder) is DESIGN-ONLY until SCOPE.md is updated. KYC is a non-functional placeholder; no KYC logic, upload, or API.
- [x] **Strict 3-Tier Frontend Data Pipeline (RULES §19 / AGENTS.md)**: UI components (`.tsx`) must never fetch directly or use ad-hoc async wrappers. All client data fetching strictly adheres to: `Component (.tsx)` ➔ `Custom Hook (@afritrade/hooks/src/hooks/<domain>.hooks.ts)` ➔ `API Function (@afritrade/hooks/src/api/<domain>.api.ts)` ➔ `Backend API (/api/v1/...)`.
- [x] **Shared UI Components Purity (AGENTS.md Rule 16 amended / RULES §19)**: Shared components in `packages/ui` must remain purely presentational and never fetch data directly.
- [x] **Mandatory Mutating Payload Validation on Client & Server (RULES §10b, §20)**: Every mutation (`POST`, `PUT`, `PATCH`) must validate input using `Schema.parse(input)` on the client before network dispatch and be enforced on the backend via NestJS Zod DTOs (`createZodDto`) and `ZodValidationPipe`.
- [x] **Strict Error Taxonomy (RULES §10, §11, §12)**: Every error carries an explicit, typed domain code from `ErrorCode` in `packages/shared` (`DOMAIN_ENTITY_REASON` format, e.g. `USER_NOT_FOUND`, `DASHBOARD_METRIC_UNAVAILABLE`).
- [x] **Backend Module Test Coverage (RULES §15, §19)**: Dedicated `.spec.ts` test files in `apps/api/src/modules/` test controllers and services under standard, edge, and error conditions.
- [x] **Design-First (Stitch) & Design Token Integrity (AGENTS.md Rule 21 / DESIGN.md)**: All colors, typography, borders, and spacing must adhere to CSS variables defined in `globals.css` and `design/stitch/DESIGN.md`. No ad-hoc hex codes or magic inline styles.
- [x] **Documentation Synchronization (RULES §17)**: Any change altering architecture, schemas, scope, or operations updates documentation in the same PR (`ARCHITECTURE.md`, `04-Backend-Schemas.md`, `docs/INFRA.md`).

---

## 2. Five-Phase Implementation Roadmap Overview

```mermaid
flowchart TD
    P1["Phase 1: Canonical Dashboard Schemas, Real Analytics Aggregations & User Profile API\nBranch: feature/week4-phase-1-dashboard-profile-engine"]
    P2["Phase 2: 3-Tier Client Hooks, Pure UI Components & Buyer Dashboard Experience\nBranch: feature/week4-phase-2-buyer-dashboard-profile"]
    P3["Phase 3: Supplier Dashboard, Inventory Lots & Read-Only Incoming Orders\nBranch: feature/week4-phase-3-supplier-dashboard-oversight"]
    P4["Phase 4: Admin Operations Tower, Order Oversight & KYB/Logistics Integration\nBranch: feature/week4-phase-4-admin-platform-console"]
    P5["Phase 5: Global Design Polish, Usability Testing Protocol & Defense Walkthrough\nBranch: feature/week4-phase-5-polish-testing-defense-prep"]

    P1 --> P2
    P2 --> P3
    P3 --> P4
    P4 --> P5
```

---

## Phase 1: Canonical Dashboard Schemas, Real Analytics Aggregations & User Profile API

### 1.1 Objective & Scope
Define typed Zod contracts in `packages/shared` for role-based dashboard summaries (`BuyerDashboardDto`, `SupplierDashboardDto`, `AdminDashboardDto`) and user profile operations. Replace mock and stubbed queries in `apps/api/src/modules/dashboard/dashboard.service.ts` with real database aggregations:
- **Buyer**: Accurate counts of total, active, and delivered orders; total spend aggregated strictly per currency from confirmed payments.
- **Supplier**: Count of active product lots, count of incoming orders, and settled revenue aggregated strictly per currency from non-cancelled orders containing the supplier's products.
- **Admin**: User counts by role, pending KYB count, active listings, total orders, complete order status distribution map, and platform trade volume aggregated strictly per currency.
- **User Profile**: Provide endpoints to fetch and update basic profile preferences (full name, phone, notification preferences) while enforcing email and role immutability.

### 1.2 Git Branch
`feature/week4-phase-1-dashboard-profile-engine`

### 1.3 Target File Inventory
- `packages/shared/src/schemas/dashboard.schema.ts` (New canonical Zod schemas for Buyer, Supplier, and Admin dashboard metrics)
- `packages/shared/src/schemas/users.schema.ts` (Profile update and preference schemas)
- `packages/shared/src/types/error-codes.ts` (Extend with Week 4 dashboard and profile error codes)
- `packages/shared/src/index.ts` (Export new schemas and types)
- `packages/shared/src/schemas/dashboard.schema.spec.ts` (Unit tests for dashboard schemas)
- `apps/api/src/modules/dashboard/dashboard.service.ts` (Real database aggregations with currency separation)
- `apps/api/src/modules/dashboard/dashboard.controller.ts` (Versioned endpoints returning typed DTOs)
- `apps/api/src/modules/dashboard/dashboard.service.spec.ts` (Comprehensive unit test coverage)
- `apps/api/src/modules/users/users.service.ts` (Profile retrieval and mutation methods)
- `apps/api/src/modules/users/users.controller.ts` (Profile endpoints `/users/profile`)
- `apps/api/src/modules/users/users.service.spec.ts` (Profile service unit tests)

### 1.4 Step-by-Step Technical Implementation

#### Step 1.1: Shared Error Taxonomy Expansion (`packages/shared/src/types/error-codes.ts`)
```typescript
// packages/shared/src/types/error-codes.ts
export enum ErrorCode {
  // Existing Auth, Geo, KYB, Catalog, Logistics, Orders, Payments...

  // Week 4 Dashboard & User Profile Taxonomy
  DASHBOARD_METRIC_UNAVAILABLE = "DASHBOARD_METRIC_UNAVAILABLE",
  DASHBOARD_INVALID_ROLE = "DASHBOARD_INVALID_ROLE",
  PROFILE_UPDATE_FAILED = "PROFILE_UPDATE_FAILED",
  PROFILE_EMAIL_IMMUTABLE = "PROFILE_EMAIL_IMMUTABLE",
  PROFILE_ROLE_IMMUTABLE = "PROFILE_ROLE_IMMUTABLE",
}
```

#### Step 1.2: Canonical Dashboard Zod Schemas (`packages/shared/src/schemas/dashboard.schema.ts`)
```typescript
// packages/shared/src/schemas/dashboard.schema.ts
import { z } from "zod";
import { Role, KybStatus, OrderStatus } from "../types/enums";

export const CurrencyTotalSchema = z.object({
  currency: z.string().min(3).max(3),
  total: z.string(),
});
export type CurrencyTotal = z.infer<typeof CurrencyTotalSchema>;

export const BuyerDashboardDtoSchema = z.object({
  role: z.literal(Role.BUYER),
  totalOrders: z.number().int().nonnegative(),
  activeOrders: z.number().int().nonnegative(),
  deliveredOrders: z.number().int().nonnegative(),
  spendByCurrency: z.array(CurrencyTotalSchema),
  recentOrders: z.array(z.any()).optional(),
});
export type BuyerDashboardDto = z.infer<typeof BuyerDashboardDtoSchema>;

export const SupplierDashboardDtoSchema = z.object({
  role: z.literal(Role.SUPPLIER),
  kybStatus: z.nativeEnum(KybStatus),
  activeProducts: z.number().int().nonnegative(),
  incomingOrders: z.number().int().nonnegative(),
  revenueByCurrency: z.array(CurrencyTotalSchema),
  recentOrders: z.array(z.any()).optional(),
});
export type SupplierDashboardDto = z.infer<typeof SupplierDashboardDtoSchema>;

export const AdminDashboardDtoSchema = z.object({
  role: z.literal(Role.ADMIN),
  usersByRole: z.record(z.string(), z.number().int().nonnegative()),
  pendingKyb: z.number().int().nonnegative(),
  activeProducts: z.number().int().nonnegative(),
  totalOrders: z.number().int().nonnegative(),
  ordersByStatus: z.record(z.string(), z.number().int().nonnegative()),
  tradeVolumeByCurrency: z.array(CurrencyTotalSchema),
});
export type AdminDashboardDto = z.infer<typeof AdminDashboardDtoSchema>;

export const DashboardSummaryDtoSchema = z.discriminatedUnion("role", [
  BuyerDashboardDtoSchema,
  SupplierDashboardDtoSchema,
  AdminDashboardDtoSchema,
]);
export type DashboardSummaryDto = z.infer<typeof DashboardSummaryDtoSchema>;
```

#### Step 1.3: User Profile & Preference Schemas (`packages/shared/src/schemas/users.schema.ts`)
```typescript
// packages/shared/src/schemas/users.schema.ts
import { z } from "zod";

export const UpdateUserProfileSchema = z.object({
  fullName: z.string().trim().min(2, "Full name must be at least 2 characters").max(100).optional(),
  phoneNumber: z.string().trim().regex(/^\+?[1-9]\d{6,14}$/, "Invalid international phone format").optional(),
});
export type UpdateUserProfileInput = z.infer<typeof UpdateUserProfileSchema>;

export const UserProfileDtoSchema = z.object({
  id: z.string().uuid(),
  email: z.string().email(),
  fullName: z.string(),
  role: z.string(),
  countryCode: z.string().nullable(),
  phoneNumber: z.string().nullable().optional(),
  createdAt: z.string().datetime(),
});
export type UserProfileDto = z.infer<typeof UserProfileDtoSchema>;
```

#### Step 1.4: Real Analytics Aggregations in Backend (`apps/api/src/modules/dashboard/dashboard.service.ts`)
```typescript
// apps/api/src/modules/dashboard/dashboard.service.ts
import { Injectable } from "@nestjs/common";
import { KybStatus, OrderStatus, Role, type DashboardSummaryDto } from "@afritrade/shared";
import { PrismaService } from "../../prisma/prisma.service";

@Injectable()
export class DashboardService {
  constructor(private readonly prisma: PrismaService) {}

  async summary(userId: string, role: Role): Promise<DashboardSummaryDto> {
    if (role === Role.BUYER) {
      const [totalOrders, activeOrders, deliveredOrders, paidOrders] = await Promise.all([
        this.prisma.order.count({ where: { buyerId: userId } }),
        this.prisma.order.count({
          where: {
            buyerId: userId,
            status: { notIn: [OrderStatus.DELIVERED, OrderStatus.CANCELLED] },
          },
        }),
        this.prisma.order.count({
          where: { buyerId: userId, status: OrderStatus.DELIVERED },
        }),
        this.prisma.order.findMany({
          where: { buyerId: userId, status: { not: OrderStatus.CANCELLED } },
          include: { currency: true },
        }),
      ]);

      const spendMap = new Map<string, number>();
      for (const ord of paidOrders) {
        const curr = ord.currency.code;
        spendMap.set(curr, (spendMap.get(curr) ?? 0) + Number(ord.totalAmount));
      }

      const spendByCurrency = Array.from(spendMap.entries()).map(([currency, total]) => ({
        currency,
        total: total.toFixed(2),
      }));

      return {
        role: Role.BUYER,
        totalOrders,
        activeOrders,
        deliveredOrders,
        spendByCurrency,
      };
    }

    if (role === Role.SUPPLIER) {
      const profile = await this.prisma.businessProfile.findUnique({ where: { userId } });
      const kybStatus = profile?.kybStatus ?? KybStatus.NOT_SUBMITTED;

      if (!profile) {
        return {
          role: Role.SUPPLIER,
          kybStatus,
          activeProducts: 0,
          incomingOrders: 0,
          revenueByCurrency: [],
        };
      }

      const [activeProducts, incomingOrdersCount, incomingOrders] = await Promise.all([
        this.prisma.product.count({
          where: { businessProfileId: profile.id, isActive: true },
        }),
        this.prisma.order.count({
          where: { items: { some: { product: { businessProfileId: profile.id } } } },
        }),
        this.prisma.order.findMany({
          where: {
            status: { not: OrderStatus.CANCELLED },
            items: { some: { product: { businessProfileId: profile.id } } },
          },
          include: {
            currency: true,
            items: {
              where: { product: { businessProfileId: profile.id } },
            },
          },
        }),
      ]);

      const revenueMap = new Map<string, number>();
      for (const ord of incomingOrders) {
        const curr = ord.currency.code;
        const supplierItemSubtotal = ord.items.reduce(
          (sum, item) => sum + Number(item.unitPrice) * item.quantity,
          0,
        );
        revenueMap.set(curr, (revenueMap.get(curr) ?? 0) + supplierItemSubtotal);
      }

      const revenueByCurrency = Array.from(revenueMap.entries()).map(([currency, total]) => ({
        currency,
        total: total.toFixed(2),
      }));

      return {
        role: Role.SUPPLIER,
        kybStatus,
        activeProducts,
        incomingOrders: incomingOrdersCount,
        revenueByCurrency,
      };
    }

    // Role.ADMIN
    const [buyers, suppliers, pendingKyb, activeProducts, totalOrders, allOrders] = await Promise.all([
      this.prisma.user.count({ where: { role: Role.BUYER } }),
      this.prisma.user.count({ where: { role: Role.SUPPLIER } }),
      this.prisma.businessProfile.count({ where: { kybStatus: KybStatus.PENDING } }),
      this.prisma.product.count({ where: { isActive: true } }),
      this.prisma.order.count(),
      this.prisma.order.findMany({
        where: { status: { not: OrderStatus.CANCELLED } },
        include: { currency: true },
      }),
    ]);

    // Calculate status distribution
    const statusCounts = await this.prisma.order.groupBy({
      by: ["status"],
      _count: { status: true },
    });
    const ordersByStatus: Record<string, number> = {};
    for (const sc of statusCounts) {
      ordersByStatus[sc.status] = sc._count.status;
    }

    // Calculate volume strictly per currency
    const volumeMap = new Map<string, number>();
    for (const ord of allOrders) {
      const curr = ord.currency.code;
      volumeMap.set(curr, (volumeMap.get(curr) ?? 0) + Number(ord.totalAmount));
    }

    const tradeVolumeByCurrency = Array.from(volumeMap.entries()).map(([currency, total]) => ({
      currency,
      total: total.toFixed(2),
    }));

    return {
      role: Role.ADMIN,
      usersByRole: { [Role.BUYER]: buyers, [Role.SUPPLIER]: suppliers },
      pendingKyb,
      activeProducts,
      totalOrders,
      ordersByStatus,
      tradeVolumeByCurrency,
    };
  }
}
```

### 1.5 Deliverables Checklist
- [ ] Canonical Zod schemas for Buyer, Supplier, and Admin dashboard metrics registered in `packages/shared`.
- [ ] User profile update schema and DTO defined in `packages/shared/src/schemas/users.schema.ts`.
- [ ] Error codes for dashboard and profile operations added to `ErrorCode` enum.
- [ ] Supplier revenue aggregation accurately computes line-item subtotal from non-cancelled orders.
- [ ] Admin order status distribution map and per-currency trade volume accurately aggregated.
- [ ] User profile GET and PATCH endpoints implemented in `users.module`.
- [ ] Unit test suites `dashboard.service.spec.ts` and `users.service.spec.ts` pass with 100% coverage.

---

## Phase 2: 3-Tier Client Hooks, Pure UI Components & Buyer Dashboard Experience

### 2.1 Objective & Scope
Strictly decouple data fetching from `@afritrade/ui` to comply with **AGENTS.md Rule 16 (amended)** and **RULES §19** (shared UI components never fetch data). Expand `@afritrade/hooks` with domain-specific client functions and React Query hooks for dashboards and user profiles. Build out the complete Buyer Dashboard view in `apps/web/src/app/(dashboard)/@buyer`:
- Visual spend breakdown cards per currency with persistent "Simulated" badges.
- Active orders widget with live tracking chips and 1-click navigation to `/orders/[id]`.
- Complete order history summary table with status badges and details modal.
- Buyer Profile management section (viewing registered country, editing name and contact information).

### 2.2 Git Branch
`feature/week4-phase-2-buyer-dashboard-profile`

### 2.3 Target File Inventory
- `packages/hooks/src/api/dashboard.api.ts` (Typed API calls returning `DashboardSummaryDto`)
- `packages/hooks/src/hooks/dashboard.hooks.ts` (React Query hooks for dashboard data)
- `packages/hooks/src/api/user.api.ts` (User profile API functions with client-side Zod validation)
- `packages/hooks/src/hooks/user.hooks.ts` (React Query hooks for profile queries and mutations)
- `packages/ui/src/components/DashboardView.tsx` (Refactor to pure presentational component receiving props)
- `packages/ui/src/components/MetricCard.tsx` (Enhanced typography and currency formatting)
- `apps/web/src/app/(dashboard)/@buyer/dashboard/page.tsx` (Connected Buyer Dashboard page)
- `apps/web/src/app/(dashboard)/@buyer/profile/page.tsx` or modal (Buyer profile settings)
- `packages/hooks/src/api/validation.spec.ts` (Extend client validation tests for profile updates)

### 2.4 Step-by-Step Technical Implementation

#### Step 2.1: Client-Side Mutating Payload Validation (`packages/hooks/src/api/user.api.ts`)
```typescript
// packages/hooks/src/api/user.api.ts
import { UpdateUserProfileSchema, type UpdateUserProfileInput, type UserProfileDto } from "@afritrade/shared";
import { defaultApiClient, type ApiClient } from "../client";

export async function getUserProfile(client: ApiClient = defaultApiClient): Promise<UserProfileDto> {
  const res = await client.get<UserProfileDto>("/users/profile");
  return res.data;
}

export async function updateUserProfile(
  input: UpdateUserProfileInput,
  client: ApiClient = defaultApiClient,
): Promise<UserProfileDto> {
  // Fail-fast client validation (RULES §10b, §20)
  const validated = UpdateUserProfileSchema.parse(input);
  const res = await client.patch<UserProfileDto>("/users/profile", validated);
  return res.data;
}
```

#### Step 2.2: Pure Presentational Dashboard View (`packages/ui/src/components/DashboardView.tsx`)
Refactor `DashboardView` to take `data` and `isLoading` as props, ensuring `packages/ui` contains zero data-fetching side effects:
```tsx
// packages/ui/src/components/DashboardView.tsx (Excerpt)
export interface DashboardViewProps {
  summary: DashboardSummaryDto;
  recentOrders?: any[];
  adminRoutePrefix?: string;
  onRefresh?: () => void;
}

export function BuyerDashboardView({ summary, recentOrders }: { summary: BuyerDashboardDto; recentOrders?: any[] }) {
  return (
    <div className="space-y-8">
      <div className="flex items-center justify-between pb-2">
        <SimulatedBadge />
        <span className="text-xs text-muted-foreground">Amounts settled via Simulated Mock Provider</span>
      </div>

      {/* KPI Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <MetricCard label="Total Orders" value={summary.totalOrders} icon={<ClipboardList size={22} />} />
        <MetricCard label="Active / In Flight" value={summary.activeOrders} icon={<Truck size={22} />} />
        <MetricCard label="Delivered" value={summary.deliveredOrders} icon={<Package size={22} />} />
        <MetricCard
          label="Settled Spend"
          value={
            summary.spendByCurrency.length > 0 ? (
              <div className="space-y-1 text-lg">
                {summary.spendByCurrency.map((s) => (
                  <div key={s.currency} className="tabular-nums font-bold">
                    {s.currency} {Number(s.total).toLocaleString()}
                  </div>
                ))}
              </div>
            ) : (
              "0.00"
            )
          }
          icon={<Coins size={22} />}
        />
      </div>

      {/* Quick Actions & Recent Orders Table */}
      ...
    </div>
  );
}
```

#### Step 2.3: Connected Buyer Dashboard Page (`apps/web/src/app/(dashboard)/@buyer/dashboard/page.tsx`)
```tsx
// apps/web/src/app/(dashboard)/@buyer/dashboard/page.tsx
"use client";

import { Role, type BuyerDashboardDto } from "@afritrade/shared";
import { RequireRole, useAuth, Badge } from "@afritrade/ui";
import { useDashboardSummary, useBuyerOrders } from "@afritrade/hooks";
import { BuyerDashboardView } from "@afritrade/ui";

export default function BuyerDashboardPage() {
  const { user } = useAuth();
  const { data, isLoading, error } = useDashboardSummary();
  const { data: recentOrders } = useBuyerOrders(1, 5);

  return (
    <RequireRole roles={[Role.BUYER]}>
      <div className="space-y-6">
        <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-2 border-b border-border">
          <div>
            <div className="flex items-center gap-2.5 mb-1">
              <h1 className="text-2xl font-bold tracking-tight">
                Welcome{user ? `, ${user.fullName}` : ""}
              </h1>
              <Badge variant="outline" className="text-xs font-semibold uppercase">Buyer</Badge>
              {user?.countryCode && (
                <Badge variant="secondary" className="text-xs font-mono font-medium">{user.countryCode}</Badge>
              )}
            </div>
            <p className="text-sm text-muted-foreground">
              Wholesale procurement overview, spend metrics, and active orders.
            </p>
          </div>
        </header>

        {isLoading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 animate-pulse">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-32 bg-muted rounded-xl" />
            ))}
          </div>
        ) : error || !data ? (
          <div className="p-4 bg-destructive/10 text-destructive rounded-lg text-sm">Failed to load dashboard metrics.</div>
        ) : (
          <BuyerDashboardView summary={data as BuyerDashboardDto} recentOrders={recentOrders} />
        )}
      </div>
    </RequireRole>
  );
}
```

### 2.5 Deliverables Checklist
- [ ] `@afritrade/ui` components refactored to be purely presentational, eliminating direct hook calls inside shared packages.
- [ ] `useDashboardSummary` and `useUserProfile` hooks implemented in `@afritrade/hooks`.
- [ ] Buyer Dashboard displays accurate spend per currency with simulated badges and recent orders.
- [ ] Buyer Profile view/edit component supports updating full name and phone number with schema validation.
- [ ] Client validation tests verify fail-fast behavior on malformed profile inputs.

---

## Phase 3: Supplier Dashboard, Inventory Lots & Read-Only Incoming Orders

### 3.1 Objective & Scope
Deliver the complete Supplier Dashboard in `apps/web/src/app/(dashboard)/@supplier/dashboard`:
- Settled revenue metrics aggregated per currency with prominent simulated settlement disclosure.
- Inventory lot summary (active vs inactive products) with one-click navigation to lot creation (`/products/new`).
- Incoming orders feed displaying buyer location, ordered items, total settlement, and live horizontal fulfillment status.
- Strict enforcement of the **Supplier Order Read-Only Principle**: Incoming orders remain strictly viewable without manual status advance buttons.
- Compliance Verification Widget highlighting KYB approval state with contextual calls to action.

### 3.2 Git Branch
`feature/week4-phase-3-supplier-dashboard-oversight`

### 3.3 Target File Inventory
- `apps/web/src/app/(dashboard)/@supplier/dashboard/page.tsx` (Connected Supplier Dashboard)
- `packages/ui/src/components/SupplierDashboardView.tsx` (Pure presentational supplier dashboard)
- `apps/web/src/app/(dashboard)/@supplier/orders/page.tsx` (Enhanced supplier incoming orders table)
- `apps/web/src/app/(dashboard)/@supplier/products/page.tsx` (Listings summary table with status toggle)
- `packages/hooks/src/hooks/catalog.hooks.ts` (Listing summary filters)

### 3.4 Step-by-Step Technical Implementation

#### Step 3.1: Presentational Supplier Dashboard View (`packages/ui/src/components/SupplierDashboardView.tsx`)
```tsx
// packages/ui/src/components/SupplierDashboardView.tsx (Excerpt)
export function SupplierDashboardView({
  summary,
  incomingOrders,
}: {
  summary: SupplierDashboardDto;
  incomingOrders?: any[];
}) {
  return (
    <div className="space-y-8">
      {/* KYB Compliance Banner */}
      <div className="flex flex-wrap items-center justify-between gap-4 p-4 rounded-xl bg-card border border-border">
        <div className="flex items-center gap-3">
          <span className="text-xs font-semibold text-muted-foreground">Compliance Verification:</span>
          <KybBadge status={summary.kybStatus} />
        </div>
        {summary.kybStatus !== KybStatus.APPROVED && (
          <Link href="/kyb">
            <Button size="sm" variant="outline" className="text-xs">
              Complete Business Verification →
            </Button>
          </Link>
        )}
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
        <MetricCard label="Active Product Lots" value={summary.activeProducts} icon={<Package size={22} />} />
        <MetricCard label="Incoming Orders" value={summary.incomingOrders} icon={<Receipt size={22} />} />
        <MetricCard
          label="Settled Revenue (Simulated)"
          value={
            summary.revenueByCurrency.length > 0 ? (
              <div className="space-y-1 text-lg">
                {summary.revenueByCurrency.map((r) => (
                  <div key={r.currency} className="tabular-nums font-bold">
                    {r.currency} {Number(r.total).toLocaleString()}
                  </div>
                ))}
              </div>
            ) : (
              "0.00"
            )
          }
          icon={<Coins size={22} />}
        />
      </div>

      {/* Incoming Orders Feed (Read-Only) */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold">Incoming Fulfillment Orders</h2>
            <p className="text-xs text-muted-foreground">
              Orders placed by verified buyers. Fulfillment statuses are updated by Admin operations.
            </p>
          </div>
          <Link href="/orders">
            <Button variant="ghost" size="sm" className="gap-1 text-xs">
              <span>View All Orders</span>
              <ArrowRight size={14} />
            </Button>
          </Link>
        </div>
        ...
      </div>
    </div>
  );
}
```

### 3.5 Deliverables Checklist
- [ ] Supplier Dashboard displays accurate per-currency revenue aggregated from confirmed orders.
- [ ] Incoming orders table provides real-time tracking visibility with zero unauthorized mutation controls.
- [ ] Contextual KYB banner guides pending/unverified suppliers to complete business compliance.
- [ ] Product inventory summary displays active vs inactive lots with quick toggle integration.

---

## Phase 4: Admin Operations Tower, Order Oversight & KYB/Logistics Integration

### 4.1 Objective & Scope
Finalize the Admin Control Tower in `apps/admin/src/app`:
- Comprehensive platform metrics: active buyers, verified suppliers, pending KYB verification queue, total orders, and simulated trade volume per currency.
- Order milestone distribution chart/breakdown visualising all 7 statuses (`ORDER_PLACED` through `DELIVERED`).
- Seamless shortcut panels to primary admin operational workflows:
  1. **KYB Verification Queue** (`/kyb`): Single-click approve/reject with mandatory audit reason.
  2. **Logistics Partner Management** (`/logistics`): Curated partner activation, coverage inspection, and deactivation.
  3. **Order Oversight Console** (`/orders` & `/orders/[id]`): Centralized shipment progression engine.
- Strict adherence to **AGENTS.md Rule 23**: The Admin "Users" group remains strictly a non-functional design placeholder until scope expansion.

### 4.2 Git Branch
`feature/week4-phase-4-admin-platform-console`

### 4.3 Target File Inventory
- `apps/admin/src/app/page.tsx` (Connected Admin Operations Dashboard)
- `packages/ui/src/components/AdminDashboardView.tsx` (Pure presentational Admin Dashboard)
- `apps/admin/src/components/OrderDistributionWidget.tsx` (Status distribution bar)
- `apps/admin/src/app/orders/page.tsx` (Enhanced filtering by status and currency)
- `apps/admin/src/app/kyb/page.tsx` (Queue counter badge and fast review actions)
- `apps/admin/src/app/logistics/page.tsx` (Active partner summary)

### 4.4 Step-by-Step Technical Implementation

#### Step 4.1: Order Distribution Widget (`apps/admin/src/components/OrderDistributionWidget.tsx`)
```tsx
// apps/admin/src/components/OrderDistributionWidget.tsx
import React from "react";
import { ORDER_STATUS_LABELS, OrderStatus } from "@afritrade/shared";

export function OrderDistributionWidget({ distribution }: { distribution: Record<string, number> }) {
  const total = Object.values(distribution).reduce((a, b) => a + b, 0);

  const statuses = [
    OrderStatus.ORDER_PLACED,
    OrderStatus.PAYMENT_CONFIRMED,
    OrderStatus.LOGISTICS_ASSIGNED,
    OrderStatus.PICKED_UP,
    OrderStatus.IN_TRANSIT,
    OrderStatus.CUSTOMS,
    OrderStatus.DELIVERED,
    OrderStatus.CANCELLED,
  ];

  return (
    <div className="p-6 rounded-xl bg-card border border-border space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="font-bold text-sm">Order Fulfillment Lifecycle Distribution</h3>
        <span className="text-xs font-mono text-muted-foreground">{total} Total Orders</span>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        {statuses.map((st) => {
          const count = distribution[st] ?? 0;
          const pct = total > 0 ? ((count / total) * 100).toFixed(0) : "0";
          return (
            <div key={st} className="p-3 bg-muted/40 rounded-lg border border-border/50">
              <span className="text-[11px] font-medium text-muted-foreground block truncate">
                {ORDER_STATUS_LABELS[st] || st}
              </span>
              <div className="flex items-baseline justify-between mt-1">
                <span className="text-lg font-extrabold">{count}</span>
                <span className="text-[10px] text-muted-foreground">{pct}%</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
```

### 4.5 Deliverables Checklist
- [ ] Admin Control Tower displays platform KPIs with accurate per-currency trade volume.
- [ ] Order fulfillment lifecycle distribution widget visualizes bottlenecks across the 7 stages.
- [ ] Operational navigation shortcuts link directly into KYB queue and logistics carrier consoles.
- [ ] AGENTS.md Rule 23 verified: Users & KYC placeholder screens remain non-functional design shells.

---

## Phase 5: Global Design Polish, Usability Testing Protocol & Defense Walkthrough

### 5.1 Objective & Scope
Execute the final polish pass, establish usability testing infrastructure for 30 users, prepare the capstone defense presentation walkthrough, and document the provider abstraction architecture:
1. **Design Token Audit**: Audit all screens against `design/stitch/DESIGN.md`, ensuring CSS variables for color, spacing, radius, and typography are utilized consistently across both `apps/web` and `apps/admin`.
2. **Usability Testing Protocol (`docs/testing/USABILITY_TESTING_GUIDE.md`)**: Complete test protocol, scenario tasks, and SUS (System Usability Scale) survey instrument targeting the 80% positive benchmark across 30 users.
3. **Capstone Defense Walkthrough (`docs/defense/CAPSTONE_DEFENSE_WALKTHROUGH.md`)**: Detailed script and step-by-step click path for the defense presentation.
4. **Provider Abstraction Architecture Guide (`docs/architecture/PROVIDER_ABSTRACTION.md`)**: Comprehensive documentation detailing how `MockPaymentProvider` and manual `LogisticsProvider` decouple the core domain, and the exact steps to enable live Paystack/Flutterwave and Freight APIs in Phase 1.
5. **Full Suite Health & Regression Pass**: Verify 100% test pass, clean production builds, and updated documentation across the entire monorepo.

### 5.2 Git Branch
`feature/week4-phase-5-polish-testing-defense-prep`

### 5.3 Target File Inventory
- `docs/testing/USABILITY_TESTING_GUIDE.md` (Complete 30-user testing protocol and evaluation rubric)
- `docs/defense/CAPSTONE_DEFENSE_WALKTHROUGH.md` (Defense demo script and backup procedures)
- `docs/architecture/PROVIDER_ABSTRACTION.md` (Extension points for live gateways and freight APIs)
- `README.md` (Updated project overview, quickstart, and defense links)
- `docs/product/04-Backend-Schemas.md` (Sync all schemas with final database state)
- `ARCHITECTURE.md` (Sync with final module structure and route definitions)

### 5.4 Step-by-Step Technical Implementation

#### Step 5.1: Usability Testing Guide (`docs/testing/USABILITY_TESTING_GUIDE.md`)
Structure the 30-user evaluation around standard B2B procurement tasks:
- **Task 1 (Buyer)**: Register, browse catalog, filter by country (Ghana) and category, place an order for 2 lots, and complete simulated checkout.
- **Task 2 (Buyer)**: Track order progression via horizontal stepper and locate settlement reference.
- **Task 3 (Supplier)**: Register, submit business KYB verification details, and review incoming orders feed.
- **Task 4 (Admin)**: Review supplier KYB submission, approve business with audit note, assign logistics carrier to confirmed order, and advance milestone.
- **Metric Collection**: 10-item System Usability Scale (SUS) survey targeting a score of $\ge 80\%$.

#### Step 5.2: Provider Abstraction Documentation (`docs/architecture/PROVIDER_ABSTRACTION.md`)
Document the exact architectural boundary:
```
           ┌──────────────────────────────────────────────┐
           │             Orders & Payments Core           │
           └──────────────────────┬───────────────────────┘
                                  │
                                  ▼
                   ┌─────────────────────────────┐
                   │   PaymentProvider Interface │
                   └──────────────┬──────────────┘
                                  │
                ┌─────────────────┴─────────────────┐
                ▼                                   ▼
     ┌───────────────────────┐           ┌───────────────────────┐
     │  MockPaymentProvider  │           │   PaystackProvider    │
     │     (MVP Default)     │           │   (Phase 1 Adapter)   │
     │  • Zero API Keys      │           │  • Live NGN / ZAR     │
     │  • Always Succeeds    │           │  • Webhook Verification│
     │  • Deterministic Ref  │           │  • Signature Checking │
     └───────────────────────┘           └───────────────────────┘
```

### 5.5 Deliverables Checklist
- [ ] Design tokens, typography, and dark/light modes audited and polished across all screens.
- [ ] `docs/testing/USABILITY_TESTING_GUIDE.md` created with 30-user protocol and SUS questionnaire.
- [ ] `docs/defense/CAPSTONE_DEFENSE_WALKTHROUGH.md` created with timed presentation path.
- [ ] `docs/architecture/PROVIDER_ABSTRACTION.md` documents payment and logistics expansion paths.
- [ ] Monorepo build and all unit/integration tests succeed across all packages with zero regressions.

---

## 3. Definition of Done (DoD) Demonstration Script

At the conclusion of Week 4, execute the following end-to-end acceptance demonstration to prove the project is defense-ready:

| Step | Persona | Action | Expected Outcome |
| :---: | :--- | :--- | :--- |
| **1** | **Buyer** | Log in as `buyer@afritrade.test`, open Buyer Dashboard | Spend metrics display accurately per currency with "Simulated" badge. Active orders widget links to order tracker. |
| **2** | **Buyer** | Open Profile settings, update phone number and name | Changes save with client-side Zod validation and reflect immediately on the dashboard. |
| **3** | **Supplier** | Log in as `supplier@example.com`, open Supplier Dashboard | Compliance badge shows `APPROVED`. Active lots count and incoming orders count match database. Revenue is summed per currency. |
| **4** | **Supplier** | Inspect incoming orders feed | Orders appear with buyer location and status. View is strictly read-only with no status transition buttons. |
| **5** | **Admin** | Log in to Admin portal, open Operations Control Tower | Platform overview cards show registered users, pending KYB, and trade volume. Status distribution bar renders milestone proportions. |
| **6** | **Admin** | Click KYB shortcut, review pending supplier, approve with reason | Business profile updates to `APPROVED` and audit entry is appended to `AdminAuditLog`. |
| **7** | **Admin** | Click Logistics shortcut, verify curated carriers (AGL, Bolloré, DHL) | Carrier details and country coverage display accurately. |
| **8** | **Admin** | Navigate to `/orders/[id]`, advance shipment milestone | Horizontal tracker updates, milestone event log appends event, and action is audited. |
| **9** | **Evaluator** | Verify responsive design on mobile and desktop viewports | Layout adapts seamlessly without horizontal overflows, using CSS variable design tokens. |
| **10** | **Evaluator** | Run `pnpm test` and `pnpm build` across monorepo | All tests pass, all packages build successfully, and no lint or type errors exist. |

---

## 4. Phase Execution Summary Table

| Phase | Branch Name | Core Deliverable | Key Tech Stack | Estimated Effort |
| :--- | :--- | :--- | :--- | :--- |
| **Phase 1** | `feature/week4-phase-1-dashboard-profile-engine` | Canonical dashboard Zod schemas, backend aggregation engine, user profile API | `packages/shared`, NestJS, Prisma, Jest | 1 Day |
| **Phase 2** | `feature/week4-phase-2-buyer-dashboard-profile` | 3-tier hooks, pure presentational UI, Buyer Dashboard & Profile settings | Next.js, TanStack Query, Tailwind | 1 Day |
| **Phase 3** | `feature/week4-phase-3-supplier-dashboard-oversight` | Supplier Dashboard, inventory lot summary, read-only incoming orders feed | Next.js, `@afritrade/ui`, Tailwind | 1 Day |
| **Phase 4** | `feature/week4-phase-4-admin-platform-console` | Admin Control Tower, order distribution widget, operational workflows | Next.js, `@afritrade/ui`, Tailwind | 1 Day |
| **Phase 5** | `feature/week4-phase-5-polish-testing-defense-prep` | UI polish, usability testing protocol, defense walkthrough, provider abstraction guide | Markdown, CSS variables, Monorepo build | 1 Day |

---

## 5. Architectural Invariants, Governance & Safeguards

To prevent scope creep and maintain strict architectural discipline throughout Week 4:

1. **Simulated Currency Integrity (RULES §1, §2)**: Never calculate cross-currency totals or combine simulated mock payments with real money. Every dashboard revenue, spend, or trade-volume card must present figures grouped by currency and labelled "Simulated".
2. **Supplier Read-Only Enforcement (SCOPE.md / AGENTS.md)**: Supplier incoming orders must NOT include status update controls. Milestone transitions are strictly reserved for Admin operations.
3. **Decoupled 3-Tier Architecture (RULES §19 / AGENTS.md)**: No UI component may fetch directly. All network traffic flows through `@afritrade/hooks`. `@afritrade/ui` components must remain purely presentational.
4. **Mandatory Mutating Validation (RULES §10b, §20)**: Client profile mutations must execute `UpdateUserProfileSchema.parse(input)` prior to network transmission.
5. **Scope Guard on Admin Users (AGENTS.md Rule 23)**: Admin "Users" group (Buyers, Suppliers, KYB, KYC placeholder) is strictly design-only. KYC remains an inert placeholder.
6. **Documentation Synchronization (RULES §17)**: Update all architectural and schema documentation in sync with code modifications.
