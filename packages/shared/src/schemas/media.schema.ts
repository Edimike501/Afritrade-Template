import { z } from "zod";
import { MediaModerationStatus, MediaModerationStatusSchema } from "../types/enums";

export const ALLOWED_MEDIA_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;
export type AllowedMediaMimeType = (typeof ALLOWED_MEDIA_MIME_TYPES)[number];

export const UploadMediaSchema = z.object({
  fileName: z.string().trim().min(1, "File name is required").max(200),
  mimeType: z.enum(ALLOWED_MEDIA_MIME_TYPES, {
    message: "Only JPEG, PNG, and WEBP images are permitted",
  }),
  fileSizeBytes: z.number().int().positive(),
  fileBase64: z.string().trim().min(1),
  width: z.number().int().positive().optional(),
  height: z.number().int().positive().optional(),
});
export type UploadMediaInput = z.infer<typeof UploadMediaSchema>;

export const MediaAssetDtoSchema = z.object({
  id: z.string().uuid(),
  ownerId: z.string().uuid(),
  objectKey: z.string(),
  url: z.string().optional(),
  mimeType: z.string(),
  fileSizeBytes: z.number().int().nonnegative(),
  width: z.number().int().positive().nullable().optional(),
  height: z.number().int().positive().nullable().optional(),
  sortOrder: z.number().int().nonnegative(),
  moderationStatus: MediaModerationStatusSchema,
  rejectReason: z.string().nullable().optional(),
  productId: z.string().uuid().nullable().optional(),
  requirementId: z.string().uuid().nullable().optional(),
  bidId: z.string().uuid().nullable().optional(),
  createdAt: z.string().datetime(),
});
export type MediaAssetDto = z.infer<typeof MediaAssetDtoSchema>;

export const AttachMediaSchema = z.object({
  mediaAssetIds: z.array(z.string().uuid()).min(1).max(20),
});
export type AttachMediaInput = z.infer<typeof AttachMediaSchema>;

export const ModerateMediaSchema = z
  .object({
    status: z.enum([MediaModerationStatus.APPROVED, MediaModerationStatus.REJECTED]),
    rejectReason: z.string().trim().min(3).max(500).optional(),
  })
  .refine(
    (data) =>
      data.status !== MediaModerationStatus.REJECTED ||
      (!!data.rejectReason && data.rejectReason.length >= 3),
    {
      message: "rejectReason is required when rejecting media",
      path: ["rejectReason"],
    },
  );
export type ModerateMediaInput = z.infer<typeof ModerateMediaSchema>;
