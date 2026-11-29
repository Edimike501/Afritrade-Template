import { z } from "zod";
import { OrderStatus } from "../types/enums";

export const UpsertLogisticsPartnerSchema = z.object({
  name: z.string().trim().min(2).max(160),
  countryCoverage: z.array(z.string().length(2).toUpperCase()).min(1),
  contactEmail: z.string().email().optional(),
  contactPhone: z.string().trim().max(32).optional(),
  notes: z.string().trim().max(500).optional(),
  isActive: z.boolean().optional(),
});
export type UpsertLogisticsPartnerInput = z.infer<typeof UpsertLogisticsPartnerSchema>;

export const UpsertLogisticsProfileSchema = z.object({
  name: z.string().trim().min(2).max(160),
  contactEmail: z.string().email().optional(),
  contactPhone: z.string().trim().max(32).optional(),
  notes: z.string().trim().max(500).optional(),
});
export type UpsertLogisticsProfileInput = z.infer<typeof UpsertLogisticsProfileSchema>;

export const UpsertCorridorsSchema = z.object({
  corridors: z
    .array(
      z
        .object({
          originCountryCode: z.string().length(2).toUpperCase(),
          destinationCountryCode: z.string().length(2).toUpperCase(),
        })
        .refine((c) => c.originCountryCode !== c.destinationCountryCode, {
          message: "Origin and destination countries must be different",
          path: ["destinationCountryCode"],
        }),
    )
    .min(1),
});
export type UpsertCorridorsInput = z.infer<typeof UpsertCorridorsSchema>;

export const UpsertFleetSchema = z.object({
  entries: z
    .array(
      z.object({
        vehicleTypeId: z.string().uuid(),
        quantity: z.number().int().min(1),
        maxPayloadKg: z.number().int().min(1),
      }),
    )
    .min(1),
});
export type UpsertFleetInput = z.infer<typeof UpsertFleetSchema>;

export const AssignLogisticsProviderSchema = z.object({
  providerId: z.string().uuid(),
  wasSuggested: z.boolean().optional(),
});
export type AssignLogisticsProviderInput = z.infer<typeof AssignLogisticsProviderSchema>;

export const RespondLogisticsAssignmentSchema = z.object({
  decision: z.enum(["ACCEPTED", "DECLINED"]),
  note: z.string().trim().max(500).optional(),
});
export type RespondLogisticsAssignmentInput = z.infer<typeof RespondLogisticsAssignmentSchema>;

export const LogisticsShipmentStatusUpdateSchema = z.object({
  status: z.enum([
    OrderStatus.PICKED_UP,
    OrderStatus.IN_TRANSIT,
    OrderStatus.CUSTOMS,
    OrderStatus.DELIVERED,
  ]),
  note: z.string().trim().max(500).optional(),
});
export type LogisticsShipmentStatusUpdateInput = z.infer<
  typeof LogisticsShipmentStatusUpdateSchema
>;
