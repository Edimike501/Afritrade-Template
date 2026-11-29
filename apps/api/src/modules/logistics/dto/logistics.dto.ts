import { createZodDto } from "nestjs-zod";
import {
  AssignLogisticsProviderSchema,
  LogisticsShipmentStatusUpdateSchema,
  RespondLogisticsAssignmentSchema,
  UpdateShipmentSchema,
  UpsertCorridorsSchema,
  UpsertFleetSchema,
  UpsertLogisticsPartnerSchema,
  UpsertLogisticsProfileSchema,
  z,
} from "@afritrade/shared";

export const LogisticsSuggestionsQuerySchema = z.object({
  requiredPayloadKg: z.coerce.number().int().nonnegative().optional(),
});
export type LogisticsSuggestionsQuery = z.infer<typeof LogisticsSuggestionsQuerySchema>;

export class UpsertLogisticsPartnerDto extends createZodDto(UpsertLogisticsPartnerSchema) {}
export class UpdatePartnerDto extends createZodDto(UpsertLogisticsPartnerSchema.partial()) {}
export class UpdateShipmentDto extends createZodDto(UpdateShipmentSchema) {}
export class UpsertLogisticsProfileDto extends createZodDto(UpsertLogisticsProfileSchema) {}
export class UpsertCorridorsDto extends createZodDto(UpsertCorridorsSchema) {}
export class UpsertFleetDto extends createZodDto(UpsertFleetSchema) {}
export class AssignLogisticsProviderDto extends createZodDto(AssignLogisticsProviderSchema) {}
export class RespondLogisticsAssignmentDto extends createZodDto(RespondLogisticsAssignmentSchema) {}
export class LogisticsShipmentStatusUpdateDto extends createZodDto(
  LogisticsShipmentStatusUpdateSchema,
) {}
export class LogisticsSuggestionsQueryDto extends createZodDto(LogisticsSuggestionsQuerySchema) {}
