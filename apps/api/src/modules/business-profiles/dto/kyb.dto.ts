import { createZodDto } from "nestjs-zod";
import {
  KybDecisionSchema,
  SubmitKybSchema,
  UpdateBusinessCategoriesSchema,
  UpdateBusinessDetailsSchema,
  UploadKybDocumentSchema,
} from "@afritrade/shared";

export { UpdateBusinessCategoriesSchema };
export type { UpdateBusinessCategoriesInput } from "@afritrade/shared";

export class SubmitKybDto extends createZodDto(SubmitKybSchema) {}
export class UpdateBusinessDetailsDto extends createZodDto(UpdateBusinessDetailsSchema) {}
export class UpdateBusinessCategoriesDto extends createZodDto(UpdateBusinessCategoriesSchema) {}
export class UploadKybDocumentDto extends createZodDto(UploadKybDocumentSchema) {}
export class KybDecisionDto extends createZodDto(KybDecisionSchema) {}
