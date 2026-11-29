import { z } from "zod";
import { TicketReasonSchema } from "../constants/reference-maps";
import { RoleSchema, TicketStatusSchema } from "../types/enums";
import { PaginatedQuerySchema } from "../validation/pagination";
import { MediaAssetDtoSchema } from "./media.schema";

export const CreateTicketSchema = z
  .object({
    reason: TicketReasonSchema,
    description: z.string().trim().min(10).max(3000),
    orderId: z.string().uuid().optional(),
    requirementId: z.string().uuid().optional(),
    bidId: z.string().uuid().optional(),
    productId: z.string().uuid().optional(),
    shipmentId: z.string().uuid().optional(),
    reportedUserId: z.string().uuid().optional(),
    mediaAssetId: z.string().uuid().optional(),
  })
  .superRefine((data, ctx) => {
    const hasTarget = Boolean(
      data.orderId ||
        data.requirementId ||
        data.bidId ||
        data.productId ||
        data.shipmentId ||
        data.reportedUserId,
    );
    if (!hasTarget) {
      ctx.addIssue({
        code: "custom",
        message:
          "At least one target reference (orderId, requirementId, bidId, productId, shipmentId, or reportedUserId) must be provided",
        path: [],
      });
    }
  });
export type CreateTicketInput = z.infer<typeof CreateTicketSchema>;

export const CreateTicketMessageSchema = z.object({
  body: z.string().trim().min(1).max(3000),
  mediaAssetId: z.string().uuid().optional(),
});
export type CreateTicketMessageInput = z.infer<typeof CreateTicketMessageSchema>;

export const UpdateTicketAdminSchema = z.object({
  status: TicketStatusSchema.optional(),
  assignedAdminId: z.string().uuid().nullable().optional(),
  resolution: z.string().trim().min(3).max(2000).optional(),
  confirmReport: z.boolean().optional(),
});
export type UpdateTicketAdminInput = z.infer<typeof UpdateTicketAdminSchema>;

export const TicketQuerySchema = PaginatedQuerySchema.extend({
  status: TicketStatusSchema.optional(),
  reason: TicketReasonSchema.optional(),
  orderId: z.string().uuid().optional(),
  productId: z.string().uuid().optional(),
  requirementId: z.string().uuid().optional(),
  bidId: z.string().uuid().optional(),
  shipmentId: z.string().uuid().optional(),
});
export type TicketQuery = z.infer<typeof TicketQuerySchema>;

export const TicketMessageDtoSchema = z.object({
  id: z.string().uuid(),
  ticketId: z.string().uuid(),
  authorId: z.string().uuid(),
  authorName: z.string().optional(),
  authorRole: RoleSchema.optional(),
  body: z.string(),
  mediaAssetId: z.string().uuid().nullable().optional(),
  mediaAsset: MediaAssetDtoSchema.nullable().optional(),
  createdAt: z.string().datetime(),
});
export type TicketMessageDto = z.infer<typeof TicketMessageDtoSchema>;

export const TicketDtoSchema = z.object({
  id: z.string().uuid(),
  reporterId: z.string().uuid(),
  reporterName: z.string().optional(),
  reason: TicketReasonSchema,
  description: z.string(),
  status: TicketStatusSchema,
  orderId: z.string().uuid().nullable().optional(),
  requirementId: z.string().uuid().nullable().optional(),
  bidId: z.string().uuid().nullable().optional(),
  productId: z.string().uuid().nullable().optional(),
  shipmentId: z.string().uuid().nullable().optional(),
  reportedUserId: z.string().uuid().nullable().optional(),
  assignedAdminId: z.string().uuid().nullable().optional(),
  resolution: z.string().nullable().optional(),
  firstResponseDueAt: z.string().datetime(),
  resolutionDueAt: z.string().datetime(),
  resolvedAt: z.string().datetime().nullable().optional(),
  messages: z.array(TicketMessageDtoSchema).optional(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type TicketDto = z.infer<typeof TicketDtoSchema>;
