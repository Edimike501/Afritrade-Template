import { z } from "zod";

export const CountrySchema = z.object({ id: z.string(), name: z.string(), isoCode: z.string() });
export type CountryDto = z.infer<typeof CountrySchema>;

export const CurrencySchema = z.object({ id: z.string(), code: z.string(), isLive: z.boolean() });
export type CurrencyDto = z.infer<typeof CurrencySchema>;

const CODE_REGEX = /^[A-Z0-9_]+$/;
const SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const CategoryDtoSchema = z.object({
  id: z.string().uuid(),
  slug: z.string(),
  name: z.string(),
  isActive: z.boolean(),
  sortOrder: z.number().int().nonnegative(),
  createdAt: z.string().datetime().optional(),
});
export type CategoryDto = z.infer<typeof CategoryDtoSchema>;

const CategoryBaseSchema = z.object({
  slug: z
    .string()
    .trim()
    .min(2)
    .max(80)
    .regex(SLUG_REGEX, "Slug must be lowercase alphanumeric with hyphens"),
  name: z.string().trim().min(2).max(120),
  isActive: z.boolean(),
  sortOrder: z.number().int().nonnegative(),
});

export const CreateCategorySchema = CategoryBaseSchema.extend({
  isActive: z.boolean().default(true),
  sortOrder: z.number().int().nonnegative().default(0),
});
export type CreateCategoryInput = z.infer<typeof CreateCategorySchema>;

export const UpdateCategorySchema = CategoryBaseSchema.partial();
export type UpdateCategoryInput = z.infer<typeof UpdateCategorySchema>;

export const MeasureUnitDtoSchema = z.object({
  id: z.string().uuid(),
  code: z.string().regex(CODE_REGEX),
  label: z.string(),
  isActive: z.boolean(),
  sortOrder: z.number().int().nonnegative(),
});
export type MeasureUnitDto = z.infer<typeof MeasureUnitDtoSchema>;

const MeasureUnitBaseSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2)
    .max(40)
    .regex(CODE_REGEX, "Measure unit code must match /^[A-Z0-9_]+$/"),
  label: z.string().trim().min(2).max(80),
  isActive: z.boolean(),
  sortOrder: z.number().int().nonnegative(),
});

export const CreateMeasureUnitSchema = MeasureUnitBaseSchema.extend({
  isActive: z.boolean().default(true),
  sortOrder: z.number().int().nonnegative().default(0),
});
export type CreateMeasureUnitInput = z.infer<typeof CreateMeasureUnitSchema>;

export const UpdateMeasureUnitSchema = MeasureUnitBaseSchema.partial();
export type UpdateMeasureUnitInput = z.infer<typeof UpdateMeasureUnitSchema>;

export const VehicleTypeDtoSchema = z.object({
  id: z.string().uuid(),
  code: z.string().regex(CODE_REGEX),
  label: z.string(),
  isActive: z.boolean(),
  sortOrder: z.number().int().nonnegative(),
});
export type VehicleTypeDto = z.infer<typeof VehicleTypeDtoSchema>;

const VehicleTypeBaseSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2)
    .max(40)
    .regex(CODE_REGEX, "Vehicle type code must match /^[A-Z0-9_]+$/"),
  label: z.string().trim().min(2).max(80),
  isActive: z.boolean(),
  sortOrder: z.number().int().nonnegative(),
});

export const CreateVehicleTypeSchema = VehicleTypeBaseSchema.extend({
  isActive: z.boolean().default(true),
  sortOrder: z.number().int().nonnegative().default(0),
});
export type CreateVehicleTypeInput = z.infer<typeof CreateVehicleTypeSchema>;

export const UpdateVehicleTypeSchema = VehicleTypeBaseSchema.partial();
export type UpdateVehicleTypeInput = z.infer<typeof UpdateVehicleTypeSchema>;
