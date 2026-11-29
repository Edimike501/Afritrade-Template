export interface PlatformSettingSeedInput {
  key: string;
  valueJson: number;
  description: string;
}

/**
 * Default platform configuration settings.
 * Every duration, limit, and threshold lives here rather than hardcoded constants.
 * Idempotency: seeded via `upsert` with `update: {}` so admin overrides survive deploys.
 */
export const PLATFORM_SETTINGS: readonly PlatformSettingSeedInput[] = [
  {
    key: "bids.validity_days",
    valueJson: 5,
    description: "Number of days a submitted supplier bid remains valid before expiring.",
  },
  {
    key: "logistics.assignment_window_hours",
    valueJson: 48,
    description: "Hours allowed for a seller to assign a logistics provider before admin intervention.",
  },
  {
    key: "trust.trusted_min_approved_posts",
    valueJson: 5,
    description: "Minimum approved posts required before a verified user auto-graduates to TRUSTED.",
  },
  {
    key: "trust.demote_on_confirmed_reports",
    valueJson: 5,
    description: "Confirmed abuse or moderation reports threshold that demotes a TRUSTED user.",
  },
  {
    key: "requirements.default_expiry_days",
    valueJson: 14,
    description: "Default number of days a published buyer requirement stays open before expiring.",
  },
  {
    key: "requirements.expiry_warning_days_before",
    valueJson: 4,
    description: "Days before requirement expiry when daily renewal reminder notifications begin.",
  },
  {
    key: "media.max_images_per_post",
    valueJson: 5,
    description: "Maximum number of images permitted per product listing, requirement, or bid.",
  },
  {
    key: "media.max_file_mb",
    valueJson: 5,
    description: "Maximum upload file size in megabytes (MB) for media assets.",
  },
  {
    key: "tickets.first_response_hours",
    valueJson: 24,
    description: "Target SLA hours for an admin first response on an open support ticket.",
  },
  {
    key: "tickets.resolution_hours",
    valueJson: 72,
    description: "Target SLA hours for resolving an open support ticket.",
  },
] as const;
