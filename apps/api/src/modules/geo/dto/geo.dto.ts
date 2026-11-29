import { createZodDto } from "nestjs-zod";
import {
  CreateCategorySchema,
  CreateMeasureUnitSchema,
  CreateVehicleTypeSchema,
  UpdateCategorySchema,
  UpdateMeasureUnitSchema,
  UpdateVehicleTypeSchema,
} from "@afritrade/shared";

export class CreateCategoryDto extends createZodDto(CreateCategorySchema) {}
export class UpdateCategoryDto extends createZodDto(UpdateCategorySchema) {}

export class CreateMeasureUnitDto extends createZodDto(CreateMeasureUnitSchema) {}
export class UpdateMeasureUnitDto extends createZodDto(UpdateMeasureUnitSchema) {}

export class CreateVehicleTypeDto extends createZodDto(CreateVehicleTypeSchema) {}
export class UpdateVehicleTypeDto extends createZodDto(UpdateVehicleTypeSchema) {}
