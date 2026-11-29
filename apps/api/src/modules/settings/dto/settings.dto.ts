import { createZodDto } from "nestjs-zod";
import { UpdatePlatformSettingSchema } from "@afritrade/shared";

export class UpdatePlatformSettingDto extends createZodDto(UpdatePlatformSettingSchema) {}
