import { z } from "zod";
import { RoleSchema, SubscriptionStatusSchema, UnlockSourceSchema } from "../types/enums";
import { MoneySchema } from "../types/money";

interface DailyThresholdFields {
  dailyUnlockWarnAt?: number | null;
  dailyUnlockMonitorAt?: number | null;
  dailyUnlockBlockAt?: number | null;
}

function validateDailyThresholds(data: DailyThresholdFields, ctx: z.RefinementCtx): void {
  const { dailyUnlockWarnAt, dailyUnlockMonitorAt, dailyUnlockBlockAt } = data;
  const hasWarn = typeof dailyUnlockWarnAt === "number";
  const hasMonitor = typeof dailyUnlockMonitorAt === "number";
  const hasBlock = typeof dailyUnlockBlockAt === "number";

  if (hasWarn && hasMonitor && !(dailyUnlockWarnAt < dailyUnlockMonitorAt)) {
    ctx.addIssue({
      code: "custom",
      message: "dailyUnlockWarnAt must be strictly less than dailyUnlockMonitorAt",
      path: ["dailyUnlockWarnAt"],
    });
  }

  if (hasMonitor && hasBlock && !(dailyUnlockMonitorAt < dailyUnlockBlockAt)) {
    ctx.addIssue({
      code: "custom",
      message: "dailyUnlockMonitorAt must be strictly less than dailyUnlockBlockAt",
      path: ["dailyUnlockMonitorAt"],
    });
  }

  if (hasWarn && hasBlock && !(dailyUnlockWarnAt < dailyUnlockBlockAt)) {
    ctx.addIssue({
      code: "custom",
      message: "dailyUnlockWarnAt must be strictly less than dailyUnlockBlockAt",
      path: ["dailyUnlockWarnAt"],
    });
  }
}

const SubscriptionPlanBaseSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2)
    .max(40)
    .regex(/^[A-Z0-9_]+$/, "Plan code must match /^[A-Z0-9_]+$/"),
  name: z.string().trim().min(2).max(100),
  description: z.string().trim().max(500).nullable().optional(),
  role: RoleSchema.nullable().optional(),
  price: MoneySchema,
  durationDays: z.number().int().positive().nullable(),
  contactQuota: z.number().int().nonnegative().nullable(),
  dailyUnlockWarnAt: z.number().int().positive().nullable().optional(),
  dailyUnlockMonitorAt: z.number().int().positive().nullable().optional(),
  dailyUnlockBlockAt: z.number().int().nonnegative().nullable().optional(),
  searchBoost: z.number().int().nonnegative(),
  isActive: z.boolean(),
  sortOrder: z.number().int().nonnegative(),
});

export const CreateSubscriptionPlanSchema = SubscriptionPlanBaseSchema.extend({
  searchBoost: z.number().int().nonnegative().default(0),
  isActive: z.boolean().default(true),
  sortOrder: z.number().int().nonnegative().default(0),
}).superRefine(validateDailyThresholds);
export type CreateSubscriptionPlanInput = z.infer<typeof CreateSubscriptionPlanSchema>;

export const UpdateSubscriptionPlanSchema = SubscriptionPlanBaseSchema.partial().superRefine(
  validateDailyThresholds,
);
export type UpdateSubscriptionPlanInput = z.infer<typeof UpdateSubscriptionPlanSchema>;

export const SubscriptionPlanDtoSchema = z.object({
  id: z.string().uuid(),
  code: z.string(),
  name: z.string(),
  description: z.string().nullable().optional(),
  role: RoleSchema.nullable(),
  price: MoneySchema,
  durationDays: z.number().int().positive().nullable(),
  contactQuota: z.number().int().nonnegative().nullable(),
  dailyUnlockWarnAt: z.number().int().positive().nullable(),
  dailyUnlockMonitorAt: z.number().int().positive().nullable(),
  dailyUnlockBlockAt: z.number().int().nonnegative().nullable(),
  searchBoost: z.number().int().nonnegative(),
  isActive: z.boolean(),
  sortOrder: z.number().int().nonnegative(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type SubscriptionPlanDto = z.infer<typeof SubscriptionPlanDtoSchema>;

export const CreateSubscriptionSchema = z.object({
  planId: z.string().uuid(),
});
export type CreateSubscriptionInput = z.infer<typeof CreateSubscriptionSchema>;

export const SubscriptionDtoSchema = z.object({
  id: z.string().uuid(),
  userId: z.string().uuid(),
  planId: z.string().uuid(),
  plan: z
    .object({
      id: z.string().uuid(),
      code: z.string(),
      name: z.string(),
      searchBoost: z.number().int().nonnegative(),
    })
    .optional(),
  status: SubscriptionStatusSchema,
  startsAt: z.string().datetime().nullable(),
  endsAt: z.string().datetime().nullable(),
  priceSnapshot: MoneySchema,
  durationDaysSnapshot: z.number().int().positive().nullable(),
  contactQuotaSnapshot: z.number().int().nonnegative().nullable(),
  dailyUnlockWarnAtSnapshot: z.number().int().positive().nullable(),
  dailyUnlockMonitorAtSnapshot: z.number().int().positive().nullable(),
  dailyUnlockBlockAtSnapshot: z.number().int().nonnegative().nullable(),
  remainingQuota: z.number().int().nonnegative().nullable(),
  dailyUnlocksUsed: z.number().int().nonnegative(),
  createdAt: z.string().datetime(),
});
export type SubscriptionDto = z.infer<typeof SubscriptionDtoSchema>;

export const UnlockContactSchema = z.object({
  targetUserId: z.string().uuid(),
  sourceType: UnlockSourceSchema,
  sourceId: z.string().uuid(),
});
export type UnlockContactInput = z.infer<typeof UnlockContactSchema>;

export const UnlockedContactDtoSchema = z.object({
  targetUserId: z.string().uuid(),
  fullName: z.string(),
  email: z.string().email(),
  phone: z.string().nullable(),
  businessName: z.string().nullable().optional(),
  businessEmail: z.string().nullable().optional(),
  contactPhone: z.string().nullable().optional(),
  businessAddress: z.string().nullable().optional(),
  alreadyUnlocked: z.boolean(),
  fairUseWarning: z.string().nullable().optional(),
  dailyUnlocksUsed: z.number().int().nonnegative(),
  dailyUnlockBlockAt: z.number().int().nonnegative().nullable(),
  remainingQuota: z.number().int().nonnegative().nullable(),
});
export type UnlockedContactDto = z.infer<typeof UnlockedContactDtoSchema>;
