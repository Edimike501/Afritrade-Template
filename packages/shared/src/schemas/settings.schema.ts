import { z } from "zod";
import {
  PLATFORM_SETTING_KEYS,
  PLATFORM_SETTING_SCHEMAS,
  PlatformSettingKeySchema,
} from "../constants/platform-settings";

export const PlatformSettingDtoSchema = z.object({
  id: z.string().uuid(),
  key: PlatformSettingKeySchema,
  valueJson: z.unknown(),
  description: z.string().nullable().optional(),
  updatedById: z.string().uuid().nullable().optional(),
  updatedAt: z.string().datetime(),
});
export type PlatformSettingDto = z.infer<typeof PlatformSettingDtoSchema>;

export const UpdatePlatformSettingSchema = z
  .object({
    key: z.enum(PLATFORM_SETTING_KEYS),
    valueJson: z.unknown(),
  })
  .superRefine((data, ctx) => {
    const schema = PLATFORM_SETTING_SCHEMAS[data.key];
    const parsed = schema.safeParse(data.valueJson);
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        ctx.addIssue({
          code: "custom",
          message: issue.message,
          path: ["valueJson", ...issue.path],
        });
      }
    }
  });
export type UpdatePlatformSettingInput = z.infer<typeof UpdatePlatformSettingSchema>;
