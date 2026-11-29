import { createZodDto } from "nestjs-zod";
import {
  CreateTicketMessageSchema,
  CreateTicketSchema,
  TicketQuerySchema,
  UpdateTicketAdminSchema,
} from "@afritrade/shared";

export class CreateTicketDto extends createZodDto(CreateTicketSchema) {}
export class CreateTicketMessageDto extends createZodDto(CreateTicketMessageSchema) {}
export class UpdateTicketAdminDto extends createZodDto(UpdateTicketAdminSchema) {}
export class TicketQueryDto extends createZodDto(TicketQuerySchema) {}
