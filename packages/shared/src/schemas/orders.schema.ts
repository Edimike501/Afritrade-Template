import { z } from "zod";
import { OrderSource, OrderSourceSchema, OrderStatus, OrderStatusSchema } from "../types/enums";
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

export const OrderShipmentEventSchema = z.object({
  id: z.string().uuid(),
  shipmentId: z.string().uuid(),
  status: OrderStatusSchema,
  note: z.string().nullable().optional(),
  actorId: z.string().uuid().nullable().optional(),
  actorRole: z.string().nullable().optional(),
  actorName: z.string().nullable().optional(),
  actorEmail: z.string().nullable().optional(),
  createdAt: z.string().datetime(),
});
export type OrderShipmentEventDto = z.infer<typeof OrderShipmentEventSchema>;

export const OrderShipmentAssignmentSchema = z.object({
  id: z.string().uuid(),
  providerId: z.string().uuid(),
  providerName: z.string().nullable().optional(),
  assignedById: z.string().uuid(),
  assignedByRole: z.string(),
  assignedByName: z.string().nullable().optional(),
  assignedByEmail: z.string().nullable().optional(),
  wasSuggested: z.boolean(),
  corridorMatched: z.boolean(),
  matchScore: z.number().int().nullable().optional(),
  status: z.string(),
  respondedAt: z.string().datetime().nullable().optional(),
  createdAt: z.string().datetime(),
});
export type OrderShipmentAssignmentDto = z.infer<typeof OrderShipmentAssignmentSchema>;

export const OrderPaymentLedgerEntrySchema = z.object({
  id: z.string().uuid(),
  type: z.string(),
  amount: z.string(),
  reference: z.string(),
  reason: z.string().nullable().optional(),
  createdAt: z.string().datetime(),
});
export type OrderPaymentLedgerEntryDto = z.infer<typeof OrderPaymentLedgerEntrySchema>;

export const OrderAdminAuditLogSchema = z.object({
  id: z.string().uuid(),
  adminId: z.string().uuid(),
  adminName: z.string().nullable().optional(),
  action: z.string(),
  targetType: z.string(),
  targetId: z.string(),
  reason: z.string().nullable().optional(),
  createdAt: z.string().datetime(),
});
export type OrderAdminAuditLogDto = z.infer<typeof OrderAdminAuditLogSchema>;

export const OrderDtoSchema = z.object({
  id: z.string().uuid(),
  source: OrderSourceSchema.default(OrderSource.DIRECT),
  buyerId: z.string().uuid(),
  sellerId: z.string().uuid().nullable().optional(),
  requirementId: z.string().uuid().nullable().optional(),
  bidId: z.string().uuid().nullable().optional(),
  status: OrderStatusSchema,
  currency: z.string(),
  totalAmount: z.string(),
  items: z.array(OrderItemDtoSchema),
  buyer: z
    .object({
      id: z.string().uuid(),
      fullName: z.string(),
      email: z.string().optional(),
    })
    .nullable()
    .optional(),
  seller: z
    .object({
      id: z.string().uuid(),
      userId: z.string().uuid().optional(),
      businessName: z.string(),
    })
    .nullable()
    .optional(),
  shipment: z
    .object({
      id: z.string().uuid(),
      status: OrderStatusSchema,
      assignmentDueAt: z.string().datetime().nullable().optional(),
      lastUpdatedBy: z.string().uuid().nullable().optional(),
      logisticsPartner: z
        .object({
          id: z.string().uuid(),
          name: z.string(),
        })
        .nullable(),
      events: z.array(OrderShipmentEventSchema).optional(),
      assignments: z.array(OrderShipmentAssignmentSchema).optional(),
    })
    .nullable(),
  payment: z
    .object({
      id: z.string().uuid(),
      reference: z.string(),
      status: z.string(),
      provider: z.string(),
      amount: z.string().optional(),
      createdAt: z.string().datetime().optional(),
      ledgerEntries: z.array(OrderPaymentLedgerEntrySchema).optional(),
    })
    .nullable()
    .optional(),
  adminAuditLogs: z.array(OrderAdminAuditLogSchema).optional(),
  createdAt: z.string().datetime(),
});
export type OrderDto = z.infer<typeof OrderDtoSchema>;

export const SupplierOrderStatusUpdateSchema = z.object({
  status: z.enum([OrderStatus.PREPARING, OrderStatus.READY_FOR_PICKUP]),
  note: z.string().trim().max(500).optional(),
});
export type SupplierOrderStatusUpdateInput = z.infer<typeof SupplierOrderStatusUpdateSchema>;

export const OrderListQuerySchema = PaginatedQuerySchema.extend({
  status: OrderStatusSchema.optional(),
});
export type OrderListQuery = z.infer<typeof OrderListQuerySchema>;
