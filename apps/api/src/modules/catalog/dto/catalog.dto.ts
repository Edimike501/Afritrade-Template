import { createZodDto } from "nestjs-zod";
import {
  AdminProductQuerySchema,
  CreateProductSchema,
  ProductQuerySchema,
  UpdateProductSchema,
} from "@afritrade/shared";

export class CreateProductDto extends createZodDto(CreateProductSchema) {}
export class UpdateProductDto extends createZodDto(UpdateProductSchema) {}
export class ProductQueryDto extends createZodDto(ProductQuerySchema) {}
export class AdminProductQueryDto extends createZodDto(AdminProductQuerySchema) {}
