import type { Role } from "@prisma/client";

export interface SubscriptionPlanSeedInput {
  code: string;
  name: string;
  description: string;
  role: Role | null;
  priceMinor: bigint;
  currencyCode: string;
  durationDays: number | null;
  contactQuota: number | null;
  dailyUnlockWarnAt: number | null;
  dailyUnlockMonitorAt: number | null;
  dailyUnlockBlockAt: number | null;
  searchBoost: number;
  isActive: boolean;
  sortOrder: number;
}

/**
 * Default subscription plans priced in USD minor units (cents).
 * Non-rigid: admin pricing and fair-use thresholds live in DB and are preserved
 * across deploys (`upsert` with `update: {}`).
 */
export const SUBSCRIPTION_PLANS: readonly SubscriptionPlanSeedInput[] = [
  {
    code: "FREE",
    name: "Free",
    description: "Starter tier with marketplace browsing and zero contact unlocks.",
    role: null,
    priceMinor: 0n,
    currencyCode: "USD",
    durationDays: null,
    contactQuota: 0,
    dailyUnlockWarnAt: null,
    dailyUnlockMonitorAt: null,
    dailyUnlockBlockAt: 0,
    searchBoost: 0,
    isActive: true,
    sortOrder: 1,
  },
  {
    code: "BASIC",
    name: "Basic",
    description: "Annual plan with 5 contact unlocks and standard search boost.",
    role: null,
    priceMinor: 5000n,
    currencyCode: "USD",
    durationDays: 365,
    contactQuota: 5,
    dailyUnlockWarnAt: null,
    dailyUnlockMonitorAt: null,
    dailyUnlockBlockAt: 3,
    searchBoost: 10,
    isActive: true,
    sortOrder: 2,
  },
  {
    code: "PREMIUM",
    name: "Premium",
    description: "Annual plan with unlimited fair-use contact unlocks and top search boost.",
    role: null,
    priceMinor: 10000n,
    currencyCode: "USD",
    durationDays: 365,
    contactQuota: null,
    dailyUnlockWarnAt: 10,
    dailyUnlockMonitorAt: 15,
    dailyUnlockBlockAt: 20,
    searchBoost: 25,
    isActive: true,
    sortOrder: 3,
  },
] as const;
