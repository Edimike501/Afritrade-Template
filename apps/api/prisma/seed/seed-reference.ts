import type { PrismaClient } from "@prisma/client";
import { CATEGORIES } from "./data/categories";
import { SUBSCRIPTION_PLANS } from "./data/plans";
import { COUNTRIES, CURRENCIES, INDICATIVE_RATES } from "./data/reference";
import { MEASURE_UNITS, VEHICLE_TYPES } from "./data/reference-catalog";
import { PLATFORM_SETTINGS } from "./data/settings";

export type SeedPrismaClient = Pick<
  PrismaClient,
  | "country"
  | "currency"
  | "exchangeRate"
  | "category"
  | "measureUnit"
  | "vehicleType"
  | "subscriptionPlan"
  | "platformSetting"
>;

export interface SeededReferenceMaps {
  countries: Record<string, string>;
  currencies: Record<string, string>;
  categoriesBySlug: Record<string, string>;
  measureUnitsByCode: Record<string, string>;
  vehicleTypesByCode: Record<string, string>;
  subscriptionPlansByCode: Record<string, string>;
  platformSettingsByKey: Record<string, string>;
}

/**
 * Seeds base Countries, Currencies, and Indicative Exchange Rates.
 */
export async function seedCountriesAndCurrencies(
  prisma: Pick<PrismaClient, "country" | "currency" | "exchangeRate">,
): Promise<{ countries: Record<string, string>; currencies: Record<string, string> }> {
  const countries: Record<string, string> = {};
  for (const country of COUNTRIES) {
    const row = await prisma.country.upsert({
      where: { isoCode: country.isoCode },
      update: { name: country.name },
      create: country,
    });
    countries[row.isoCode] = row.id;
  }

  const currencies: Record<string, string> = {};
  for (const currency of CURRENCIES) {
    const row = await prisma.currency.upsert({
      where: { code: currency.code },
      update: {
        minorUnitExponent: currency.minorUnitExponent,
        isLive: currency.isLive,
        paymentProvider: currency.paymentProvider,
      },
      create: currency,
    });
    currencies[row.code] = row.id;
  }

  for (const rate of INDICATIVE_RATES) {
    await prisma.exchangeRate.upsert({
      where: { targetCurrency: rate.targetCurrency },
      update: { ratePerUsd: rate.ratePerUsd },
      create: {
        baseCurrency: "USD",
        targetCurrency: rate.targetCurrency,
        ratePerUsd: rate.ratePerUsd,
      },
    });
  }

  return { countries, currencies };
}

/**
 * Idempotently seeds the 20 canonical trade categories (`update: {}` preserves admin edits).
 */
export async function seedCategories(
  prisma: Pick<PrismaClient, "category">,
): Promise<Record<string, string>> {
  const categoriesBySlug: Record<string, string> = {};
  for (const category of CATEGORIES) {
    const row = await prisma.category.upsert({
      where: { slug: category.slug },
      update: {},
      create: {
        slug: category.slug,
        name: category.name,
        sortOrder: category.sortOrder,
        isActive: category.isActive,
      },
    });
    categoriesBySlug[row.slug] = row.id;
  }
  return categoriesBySlug;
}

/**
 * Idempotently seeds canonical quantity measurement units (`update: {}` preserves admin edits).
 */
export async function seedMeasureUnits(
  prisma: Pick<PrismaClient, "measureUnit">,
): Promise<Record<string, string>> {
  const measureUnitsByCode: Record<string, string> = {};
  for (const unit of MEASURE_UNITS) {
    const row = await prisma.measureUnit.upsert({
      where: { code: unit.code },
      update: {},
      create: {
        code: unit.code,
        label: unit.label,
        sortOrder: unit.sortOrder,
        isActive: unit.isActive,
      },
    });
    measureUnitsByCode[row.code] = row.id;
  }
  return measureUnitsByCode;
}

/**
 * Idempotently seeds canonical logistics vehicle body types (`update: {}` preserves admin edits).
 */
export async function seedVehicleTypes(
  prisma: Pick<PrismaClient, "vehicleType">,
): Promise<Record<string, string>> {
  const vehicleTypesByCode: Record<string, string> = {};
  for (const vehicle of VEHICLE_TYPES) {
    const row = await prisma.vehicleType.upsert({
      where: { code: vehicle.code },
      update: {},
      create: {
        code: vehicle.code,
        label: vehicle.label,
        sortOrder: vehicle.sortOrder,
        isActive: vehicle.isActive,
      },
    });
    vehicleTypesByCode[row.code] = row.id;
  }
  return vehicleTypesByCode;
}

/**
 * Idempotently seeds default subscription plans (`update: {}` preserves admin pricing & thresholds).
 */
export async function seedSubscriptionPlans(
  prisma: Pick<PrismaClient, "subscriptionPlan">,
  currencies: Record<string, string>,
): Promise<Record<string, string>> {
  const subscriptionPlansByCode: Record<string, string> = {};
  for (const plan of SUBSCRIPTION_PLANS) {
    const currencyId = currencies[plan.currencyCode];
    if (!currencyId) {
      throw new Error(`Missing seeded currency "${plan.currencyCode}" for subscription plan "${plan.code}".`);
    }
    const row = await prisma.subscriptionPlan.upsert({
      where: { code: plan.code },
      update: {},
      create: {
        code: plan.code,
        name: plan.name,
        description: plan.description,
        role: plan.role,
        priceMinor: plan.priceMinor,
        currencyId,
        durationDays: plan.durationDays,
        contactQuota: plan.contactQuota,
        dailyUnlockWarnAt: plan.dailyUnlockWarnAt,
        dailyUnlockMonitorAt: plan.dailyUnlockMonitorAt,
        dailyUnlockBlockAt: plan.dailyUnlockBlockAt,
        searchBoost: plan.searchBoost,
        isActive: plan.isActive,
        sortOrder: plan.sortOrder,
      },
    });
    subscriptionPlansByCode[row.code] = row.id;
  }
  return subscriptionPlansByCode;
}

/**
 * Idempotently seeds all 10 platform configuration settings (`update: {}` preserves admin overrides).
 */
export async function seedPlatformSettings(
  prisma: Pick<PrismaClient, "platformSetting">,
): Promise<Record<string, string>> {
  const platformSettingsByKey: Record<string, string> = {};
  for (const setting of PLATFORM_SETTINGS) {
    const row = await prisma.platformSetting.upsert({
      where: { key: setting.key },
      update: {},
      create: {
        key: setting.key,
        valueJson: setting.valueJson,
        description: setting.description,
      },
    });
    platformSettingsByKey[row.key] = row.id;
  }
  return platformSettingsByKey;
}

/**
 * Reusable idempotent deploy seeder for all reference tables:
 * Countries, Currencies, ExchangeRates, Categories, MeasureUnits,
 * VehicleTypes, SubscriptionPlans, and PlatformSettings.
 */
export async function seedReferenceData(prisma: SeedPrismaClient): Promise<SeededReferenceMaps> {
  const { countries, currencies } = await seedCountriesAndCurrencies(prisma);
  const categoriesBySlug = await seedCategories(prisma);
  const measureUnitsByCode = await seedMeasureUnits(prisma);
  const vehicleTypesByCode = await seedVehicleTypes(prisma);
  const subscriptionPlansByCode = await seedSubscriptionPlans(prisma, currencies);
  const platformSettingsByKey = await seedPlatformSettings(prisma);

  return {
    countries,
    currencies,
    categoriesBySlug,
    measureUnitsByCode,
    vehicleTypesByCode,
    subscriptionPlansByCode,
    platformSettingsByKey,
  };
}
