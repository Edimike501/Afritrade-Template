import { createZodDto } from "nestjs-zod";
import {
  CancelOrderSchema,
  CreateOrderSchema,
  PaginatedQuerySchema,
  SupplierOrderStatusUpdateSchema,
} from "@afritrade/shared";

export class CreateOrderDto extends createZodDto(CreateOrderSchema) {}
export class CancelOrderDto extends createZodDto(CancelOrderSchema) {}
export class OrderListQueryDto extends createZodDto(PaginatedQuerySchema) {}
export class SupplierOrderStatusUpdateDto extends createZodDto(SupplierOrderStatusUpdateSchema) {}
