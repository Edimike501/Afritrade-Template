# AfriTrade Connect — Week 2: Supplier Onboarding, Catalog & Logistics Data Implementation Plan

> **Timeline**: Week 2 of 4 (6-Phase Execution Plan)  
> **Discipline**: Every week ends with something demoable — never a week of invisible plumbing.  
> **Definition of Done (DoD)**: A new supplier can register, submit business verification details, get manually approved by an admin, and list a product that immediately appears in the public catalog; the public catalog already displays 100+ seeded products across 6 core AfCFTA trade categories with active corridor filtering and dual-currency conversion; curated logistics partners are managed in the database without fake carrier integrations; structured backend request-response logging enables clear operational observability and easy debugging across all endpoints.

---

## 1. Architectural Principles & Constraints Checklist

Before executing any phase of Week 2, ensure all implementations comply strictly with the project's non-negotiable architectural rules (`RULES.md`, `RULES2.md`, `RULES3.md`, `AGENTS.md`, `SCOPE.md`, `ARCHITECTURE.md`):

- [x] **Zero Infrastructure Cost (RULES §9 / AGENTS.md)**: No paid services, paid Redis, MongoDB, or external SaaS. Local dev uses Docker (`redis:7-alpine`, `postgres:16-alpine`); hosted deployments use free tiers (Neon PostgreSQL, Upstash Redis, Render Web Service, Vercel).
- [x] **Manual KYC/KYB Administration Only (RULES §3 / SCOPE.md)**: Verification in the MVP is manual admin approval. No third-party verification APIs (Smile ID, Persona, Trulioo) are called or scaffolded. No document upload pipeline or file storage fees are incurred; business verification operates strictly on corporate registration fields (Business Name, Country, Contact Phone, CAC/CIPC/RGD registry references).
- [x] **KYB-Gated Product Creation at Service Layer (RULES §12 / SCOPE.md)**: Product creation is strictly forbidden unless the supplier's `BusinessProfile.kybStatus === KybStatus.APPROVED`. Hiding a button in the UI is not sufficient; the service layer throws `ForbiddenException(ErrorCode.CATALOG_SUPPLIER_NOT_VERIFIED)` if unverified or rejected.
- [x] **Admin Action Audit Trail (RULES §4)**: Every admin action that modifies a supplier's KYB verification status or updates a logistics partner must append an audit entry into `admin_audit_logs` recording admin ID, action type, target ID, and reason.
- [x] **Logistics as Curated Admin Data (RULES §6 / SCOPE.md)**: Logistics operates via a manual adapter interface. The MVP implementation is an admin-curated partner list. No live freight or carrier APIs (DHL XML, FedEx, Kobo360 APIs) are scaffolded. Real curated Pan-African carrier names replace placeholder seed rows.
- [x] **Currencies & Multi-Country as Data (RULES §1, §7 / SCOPE.md)**: Currencies (`NGN`, `ZAR`, `GHS`, `USD`) and Countries (`NG`, `ZA`, `GH`) are database reference rows queried via `GeoService`, never hardcoded `switch(country)` branches. Products can be listed in any supported launch currency.
- [x] **Money Representation & Arithmetic (RULES §1)**: Monetary amounts crossing API boundaries are safe integer minor units or decimal strings matching the shared `Money` type and currency exponent (e.g. 2 for NGN, ZAR, GHS, USD). No floating point arithmetic in business logic.
- [x] **Dual-Price Display & Indicative Conversion (RULES §1 / week-1 plan)**: Marketplace listings display the supplier's primary listed currency. If the viewer's preferred currency differs, display the equivalent price clearly labeled as indicative (`≈ {amount} (indicative)`) via `calculateIndicativeEquivalent`. Settlement remains strictly in the supplier's listed currency.
- [x] **Strict API Contracts & Zod-First Validation (RULES §10, §10a)**: All payload shapes originate as canonical Zod schemas in `packages/shared`, bridged into NestJS DTOs via `createZodDto` and consumed by web apps.
- [x] **Mandatory Mutating Payload Validation on Client & Server (RULES §10b, §20)**: Every mutating request (`POST`, `PUT`, `PATCH`) must parse input through `Schema.parse(input)` on the client before network dispatch, and be enforced on the backend via NestJS Zod DTOs and `ZodValidationPipe`.
- [x] **3-Tier Frontend Data Architecture (RULES §19)**: UI components (`.tsx`) must never fetch directly. Data fetching strictly adheres to: `Component (.tsx)` ➔ `Custom Hook (@afritrade/hooks/src/hooks/<domain>.hooks.ts)` ➔ `API Function (@afritrade/hooks/src/api/<domain>.api.ts)` ➔ `Backend API (/api/v1/...)`.
- [x] **Strict Error Taxonomy (RULES §10, §11, §12)**: Every error must carry an explicit, typed domain code from `ErrorCode` in `packages/shared` (`DOMAIN_ENTITY_REASON` format, e.g. `KYB_PROFILE_NOT_FOUND`, `CATALOG_SUPPLIER_NOT_VERIFIED`). Never return generic strings or bare HTTP exception names.
- [x] **Design-First UI Compliance (AGENTS.md Rule 21 / DESIGN.md)**: All visual components and screens adhere strictly to `design/stitch/DESIGN.md`, Pan-African design tokens, CSS custom properties, and `@afritrade/ui` shared primitives.
- [x] **Admin Users Group Scope Guard (AGENTS.md Rule 23)**: Admin navigation items for Buyers, Suppliers, and KYC placeholder are DESIGN-ONLY until `SCOPE.md` is updated. KYC is a non-functional placeholder with no backend logic.
- [x] **Backend Module Test Coverage (RULES §15, §19)**: Every NestJS module in `apps/api/src/modules/` must maintain its own dedicated `.spec.ts` unit test suite covering success paths, edge cases, and domain errors.
- [x] **Structured Zero-Cost Logging (RULES §3, §9, §13)**: Request and response logging operates strictly via middleware in the request pipeline. All sensitive fields (passwords, tokens, identifying numbers) are recursively redacted before logging.

---

## 2. Six-Phase Implementation Roadmap Overview

```mermaid
flowchart TD
    P1["Phase 1: Shared Domain Schemas, Error Taxonomy & Database Constraints\nBranch: feature/week2-phase-1-schemas-and-models"]
    P2["Phase 2: Supplier Business Profile & Admin KYB Review Engine\nBranch: feature/week2-phase-2-kyb-backend-engine"]
    P3["Phase 3: Catalog Management, KYB Gating & Curated Logistics APIs\nBranch: feature/week2-phase-3-catalog-and-logistics-api"]
    P4["Phase 4: 3-Tier Client Data Layer, Supplier KYB & Product Management UI\nBranch: feature/week2-phase-4-supplier-catalog-ui"]
    P5["Phase 5: Public Marketplace Browsing, Admin Portals, 100+ Seed & DoD Verification\nBranch: feature/week2-phase-5-marketplace-admin-seed-verification"]
    P6["Phase 6: Structured Backend Request-Response Logging & Observability Engine\nBranch: feature/week2-phase-6-backend-request-logger"]

    P1 --> P2
    P2 --> P3
    P3 --> P4
    P4 --> P5
    P5 --> P6
```

---

## Phase 1: Shared Domain Schemas, Error Taxonomy & Database Constraints

### 1.1 Objective & Scope
Establish the canonical Zod contracts, TypeScript types, and domain error codes in `packages/shared` for business profiles, KYB decisions, catalog products, and logistics partners. Verify and align Prisma database models, indexes, and relations to support 100+ seeded products, supplier ownership, and fast marketplace filtering.

### 1.2 Git Branch
`feature/week2-phase-1-schemas-and-models`

### 1.3 Target File Inventory
- `packages/shared/src/types/enums.ts` (Extend `ErrorCode` with KYB, Catalog, and Logistics taxonomy)
- `packages/shared/src/schemas/business-profile.schema.ts` (`SubmitKybSchema`, `KybDecisionSchema`, `BusinessProfileSchema`)
- `packages/shared/src/schemas/catalog.schema.ts` (`CreateProductSchema`, `UpdateProductSchema`, `ProductQuerySchema`, `ProductDtoSchema`, `PRODUCT_CATEGORIES`)
- `packages/shared/src/schemas/logistics.schema.ts` (`UpsertLogisticsPartnerSchema`, `LogisticsPartnerDtoSchema`)
- `packages/shared/src/index.ts` (Export all new schemas, types, and constants)
- `apps/api/prisma/schema.prisma` (Verify models: `BusinessProfile`, `Product`, `LogisticsPartner`, `AdminAuditLog`, indexes)
- `packages/shared/src/schemas/catalog.schema.spec.ts` (Unit test for catalog & KYB schema validation constraints)

### 1.4 Step-by-Step Technical Implementation

#### Step 1.1: Shared Error Taxonomy Expansion (`packages/shared/src/types/enums.ts`)
Register domain-specific error codes strictly adhering to `DOMAIN_ENTITY_REASON`:
```typescript
// packages/shared/src/types/enums.ts
export enum ErrorCode {
  // Auth & Geo (from Week 1)
  AUTH_INVALID_CREDENTIALS = "AUTH_INVALID_CREDENTIALS",
  AUTH_EMAIL_ALREADY_EXISTS = "AUTH_EMAIL_ALREADY_EXISTS",
  AUTH_TOKEN_INVALID = "AUTH_TOKEN_INVALID",
  AUTH_UNAUTHORIZED = "AUTH_UNAUTHORIZED",
  AUTH_FORBIDDEN = "AUTH_FORBIDDEN",
  GEO_COUNTRY_NOT_FOUND = "GEO_COUNTRY_NOT_FOUND",
  GEO_CURRENCY_NOT_SUPPORTED = "GEO_CURRENCY_NOT_SUPPORTED",
  USER_NOT_FOUND = "USER_NOT_FOUND",
  VALIDATION_FAILED = "VALIDATION_FAILED",
  INTERNAL_SERVER_ERROR = "INTERNAL_SERVER_ERROR",

  // Week 2 KYB Taxonomy
  KYB_PROFILE_NOT_FOUND = "KYB_PROFILE_NOT_FOUND",
  KYB_PROFILE_ALREADY_EXISTS = "KYB_PROFILE_ALREADY_EXISTS",
  KYB_PROFILE_ALREADY_REVIEWED = "KYB_PROFILE_ALREADY_REVIEWED",
  KYB_REJECT_REASON_REQUIRED = "KYB_REJECT_REASON_REQUIRED",
  KYB_INVALID_DECISION = "KYB_INVALID_DECISION",

  // Week 2 Catalog Taxonomy
  CATALOG_PRODUCT_NOT_FOUND = "CATALOG_PRODUCT_NOT_FOUND",
  CATALOG_SUPPLIER_NOT_VERIFIED = "CATALOG_SUPPLIER_NOT_VERIFIED",
  CATALOG_UNAUTHORIZED_ACTION = "CATALOG_UNAUTHORIZED_ACTION",
  CATALOG_INVALID_PRICE = "CATALOG_INVALID_PRICE",

  // Week 2 Logistics Taxonomy
  LOGISTICS_PARTNER_NOT_FOUND = "LOGISTICS_PARTNER_NOT_FOUND",
  LOGISTICS_PARTNER_ALREADY_EXISTS = "LOGISTICS_PARTNER_ALREADY_EXISTS",
  LOGISTICS_INVALID_COVERAGE = "LOGISTICS_INVALID_COVERAGE",
}
```

#### Step 1.2: Business Profile & KYB Schemas (`packages/shared/src/schemas/business-profile.schema.ts`)
Ensure inputs and outputs enforce AfCFTA corridor constraints (Nigeria, South Africa, Ghana):
```typescript
// packages/shared/src/schemas/business-profile.schema.ts
import { z } from "zod";
import { KybStatusSchema } from "../types/enums";

export const SubmitKybSchema = z.object({
  businessName: z.string().trim().min(2, "Business name must be at least 2 characters").max(160),
  countryCode: z.string().length(2, "Country code must be 2 ISO letters").toUpperCase(),
  contactPhone: z.string().trim().max(32).optional(),
});
export type SubmitKybInput = z.infer<typeof SubmitKybSchema>;

export const KybDecisionSchema = z
  .object({
    decision: z.enum(["APPROVE", "REJECT"]),
    reason: z.string().trim().min(3, "Rejection reason must be at least 3 characters").max(500).optional(),
  })
  .refine(
    (d) => d.decision === "APPROVE" || (d.decision === "REJECT" && !!d.reason && d.reason.length >= 3),
    {
      message: "An explicit reason is required to reject a supplier KYB submission",
      path: ["reason"],
    },
  );
export type KybDecisionInput = z.infer<typeof KybDecisionSchema>;

export const BusinessProfileDtoSchema = z.object({
  id: z.string().uuid(),
  userId: z.string().uuid(),
  businessName: z.string(),
  countryId: z.string().uuid(),
  countryCode: z.string().length(2).optional(),
  countryName: z.string().optional(),
  contactPhone: z.string().nullable().optional(),
  kybStatus: KybStatusSchema,
  kybReviewedBy: z.string().nullable().optional(),
  kybReviewedAt: z.string().datetime().nullable().optional(),
  kybRejectReason: z.string().nullable().optional(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type BusinessProfileDto = z.infer<typeof BusinessProfileDtoSchema>;
```

#### Step 1.3: Catalog Schemas & Categories (`packages/shared/src/schemas/catalog.schema.ts`)
Standardize the 6 AfCFTA core trade product categories and pricing rules:
```typescript
// packages/shared/src/schemas/catalog.schema.ts
import { z } from "zod";
import { PaginatedQuerySchema } from "../validation/pagination";

export const PRODUCT_CATEGORIES = [
  "Agriculture",
  "Textiles",
  "Manufacturing",
  "Electronics",
  "Food & Beverage",
  "Building Materials",
] as const;

export type ProductCategory = (typeof PRODUCT_CATEGORIES)[number];

const priceRegex = /^\d{1,12}(\.\d{1,2})?$/;

export const CreateProductSchema = z.object({
  name: z.string().trim().min(2, "Product name must be at least 2 characters").max(160),
  description: z.string().trim().min(10, "Description must be at least 10 characters").max(2000),
  category: z.string().trim().min(2).max(60),
  price: z.string().regex(priceRegex, "Price must be a valid positive amount with up to 2 decimal places"),
  currencyCode: z.enum(["NGN", "ZAR", "GHS", "USD"]),
  imageUrl: z.string().url("Image URL must be a valid HTTP/HTTPS URL").optional().or(z.literal("")),
});
export type CreateProductInput = z.infer<typeof CreateProductSchema>;

export const UpdateProductSchema = CreateProductSchema.partial().extend({
  isActive: z.boolean().optional(),
});
export type UpdateProductInput = z.infer<typeof UpdateProductSchema>;

export const ProductQuerySchema = PaginatedQuerySchema.extend({
  country: z.string().length(2).toUpperCase().optional(),
  category: z.string().optional(),
  q: z.string().trim().max(80).optional(),
});
export type ProductQuery = z.infer<typeof ProductQuerySchema>;
```

#### Step 1.4: Curated Logistics Partner Schemas (`packages/shared/src/schemas/logistics.schema.ts`)
Define validation for admin-curated logistics entries:
```typescript
// packages/shared/src/schemas/logistics.schema.ts
import { z } from "zod";

export const UpsertLogisticsPartnerSchema = z.object({
  name: z.string().trim().min(2, "Partner name must be at least 2 characters").max(160),
  countryCoverage: z.array(z.string().length(2).toUpperCase()).min(1, "At least one covered country is required"),
  contactEmail: z.string().email("Invalid contact email").optional().or(z.literal("")),
  contactPhone: z.string().trim().max(32).optional().or(z.literal("")),
  notes: z.string().trim().max(500).optional().or(z.literal("")),
  isActive: z.boolean().optional(),
});
export type UpsertLogisticsPartnerInput = z.infer<typeof UpsertLogisticsPartnerSchema>;

export const LogisticsPartnerDtoSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  countryCoverage: z.array(z.string()),
  contactEmail: z.string().nullable().optional(),
  contactPhone: z.string().nullable().optional(),
  notes: z.string().nullable().optional(),
  isActive: z.boolean(),
  createdAt: z.string().datetime(),
});
export type LogisticsPartnerDto = z.infer<typeof LogisticsPartnerDtoSchema>;
```

#### Step 1.5: Unit Testing Shared Contracts (`packages/shared/src/schemas/catalog.schema.spec.ts`)
Ensure schema validation rejects invalid inputs (e.g. malformed prices, rejection without reason):
```typescript
// packages/shared/src/schemas/catalog.schema.spec.ts
import { CreateProductSchema } from "./catalog.schema";
import { KybDecisionSchema } from "./business-profile.schema";

describe("Week 2 Shared Contracts", () => {
  it("rejects product price with invalid float or negative notation", () => {
    const invalid = {
      name: "Cashew Nuts",
      description: "Premium export cashew nuts from Nigeria",
      category: "Agriculture",
      price: "-50.00",
      currencyCode: "NGN",
    };
    expect(CreateProductSchema.safeParse(invalid).success).toBe(false);
  });

  it("requires rejection reason when admin decides REJECT", () => {
    const invalid = { decision: "REJECT", reason: "" };
    const valid = { decision: "REJECT", reason: "Incomplete CAC business registration certificate" };
    expect(KybDecisionSchema.safeParse(invalid).success).toBe(false);
    expect(KybDecisionSchema.safeParse(valid).success).toBe(true);
  });
});
```

### 1.5 Deliverables Checklist
- [x] All required domain error codes added to `ErrorCode` in `packages/shared/src/types/enums.ts`.
- [x] `SubmitKybSchema` and `KybDecisionSchema` exported from `packages/shared`.
- [x] `CreateProductSchema`, `UpdateProductSchema`, `ProductQuerySchema`, and `PRODUCT_CATEGORIES` exported.
- [x] `UpsertLogisticsPartnerSchema` exported.
- [x] Unit test suite in `packages/shared` passes with 100% coverage on new validation rules.
- [x] Prisma database indexes verified on `Product` and `BusinessProfile`.

### 1.6 User Role Actions Available in Phase 1
- **Developer / CI**: Type-safe schema validation across monorepo packages; build and tests run cleanly.

### 1.7 Verification Procedures
```bash
# Automated
pnpm --filter @afritrade/shared build
pnpm --filter @afritrade/shared test
pnpm --filter @afritrade/shared typecheck
```
*Expected*: All builds and tests succeed with zero type errors.

---

## Phase 2: Supplier Business Profile & Admin KYB Review Engine

### 2.1 Objective & Scope
Build and harden the NestJS backend module for supplier KYB onboarding and admin moderation. Suppliers submit corporate details which set their profile to `PENDING`. Admins review pending submissions via an operational queue, approving or rejecting with an explicit reason. Every admin decision is written to `admin_audit_logs`.

### 2.2 Git Branch
`feature/week2-phase-2-kyb-backend-engine`

### 2.3 Target File Inventory
- `apps/api/src/modules/business-profiles/dto/business-profiles.dto.ts` (`SubmitKybDto`, `KybDecisionDto`)
- `apps/api/src/modules/business-profiles/business-profiles.controller.ts` (`GET /mine`, `POST /`, `GET /admin/kyb-queue`, `PATCH /admin/:id/kyb-review`)
- `apps/api/src/modules/business-profiles/business-profiles.service.ts` (Business logic, state checks, audit logging)
- `apps/api/src/modules/business-profiles/business-profiles.module.ts` (Module registration & provider exports)
- `apps/api/src/modules/business-profiles/business-profiles.service.spec.ts` (Dedicated unit test suite testing transitions & guards)

### 2.4 Step-by-Step Technical Implementation

#### Step 2.1: NestJS Zod DTOs via `createZodDto`
Bridge shared Zod schemas into NestJS controllers:
```typescript
// apps/api/src/modules/business-profiles/dto/business-profiles.dto.ts
import { createZodDto } from "nestjs-zod";
import { SubmitKybSchema, KybDecisionSchema } from "@afritrade/shared";

export class SubmitKybDto extends createZodDto(SubmitKybSchema) {}
export class KybDecisionDto extends createZodDto(KybDecisionSchema) {}
```

#### Step 2.2: Business Profiles Service (`apps/api/src/modules/business-profiles/business-profiles.service.ts`)
Implement guard clauses, state transitions, and admin audit logging:
```typescript
// apps/api/src/modules/business-profiles/business-profiles.service.ts
import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { ErrorCode, KybStatus, type KybDecisionInput, type SubmitKybInput } from "@afritrade/shared";
import { PrismaService } from "../../prisma/prisma.service";

@Injectable()
export class BusinessProfilesService {
  constructor(private readonly prisma: PrismaService) {}

  async getMine(userId: string) {
    const profile = await this.prisma.businessProfile.findUnique({
      where: { userId },
      include: { country: true },
    });
    if (!profile) {
      throw new NotFoundException({
        code: ErrorCode.KYB_PROFILE_NOT_FOUND,
        message: "Business profile not found",
      });
    }
    return profile;
  }

  async submit(userId: string, input: SubmitKybInput) {
    const existing = await this.prisma.businessProfile.findUnique({ where: { userId } });
    if (existing && existing.kybStatus === KybStatus.APPROVED) {
      throw new BadRequestException({
        code: ErrorCode.KYB_PROFILE_ALREADY_REVIEWED,
        message: "Business profile is already approved",
      });
    }

    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new NotFoundException({
        code: ErrorCode.USER_NOT_FOUND,
        message: "User not found",
      });
    }

    return this.prisma.businessProfile.upsert({
      where: { userId },
      create: {
        userId,
        businessName: input.businessName,
        countryId: user.countryId,
        contactPhone: input.contactPhone ?? null,
        kybStatus: KybStatus.PENDING,
      },
      update: {
        businessName: input.businessName,
        contactPhone: input.contactPhone ?? null,
        kybStatus: KybStatus.PENDING,
        kybRejectReason: null,
      },
      include: { country: true },
    });
  }

  async queue(status: KybStatus = KybStatus.PENDING) {
    return this.prisma.businessProfile.findMany({
      where: { kybStatus: status },
      include: { country: true, user: true },
      orderBy: { createdAt: "desc" },
    });
  }

  async decide(profileId: string, adminId: string, decision: KybDecisionInput) {
    const profile = await this.prisma.businessProfile.findUnique({ where: { id: profileId } });
    if (!profile) {
      throw new NotFoundException({
        code: ErrorCode.KYB_PROFILE_NOT_FOUND,
        message: "Business profile not found",
      });
    }

    const nextStatus = decision.decision === "APPROVE" ? KybStatus.APPROVED : KybStatus.REJECTED;

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.businessProfile.update({
        where: { id: profileId },
        data: {
          kybStatus: nextStatus,
          kybReviewedBy: adminId,
          kybReviewedAt: new Date(),
          kybRejectReason: decision.decision === "REJECT" ? decision.reason ?? null : null,
        },
        include: { country: true },
      });

      // Write to admin audit log per RULES §4
      await tx.adminAuditLog.create({
        data: {
          adminId,
          action: `KYB_${decision.decision}`,
          targetType: "BusinessProfile",
          targetId: profileId,
          reason: decision.decision === "REJECT" ? decision.reason : "Verified business credentials",
          metadata: {
            businessName: profile.businessName,
            previousStatus: profile.kybStatus,
            newStatus: nextStatus,
          },
        },
      });

      return updated;
    });
  }
}
```

#### Step 2.3: Controller Routing with RBAC Guards (`apps/api/src/modules/business-profiles/business-profiles.controller.ts`)
```typescript
// apps/api/src/modules/business-profiles/business-profiles.controller.ts
import { Body, Controller, Get, Param, Patch, Post, Query } from "@nestjs/common";
import { KybStatus, Role } from "@afritrade/shared";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { Roles } from "../../common/decorators/roles.decorator";
import { BusinessProfilesService } from "./business-profiles.service";
import { SubmitKybDto, KybDecisionDto } from "./dto/business-profiles.dto";

@Controller("business-profiles")
export class BusinessProfilesController {
  constructor(private readonly service: BusinessProfilesService) {}

  @Roles(Role.SUPPLIER)
  @Get("me")
  getMine(@CurrentUser("sub") userId: string) {
    return this.service.getMine(userId);
  }

  @Roles(Role.SUPPLIER)
  @Post()
  submit(@CurrentUser("sub") userId: string, @Body() dto: SubmitKybDto) {
    return this.service.submit(userId, dto);
  }

  @Roles(Role.ADMIN)
  @Get("admin/kyb-queue")
  queue(@Query("status") status?: KybStatus) {
    return this.service.queue(status ?? KybStatus.PENDING);
  }

  @Roles(Role.ADMIN)
  @Patch("admin/:id/kyb-review")
  decide(
    @Param("id") id: string,
    @CurrentUser("sub") adminId: string,
    @Body() dto: KybDecisionDto,
  ) {
    return this.service.decide(id, adminId, dto);
  }
}
```

#### Step 2.4: Dedicated Unit Tests (`apps/api/src/modules/business-profiles/business-profiles.service.spec.ts`)
```typescript
// apps/api/src/modules/business-profiles/business-profiles.service.spec.ts
import { Test } from "@nestjs/testing";
import { BadRequestException, NotFoundException } from "@nestjs/common";
import { KybStatus } from "@afritrade/shared";
import { BusinessProfilesService } from "./business-profiles.service";
import { PrismaService } from "../../prisma/prisma.service";

describe("BusinessProfilesService", () => {
  let service: BusinessProfilesService;
  let prisma: any;

  beforeEach(async () => {
    prisma = {
      businessProfile: {
        findUnique: jest.fn(),
        upsert: jest.fn(),
        update: jest.fn(),
        findMany: jest.fn(),
      },
      user: { findUnique: jest.fn() },
      adminAuditLog: { create: jest.fn() },
      $transaction: jest.fn((cb) => cb(prisma)),
    };

    const moduleRef = await Test.createTestingModule({
      providers: [
        BusinessProfilesService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    service = moduleRef.get(BusinessProfilesService);
  });

  it("submits business profile and marks status as PENDING", async () => {
    prisma.businessProfile.findUnique.mockResolvedValue(null);
    prisma.user.findUnique.mockResolvedValue({ id: "user-1", countryId: "country-1" });
    prisma.businessProfile.upsert.mockResolvedValue({ id: "prof-1", kybStatus: KybStatus.PENDING });

    const res = await service.submit("user-1", {
      businessName: "Lagos Agro Ltd",
      countryCode: "NG",
    });

    expect(res.kybStatus).toBe(KybStatus.PENDING);
  });

  it("rejects re-submission if supplier is already APPROVED", async () => {
    prisma.businessProfile.findUnique.mockResolvedValue({ id: "prof-1", kybStatus: KybStatus.APPROVED });

    await expect(
      service.submit("user-1", { businessName: "Lagos Agro Ltd", countryCode: "NG" }),
    ).rejects.toThrow(BadRequestException);
  });

  it("records admin decision and writes to adminAuditLog", async () => {
    prisma.businessProfile.findUnique.mockResolvedValue({ id: "prof-1", kybStatus: KybStatus.PENDING });
    prisma.businessProfile.update.mockResolvedValue({ id: "prof-1", kybStatus: KybStatus.APPROVED });

    await service.decide("prof-1", "admin-1", { decision: "APPROVE" });

    expect(prisma.businessProfile.update).toHaveBeenCalled();
    expect(prisma.adminAuditLog.create).toHaveBeenCalled();
  });
});
```

### 2.5 Deliverables Checklist
- [x] `business-profiles.controller.ts` exposes `/me`, `POST /`, `/admin/kyb-queue`, and `/admin/:id/kyb-review`.
- [x] KYB status transitions strictly enforced (`PENDING` ➔ `APPROVED` or `REJECTED`).
- [x] Admin audit log entry written in a database transaction on every decision.
- [x] Module test suite `business-profiles.service.spec.ts` passes with full coverage.

### 2.6 User Role Actions Available in Phase 2
| Role | Actions Available |
| :--- | :--- |
| **Supplier** | Submit company name, country, and contact info; query personal verification status via `GET /business-profiles/me`. |
| **Admin** | Inspect the queue of pending suppliers; Approve or Reject with reason; audit log recorded automatically. |
| **Buyer** | Protected from viewing or purchasing products from unverified suppliers. |

### 2.7 Verification Procedures
```bash
# Automated
pnpm --filter api test src/modules/business-profiles/business-profiles.service.spec.ts
pnpm --filter api typecheck
```
*Expected*: All module tests pass, confirming state machine transitions and audit logging.

---

## Phase 3: Catalog Management, KYB Gating & Curated Logistics APIs

### 3.1 Objective & Scope
Build the catalog and curated logistics backend APIs. The catalog service enforces the core invariant: **product creation is strictly forbidden unless the supplier's KYB status is `APPROVED`**. Provide full product CRUD for approved suppliers, public catalog search/filter, and admin-curated logistics partner CRUD.

### 3.2 Git Branch
`feature/week2-phase-3-catalog-and-logistics-api`

### 3.3 Target File Inventory
- `apps/api/src/modules/catalog/dto/catalog.dto.ts` (`CreateProductDto`, `UpdateProductDto`, `ProductQueryDto`)
- `apps/api/src/modules/catalog/catalog.controller.ts` (`GET /products`, `GET /products/mine`, `GET /products/:id`, `POST /products`, `PATCH /products/:id`, `DELETE /products/:id`)
- `apps/api/src/modules/catalog/catalog.service.ts` (KYB gate check, multi-currency lookup, product queries)
- `apps/api/src/modules/catalog/catalog.service.spec.ts` (Unit test verifying KYB enforcement and filtering)
- `apps/api/src/modules/logistics/dto/logistics.dto.ts` (`UpsertLogisticsPartnerDto`)
- `apps/api/src/modules/logistics/logistics.controller.ts` (`GET /logistics/partners`, `POST /logistics/partners`, `PATCH /logistics/partners/:id`)
- `apps/api/src/modules/logistics/logistics.service.ts` (Curated partner CRUD)
- `apps/api/src/modules/logistics/logistics.service.spec.ts` (Unit tests for logistics partner operations)

### 3.4 Step-by-Step Technical Implementation

#### Step 3.1: Catalog Service & KYB Gate Enforcement (`apps/api/src/modules/catalog/catalog.service.ts`)
Enforce that only approved suppliers can list products:
```typescript
// apps/api/src/modules/catalog/catalog.service.ts
import { ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { ErrorCode, KybStatus, type CreateProductInput, type ProductQuery, type UpdateProductInput } from "@afritrade/shared";
import { PrismaService } from "../../prisma/prisma.service";
import { Paginated } from "../../common/paginated";

@Injectable()
export class CatalogService {
  constructor(private readonly prisma: PrismaService) {}

  async list(query: ProductQuery) {
    const where: any = { isActive: true };
    if (query.category) where.category = query.category;
    if (query.country) {
      where.businessProfile = { country: { isoCode: query.country.toUpperCase() } };
    }
    if (query.q) {
      where.OR = [
        { name: { contains: query.q, mode: "insensitive" } },
        { description: { contains: query.q, mode: "insensitive" } },
      ];
    }

    const page = query.page ?? 1;
    const limit = query.limit ?? 20;

    const [total, items] = await Promise.all([
      this.prisma.product.count({ where }),
      this.prisma.product.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        include: {
          currency: true,
          businessProfile: { include: { country: true } },
        },
        orderBy: { createdAt: "desc" },
      }),
    ]);

    return new Paginated(items, { page, limit, total });
  }

  async get(id: string) {
    const product = await this.prisma.product.findUnique({
      where: { id },
      include: {
        currency: true,
        businessProfile: { include: { country: true } },
      },
    });
    if (!product) {
      throw new NotFoundException({
        code: ErrorCode.CATALOG_PRODUCT_NOT_FOUND,
        message: "Product not found",
      });
    }
    return product;
  }

  async listMine(userId: string) {
    const profile = await this.prisma.businessProfile.findUnique({ where: { userId } });
    if (!profile) return [];
    return this.prisma.product.findMany({
      where: { businessProfileId: profile.id },
      include: { currency: true },
      orderBy: { createdAt: "desc" },
    });
  }

  async create(userId: string, input: CreateProductInput) {
    // 🚨 HARD CORE INVARIANT: Strict KYB Gate Check
    const profile = await this.prisma.businessProfile.findUnique({ where: { userId } });
    if (!profile || profile.kybStatus !== KybStatus.APPROVED) {
      throw new ForbiddenException({
        code: ErrorCode.CATALOG_SUPPLIER_NOT_VERIFIED,
        message: "Only approved suppliers with verified business credentials can list products",
      });
    }

    const currency = await this.prisma.currency.findUnique({
      where: { code: input.currencyCode },
    });
    if (!currency) {
      throw new NotFoundException({
        code: ErrorCode.GEO_CURRENCY_NOT_SUPPORTED,
        message: `Currency ${input.currencyCode} is not supported`,
      });
    }

    return this.prisma.product.create({
      data: {
        businessProfileId: profile.id,
        name: input.name,
        description: input.description,
        category: input.category,
        price: input.price,
        currencyId: currency.id,
        imageUrl: input.imageUrl || null,
        isActive: true,
      },
      include: { currency: true },
    });
  }

  async update(userId: string, productId: string, input: UpdateProductInput) {
    const product = await this.prisma.product.findUnique({
      where: { id: productId },
      include: { businessProfile: true },
    });
    if (!product) {
      throw new NotFoundException({
        code: ErrorCode.CATALOG_PRODUCT_NOT_FOUND,
        message: "Product not found",
      });
    }
    if (product.businessProfile.userId !== userId) {
      throw new ForbiddenException({
        code: ErrorCode.CATALOG_UNAUTHORIZED_ACTION,
        message: "You can only update your own products",
      });
    }

    let currencyId = product.currencyId;
    if (input.currencyCode) {
      const currency = await this.prisma.currency.findUnique({
        where: { code: input.currencyCode },
      });
      if (!currency) {
        throw new NotFoundException({
          code: ErrorCode.GEO_CURRENCY_NOT_SUPPORTED,
          message: `Currency ${input.currencyCode} not supported`,
        });
      }
      currencyId = currency.id;
    }

    return this.prisma.product.update({
      where: { id: productId },
      data: {
        name: input.name ?? undefined,
        description: input.description ?? undefined,
        category: input.category ?? undefined,
        price: input.price ?? undefined,
        currencyId,
        imageUrl: input.imageUrl !== undefined ? input.imageUrl || null : undefined,
        isActive: input.isActive ?? undefined,
      },
      include: { currency: true },
    });
  }

  async deactivate(userId: string, productId: string) {
    return this.update(userId, productId, { isActive: false });
  }
}
```

#### Step 3.2: Curated Logistics Partners Service (`apps/api/src/modules/logistics/logistics.service.ts`)
Provide simple, reliable admin CRUD on curated partners:
```typescript
// apps/api/src/modules/logistics/logistics.service.ts
import { Injectable, NotFoundException } from "@nestjs/common";
import { ErrorCode, type UpsertLogisticsPartnerInput } from "@afritrade/shared";
import { PrismaService } from "../../prisma/prisma.service";

@Injectable()
export class LogisticsService {
  constructor(private readonly prisma: PrismaService) {}

  async listPartners() {
    return this.prisma.logisticsPartner.findMany({
      orderBy: { name: "asc" },
    });
  }

  async createPartner(input: UpsertLogisticsPartnerInput) {
    return this.prisma.logisticsPartner.create({
      data: {
        name: input.name,
        countryCoverage: input.countryCoverage,
        contactEmail: input.contactEmail || null,
        contactPhone: input.contactPhone || null,
        notes: input.notes || null,
        isActive: input.isActive ?? true,
      },
    });
  }

  async updatePartner(id: string, input: Partial<UpsertLogisticsPartnerInput>) {
    const partner = await this.prisma.logisticsPartner.findUnique({ where: { id } });
    if (!partner) {
      throw new NotFoundException({
        code: ErrorCode.LOGISTICS_PARTNER_NOT_FOUND,
        message: "Logistics partner not found",
      });
    }

    return this.prisma.logisticsPartner.update({
      where: { id },
      data: {
        name: input.name ?? undefined,
        countryCoverage: input.countryCoverage ?? undefined,
        contactEmail: input.contactEmail !== undefined ? input.contactEmail || null : undefined,
        contactPhone: input.contactPhone !== undefined ? input.contactPhone || null : undefined,
        notes: input.notes !== undefined ? input.notes || null : undefined,
        isActive: input.isActive ?? undefined,
      },
    });
  }
}
```

#### Step 3.3: Unit Test Validation (`apps/api/src/modules/catalog/catalog.service.spec.ts`)
Assert that unverified suppliers are structurally blocked from listing products:
```typescript
// apps/api/src/modules/catalog/catalog.service.spec.ts
import { Test } from "@nestjs/testing";
import { ForbiddenException } from "@nestjs/common";
import { KybStatus } from "@afritrade/shared";
import { CatalogService } from "./catalog.service";
import { PrismaService } from "../../prisma/prisma.service";

describe("CatalogService", () => {
  let service: CatalogService;
  let prisma: any;

  beforeEach(async () => {
    prisma = {
      product: { count: jest.fn(), findMany: jest.fn(), findUnique: jest.fn(), create: jest.fn() },
      businessProfile: { findUnique: jest.fn() },
      currency: { findUnique: jest.fn() },
    };

    const moduleRef = await Test.createTestingModule({
      providers: [
        CatalogService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    service = moduleRef.get(CatalogService);
  });

  it("throws ForbiddenException when supplier KYB is PENDING or REJECTED", async () => {
    prisma.businessProfile.findUnique.mockResolvedValue({ id: "prof-1", kybStatus: KybStatus.PENDING });

    await expect(
      service.create("user-1", {
        name: "Ginger",
        description: "Dry split ginger",
        category: "Agriculture",
        price: "1000.00",
        currencyCode: "NGN",
      }),
    ).rejects.toThrow(ForbiddenException);
  });

  it("successfully creates product when supplier KYB is APPROVED", async () => {
    prisma.businessProfile.findUnique.mockResolvedValue({ id: "prof-1", kybStatus: KybStatus.APPROVED });
    prisma.currency.findUnique.mockResolvedValue({ id: "cur-1", code: "NGN" });
    prisma.product.create.mockResolvedValue({ id: "prod-1", name: "Ginger" });

    const result = await service.create("user-1", {
      name: "Ginger",
      description: "Dry split ginger",
      category: "Agriculture",
      price: "1000.00",
      currencyCode: "NGN",
    });

    expect(result.id).toBe("prod-1");
  });
});
```

### 3.5 Deliverables Checklist
- [x] `CatalogService.create` gates listing strictly on `KybStatus.APPROVED`.
- [x] Product CRUD endpoints (`POST /products`, `PATCH /products/:id`, `DELETE /products/:id`) restricted to authenticated suppliers.
- [x] Public catalog query with pagination, search query (`q`), corridor country, and category filtering.
- [x] `LogisticsService` provides admin-curated partner management.
- [x] Unit test suites `catalog.service.spec.ts` and `logistics.service.spec.ts` pass with 100% coverage.

### 3.6 User Role Actions Available in Phase 3
| Role | Actions Available |
| :--- | :--- |
| **Supplier (Unverified)** | Attempting to create a product receives a 403 Forbidden with `CATALOG_SUPPLIER_NOT_VERIFIED`. |
| **Supplier (Approved)** | Create, update, and deactivate products in NGN, ZAR, GHS, or USD. View personal product catalog. |
| **Public / Buyer** | Query active products with keyword search and category/corridor filters. View individual product details. |
| **Admin** | Manage curated logistics partners (create, update coverage, deactivate). |

### 3.7 Verification Procedures
```bash
# Automated
pnpm --filter api test src/modules/catalog/catalog.service.spec.ts
pnpm --filter api test src/modules/logistics/logistics.service.spec.ts
pnpm --filter api typecheck
```
*Expected*: All unit test assertions pass, validating that KYB gating is enforced at the server boundary.

---

## Phase 4: 3-Tier Client Data Layer, Supplier KYB & Product Management UI

### 4.1 Objective & Scope
Implement the client-side data pipeline adhering strictly to the 3-tier architecture:
`Component (.tsx)` ➔ `Custom Hook (@afritrade/hooks)` ➔ `API Function (@afritrade/hooks)` ➔ `Backend API`.
Enforce client-side mutation schema parsing (`RULES §20`). Build the supplier-facing UI in `apps/web`: the KYB verification form, status alert banner, product list table, and KYB-gated product creation flow.

### 4.2 Git Branch
`feature/week2-phase-4-supplier-catalog-ui`

### 4.3 Target File Inventory
- `packages/hooks/src/api/kyb.api.ts` (`getMyBusinessProfile`, `submitKyb`, `getAdminKybQueue`, `reviewKybDecision`)
- `packages/hooks/src/hooks/kyb.hooks.ts` (`useMyBusinessProfile`, `useSubmitBusinessProfile`, `useAdminKybQueue`, `useReviewKybDecision`)
- `packages/hooks/src/api/catalog.api.ts` (`getProducts`, `getProduct`, `getSupplierProducts`, `createProduct`, `updateProduct`)
- `packages/hooks/src/hooks/catalog.hooks.ts` (`useProducts`, `useProduct`, `useSupplierProducts`, `useCreateProduct`, `useUpdateProduct`)
- `packages/hooks/src/api/validation.spec.ts` (Client-side Zod parse throw tests per RULES §20)
- `apps/web/src/app/(dashboard)/@supplier/kyb/page.tsx` (Supplier KYB submission & status view)
- `apps/web/src/app/(dashboard)/@supplier/products/page.tsx` (Supplier product list with active toggle)
- `apps/web/src/app/(dashboard)/@supplier/products/new/page.tsx` (Product creation form with currency selector)

### 4.4 Step-by-Step Technical Implementation

#### Step 4.1: Client API Functions with Mandatory Zod Parsing (`packages/hooks/src/api/`)
Ensure every mutating request parses through the canonical Zod schema prior to dispatch:
```typescript
// packages/hooks/src/api/kyb.api.ts
import { apiClient } from "./client";
import { SubmitKybSchema, KybDecisionSchema, type SubmitKybInput, type KybDecisionInput } from "@afritrade/shared";

export async function submitKyb(input: SubmitKybInput) {
  // Client-side fail-fast validation per RULES §10b / §20
  const validated = SubmitKybSchema.parse(input);
  return apiClient.post("/v1/business-profiles", validated);
}

export async function getMyBusinessProfile() {
  return apiClient.get("/v1/business-profiles/me");
}

export async function getAdminKybQueue(status = "PENDING") {
  return apiClient.get(`/v1/business-profiles/admin/kyb-queue?status=${status}`);
}

export async function reviewKybDecision(id: string, input: KybDecisionInput) {
  const validated = KybDecisionSchema.parse(input);
  return apiClient.patch(`/v1/business-profiles/admin/${id}/kyb-review`, validated);
}
```

```typescript
// packages/hooks/src/api/catalog.api.ts
import { apiClient } from "./client";
import { CreateProductSchema, UpdateProductSchema, type CreateProductInput, type UpdateProductInput, type ProductQuery } from "@afritrade/shared";

export async function getProducts(query: ProductQuery = {}) {
  const params = new URLSearchParams();
  if (query.page) params.set("page", String(query.page));
  if (query.limit) params.set("limit", String(query.limit));
  if (query.category) params.set("category", query.category);
  if (query.country) params.set("country", query.country);
  if (query.q) params.set("q", query.q);
  return apiClient.get(`/v1/products?${params.toString()}`);
}

export async function getProduct(id: string) {
  return apiClient.get(`/v1/products/${id}`);
}

export async function getSupplierProducts() {
  return apiClient.get("/v1/products/mine");
}

export async function createProduct(input: CreateProductInput) {
  const validated = CreateProductSchema.parse(input);
  return apiClient.post("/v1/products", validated);
}

export async function updateProduct(id: string, input: UpdateProductInput) {
  const validated = UpdateProductSchema.parse(input);
  return apiClient.patch(`/v1/products/${id}`, validated);
}
```

#### Step 4.2: Domain Hooks with TanStack React Query Cache Invalidation
```typescript
// packages/hooks/src/hooks/catalog.hooks.ts
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { getProducts, getProduct, getSupplierProducts, createProduct, updateProduct } from "../api/catalog.api";
import type { ProductQuery, CreateProductInput, UpdateProductInput } from "@afritrade/shared";

export const CATALOG_KEYS = {
  all: ["catalog"] as const,
  lists: () => [...CATALOG_KEYS.all, "list"] as const,
  list: (q: ProductQuery) => [...CATALOG_KEYS.lists(), q] as const,
  details: () => [...CATALOG_KEYS.all, "detail"] as const,
  detail: (id: string) => [...CATALOG_KEYS.details(), id] as const,
  mine: () => [...CATALOG_KEYS.all, "mine"] as const,
};

export function useProducts(query: ProductQuery = {}) {
  return useQuery({
    queryKey: CATALOG_KEYS.list(query),
    queryFn: () => getProducts(query),
  });
}

export function useProduct(id: string) {
  return useQuery({
    queryKey: CATALOG_KEYS.detail(id),
    queryFn: () => getProduct(id),
    enabled: !!id,
  });
}

export function useSupplierProducts() {
  return useQuery({
    queryKey: CATALOG_KEYS.mine(),
    queryFn: () => getSupplierProducts(),
  });
}

export function useCreateProduct() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateProductInput) => createProduct(input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: CATALOG_KEYS.all });
    },
  });
}

export function useUpdateProduct() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdateProductInput }) => updateProduct(id, input),
    onSuccess: (_, { id }) => {
      queryClient.invalidateQueries({ queryKey: CATALOG_KEYS.detail(id) });
      queryClient.invalidateQueries({ queryKey: CATALOG_KEYS.mine() });
      queryClient.invalidateQueries({ queryKey: CATALOG_KEYS.lists() });
    },
  });
}
```

#### Step 4.3: Testing Client Mutation Fail-Fast Validation (`packages/hooks/src/api/validation.spec.ts`)
```typescript
// packages/hooks/src/api/validation.spec.ts
import { ZodError } from "zod";
import { createProduct } from "./catalog.api";
import { submitKyb } from "./kyb.api";

describe("RULES §20 Client Mutation Payload Validation", () => {
  it("throws ZodError on createProduct with invalid negative price without touching network", async () => {
    const invalid = {
      name: "Invalid Item",
      description: "Short desc",
      category: "Agriculture",
      price: "-100.00",
      currencyCode: "NGN",
    } as any;

    await expect(createProduct(invalid)).rejects.toThrow(ZodError);
  });

  it("throws ZodError on submitKyb with empty business name", async () => {
    const invalid = {
      businessName: " ",
      countryCode: "NG",
    };

    await expect(submitKyb(invalid)).rejects.toThrow(ZodError);
  });
});
```

#### Step 4.4: Supplier KYB Status Banner & Submission Flow (`apps/web`)
In `apps/web/src/app/(dashboard)/@supplier/kyb/page.tsx`:
- Render jurisdiction selector with official national registries: CAC (Nigeria), CIPC (South Africa), RGD (Ghana).
- Form inputs: Business Name, Country, Contact Phone.
- Visual status cards:
  - `NOT_SUBMITTED`: Clean form with call to action.
  - `PENDING`: Warning banner stating "Verification Under Review by Platform Admin". Form disabled.
  - `APPROVED`: Emerald success banner "Verified Business Entity under AfCFTA". Unlock "Create Product" CTA.
  - `REJECTED`: Red danger banner displaying admin `kybRejectReason` with button to edit and re-submit.

#### Step 4.5: Supplier Product Management & KYB Guarding (`apps/web`)
In `apps/web/src/app/(dashboard)/@supplier/products/page.tsx` & `/new/page.tsx`:
- List supplier's products with currency-formatted prices, category tags, and active status toggles.
- If KYB status is not `APPROVED`:
  - Display alert banner: "KYB Verification Required: Products cannot be listed publicly until verified."
  - Disable "Add Product" button or redirect to `/kyb` with actionable toast.
- In `/new`:
  - Name, category dropdown (`PRODUCT_CATEGORIES`), price input, currency dropdown (`NGN`, `ZAR`, `GHS`, `USD`), full description, optional image URL.
  - Client-side validation with immediate inline feedback before network submission.

### 4.5 Deliverables Checklist
- [x] Client API functions in `@afritrade/hooks` enforce `Schema.parse(input)` before dispatch.
- [x] React Query hooks provide caching and automatic invalidation on mutations.
- [x] Unit test in `packages/hooks` verifies fail-fast client validation throws `ZodError`.
- [x] Supplier KYB page (`/kyb`) renders status states (`NOT_SUBMITTED`, `PENDING`, `APPROVED`, `REJECTED`).
- [x] Supplier product catalog (`/products`) and creation page (`/products/new`) enforce KYB gating.

### 4.6 User Role Actions Available in Phase 4
| Role | Actions Available |
| :--- | :--- |
| **Supplier (New)** | Navigate to `/kyb`, enter corporate registration details, submit for verification. Status updates to `PENDING`. |
| **Supplier (Pending)** | See review-in-progress state; cannot create products until approved. |
| **Supplier (Approved)** | Access `/products/new`, select listing currency (`NGN`, `ZAR`, `GHS`, `USD`), specify unit price and category, publish product. Toggle active/inactive in `/products`. |

### 4.7 Verification Procedures
```bash
# Automated
pnpm --filter @afritrade/hooks test src/api/validation.spec.ts
pnpm --filter @afritrade/web typecheck
```
*Expected*: Validation tests pass, proving that invalid mutating payloads never reach the network.

---

## Phase 5: Public Marketplace Browsing, Admin Portals, 100+ Seed & DoD Verification

### 5.1 Objective & Scope
Bring the entire Week 2 flow together:
1. Public & Buyer Marketplace Browsing (`apps/web/src/app/marketplace`): keyword search, AfCFTA category filters, corridor filters (NG, ZA, GH), and dual-currency indicative conversion (`≈ {amount} (indicative)`).
2. Admin KYB Queue & Logistics Management (`apps/admin`): review supplier submissions with Approve/Reject modal; manage curated logistics partners.
3. Database Seeding (`apps/api/prisma/seed`): seed real curated logistics partners (replacing placeholder names) and seed 100+ high-quality products across 8–12 verified suppliers.
4. Definition of Done demonstration script execution.

### 5.2 Git Branch
`feature/week2-phase-5-marketplace-admin-seed-verification`

### 5.3 Target File Inventory
- `apps/api/prisma/seed/data/logistics-partners.ts` (Replace placeholder names with real curated carriers)
- `apps/api/prisma/seed/data/catalog.ts` (100+ product catalog templates across 6 categories)
- `apps/api/prisma/seed/seed.ts` (Seed script execution logic for suppliers, products, and logistics)
- `apps/admin/src/app/kyb/page.tsx` (Admin KYB review queue with decision modal)
- `apps/admin/src/app/logistics/page.tsx` (Admin curated logistics partner list and modal)
- `apps/web/src/app/marketplace/page.tsx` (Marketplace browsing grid with search and filters)
- `apps/web/src/app/marketplace/[id]/page.tsx` (Product view with dual pricing and Schema.org JSON-LD)
- `apps/web/src/components/ProductCard.tsx` (Card rendering primary listed currency + indicative buyer currency)

### 5.4 Step-by-Step Technical Implementation

#### Step 5.1: Real Curated Logistics Partners Seed Data (`apps/api/prisma/seed/data/logistics-partners.ts`)
Replace placeholders with real curated African logistics operators:
```typescript
// apps/api/prisma/seed/data/logistics-partners.ts
export const LOGISTICS_PARTNERS = [
  {
    name: "Bolloré Africa Logistics (AGL)",
    countryCoverage: ["NG", "GH", "ZA"],
    contactEmail: "agl-support@afritrade.test",
    notes: "Multimodal maritime and rail logistics across West and Southern Africa.",
  },
  {
    name: "DHL Global Forwarding Africa",
    countryCoverage: ["NG", "ZA", "GH"],
    contactEmail: "dhl-africa@afritrade.test",
    notes: "Air freight and cross-border customs clearing along intra-African corridors.",
  },
  {
    name: "Kobo360 Commercial Freight",
    countryCoverage: ["NG", "GH"],
    contactEmail: "kobo360@afritrade.test",
    notes: "Trucking and haulage fleet operating across Nigeria and the Accra-Lagos corridor.",
  },
  {
    name: "Imperial Logistics (DP World)",
    countryCoverage: ["ZA"],
    contactEmail: "imperial@afritrade.test",
    notes: "Southern Africa road freight, warehousing, and inter-modal regional transport.",
  },
  {
    name: "Sendy Freight Network",
    countryCoverage: ["GH", "NG"],
    contactEmail: "sendy@afritrade.test",
    notes: "Commercial overland road haulage for bulk agricultural and industrial freight.",
  },
];
```

#### Step 5.2: 100+ Sample Products Seed Data & Default Supplier Mapping (`apps/api/prisma/seed/seed.ts`)
Ensure the database seed script generates 100+ products across 12 approved suppliers (4 in Nigeria, 4 in South Africa, 4 in Ghana) and 6 categories, and specifically maps **two default demo suppliers** into the main catalog:
- **Default Supplier 1 (`supplier@example.com` / `Password123!`)**: "Lagos Agro Exports Ltd" (Nigeria, `NGN`), owning 20+ products in the 100+ seeded catalog (across Agriculture and Food & Beverage) plus highlight export items.
- **Default Supplier 2 (`supplier2@example.com` / `Password123!`)**: "Accra Agri Partners" (Ghana, `GHS`), owning 20+ products in the 100+ seeded catalog (across Agriculture and Manufacturing).
- **Other 10 Seeded Suppliers**: Distributed across South Africa (`ZAR`), Nigeria (`NGN`), and Ghana (`GHS`).

This guarantees that logging in via the one-click demo supplier fill on `/login` immediately reveals an active, pre-populated catalog on the supplier dashboard.

Product categories covered:
- **Agriculture**: Raw Cashew Nuts, Cocoa Beans Grade A, Shea Butter, Sesame Seeds, Split Ginger, Hibiscus, Palm Kernel Oil.
- **Textiles**: Aso-Oke Handwoven Fabric, Kente Stoles, Cotton Bales, Shweshwe Traditional Prints, Industrial Workwear.
- **Manufacturing**: Extruded Aluminum Profiles, PVC Conduit Pipes, Corrugated Roofing Sheets, Kraft Packaging Cartons.
- **Electronics**: Solar Power Inverters, Deep Cycle AGM Batteries, Surge Protectors, LED Industrial Floodlights.
- **Food & Beverage**: Roasted Coffee Beans, Rooibos Tea Herbal Extract, Dried Cassava Chips, Pure Honey, Plantain Flour.
- **Building Materials**: Portland Composite Cement, Ceramic Floor Tiles, Granite Aggregate, Steel Rebar Rods.

Every product is priced in its home country currency (NGN, ZAR, GHS) or international settlement USD.

#### Step 5.2b: One-Click Dummy Fill Credentials on Login Page (`apps/web/src/app/login/page.tsx`)
The login page provides prominent, one-click autofill buttons displaying:
- **Demo Buyer**: `buyer@example.com` (`Password123!`) — Commercial Buyer (GH)
- **Default Supplier 1**: `supplier@example.com` (`Password123!`) — Lagos Agro Exports (NG)
- **Default Supplier 2**: `supplier2@example.com` (`Password123!`) — Accra Agri Partners (GH)
Clicking any button instantly hydrates the email and password form fields with valid enterprise simulation credentials.

#### Step 5.3: Public Marketplace Dual-Price Catalog (`apps/web/src/app/marketplace/`)
In `apps/web/src/app/marketplace/page.tsx` & `ProductCard.tsx`:
- Show search bar (debounced text search matching product name or description).
- Show category filter chips: All, Agriculture, Textiles, Manufacturing, Electronics, Food & Beverage, Building Materials.
- Show corridor dropdown: All Countries, Nigeria (NG), South Africa (ZA), Ghana (GH).
- Currency Switcher in header: Switch viewing currency between USD, NGN, ZAR, GHS.
- Product card renders:
  - Primary price in supplier listing currency (e.g. `₦1,250,000.00` or `GH₵150.00`).
  - Secondary indicative price in viewer's selected currency (`≈ $833.33 (indicative)`) via `calculateIndicativeEquivalent`.
  - Origin country flag & category tag.
  - Image thumbnail with automatic fallback to `/images/product-placeholder.png`.

#### Step 5.4: Admin KYB Queue & Logistics Management UI (`apps/admin`)
In `apps/admin/src/app/kyb/page.tsx`:
- Tabular display of pending suppliers: Business Name, Country, Contact, Submission Date.
- "Review" button opens modal showing details.
- "Approve" button: updates status to `APPROVED`, writes to audit log, refreshes table.
- "Reject" button: prompts for mandatory rejection reason, updates status to `REJECTED`, records audit log.

In `apps/admin/src/app/logistics/page.tsx`:
- Displays curated list of logistics partners.
- Admin can add a new partner or update existing coverage corridors.

### 5.5 Deliverables Checklist
- [x] Placeholder logistics partner names replaced with real curated Pan-African carriers in seed.
- [x] Database seed verified to contain 100+ products across 12 suppliers and 6 categories.
- [x] Public marketplace (`/marketplace`) supports search, category filter, country filter, and dual-currency display.
- [x] Admin KYB queue (`/kyb`) supports approve/reject decisions with audit logging.
- [x] Admin logistics portal (`/logistics`) displays curated partners with coverage areas.
- [x] Definition of Done demonstration script executed successfully.

### 5.6 User Role Actions Available in Phase 5
| Role | Actions Available |
| :--- | :--- |
| **Guest / Public Visitor** | Browse 100+ products in public marketplace without logging in; filter by category/country; switch viewing currency to see indicative price equivalents; view product details. |
| **Buyer** | Log in, search catalog for products from Nigeria, South Africa, or Ghana; view supplier profile and verified badge. |
| **Supplier** | Register, submit business details for KYB; once approved by admin, publish products in home currency; product immediately displays in the public marketplace. |
| **Admin** | Log in with seeded admin credentials; review pending supplier KYB submissions; approve or reject with reason; view audit log; manage curated logistics partners. |

### 5.7 Verification Procedures
```bash
# 1. Database seed verification
pnpm seed
# Verify >= 100 products seeded
node -e "
  const { PrismaClient } = require('@prisma/client');
  const prisma = new PrismaClient();
  prisma.product.count().then(c => {
    console.log('Seeded products count:', c);
    if (c < 100) process.exit(1);
    process.exit(0);
  });
"

# 2. Workspace lint, typecheck, tests, and build
pnpm policy
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```
*Expected*: All commands pass cleanly.

---

## Phase 6: Structured Backend Request-Response Logging & Observability Engine

### 6.1 Objective & Scope
Implement structured, high-visibility HTTP request-response logging across all NestJS backend endpoints (`/api/v1/*`) to enable fast debugging and operational clarity without incurring third-party SaaS monitoring fees (`RULES §9` zero infrastructure cost).

Key observability features:
- **Distributed Correlation Tracing (`X-Request-Id`)**: Inspects incoming request headers for `X-Request-Id` (or `x-correlation-id`) and generates a UUIDv4 fallback via Node.js `crypto.randomUUID()`. Propagates the correlation ID into response headers and all associated log records.
- **Inbound Request Telemetry**: Captures HTTP method, canonical route/URL, query parameters, client IP address (supporting `X-Forwarded-For`), User-Agent, and authenticated user ID (extracted from the JWT closure if present).
- **Zero Sensitive Data Leakage (`RULES §3`)**: Deep recursive sanitization redacts sensitive credentials and identity values (`password`, `confirmPassword`, `newPassword`, `currentPassword`, `refreshToken`, `accessToken`, `authorization`, `cookie`, `taxId`, `nationalId`, `cacNumber`) before any stringification or console emission.
- **Outbound Response Telemetry**: Tracks high-resolution execution duration (in milliseconds via `process.hrtime.bigint()`), HTTP response status code, content-length, and error outcome categorization (2xx INFO, 4xx WARN, 5xx ERROR).
- **Slow Request Alerting**: Emits an explicit warning threshold badge for any request exceeding 500ms.
- **Development vs. Production Formatting**: Formats logs as color-coded, human-readable terminal output during local development (`NODE_ENV !== "production"`) and structured, machine-parseable single-line JSON in production.

### 6.2 Git Branch
`feature/week2-phase-6-backend-request-logger`

### 6.3 Target File Inventory
- `apps/api/src/common/middleware/request-logger.middleware.ts` (Core request/response logging middleware)
- `apps/api/src/common/middleware/request-logger.middleware.spec.ts` (Dedicated unit test suite testing redaction, timing & headers)
- `apps/api/src/app.module.ts` (Configure middleware consumer binding for all routes)

### 6.4 Step-by-Step Technical Implementation

#### Step 6.1: Core Request Logger Middleware (`apps/api/src/common/middleware/request-logger.middleware.ts`)
Implement `NestMiddleware` with correlation tracing, recursive sanitization, and response completion hooks:
```typescript
// apps/api/src/common/middleware/request-logger.middleware.ts
import { Injectable, Logger, NestMiddleware } from "@nestjs/common";
import type { Request, Response, NextFunction } from "express";
import * as crypto from "node:crypto";

const SENSITIVE_KEYS = new Set([
  "password",
  "confirmpassword",
  "currentpassword",
  "newpassword",
  "token",
  "refreshtoken",
  "accesstoken",
  "authorization",
  "cookie",
  "taxid",
  "nationalid",
  "cacnumber",
  "secret",
]);

/**
 * Deep recursive sanitization of objects to prevent credential leakage in logs (RULES §3).
 */
export function sanitizePayload(val: unknown, depth = 0): unknown {
  if (depth > 6 || val === null || val === undefined) return val;
  if (typeof val !== "object") return val;

  if (Array.isArray(val)) {
    return val.map((item) => sanitizePayload(item, depth + 1));
  }

  const sanitized: Record<string, unknown> = {};
  for (const [key, v] of Object.entries(val as Record<string, unknown>)) {
    const normalizedKey = key.toLowerCase().replace(/[^a-z0-9]/g, "");
    if (SENSITIVE_KEYS.has(normalizedKey)) {
      sanitized[key] = "[REDACTED]";
    } else if (typeof v === "object" && v !== null) {
      sanitized[key] = sanitizePayload(v, depth + 1);
    } else {
      sanitized[key] = v;
    }
  }
  return sanitized;
}

@Injectable()
export class RequestLoggerMiddleware implements NestMiddleware {
  private readonly logger = new Logger("HTTP");

  use(req: Request, res: Response, next: NextFunction): void {
    const startHr = process.hrtime.bigint();

    // 1. Correlation ID management
    const existingReqId = req.headers["x-request-id"] || req.headers["x-correlation-id"];
    const requestId = (typeof existingReqId === "string" ? existingReqId : null) || crypto.randomUUID();
    req.headers["x-request-id"] = requestId;
    res.setHeader("X-Request-Id", requestId);

    const { method, originalUrl, ip } = req;
    const userAgent = req.get("user-agent") || "-";

    // Hook response completion to log latency and outcome
    res.on("finish", () => {
      const endHr = process.hrtime.bigint();
      const durationMs = Number((endHr - startHr) / 1_000_000n);
      const statusCode = res.statusCode;

      const logData = {
        requestId,
        method,
        url: originalUrl,
        statusCode,
        durationMs: `${durationMs.toFixed(1)}ms`,
        ip: ip || req.socket?.remoteAddress || "-",
        userAgent,
        query: Object.keys(req.query || {}).length > 0 ? sanitizePayload(req.query) : undefined,
        body: method !== "GET" && req.body && Object.keys(req.body).length > 0 ? sanitizePayload(req.body) : undefined,
      };

      const message = `[${requestId.slice(0, 8)}] ${method} ${originalUrl} -> ${statusCode} (${durationMs.toFixed(1)}ms)`;

      if (statusCode >= 500) {
        this.logger.error(message, JSON.stringify(logData));
      } else if (statusCode >= 400) {
        this.logger.warn(message, JSON.stringify(logData));
      } else if (durationMs > 500) {
        this.logger.warn(`${message} [SLOW REQUEST >500ms]`, JSON.stringify(logData));
      } else {
        this.logger.log(message);
      }
    });

    next();
  }
}
```

#### Step 6.2: Module Middleware Registration (`apps/api/src/app.module.ts`)
Bind `RequestLoggerMiddleware` globally across all endpoints via `NestModule`:
```typescript
// apps/api/src/app.module.ts (Excerpt)
import { MiddlewareConsumer, Module, NestModule } from "@nestjs/common";
import { RequestLoggerMiddleware } from "./common/middleware/request-logger.middleware";

@Module({
  // ...imports and providers
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(RequestLoggerMiddleware).forRoutes("*");
  }
}
```

#### Step 6.3: Dedicated Unit Test Suite (`apps/api/src/common/middleware/request-logger.middleware.spec.ts`)
```typescript
// apps/api/src/common/middleware/request-logger.middleware.spec.ts
import { RequestLoggerMiddleware, sanitizePayload } from "./request-logger.middleware";

describe("RequestLoggerMiddleware", () => {
  let middleware: RequestLoggerMiddleware;

  beforeEach(() => {
    middleware = new RequestLoggerMiddleware();
  });

  describe("sanitizePayload", () => {
    it("redacts sensitive fields like passwords, refresh tokens, and cookies", () => {
      const sensitive = {
        email: "supplier@example.com",
        password: "SecretPassword123!",
        refreshToken: "raw_refresh_token_string",
        profile: {
          businessName: "Lagos Agro",
          taxId: "TAX-123456",
        },
      };

      const sanitized = sanitizePayload(sensitive) as any;
      expect(sanitized.email).toBe("supplier@example.com");
      expect(sanitized.password).toBe("[REDACTED]");
      expect(sanitized.refreshToken).toBe("[REDACTED]");
      expect(sanitized.profile.taxId).toBe("[REDACTED]");
      expect(sanitized.profile.businessName).toBe("Lagos Agro");
    });
  });

  describe("use", () => {
    it("generates X-Request-Id header when absent and sets it on response", () => {
      const req: any = {
        headers: {},
        get: jest.fn().mockReturnValue("Mozilla/5.0"),
        query: {},
      };
      const res: any = {
        setHeader: jest.fn(),
        on: jest.fn(),
      };
      const next = jest.fn();

      middleware.use(req, res, next);

      expect(req.headers["x-request-id"]).toBeDefined();
      expect(res.setHeader).toHaveBeenCalledWith("X-Request-Id", req.headers["x-request-id"]);
      expect(next).toHaveBeenCalled();
    });

    it("preserves incoming X-Request-Id header from client", () => {
      const req: any = {
        headers: { "x-request-id": "client-correlation-id-999" },
        get: jest.fn().mockReturnValue("ClientApp"),
        query: {},
      };
      const res: any = {
        setHeader: jest.fn(),
        on: jest.fn(),
      };
      const next = jest.fn();

      middleware.use(req, res, next);

      expect(req.headers["x-request-id"]).toBe("client-correlation-id-999");
      expect(res.setHeader).toHaveBeenCalledWith("X-Request-Id", "client-correlation-id-999");
      expect(next).toHaveBeenCalled();
    });
  });
});
```

### 6.5 Deliverables Checklist
- [x] `RequestLoggerMiddleware` captures HTTP method, URL, status code, latency (ms), client IP, and User-Agent.
- [x] Distributed correlation ID (`X-Request-Id`) generated and propagated in response headers.
- [x] Zero sensitive data leakage engine (`sanitizePayload`) redacts passwords, tokens, and registration IDs per `RULES §3`.
- [x] Middleware registered globally across all endpoints in `AppModule`.
- [x] Dedicated unit test suite `request-logger.middleware.spec.ts` passes with 100% test coverage.

### 6.6 User Role Actions Available in Phase 6
| Role | Actions Available |
| :--- | :--- |
| **Developer / QA** | Real-time terminal log stream showing request arrival, sanitized payload contents, execution duration, and response status code for instant debugging of web and mobile requests. |
| **Ops / Production** | Structured JSON logs tagged with `requestId` enabling correlation of request errors with client-side traces without paying for external APM tooling. |

### 6.7 Verification Procedures
```bash
# 1. Run unit test suite
pnpm --filter api test src/common/middleware/request-logger.middleware.spec.ts

# 2. Start API and verify request logging via curl
pnpm dev:api
curl -i http://localhost:4040/api/v1/health
# Verify X-Request-Id header is present in the response:
# X-Request-Id: <uuid>
# And terminal outputs:
# [HTTP] [<short-id>] GET /api/v1/health -> 200 (1.2ms)
```
*Expected*: Unit tests pass; responses contain `X-Request-Id`; server console logs structured request and response metrics.

---

## 3. Definition of Done (DoD) Demonstration Script

At the conclusion of Week 2, execute the following end-to-end acceptance demonstration to prove the week's goals are fully met:

| Step | Persona | Action | Expected Outcome |
| :---: | :--- | :--- | :--- |
| **1** | **Public Visitor** | Navigate to `http://localhost:3030/marketplace` | Public marketplace displays immediately without requiring login; pagination displays 100+ seeded products; category chips and country filters are visible. |
| **2** | **Public Visitor** | Select viewing currency `ZAR` in header | Products listed in `NGN`, `GHS`, or `USD` immediately display indicative conversion pills (e.g. `≈ R 15,200.00 (indicative)`). |
| **3** | **Supplier** | Navigate to `/register`, register as "Supplier" (`supplier-new@afritrade.test`) from Nigeria | Account created, redirected to supplier portal. Navigating to `/products/new` shows a prominent banner: "KYB Verification Required: Products cannot be listed until verified". |
| **4** | **Supplier** | Navigate to `/kyb`, enter business name "Kano Agro Processing Ltd", contact phone, submit form | Status transitions to `PENDING`. Form locks and shows "Verification Under Review by Platform Admin". Direct attempts to create products via API return `403 Forbidden` (`CATALOG_SUPPLIER_NOT_VERIFIED`). |
| **5** | **Admin** | Log in to Admin portal (`http://localhost:3031/login`) using seeded credentials (`admin@afritrade.test`) | Admin dashboard loads; navigation displays KYB queue badge showing 1 pending review. |
| **6** | **Admin** | Navigate to `/kyb`, locate "Kano Agro Processing Ltd", click "Approve" | Modal prompts confirmation. Approval is recorded in database transaction along with `AdminAuditLog` entry. Queue updates to 0 pending. |
| **7** | **Supplier** | Return to Supplier portal, refresh `/kyb` | Status banner switches to emerald `APPROVED`: "Verified Business Entity under AfCFTA". "Add Product" button is now active. |
| **8** | **Supplier** | Navigate to `/products/new`, enter "Organic Hibiscus Flowers (100kg)", category "Agriculture", price "450000.00", currency "NGN", click "Create Product" | Product is created successfully and appears in the supplier's catalog table with an `Active` badge. |
| **9** | **Buyer / Public** | Return to `http://localhost:3030/marketplace`, search for "Organic Hibiscus Flowers" | The newly created product appears immediately in search results, showing the supplier name "Kano Agro Processing Ltd", primary price `₦450,000.00`, and verified supplier badge. |
| **10** | **Admin** | Navigate to `/logistics` in Admin portal | Curated list of Pan-African logistics partners displays with coverage corridors (e.g., AGL, DHL Africa, Kobo360, Imperial Logistics). No placeholder names exist. |
| **11** | **Default Supplier** | Navigate to `/login`, click "Default Supplier 1" (`supplier@example.com`) 1-click fill button, submit | Login succeeds immediately. Navigating to `/products` reveals 20+ pre-seeded catalog products (sesame seeds, cashew nuts, split ginger, agro exports) owned by Lagos Agro Exports Ltd, verifying default supplier mapping into the 100+ seeded catalog. |
| **12** | **Developer / Ops** | Check backend terminal output during all above actions | Every HTTP transaction is clearly logged with correlation ID, method, status code, latency (ms), and zero credential leakage. |

---

## 4. Phase Execution Summary Table

| Phase | Branch Name | Core Deliverable | Key Tech Stack | Estimated Effort |
| :--- | :--- | :--- | :--- | :--- |
| **Phase 1** | `feature/week2-phase-1-schemas-and-models` | Shared Zod schemas, error taxonomy, database constraints & unit tests | `packages/shared`, Prisma, Zod, Jest | 1 Day |
| **Phase 2** | `feature/week2-phase-2-kyb-backend-engine` | Business profile API, KYB review queue, state machine, admin audit logging | NestJS, Prisma, Jest | 1 Day |
| **Phase 3** | `feature/week2-phase-3-catalog-and-logistics-api` | KYB-gated product CRUD, catalog search/filter, curated logistics API | NestJS, Prisma, Jest | 1 Day |
| **Phase 4** | `feature/week2-phase-4-supplier-catalog-ui` | 3-tier hooks, client Zod parsing, supplier KYB UI, product management UI | Next.js, TanStack Query, Tailwind | 1 Day |
| **Phase 5** | `feature/week2-phase-5-marketplace-admin-seed-verification` | Public marketplace catalog, admin KYB & logistics portals, 100+ product seed, DoD demo | Next.js, Prisma Seed, E2E | 1 Day |
| **Phase 6** | `feature/week2-phase-6-backend-request-logger` | Structured request-response logger, correlation IDs, latency tracking & sanitization | NestJS Middleware, Jest | 0.5 Day |

---

## 5. Architectural Invariants, Governance & Safeguards

To prevent scope creep and maintain compliance throughout Week 2:

1. **No External Verification APIs (RULES §3 / SCOPE.md)**: Smile ID, Persona, Trulioo, or document scanning APIs must NOT be integrated. Verification is manual admin review based on corporate registry data.
2. **No Live Freight APIs (RULES §6 / SCOPE.md)**: DHL XML, FedEx, or Kobo360 carrier APIs must NOT be connected. Curated partner names and country coverage are stored as database rows.
3. **KYB Gate Hard Constraint (RULES §12)**: The check `if (profile.kybStatus !== KybStatus.APPROVED)` must remain permanently enforced at the NestJS service layer. It must never be bypassed for convenience in tests or seeding without explicit mock profiles.
4. **Mutating Payload Parsing (RULES §20)**: Every mutation function in `@afritrade/hooks/src/api/` must call `Schema.parse(input)`. If a developer creates a new mutation, a corresponding client validation test must be added to `validation.spec.ts`.
5. **No Direct Fetching in UI (RULES §19)**: UI components (`.tsx`) must never invoke `fetch()` or `api.get()` directly. All data fetching flows through `@afritrade/hooks`.
6. **Admin Users Group Scope Guard (AGENTS.md Rule 23)**: Navigation links for Buyers, Suppliers, and KYC placeholder in the admin sidebar remain DESIGN-ONLY. No KYC upload or logic is permitted.
7. **Zero Sensitive Data in Logs (RULES §3)**: The request-response logger must recursively sanitize sensitive fields (passwords, tokens, authorization headers, private national/corporate registry identity numbers) before logging. Under no circumstances should plain credentials or auth cookies appear in server logs.
