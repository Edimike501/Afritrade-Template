import { createZodDto } from "nestjs-zod";
import { ModerateMediaSchema, UploadMediaSchema } from "@afritrade/shared";

export class UploadMediaDto extends createZodDto(UploadMediaSchema) {}
export class ModerateMediaDto extends createZodDto(ModerateMediaSchema) {}
