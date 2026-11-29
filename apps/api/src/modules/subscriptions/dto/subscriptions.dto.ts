import { createZodDto } from "nestjs-zod";
import {
  CreateSubscriptionPlanSchema,
  CreateSubscriptionSchema,
  UnlockContactSchema,
  UpdateSubscriptionPlanSchema,
} from "@afritrade/shared";

export class CreateSubscriptionPlanDto extends createZodDto(CreateSubscriptionPlanSchema) {}
export class UpdateSubscriptionPlanDto extends createZodDto(UpdateSubscriptionPlanSchema) {}
export class CreateSubscriptionDto extends createZodDto(CreateSubscriptionSchema) {}
export class UnlockContactDto extends createZodDto(UnlockContactSchema) {}
