import { createZodDto } from "nestjs-zod";
import { NotificationQuerySchema } from "@afritrade/shared";

export class NotificationQueryDto extends createZodDto(NotificationQuerySchema) {}
