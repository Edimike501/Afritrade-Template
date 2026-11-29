import { z } from "zod";
import { RequirementStatusSchema, TrustLevelSchema } from "../types/enums";
import { MoneySchema } from "../types/money";
import { PaginatedQuerySchema } from "../validation/pagination";
import { MediaAssetDtoSchema } from "./media.schema";

const RequirementBaseSchema = z.object({
  title: z.string().trim().min(5).max(160),
  description: z.string().trim().min(10).max(3000),
  categoryId: z.string().uuid(),
  quantity: z.number().int().positive(),
  unitId: z.string().uuid(),
  isRecurring: z.boolean(),
  destinationCountryCode: z.string().length(2).toUpperCase(),
  destinationCity: z.string().trim().min(2).max(120),
  deliveryPort: z.string().trim().min(2).max(120).optional(),
  targetBudget: MoneySchema.optional(),
  mediaAssetIds: z.array(z.string().uuid()).max(5).optional(),
});

export const CreateRequirementSchema = RequirementBaseSchema.extend({
  isRecurring: z.boolean().default(false),
});
export type CreateRequirementInput = z.infer<typeof CreateRequirementSchema>;

export const UpdateRequirementSchema = RequirementBaseSchema.partial();
export type UpdateRequirementInput = z.infer<typeof UpdateRequirementSchema>;

export const RequirementQuerySchema = PaginatedQuerySchema.extend({
  categoryId: z.string().uuid().optional(),
  country: z.string().length(2).toUpperCase().optional(),
  status: RequirementStatusSchema.optional(),
  q: z.string().trim().max(80).optional(),
});
export type RequirementQuery = z.infer<typeof RequirementQuerySchema>;

export const ModerateRequirementSchema = z
  .object({
    decision: z.enum(["APPROVED", "REJECTED"]),
    rejectReason: z.string().trim().min(3).max(500).optional(),
  })
  .refine(
    (data) =>
      data.decision !== "REJECTED" || (!!data.rejectReason && data.rejectReason.length >= 3),
    {
      message: "rejectReason is required when rejecting a requirement",
      path: ["rejectReason"],
    },
  );
export type ModerateRequirementInput = z.infer<typeof ModerateRequirementSchema>;

export const RequirementDtoSchema = z.object({
  id: z.string().uuid(),
  buyerId: z.string().uuid(),
  buyerDisplayName: z.string(),
  buyerTrustLevel: TrustLevelSchema.optional(),
  title: z.string(),
  description: z.string(),
  category: z.object({
    id: z.string().uuid(),
    slug: z.string(),
    name: z.string(),
  }),
  quantity: z.number().int().positive(),
  unit: z.object({
    id: z.string().uuid(),
    code: z.string(),
    label: z.string(),
  }),
  isRecurring: z.boolean(),
  destinationCountry: z.object({
    id: z.string().uuid(),
    isoCode: z.string(),
    name: z.string(),
  }),
  destinationCity: z.string(),
  deliveryPort: z.string().nullable().optional(),
  targetBudget: MoneySchema.nullable().optional(),
  status: RequirementStatusSchema,
  rejectReason: z.string().nullable().optional(),
  expiresAt: z.string().datetime(),
  renewedAt: z.string().datetime().nullable(),
  renewalCount: z.number().int().nonnegative(),
  bidCount: z.number().int().nonnegative(),
  images: z.array(MediaAssetDtoSchema),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type RequirementDto = z.infer<typeof RequirementDtoSchema>;
