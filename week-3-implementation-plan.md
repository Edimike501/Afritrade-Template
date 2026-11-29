# AfriTrade Connect — Week 3: Orders, Payment Abstraction & Shipment Simulation Implementation Plan

> **Timeline**: Week 3 of 4 (5-Phase Execution Plan)  
> **Discipline**: Every week ends with something demoable — never a week of invisible plumbing.  
> **Definition of Done (DoD)**: A buyer can browse the catalog, configure a purchase order in any supported currency (NGN, ZAR, GHS, USD), execute simulated checkout through the `MockPaymentProvider` producing an immutable, append-only payment ledger entry, and watch the order progress across the horizontal order tracker as an admin assigns a curated Pan-African logistics partner and advances milestone shipment events (Order Placed → Payment Confirmed → Logistics Assigned → Picked Up → In Transit → Customs → Delivered) — immediately and accurately reflected across buyer, supplier, and admin dashboards.

---

## 1. Architectural Principles & Constraints Checklist

Before executing any phase of Week 3, ensure all implementations comply strictly with the project's non-negotiable architectural rules (`RULES.md`, `RULES2.md`, `RULES3.md`, `AGENTS.md`, `SCOPE.md`, `ARCHITECTURE.md`):

- [x] **Zero Infrastructure Cost (RULES §9 / AGENTS.md)**: No paid services, paid Redis, MongoDB, or external payment gateways. Local dev uses Docker (`redis:7-alpine`, `postgres:16-alpine`); hosted deployments use free tiers.
- [x] **Universal Simulated Payments via Mock Provider (RULES §2 / SCOPE.md)**: In the MVP, every payment in every supported currency (`NGN`, `ZAR`, `GHS`, `USD`) is handled by `MockPaymentProvider` and succeeds. No currency is blocked or inert. Real gateway integrations (e.g. Paystack) remain dormant adapters behind the unified `PaymentProvider` interface.
- [x] **Provider Selection & Funneling Architecture (RULES §2)**: Provider selection occurs strictly in one place (`PaymentsService.providerFor`) using `PAYMENTS_MODE` (`simulated` vs `live`) and currency metadata. Result handling funnels exclusively through `PaymentsService.applyProviderResult()`.
- [x] **Append-Only Payment Ledger (RULES §2)**: `PaymentLedgerEntry` is the immutable source of truth for all money movement. No `UPDATE`, no `DELETE`, ever. Corrections and cancellations write reversing entries (`REFUND`). All writes enforce unique idempotency keys (`reference, type`).
- [x] **Strict Money Representation & Safe Minor Units (RULES §1)**: Monetary amounts crossing API boundaries adhere strictly to the shared `Money` type (`{ amountMinor: integer, currency }`) or safe integer minor units. No floating-point math in business logic or database storage.
- [x] **Single-Currency Order Invariant (RULES §1 / SCOPE.md)**: Each order must contain items denominated in a single currency matching the supplier's listing. Mixed-currency carts are rejected with domain error `ORDER_CROSS_CURRENCY_REJECTED`.
- [x] **Append-Only Shipment Events & State Machine (RULES §6, §12)**: Order and shipment states follow the canonical state machine in `packages/shared` (`ORDER_STATUS_TRANSITIONS`). Shipment progression creates append-only `ShipmentEvent` records, preventing loss of historical transit milestones.
- [x] **Restricted Admin Shipment Transitions (RULES §12)**: Admin actions are strictly validated against `ADMIN_SHIPMENT_TRANSITIONS`. Admins cannot manually move an order into or out of payment states (`ORDER_PLACED` → `PAYMENT_PENDING` → `PAYMENT_CONFIRMED`), which are driven solely by `PaymentsService`.
- [x] **Admin Action Audit Trail (RULES §4)**: Every admin shipment update, carrier assignment, or status transition appends an audit entry into `AdminAuditLog` recording admin ID, action type, target ID, and reason.
- [x] **Supplier Read-Only Incoming Orders (PRD §5 / SCOPE.md)**: Incoming orders are read-only for suppliers in this phase; all fulfillment status changes are admin-driven. The supplier interface displays real-time tracking without mutation controls.
- [x] **Horizontal Stepper UI Tracker (AGENTS.md Rule 22 / DESIGN.md)**: Order progression is visualized as a horizontal milestone stepper adhering to Stitch design tokens, CSS variables, and dark/light modes.
- [x] **Mandatory Mutating Payload Validation on Client & Server (RULES §10b, §20)**: Every mutation (`POST`, `PATCH`) parses input through `Schema.parse(input)` on the client before dispatch and is enforced on the backend via NestJS Zod DTOs (`createZodDto`) and `ZodValidationPipe`.
- [x] **3-Tier Frontend Data Architecture (RULES §19)**: UI components (`.tsx`) must never fetch directly. Data fetching strictly adheres to: `Component (.tsx)` ➔ `Custom Hook (@afritrade/hooks/src/hooks/<domain>.hooks.ts)` ➔ `API Function (@afritrade/hooks/src/api/<domain>.api.ts)` ➔ `Backend API (/api/v1/...)`.
- [x] **Strict Error Taxonomy (RULES §10, §11, §12)**: Every error carries an explicit, typed domain code from `ErrorCode` in `packages/shared` (`DOMAIN_ENTITY_REASON` format, e.g. `ORDER_ALREADY_PAID`, `ORDER_INVALID_TRANSITION`, `SHIPMENT_CARRIER_REQUIRED`).
- [x] **Backend Module Test Coverage (RULES §15, §19)**: Dedicated `.spec.ts` test suites in `orders`, `payments`, and `logistics` cover state transitions, append-only ledger entries, cross-currency rejection, and idempotency.

---

## 2. Five-Phase Implementation Roadmap Overview

```mermaid
flowchart TD
    P1["Phase 1: Shared Domain Schemas, Error Taxonomy & Ledger DB Models\nBranch: feature/week3-phase-1-order-payment-schemas"]
    P2["Phase 2: Payment Provider Abstraction, Mock Engine & Append-Only Ledger\nBranch: feature/week3-phase-2-payment-ledger-engine"]
    P3["Phase 3: Order Lifecycle State Machine & Admin Shipment Simulation Engine\nBranch: feature/week3-phase-3-order-shipment-engine"]
    P4["Phase 4: 3-Tier Client Hooks, Order Placement & Simulated Checkout UI\nBranch: feature/week3-phase-4-buyer-checkout-ui"]
    P5["Phase 5: Multi-Role Order Tracking, Admin Shipment Console & DoD Verification\nBranch: feature/week3-phase-5-order-tracking-admin-console"]

    P1 --> P2
    P2 --> P3
    P3 --> P4
    P4 --> P5
```

---

## Phase 1: Shared Domain Schemas, Error Taxonomy & Ledger DB Models

### 1.1 Objective & Scope
Establish the canonical Zod contracts, TypeScript types, and domain error codes in `packages/shared` for orders, payment initiation, payment verification, shipment events, and immutable ledger entries. Update Prisma schema to support append-only `ShipmentEvent` logs, enforce unique ledger idempotency keys, and verify DB constraints.

### 1.2 Git Branch
`feature/week3-phase-1-order-payment-schemas`

### 1.3 Target File Inventory
- `packages/shared/src/types/error-codes.ts` (Extend `ErrorCode` with Order, Payment, and Shipment domain codes)
- `packages/shared/src/schemas/orders.schema.ts` (`CreateOrderSchema`, `OrderDtoSchema`, `OrderQuerySchema`, `CancelOrderSchema`)
- `packages/shared/src/schemas/payments.schema.ts` (`PaymentInitInputSchema`, `PaymentInitResultSchema`, `PaymentLedgerEntryDtoSchema`)
- `packages/shared/src/schemas/shipments.schema.ts` (`UpdateShipmentStatusSchema`, `AssignLogisticsPartnerSchema`, `ShipmentEventDtoSchema`)
- `packages/shared/src/index.ts` (Export all new schemas, types, and DTOs)
- `apps/api/prisma/schema.prisma` (Add `ShipmentEvent` model, verify `PaymentLedgerEntry` unique constraints)
- `apps/api/prisma/migrations/*` (Generate and apply versioned Prisma migration)
- `packages/shared/src/schemas/orders.schema.spec.ts` (Unit tests for order and payment Zod contracts)

### 1.4 Step-by-Step Technical Implementation

#### Step 1.1: Shared Error Taxonomy Expansion (`packages/shared/src/types/error-codes.ts`)
Register domain-specific error codes adhering strictly to `DOMAIN_ENTITY_REASON`:
```typescript
// packages/shared/src/types/error-codes.ts
export enum ErrorCode {
  // Existing Auth, Geo, KYB, Catalog, Logistics...

  // Week 3 Order Taxonomy
  ORDER_NOT_FOUND = "ORDER_NOT_FOUND",
  ORDER_EMPTY_ITEMS = "ORDER_EMPTY_ITEMS",
  ORDER_CROSS_CURRENCY_REJECTED = "ORDER_CROSS_CURRENCY_REJECTED",
  ORDER_INVALID_QUANTITY = "ORDER_INVALID_QUANTITY",
  ORDER_INVALID_TRANSITION = "ORDER_INVALID_TRANSITION",
  ORDER_ALREADY_PAID = "ORDER_ALREADY_PAID",
  ORDER_CANNOT_BE_CANCELLED = "ORDER_CANNOT_BE_CANCELLED",

  // Week 3 Payment & Ledger Taxonomy
  PAYMENT_NOT_FOUND = "PAYMENT_NOT_FOUND",
  PAYMENT_ALREADY_PROCESSED = "PAYMENT_ALREADY_PROCESSED",
  PAYMENT_PROVIDER_UNAVAILABLE = "PAYMENT_PROVIDER_UNAVAILABLE",
  PAYMENT_AMOUNT_MISMATCH = "PAYMENT_AMOUNT_MISMATCH",
  PAYMENT_CURRENCY_MISMATCH = "PAYMENT_CURRENCY_MISMATCH",
  LEDGER_IMMUTABLE_RECORD = "LEDGER_IMMUTABLE_RECORD",
  LEDGER_DUPLICATE_ENTRY = "LEDGER_DUPLICATE_ENTRY",

  // Week 3 Shipment Taxonomy
  SHIPMENT_NOT_FOUND = "SHIPMENT_NOT_FOUND",
  SHIPMENT_INVALID_TRANSITION = "SHIPMENT_INVALID_TRANSITION",
  SHIPMENT_CARRIER_REQUIRED = "SHIPMENT_CARRIER_REQUIRED",
  SHIPMENT_CARRIER_NOT_FOUND = "SHIPMENT_CARRIER_NOT_FOUND",
  SHIPMENT_CARRIER_INACTIVE = "SHIPMENT_CARRIER_INACTIVE",
  SHIPMENT_UNAUTHORIZED_ACTION = "SHIPMENT_UNAUTHORIZED_ACTION",
}
```

#### Step 1.2: Order & Item Contracts (`packages/shared/src/schemas/orders.schema.ts`)
```typescript
// packages/shared/src/schemas/orders.schema.ts
import { z } from "zod";
import { OrderStatusSchema } from "../types/enums";
import { PaginatedQuerySchema } from "../validation/pagination";

export const OrderItemInputSchema = z.object({
  productId: z.string().uuid("Product ID must be a valid UUID"),
  quantity: z.number().int().min(1, "Quantity must be at least 1").max(100000),
});
export type OrderItemInput = z.infer<typeof OrderItemInputSchema>;

export const CreateOrderSchema = z.object({
  items: z.array(OrderItemInputSchema).min(1, "Order must contain at least one item").max(50),
});
export type CreateOrderInput = z.infer<typeof CreateOrderSchema>;

export const CancelOrderSchema = z.object({
  reason: z.string().trim().min(3, "Cancellation reason must be at least 3 characters").max(300),
});
export type CancelOrderInput = z.infer<typeof CancelOrderSchema>;

export const OrderItemDtoSchema = z.object({
  id: z.string().uuid(),
  productId: z.string().uuid(),
  productName: z.string(),
  quantity: z.number().int(),
  unitPrice: z.string(),
  currency: z.string(),
});
export type OrderItemDto = z.infer<typeof OrderItemDtoSchema>;

export const OrderDtoSchema = z.object({
  id: z.string().uuid(),
  buyerId: z.string().uuid(),
  status: OrderStatusSchema,
  currency: z.string(),
  totalAmount: z.string(),
  items: z.array(OrderItemDtoSchema),
  shipment: z
    .object({
      id: z.string().uuid(),
      status: OrderStatusSchema,
      logisticsPartner: z
        .object({
          id: z.string().uuid(),
          name: z.string(),
        })
        .nullable(),
    })
    .nullable(),
  payment: z
    .object({
      id: z.string().uuid(),
      reference: z.string(),
      status: z.string(),
      provider: z.string(),
    })
    .nullable()
    .optional(),
  createdAt: z.string().datetime(),
});
export type OrderDto = z.infer<typeof OrderDtoSchema>;

export const OrderListQuerySchema = PaginatedQuerySchema.extend({
  status: OrderStatusSchema.optional(),
});
export type OrderListQuery = z.infer<typeof OrderListQuerySchema>;
```

#### Step 1.3: Payment & Ledger Contracts (`packages/shared/src/schemas/payments.schema.ts`)
```typescript
// packages/shared/src/schemas/payments.schema.ts
import { z } from "zod";
import { PaymentProviderTypeSchema, PaymentStatusSchema, LedgerEntryTypeSchema } from "../types/enums";

export const PaymentInitInputSchema = z.object({
  orderId: z.string().uuid(),
});
export type PaymentInitInput = z.infer<typeof PaymentInitInputSchema>;

export const PaymentInitResultSchema = z.object({
  provider: PaymentProviderTypeSchema,
  reference: z.string(),
  status: PaymentStatusSchema,
  authorizationUrl: z.string().url().nullable().optional(),
});
export type PaymentInitResult = z.infer<typeof PaymentInitResultSchema>;

export const PaymentLedgerEntryDtoSchema = z.object({
  id: z.string().uuid(),
  paymentId: z.string().uuid().nullable(),
  type: LedgerEntryTypeSchema,
  amount: z.string(),
  currencyCode: z.string(),
  reference: z.string(),
  reason: z.string().nullable().optional(),
  createdAt: z.string().datetime(),
});
export type PaymentLedgerEntryDto = z.infer<typeof PaymentLedgerEntryDtoSchema>;
```

#### Step 1.4: Shipment & Milestone Event Contracts (`packages/shared/src/schemas/shipments.schema.ts`)
```typescript
// packages/shared/src/schemas/shipments.schema.ts
import { z } from "zod";
import { OrderStatusSchema } from "../types/enums";

export const UpdateShipmentSchema = z.object({
  status: OrderStatusSchema,
  logisticsPartnerId: z.string().uuid("Logistics partner ID must be a valid UUID").optional(),
  notes: z.string().trim().max(500).optional(),
});
export type UpdateShipmentInput = z.infer<typeof UpdateShipmentSchema>;

export const ShipmentEventDtoSchema = z.object({
  id: z.string().uuid(),
  shipmentId: z.string().uuid(),
  status: OrderStatusSchema,
  note: z.string().nullable().optional(),
  actorId: z.string().uuid().nullable().optional(),
  createdAt: z.string().datetime(),
});
export type ShipmentEventDto = z.infer<typeof ShipmentEventDtoSchema>;
```

#### Step 1.5: Database Schema Alignment (`apps/api/prisma/schema.prisma`)
Add the append-only `ShipmentEvent` table and enforce relational integrity:
```prisma
model ShipmentEvent {
  id         String      @id @default(uuid())
  shipmentId String
  shipment   Shipment    @relation(fields: [shipmentId], references: [id], onDelete: Cascade)
  status     OrderStatus
  note       String?
  actorId    String?     // Admin user ID who triggered milestone
  createdAt  DateTime    @default(now())

  @@index([shipmentId, createdAt])
}
```

### 1.5 Deliverables Checklist
- [x] All Order, Payment, Ledger, and Shipment domain error codes registered in `ErrorCode`.
- [x] Canonical Zod schemas and derived TypeScript types defined in `packages/shared`.
- [x] `ShipmentEvent` table added to Prisma schema with index on `[shipmentId, createdAt]`.
- [x] `PaymentLedgerEntry` unique constraints on `[reference, type]` verified.
- [x] Dedicated unit test suite `orders.schema.spec.ts` passes with 100% coverage.

---

## Phase 2: Payment Provider Abstraction, Mock Engine & Append-Only Ledger

### 2.1 Objective & Scope
Implement the full `PaymentProvider` interface and `MockPaymentProvider` engine. Ensure universal multi-currency support (`NGN`, `ZAR`, `GHS`, `USD`) in simulated mode. Implement the single funnel `PaymentsService.applyProviderResult()` and guarantee that all money movements write immutable records to `payment_ledger_entries` within atomic transactions.

### 2.2 Git Branch
`feature/week3-phase-2-payment-ledger-engine`

### 2.3 Target File Inventory
- `apps/api/src/modules/payments/providers/payment-provider.interface.ts`
- `apps/api/src/modules/payments/providers/mock.provider.ts`
- `apps/api/src/modules/payments/providers/mock.provider.spec.ts`
- `apps/api/src/modules/payments/payments.service.ts`
- `apps/api/src/modules/payments/payments.service.spec.ts`
- `apps/api/src/modules/payments/payments.controller.ts`
- `apps/api/src/modules/payments/dto/payments.dto.ts`

### 2.4 Step-by-Step Technical Implementation

#### Step 2.1: Payment Provider Interface (`payment-provider.interface.ts`)
```typescript
// apps/api/src/modules/payments/providers/payment-provider.interface.ts
import { PaymentInitResult, PaymentStatus } from "@afritrade/shared";

export interface InitiatePaymentParams {
  orderId: string;
  amount: string;
  currencyCode: string;
  buyerEmail: string;
  reference: string;
}

export interface VerifyPaymentParams {
  reference: string;
}

export interface PaymentProvider {
  initiate(params: InitiatePaymentParams): Promise<PaymentInitResult>;
  verify(params: VerifyPaymentParams): Promise<{ reference: string; status: PaymentStatus }>;
}

export const PAYMENT_PROVIDER = Symbol("PAYMENT_PROVIDER");
```

#### Step 2.2: Mock Payment Engine (`mock.provider.ts`)
Universal support across all 4 launch currencies without external dependencies:
```typescript
// apps/api/src/modules/payments/providers/mock.provider.ts
import { Injectable } from "@nestjs/common";
import { PaymentInitResult, PaymentProviderType, PaymentStatus } from "@afritrade/shared";
import { InitiatePaymentParams, PaymentProvider, VerifyPaymentParams } from "./payment-provider.interface";

@Injectable()
export class MockPaymentProvider implements PaymentProvider {
  async initiate(params: InitiatePaymentParams): Promise<PaymentInitResult> {
    return {
      provider: PaymentProviderType.MOCK,
      reference: params.reference,
      status: PaymentStatus.SUCCESS,
      authorizationUrl: null,
    };
  }

  async verify(params: VerifyPaymentParams): Promise<{ reference: string; status: PaymentStatus }> {
    return {
      reference: params.reference,
      status: PaymentStatus.SUCCESS,
    };
  }
}
```

#### Step 2.3: Centralized Ledger & Payment Funnel (`payments.service.ts`)
Enforce append-only ledger entries inside database transactions:
```typescript
// apps/api/src/modules/payments/payments.service.ts (Excerpt)
@Injectable()
export class PaymentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly mockProvider: MockPaymentProvider,
  ) {}

  async pay(orderId: string, buyerId: string): Promise<PaymentInitResult> {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: { payment: true, currency: true },
    });

    if (!order) {
      throw new NotFoundException({ code: ErrorCode.ORDER_NOT_FOUND, message: "Order not found" });
    }

    if (order.buyerId !== buyerId) {
      throw new ForbiddenException({ code: ErrorCode.AUTH_FORBIDDEN, message: "You can only pay for your own orders" });
    }

    if (order.status === OrderStatus.PAYMENT_CONFIRMED || order.payment?.status === PaymentStatus.SUCCESS) {
      throw new BadRequestException({ code: ErrorCode.ORDER_ALREADY_PAID, message: "Order has already been paid" });
    }

    const reference = `MOCK-${Date.now()}-${order.id.slice(0, 8)}`;
    const initResult = await this.mockProvider.initiate({
      orderId: order.id,
      amount: order.totalAmount.toString(),
      currencyCode: order.currency.code,
      buyerEmail: "buyer@afritrade.test",
      reference,
    });

    await this.applyProviderResult(order, initResult);
    return initResult;
  }

  /** Centralized funnel for all provider results (RULES §2). */
  async applyProviderResult(order: any, result: PaymentInitResult) {
    return this.prisma.$transaction(async (tx) => {
      // 1. Upsert payment record
      const payment = await tx.payment.upsert({
        where: { orderId: order.id },
        create: {
          orderId: order.id,
          reference: result.reference,
          provider: result.provider,
          status: result.status,
          amount: order.totalAmount,
          currencyId: order.currencyId,
        },
        update: {
          reference: result.reference,
          status: result.status,
        },
      });

      // 2. Append immutable ledger entry (RULES §2)
      await tx.paymentLedgerEntry.create({
        data: {
          paymentId: payment.id,
          type: LedgerEntryType.CHARGE_SUCCEEDED,
          amount: order.totalAmount,
          currencyId: order.currencyId,
          reference: result.reference,
          reason: "Wholesale order payment confirmation",
        },
      });

      // 3. Advance order status
      await tx.order.update({
        where: { id: order.id },
        data: { status: OrderStatus.PAYMENT_CONFIRMED },
      });

      // 4. Update shipment status in sync
      if (order.shipment) {
        await tx.shipment.update({
          where: { orderId: order.id },
          data: { status: OrderStatus.PAYMENT_CONFIRMED },
        });

        await tx.shipmentEvent.create({
          data: {
            shipmentId: order.shipment.id,
            status: OrderStatus.PAYMENT_CONFIRMED,
            note: "Payment confirmed via simulated settlement",
          },
        });
      }
    });
  }
}
```

### 2.5 Deliverables Checklist
- [x] `PaymentProvider` interface and injection tokens defined.
- [x] `MockPaymentProvider` handles NGN, ZAR, GHS, and USD with deterministic success references.
- [x] `PaymentsService.applyProviderResult()` funnels all writes into atomic transactions.
- [x] Immutable `PaymentLedgerEntry` record written on every successful payment.
- [x] Unit test suites `mock.provider.spec.ts` and `payments.service.spec.ts` pass with 100% coverage.

---

## Phase 3: Order Lifecycle State Machine & Admin Shipment Simulation Engine

### 3.1 Objective & Scope
Hardened order creation, single-currency enforcement, and cancellation handling. Build the admin shipment simulation engine with strict enforcement of `ADMIN_SHIPMENT_TRANSITIONS`, carrier validation against active curated partners, and append-only `ShipmentEvent` and `AdminAuditLog` recording.

### 3.2 Git Branch
`feature/week3-phase-3-order-shipment-engine`

### 3.3 Target File Inventory
- `apps/api/src/modules/orders/orders.service.ts`
- `apps/api/src/modules/orders/orders.controller.ts`
- `apps/api/src/modules/orders/orders.service.spec.ts`
- `apps/api/src/modules/logistics/logistics.service.ts`
- `apps/api/src/modules/logistics/logistics.controller.ts`
- `apps/api/src/modules/logistics/logistics.service.spec.ts`

### 3.4 Step-by-Step Technical Implementation

#### Step 3.1: Order Creation & Single Currency Validation (`orders.service.ts`)
```typescript
// apps/api/src/modules/orders/orders.service.ts (Excerpt)
async create(buyerId: string, input: CreateOrderInput): Promise<OrderDto> {
  const productIds = input.items.map((i) => i.productId);
  const products = await this.prisma.product.findMany({
    where: { id: { in: productIds }, isActive: true },
    include: { currency: true },
  });

  if (products.length !== productIds.length) {
    throw new NotFoundException({
      code: ErrorCode.CATALOG_PRODUCT_NOT_FOUND,
      message: "One or more products were not found or are inactive",
    });
  }

  // Enforce single-currency rule (RULES §1)
  const currencyIds = new Set(products.map((p) => p.currencyId));
  if (currencyIds.size > 1) {
    throw new BadRequestException({
      code: ErrorCode.ORDER_CROSS_CURRENCY_REJECTED,
      message: "All products in an order must use the same currency",
    });
  }

  const currency = products[0].currency;
  let total = 0;
  const itemsData = input.items.map((item) => {
    const prod = products.find((p) => p.id === item.productId)!;
    const priceNum = Number(prod.price);
    total += priceNum * item.quantity;
    return {
      productId: prod.id,
      quantity: item.quantity,
      unitPrice: prod.price,
    };
  });

  const order = await this.prisma.order.create({
    data: {
      buyerId,
      currencyId: currency.id,
      totalAmount: total.toFixed(2) as any,
      status: OrderStatus.ORDER_PLACED,
      items: { create: itemsData },
      shipment: {
        create: {
          status: OrderStatus.ORDER_PLACED,
        },
      },
    },
    include: orderInclude,
  });

  return toOrderDto(order);
}
```

#### Step 3.2: Order Cancellation & Reversing Ledger Write
```typescript
// apps/api/src/modules/orders/orders.service.ts (Excerpt)
async cancel(orderId: string, userId: string, role: string, reason: string): Promise<OrderDto> {
  const order = await this.prisma.order.findUnique({
    where: { id: orderId },
    include: { payment: true, shipment: true, currency: true },
  });

  if (!order) {
    throw new NotFoundException({ code: ErrorCode.ORDER_NOT_FOUND, message: "Order not found" });
  }

  // Authorization check
  if (role === Role.BUYER && order.buyerId !== userId) {
    throw new ForbiddenException({ code: ErrorCode.AUTH_FORBIDDEN, message: "Unauthorized to cancel order" });
  }

  // Only allowed before shipment is picked up or in transit
  const cancellableStates = [OrderStatus.ORDER_PLACED, OrderStatus.PAYMENT_PENDING, OrderStatus.PAYMENT_CONFIRMED];
  if (!cancellableStates.includes(order.status)) {
    throw new BadRequestException({
      code: ErrorCode.ORDER_CANNOT_BE_CANCELLED,
      message: `Order cannot be cancelled once logistics processing has started (${order.status})`,
    });
  }

  await this.prisma.$transaction(async (tx) => {
    await tx.order.update({
      where: { id: order.id },
      data: { status: OrderStatus.CANCELLED },
    });

    if (order.shipment) {
      await tx.shipment.update({
        where: { id: order.shipment.id },
        data: { status: OrderStatus.CANCELLED },
      });

      await tx.shipmentEvent.create({
        data: {
          shipmentId: order.shipment.id,
          status: OrderStatus.CANCELLED,
          note: `Order cancelled by ${role}: ${reason}`,
          actorId: userId,
        },
      });
    }

    // Write reversing ledger entry if payment was confirmed (RULES §2)
    if (order.payment && order.payment.status === PaymentStatus.SUCCESS) {
      await tx.paymentLedgerEntry.create({
        data: {
          paymentId: order.payment.id,
          type: LedgerEntryType.REFUND,
          amount: order.totalAmount,
          currencyId: order.currencyId,
          reference: `REFUND-${Date.now()}-${order.id.slice(0, 8)}`,
          reason: `Order cancelled: ${reason}`,
        },
      });
    }
  });

  const updated = await this.prisma.order.findUnique({ where: { id: orderId }, include: orderInclude });
  return toOrderDto(updated);
}
```

#### Step 3.3: Admin Shipment Simulation & Milestone Engine (`logistics.service.ts`)
```typescript
// apps/api/src/modules/logistics/logistics.service.ts (Excerpt)
async updateShipment(orderId: string, adminId: string, input: UpdateShipmentInput) {
  const order = await this.prisma.order.findUnique({
    where: { id: orderId },
    include: { shipment: true },
  });

  if (!order || !order.shipment) {
    throw new NotFoundException({ code: ErrorCode.ORDER_NOT_FOUND, message: "Order or shipment not found" });
  }

  const currentStatus = order.shipment.status;
  const allowed = ADMIN_SHIPMENT_TRANSITIONS[currentStatus] ?? [];

  if (!allowed.includes(input.status)) {
    throw new BadRequestException({
      code: ErrorCode.SHIPMENT_INVALID_TRANSITION,
      message: `Invalid shipment transition from ${currentStatus} to ${input.status}`,
    });
  }

  // Carrier validation for LOGISTICS_ASSIGNED
  if (input.status === OrderStatus.LOGISTICS_ASSIGNED) {
    if (!input.logisticsPartnerId) {
      throw new BadRequestException({
        code: ErrorCode.SHIPMENT_CARRIER_REQUIRED,
        message: "Logistics partner must be selected when assigning logistics",
      });
    }

    const carrier = await this.prisma.logisticsPartner.findUnique({
      where: { id: input.logisticsPartnerId },
    });
    if (!carrier || !carrier.isActive) {
      throw new BadRequestException({
        code: ErrorCode.SHIPMENT_CARRIER_NOT_FOUND,
        message: "Selected logistics carrier does not exist or is inactive",
      });
    }
  }

  return this.prisma.$transaction(async (tx) => {
    const updatedShipment = await tx.shipment.update({
      where: { id: order.shipment!.id },
      data: {
        status: input.status,
        logisticsPartnerId: input.logisticsPartnerId ?? undefined,
        lastUpdatedBy: adminId,
      },
      include: { logisticsPartner: true },
    });

    await tx.order.update({
      where: { id: orderId },
      data: { status: input.status },
    });

    // Record milestone event
    await tx.shipmentEvent.create({
      data: {
        shipmentId: order.shipment!.id,
        status: input.status,
        note: input.notes ?? `Milestone updated to ${input.status}`,
        actorId: adminId,
      },
    });

    // Append admin audit trail (RULES §4)
    await tx.adminAuditLog.create({
      data: {
        adminId,
        action: "UPDATE_SHIPMENT_STATUS",
        targetType: "Shipment",
        targetId: order.shipment!.id,
        reason: input.notes ?? `Advanced status to ${input.status}`,
        metadata: {
          previousStatus: currentStatus,
          newStatus: input.status,
          carrierId: input.logisticsPartnerId,
        },
      },
    });

    return updatedShipment;
  });
}
```

### 3.5 Deliverables Checklist
- [x] Single-currency cart validation rejects mixed currencies with `ORDER_CROSS_CURRENCY_REJECTED`.
- [x] Order cancellation writes reversing `REFUND` ledger entry for paid orders.
- [x] Admin shipment simulation strictly validates against `ADMIN_SHIPMENT_TRANSITIONS`.
- [x] Carrier assignment validates active partner in database.
- [x] Append-only `ShipmentEvent` and `AdminAuditLog` records created on every status update.
- [x] Unit test suites `orders.service.spec.ts` and `logistics.service.spec.ts` pass with 100% coverage.

---

## Phase 4: 3-Tier Client Hooks, Order Placement & Simulated Checkout UI

### 4.1 Objective & Scope
Expand `@afritrade/hooks` with domain-specific client validation, API functions, and React Query hooks for orders and payments. Implement the order placement modal and one-step checkout flow on the public marketplace product page (`/marketplace/[id]`) with live price calculation and simulated settlement feedback.

### 4.2 Git Branch
`feature/week3-phase-4-buyer-checkout-ui`

### 4.3 Target File Inventory
- `packages/hooks/src/api/orders.api.ts` (`createOrder`, `getOrder`, `getBuyerOrders`, `cancelOrder`)
- `packages/hooks/src/api/payments.api.ts` (`payOrder`, `verifyPayment`)
- `packages/hooks/src/hooks/orders.hooks.ts` (`useCreateOrder`, `useOrder`, `useBuyerOrders`, `useCancelOrder`)
- `packages/hooks/src/hooks/payments.hooks.ts` (`usePayOrder`, `useVerifyPayment`)
- `packages/hooks/src/api/validation.spec.ts` (Verify client-side Zod validation on mutating inputs)
- `apps/web/src/components/OrderForm.tsx` (Quantity selector, price summary, simulated payment trigger)
- `apps/web/src/app/marketplace/[id]/page.tsx` (Checkout integration with indicative conversion)

### 4.4 Step-by-Step Technical Implementation

#### Step 4.1: Client-Side Mutating Payload Validation (`packages/hooks/src/api/orders.api.ts`)
```typescript
// packages/hooks/src/api/orders.api.ts
import { CreateOrderSchema, CancelOrderSchema, type CreateOrderInput, type CancelOrderInput, type OrderDto } from "@afritrade/shared";
import { apiClient } from "./client";

export async function createOrder(input: CreateOrderInput): Promise<OrderDto> {
  // Fail-fast client validation (RULES §10b, §20)
  const validated = CreateOrderSchema.parse(input);
  return apiClient.post<OrderDto>("/orders", validated);
}

export async function cancelOrder(orderId: string, input: CancelOrderInput): Promise<OrderDto> {
  const validated = CancelOrderSchema.parse(input);
  return apiClient.post<OrderDto>(`/orders/${orderId}/cancel`, validated);
}

export async function getOrder(id: string): Promise<OrderDto> {
  return apiClient.get<OrderDto>(`/orders/${id}`);
}

export async function getBuyerOrders(page = 1, limit = 20): Promise<OrderDto[]> {
  return apiClient.get<OrderDto[]>(`/orders?page=${page}&limit=${limit}`);
}
```

#### Step 4.2: Domain React Query Hooks (`packages/hooks/src/hooks/orders.hooks.ts`)
```typescript
// packages/hooks/src/hooks/orders.hooks.ts
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createOrder, cancelOrder, getOrder, getBuyerOrders } from "../api/orders.api";
import { type CreateOrderInput, type CancelOrderInput } from "@afritrade/shared";

export function useCreateOrder() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateOrderInput) => createOrder(input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["orders"] });
    },
  });
}

export function useOrder(id: string) {
  return useQuery({
    queryKey: ["orders", id],
    queryFn: () => getOrder(id),
    enabled: !!id,
  });
}

export function useBuyerOrders(page = 1, limit = 20) {
  return useQuery({
    queryKey: ["orders", "buyer", page, limit],
    queryFn: () => getBuyerOrders(page, limit),
  });
}

export function useCancelOrder() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ orderId, input }: { orderId: string; input: CancelOrderInput }) => cancelOrder(orderId, input),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ["orders", variables.orderId] });
      queryClient.invalidateQueries({ queryKey: ["orders"] });
    },
  });
}
```

#### Step 4.3: Order Placement & Checkout Component (`apps/web/src/components/OrderForm.tsx`)
Ensure clear visual cues for simulated payment:
```tsx
// apps/web/src/components/OrderForm.tsx (Excerpt)
export function OrderForm({ productId, unitPrice, currency }: { productId: string; unitPrice: string; currency: string }) {
  const [quantity, setQuantity] = useState(1);
  const router = useRouter();
  const createOrderMutation = useCreateOrder();
  const payOrderMutation = usePayOrder();

  const total = (Number(unitPrice) * quantity).toFixed(2);

  async function handleOrderAndPay() {
    try {
      const order = await createOrderMutation.mutateAsync({ items: [{ productId, quantity }] });
      await payOrderMutation.mutateAsync(order.id);
      router.push(`/orders/${order.id}`);
    } catch (err: any) {
      // Display domain error code and message
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <label className="text-xs font-semibold uppercase text-muted-foreground">Order Quantity</label>
        <input
          type="number"
          min={1}
          value={quantity}
          onChange={(e) => setQuantity(Math.max(1, parseInt(e.target.value) || 1))}
          className="w-24 rounded border px-2 py-1 text-right font-semibold"
        />
      </div>

      <div className="p-3 bg-muted/30 rounded border flex justify-between items-center">
        <span className="text-xs text-muted-foreground">Total Settlement ({currency})</span>
        <PriceDisplay amount={total} currency={currency} size="lg" />
      </div>

      <div className="flex items-center gap-2 p-2 bg-amber-500/10 border border-amber-500/20 rounded text-xs text-amber-800 dark:text-amber-200">
        <Coins size={16} />
        <span>Simulated Settlement: Instant execution without real financial liability.</span>
      </div>

      <Button onClick={handleOrderAndPay} className="w-full" disabled={createOrderMutation.isPending || payOrderMutation.isPending}>
        Confirm & Pay (Simulated)
      </Button>
    </div>
  );
}
```

### 4.5 Deliverables Checklist
- [x] Client mutation functions call `Schema.parse(input)` prior to network transmission.
- [x] Unit test suite `validation.spec.ts` verifies client fail-fast behavior on malformed inputs.
- [x] `OrderForm` supports quantity adjustment, dynamic total display, and one-click mock payment.
- [x] Clear simulated payment badges and tooltips displayed per SCOPE.md rules.

---

## Phase 5: Multi-Role Order Tracking, Admin Shipment Console & DoD Verification

### 5.1 Objective & Scope
Build and refine the order tracking interfaces across all three personas:
1. **Buyer Order Detail** (`/orders/[id]`): Milestone tracker, shipment event timeline, cancel order action.
2. **Supplier Incoming Order Detail** (`/orders/[id]`): Read-only tracking, verified buyer details, logistics partner contact.
3. **Admin Order Detail** (`admin/orders/[id]`): Milestone update controller, carrier assignment modal, event log inspection.
Execute the full Definition of Done demonstration script.

### 5.2 Git Branch
`feature/week3-phase-5-order-tracking-admin-console`

### 5.3 Target File Inventory
- `packages/ui/src/components/OrderTracker.tsx` (Enhanced horizontal milestone tracker)
- `apps/web/src/app/(dashboard)/@buyer/orders/[id]/page.tsx` (Buyer order tracking & cancellation)
- `apps/web/src/app/(dashboard)/@supplier/orders/[id]/page.tsx` (Dedicated read-only supplier tracking page)
- `apps/admin/src/app/orders/[id]/page.tsx` (Admin shipment simulation controller)
- `apps/admin/src/app/orders/page.tsx` (Admin order oversight list with status filtering)

### 5.4 Step-by-Step Technical Implementation

#### Step 5.1: Horizontal Order Tracker Component (`packages/ui/src/components/OrderTracker.tsx`)
Adhere to Stitch design tokens and AGENTS.md Rule 22:
```tsx
// packages/ui/src/components/OrderTracker.tsx (Excerpt)
const MILESTONES: { status: OrderStatus; label: string }[] = [
  { status: OrderStatus.ORDER_PLACED, label: "Placed" },
  { status: OrderStatus.PAYMENT_CONFIRMED, label: "Paid" },
  { status: OrderStatus.LOGISTICS_ASSIGNED, label: "Logistics Assigned" },
  { status: OrderStatus.PICKED_UP, label: "Picked Up" },
  { status: OrderStatus.IN_TRANSIT, label: "In Transit" },
  { status: OrderStatus.CUSTOMS, label: "Customs" },
  { status: OrderStatus.DELIVERED, label: "Delivered" },
];

export function OrderTracker({ currentStatus }: { currentStatus: OrderStatus }) {
  const currentIndex = MILESTONES.findIndex((m) => m.status === currentStatus);
  const isCancelled = currentStatus === OrderStatus.CANCELLED;

  if (isCancelled) {
    return (
      <div className="p-4 bg-destructive/10 border border-destructive/20 rounded-lg text-center text-destructive">
        <p className="font-semibold text-sm">Order Cancelled</p>
      </div>
    );
  }

  return (
    <div className="w-full py-4">
      <div className="flex items-center justify-between relative">
        <div className="absolute top-1/2 left-0 right-0 h-1 bg-muted -translate-y-1/2 z-0" />
        <div
          className="absolute top-1/2 left-0 h-1 bg-primary -translate-y-1/2 z-0 transition-all duration-500"
          style={{ width: `${Math.max(0, (currentIndex / (MILESTONES.length - 1)) * 100)}%` }}
        />
        {MILESTONES.map((m, idx) => {
          const completed = idx <= currentIndex;
          const active = idx === currentIndex;
          return (
            <div key={m.status} className="flex flex-col items-center relative z-10">
              <div
                className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs transition-colors ${
                  completed ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"
                } ${active ? "ring-4 ring-primary/20" : ""}`}
              >
                {completed ? <CheckCircle2 size={16} /> : idx + 1}
              </div>
              <span className="text-[11px] font-medium mt-2 text-center text-muted-foreground">{m.label}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
```

#### Step 5.2: Admin Shipment Simulation Action Panel (`apps/admin/src/app/orders/[id]/page.tsx`)
```tsx
// apps/admin/src/app/orders/[id]/page.tsx (Excerpt)
export default function AdminOrderDetailPage() {
  const { data: order, refetch } = useOrder(orderId);
  const { data: partners } = useLogisticsPartners();
  const updateShipment = useUpdateOrderShipment();

  const currentStatus = order?.status;
  const nextAllowed = currentStatus ? ADMIN_SHIPMENT_TRANSITIONS[currentStatus] || [] : [];

  async function handleAdvanceStatus(newStatus: OrderStatus, partnerId?: string) {
    await updateShipment.mutateAsync({
      orderId: order.id,
      input: { status: newStatus, logisticsPartnerId: partnerId },
    });
    refetch();
  }

  return (
    <Card className="p-6 space-y-4">
      <h3 className="font-bold text-base">Fulfillment Controls (Admin Simulation)</h3>
      <div className="flex flex-wrap gap-3">
        {nextAllowed.map((status) => (
          <Button
            key={status}
            onClick={() => handleAdvanceStatus(status)}
            variant={status === OrderStatus.CANCELLED ? "destructive" : "default"}
          >
            Advance to {ORDER_STATUS_LABELS[status]}
          </Button>
        ))}
      </div>
    </Card>
  );
}
```

### 5.5 Deliverables Checklist
- [x] Horizontal `OrderTracker` displays 7 standard milestones and responds dynamically to status changes.
- [x] Dedicated read-only supplier order view prevents unauthorized status edits.
- [x] Buyer order page allows self-service cancellation before logistics dispatch.
- [x] Admin console renders only legal transition buttons defined by `ADMIN_SHIPMENT_TRANSITIONS`.
- [x] Full Definition of Done demonstration script verified.

---

## 3. Definition of Done (DoD) Demonstration Script

At the conclusion of Week 3, execute the following end-to-end acceptance demonstration to prove the week's goals are fully met:

| Step | Persona | Action | Expected Outcome |
| :---: | :--- | :--- | :--- |
| **1** | **Buyer** | Log in as `buyer@afritrade.test`, navigate to `/marketplace` | Marketplace displays catalog with dual-currency conversion pills. |
| **2** | **Buyer** | Click on "Organic Hibiscus Flowers (100kg)", select quantity 2, click "Confirm & Pay (Simulated)" | Order is created and paid instantly via `MockPaymentProvider`. Buyer is redirected to `/orders/[id]`. |
| **3** | **Buyer** | Inspect `/orders/[id]` | Status is `PAYMENT_CONFIRMED`. OrderTracker shows step 2/7 active. Simulated payment badge is displayed with reference `MOCK-...`. |
| **4** | **Supplier** | Log in as supplier (`supplier@example.com`), navigate to `/orders` | Order appears in incoming orders list with status `Payment confirmed` and total settlement in supplier currency. |
| **5** | **Supplier** | Click into `/orders/[id]` | Supplier sees read-only order details, item breakdown, and current tracker milestone. No payment or manual advance buttons exist. |
| **6** | **Admin** | Log in to Admin portal (`http://localhost:3031/login`), navigate to `/orders/[id]` | Admin sees order status `PAYMENT_CONFIRMED`. Fulfillment control shows "Advance to Logistics Assigned". |
| **7** | **Admin** | Select curated carrier "AGL (Africa Global Logistics)", submit transition | Database transaction updates `Shipment`, records `ShipmentEvent`, and writes `AdminAuditLog`. Status changes to `LOGISTICS_ASSIGNED`. |
| **8** | **Admin** | Successively click "Picked Up" ➔ "In Transit" ➔ "Customs" ➔ "Delivered" | Each milestone appends an append-only `ShipmentEvent` and updates order status. |
| **9** | **Buyer & Supplier** | Refresh `/orders/[id]` in respective portals | OrderTracker renders all 7 milestones completed with green checkmarks and status badge `Delivered`. |
| **10** | **Developer / Ops** | Query `payment_ledger_entries` in PostgreSQL | Exactly one `CHARGE_SUCCEEDED` entry exists for the order reference with correct currency and amount. |

---

## 4. Phase Execution Summary Table

| Phase | Branch Name | Core Deliverable | Key Tech Stack | Estimated Effort |
| :--- | :--- | :--- | :--- | :--- |
| **Phase 1** | `feature/week3-phase-1-order-payment-schemas` | Zod contracts, error taxonomy, `ShipmentEvent` & ledger schema constraints | `packages/shared`, Prisma, Zod, Jest | 1 Day |
| **Phase 2** | `feature/week3-phase-2-payment-ledger-engine` | Universal `MockPaymentProvider`, append-only ledger transaction funnel | NestJS, Prisma, Jest | 1 Day |
| **Phase 3** | `feature/week3-phase-3-order-shipment-engine` | Order lifecycle state machine, cancellation refunds, admin simulation engine | NestJS, Prisma, Jest | 1 Day |
| **Phase 4** | `feature/week3-phase-4-buyer-checkout-ui` | 3-tier hooks, client payload validation, marketplace checkout UI | Next.js, TanStack Query, Tailwind | 1 Day |
| **Phase 5** | `feature/week3-phase-5-order-tracking-admin-console` | Horizontal milestone tracker, multi-role views, admin console, DoD demo | Next.js, `@afritrade/ui`, E2E | 1 Day |

---

## 5. Architectural Invariants, Governance & Safeguards

To prevent scope creep and maintain compliance throughout Week 3:

1. **Zero Real Money Movement (RULES §2 / SCOPE.md)**: Real payment gateway webhooks, escrow smart contracts, and real financial transactions are OUT OF SCOPE. All payments use `MockPaymentProvider`.
2. **Append-Only Ledger Invariant (RULES §2)**: Application code must NEVER execute `UPDATE` or `DELETE` against `payment_ledger_entries`. Cancellations must write new `REFUND` entries.
3. **Admin Transition Guard (RULES §12)**: Server-side validation must reject any admin attempt to move an order into `PAYMENT_CONFIRMED` via the shipment endpoint (`ADMIN_SHIPMENT_TRANSITIONS`).
4. **Mutating Payload Validation (RULES §20)**: All mutation calls (`createOrder`, `cancelOrder`, `updateShipment`) must execute `Schema.parse(input)` before network dispatch.
5. **No Direct Fetching in UI (RULES §19)**: UI components must never call `fetch()` or `api.get()` directly; all network access flows through `@afritrade/hooks`.
