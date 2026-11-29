import { createZodDto } from "nestjs-zod";
import { CreateBidSchema, RejectBidSchema } from "@afritrade/shared";

export class CreateBidDto extends createZodDto(CreateBidSchema) {}
export class RejectBidDto extends createZodDto(RejectBidSchema) {}
