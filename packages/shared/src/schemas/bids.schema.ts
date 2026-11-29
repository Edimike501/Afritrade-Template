import { z } from "zod";
import { BidStatusSchema } from "../types/enums";
import { MoneySchema } from "../types/money";
import { MediaAssetDtoSchema } from "./media.schema";
import { UnlockedContactDtoSchema } from "./subscriptions.schema";

export const CreateBidSchema = z.object({
  unitPrice: MoneySchema,
  quantity: z.number().int().positive(),
  leadTimeDays: z.number().int().min(1).max(365),
  note: z.string().trim().max(1500).optional(),
  mediaAssetIds: z.array(z.string().uuid()).max(5).optional(),
});
export type CreateBidInput = z.infer<typeof CreateBidSchema>;

export const BidDtoSchema = z.object({
  id: z.string().uuid(),
  requirementId: z.string().uuid(),
  businessProfileId: z.string().uuid(),
  supplierUserId: z.string().uuid().optional(),
  supplierName: z.string(),
  unitPrice: MoneySchema,
  quantity: z.number().int().positive(),
  total: MoneySchema,
  leadTimeDays: z.number().int().min(1).max(365),
  note: z.string().nullable().optional(),
  validUntil: z.string().datetime(),
  status: BidStatusSchema,
  acceptedAt: z.string().datetime().nullable(),
  images: z.array(MediaAssetDtoSchema),
  unlockedBuyerContact: UnlockedContactDtoSchema.nullable().optional(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime().optional(),
});
export type BidDto = z.infer<typeof BidDtoSchema>;

export const RejectBidSchema = z.object({
  reason: z.string().trim().min(3).max(500).optional(),
});
export type RejectBidInput = z.infer<typeof RejectBidSchema>;
