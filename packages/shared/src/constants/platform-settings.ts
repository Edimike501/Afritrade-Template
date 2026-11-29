import { z } from "zod";

/**
 * Canonical keys for PostgreSQL `PlatformSetting` rows.
 * All platform durations, limits, and thresholds live in DB (no hardcoded business limits).
 */
export const PLATFORM_SETTING_KEYS = [
  "bids.validity_days",
  "logistics.assignment_window_hours",
  "trust.trusted_min_approved_posts",
  "trust.demote_on_confirmed_reports",
  "requirements.default_expiry_days",
  "requirements.expiry_warning_days_before",
  "media.max_images_per_post",
  "media.max_file_mb",
  "tickets.first_response_hours",
  "tickets.resolution_hours",
] as const;

export type PlatformSettingKey = (typeof PLATFORM_SETTING_KEYS)[number];
export const PlatformSettingKeySchema = z.enum(PLATFORM_SETTING_KEYS);

/**
 * Zod validation schema registry per platform setting key.
 * Enforced on both read (SettingsService) and admin mutation (PATCH /admin/settings).
 */
export const PLATFORM_SETTING_SCHEMAS = {
  "bids.validity_days": z.number().int().min(1).max(90),
  "logistics.assignment_window_hours": z.number().int().min(1).max(720),
  "trust.trusted_min_approved_posts": z.number().int().min(1).max(100),
  "trust.demote_on_confirmed_reports": z.number().int().min(1).max(100),
  "requirements.default_expiry_days": z.number().int().min(1).max(180),
  "requirements.expiry_warning_days_before": z.number().int().min(1).max(30),
  "media.max_images_per_post": z.number().int().min(1).max(20),
  "media.max_file_mb": z.number().int().min(1).max(25),
  "tickets.first_response_hours": z.number().int().min(1).max(168),
  "tickets.resolution_hours": z.number().int().min(1).max(720),
} as const satisfies Record<PlatformSettingKey, z.ZodTypeAny>;

export type PlatformSettingValue<K extends PlatformSettingKey> = z.infer<
  (typeof PLATFORM_SETTING_SCHEMAS)[K]
>;

/**
 * Finalized seed defaults matching `apps/api/prisma/seed/data/settings.ts`.
 */
export const PLATFORM_SETTING_DEFAULTS: {
  readonly [K in PlatformSettingKey]: PlatformSettingValue<K>;
} = {
  "bids.validity_days": 5,
  "logistics.assignment_window_hours": 48,
  "trust.trusted_min_approved_posts": 5,
  "trust.demote_on_confirmed_reports": 5,
  "requirements.default_expiry_days": 14,
  "requirements.expiry_warning_days_before": 4,
  "media.max_images_per_post": 5,
  "media.max_file_mb": 5,
  "tickets.first_response_hours": 24,
  "tickets.resolution_hours": 72,
} as const;

/**
 * Validates and parses a raw setting value against the schema registered for `key`.
 */
export function parsePlatformSettingValue<K extends PlatformSettingKey>(
  key: K,
  raw: unknown,
): PlatformSettingValue<K> {
  const schema = PLATFORM_SETTING_SCHEMAS[key];
  if (!schema) {
    throw new Error(`Unknown platform setting key: ${String(key)}`);
  }
  return schema.parse(raw) as PlatformSettingValue<K>;
}
