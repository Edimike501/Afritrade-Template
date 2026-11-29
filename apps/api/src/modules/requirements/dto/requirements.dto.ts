import { createZodDto } from "nestjs-zod";
import {
  CreateRequirementSchema,
  ModerateRequirementSchema,
  RequirementQuerySchema,
  UpdateRequirementSchema,
} from "@afritrade/shared";

export class CreateRequirementDto extends createZodDto(CreateRequirementSchema) {}
export class UpdateRequirementDto extends createZodDto(UpdateRequirementSchema) {}
export class RequirementQueryDto extends createZodDto(RequirementQuerySchema) {}
export class ModerateRequirementDto extends createZodDto(ModerateRequirementSchema) {}
