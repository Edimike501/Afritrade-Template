import { PRODUCT_CATEGORIES } from "@afritrade/shared";
import { CATEGORIES, LEGACY_CATEGORY_SLUG_MAP } from "./data/categories";
import { SUBSCRIPTION_PLANS } from "./data/plans";
import { MEASURE_UNITS, VEHICLE_TYPES } from "./data/reference-catalog";
import { PLATFORM_SETTINGS } from "./data/settings";
import { seedReferenceData, seedSubscriptionPlans, type SeedPrismaClient } from "./seed-reference";

const SCREAMING_SNAKE_CASE = /^[A-Z][A-Z0-9_]*$/;

function createStatefulMockPrisma() {
  let seq = 0;
  const nextId = (prefix: string) => `${prefix}-${++seq}`;

  const store = {
    countries: new Map<string, { id: string; isoCode: string; name: string }>(),
    currencies: new Map<
      string,
      { id: string; code: string; minorUnitExponent: number; isLive: boolean; paymentProvider: string }
    >(),
    exchangeRates: new Map<string, { id: string; baseCurrency: string; targetCurrency: string; ratePerUsd: number }>(),
    categories: new Map<string, { id: string; slug: string; name: string; sortOrder: number; isActive: boolean }>(),
    measureUnits: new Map<string, { id: string; code: string; label: string; sortOrder: number; isActive: boolean }>(),
    vehicleTypes: new Map<string, { id: string; code: string; label: string; sortOrder: number; isActive: boolean }>(),
    subscriptionPlans: new Map<string, Record<string, unknown> & { id: string; code: string }>(),
    platformSettings: new Map<
      string,
      { id: string; key: string; valueJson: unknown; description: string | null }
    >(),
  };

  const client = {
    country: {
      upsert: jest.fn(async ({ where, update, create }: any) => {
        const existing = store.countries.get(where.isoCode);
        if (existing) {
          const updated = { ...existing, ...update };
          store.countries.set(where.isoCode, updated);
          return updated;
        }
        const created = { id: nextId("country"), ...create };
        store.countries.set(where.isoCode, created);
        return created;
      }),
    },
    currency: {
      upsert: jest.fn(async ({ where, update, create }: any) => {
        const existing = store.currencies.get(where.code);
        if (existing) {
          const updated = { ...existing, ...update };
          store.currencies.set(where.code, updated);
          return updated;
        }
        const created = { id: nextId("currency"), ...create };
        store.currencies.set(where.code, created);
        return created;
      }),
    },
    exchangeRate: {
      upsert: jest.fn(async ({ where, update, create }: any) => {
        const existing = store.exchangeRates.get(where.targetCurrency);
        if (existing) {
          const updated = { ...existing, ...update };
          store.exchangeRates.set(where.targetCurrency, updated);
          return updated;
        }
        const created = { id: nextId("fx"), ...create };
        store.exchangeRates.set(where.targetCurrency, created);
        return created;
      }),
    },
    category: {
      upsert: jest.fn(async ({ where, update, create }: any) => {
        const existing = store.categories.get(where.slug);
        if (existing) {
          const updated = { ...existing, ...update };
          store.categories.set(where.slug, updated);
          return updated;
        }
        const created = { id: nextId("cat"), ...create };
        store.categories.set(where.slug, created);
        return created;
      }),
    },
    measureUnit: {
      upsert: jest.fn(async ({ where, update, create }: any) => {
        const existing = store.measureUnits.get(where.code);
        if (existing) {
          const updated = { ...existing, ...update };
          store.measureUnits.set(where.code, updated);
          return updated;
        }
        const created = { id: nextId("unit"), ...create };
        store.measureUnits.set(where.code, created);
        return created;
      }),
    },
    vehicleType: {
      upsert: jest.fn(async ({ where, update, create }: any) => {
        const existing = store.vehicleTypes.get(where.code);
        if (existing) {
          const updated = { ...existing, ...update };
          store.vehicleTypes.set(where.code, updated);
          return updated;
        }
        const created = { id: nextId("veh"), ...create };
        store.vehicleTypes.set(where.code, created);
        return created;
      }),
    },
    subscriptionPlan: {
      upsert: jest.fn(async ({ where, update, create }: any) => {
        const existing = store.subscriptionPlans.get(where.code);
        if (existing) {
          const updated = { ...existing, ...update };
          store.subscriptionPlans.set(where.code, updated);
          return updated;
        }
        const created = { id: nextId("plan"), ...create };
        store.subscriptionPlans.set(where.code, created);
        return created;
      }),
    },
    platformSetting: {
      upsert: jest.fn(async ({ where, update, create }: any) => {
        const existing = store.platformSettings.get(where.key);
        if (existing) {
          const updated = { ...existing, ...update };
          store.platformSettings.set(where.key, updated);
          return updated;
        }
        const created = { id: nextId("setting"), ...create };
        store.platformSettings.set(where.key, created);
        return created;
      }),
    },
  };

  return { client: client as unknown as SeedPrismaClient, mocks: client, store };
}

describe("Phase 1 Step 1.3 — Deploy Reference Seed Data & Idempotency", () => {
  describe("Categories", () => {
    it("contains exactly 20 unique categories with unique slugs", () => {
      expect(CATEGORIES).toHaveLength(20);
      const slugs = CATEGORIES.map((c) => c.slug);
      expect(new Set(slugs).size).toBe(20);
      expect(CATEGORIES.every((c) => c.slug.length > 0 && c.name.length > 0 && c.isActive)).toBe(true);
    });

    it("maps all 6 legacy PRODUCT_CATEGORIES 1:1 to seeded category slugs", () => {
      const slugSet = new Set(CATEGORIES.map((c) => c.slug));
      for (const legacyName of PRODUCT_CATEGORIES) {
        const mappedSlug = LEGACY_CATEGORY_SLUG_MAP[legacyName];
        expect(mappedSlug).toBeDefined();
        expect(slugSet.has(mappedSlug)).toBe(true);
      }
      expect(CATEGORIES.slice(0, 6).map((c) => c.name)).toEqual([...PRODUCT_CATEGORIES]);
      expect(CATEGORIES.find((c) => c.slug === "other")?.sortOrder).toBe(999);
    });
  });

  describe("MeasureUnits & VehicleTypes", () => {
    it("defines 10 unique SCREAMING_SNAKE_CASE MeasureUnit codes", () => {
      expect(MEASURE_UNITS).toHaveLength(10);
      const codes = MEASURE_UNITS.map((u) => u.code);
      expect(new Set(codes).size).toBe(10);
      for (const code of codes) {
        expect(code).toMatch(SCREAMING_SNAKE_CASE);
      }
    });

    it("defines 8 unique SCREAMING_SNAKE_CASE VehicleType codes including fleet defaults", () => {
      expect(VEHICLE_TYPES).toHaveLength(8);
      const codes = VEHICLE_TYPES.map((v) => v.code);
      expect(new Set(codes).size).toBe(8);
      for (const code of codes) {
        expect(code).toMatch(SCREAMING_SNAKE_CASE);
      }
      expect(codes).toEqual(expect.arrayContaining(["FLAT_BODY", "TRUCK", "MINI_TRUCK"]));
    });
  });

  describe("SubscriptionPlans", () => {
    it("matches finalized USD pricing and 3-stage fair-use thresholds", () => {
      expect(SUBSCRIPTION_PLANS).toHaveLength(3);
      const byCode = Object.fromEntries(SUBSCRIPTION_PLANS.map((p) => [p.code, p]));

      expect(byCode.FREE).toMatchObject({
        code: "FREE",
        name: "Free",
        priceMinor: 0n,
        currencyCode: "USD",
        durationDays: null,
        contactQuota: 0,
        dailyUnlockWarnAt: null,
        dailyUnlockMonitorAt: null,
        dailyUnlockBlockAt: 0,
        searchBoost: 0,
        sortOrder: 1,
      });

      expect(byCode.BASIC).toMatchObject({
        code: "BASIC",
        name: "Basic",
        priceMinor: 5000n,
        currencyCode: "USD",
        durationDays: 365,
        contactQuota: 5,
        dailyUnlockWarnAt: null,
        dailyUnlockMonitorAt: null,
        dailyUnlockBlockAt: 3,
        searchBoost: 10,
        sortOrder: 2,
      });

      expect(byCode.PREMIUM).toMatchObject({
        code: "PREMIUM",
        name: "Premium",
        priceMinor: 10000n,
        currencyCode: "USD",
        durationDays: 365,
        contactQuota: null,
        dailyUnlockWarnAt: 10,
        dailyUnlockMonitorAt: 15,
        dailyUnlockBlockAt: 20,
        searchBoost: 25,
        sortOrder: 3,
      });
    });
  });

  describe("PlatformSettings", () => {
    it("contains all 10 finalized keys, values, and descriptions", () => {
      expect(PLATFORM_SETTINGS).toHaveLength(10);
      const byKey = Object.fromEntries(PLATFORM_SETTINGS.map((s) => [s.key, s]));

      expect(Object.keys(byKey)).toEqual([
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
      ]);

      expect(byKey["bids.validity_days"]?.valueJson).toBe(5);
      expect(byKey["logistics.assignment_window_hours"]?.valueJson).toBe(48);
      expect(byKey["trust.trusted_min_approved_posts"]?.valueJson).toBe(5);
      expect(byKey["trust.demote_on_confirmed_reports"]?.valueJson).toBe(5);
      expect(byKey["requirements.default_expiry_days"]?.valueJson).toBe(14);
      expect(byKey["requirements.expiry_warning_days_before"]?.valueJson).toBe(4);
      expect(byKey["media.max_images_per_post"]?.valueJson).toBe(5);
      expect(byKey["media.max_file_mb"]?.valueJson).toBe(5);
      expect(byKey["tickets.first_response_hours"]?.valueJson).toBe(24);
      expect(byKey["tickets.resolution_hours"]?.valueJson).toBe(72);

      for (const setting of PLATFORM_SETTINGS) {
        expect(setting.description.trim().length).toBeGreaterThan(10);
      }
    });
  });

  describe("Idempotent seedReferenceData()", () => {
    it("calls upsert with update: {} on all 5 new reference tables and preserves admin edits on repeat runs", async () => {
      const { client, mocks, store } = createStatefulMockPrisma();

      const firstPass = await seedReferenceData(client);

      expect(store.countries.size).toBe(5);
      expect(store.currencies.size).toBe(5);
      expect(store.exchangeRates.size).toBe(5);
      expect(store.countries.get("BJ")).toMatchObject({ isoCode: "BJ", name: "Benin" });
      expect(store.countries.get("TG")).toMatchObject({ isoCode: "TG", name: "Togo" });
      expect(store.currencies.get("XOF")).toMatchObject({ code: "XOF", minorUnitExponent: 2 });
      expect(store.categories.size).toBe(20);
      expect(store.measureUnits.size).toBe(10);
      expect(store.vehicleTypes.size).toBe(8);
      expect(store.subscriptionPlans.size).toBe(3);
      expect(store.platformSettings.size).toBe(10);

      for (const call of mocks.category.upsert.mock.calls) {
        expect(call[0].update).toEqual({});
      }
      for (const call of mocks.measureUnit.upsert.mock.calls) {
        expect(call[0].update).toEqual({});
      }
      for (const call of mocks.vehicleType.upsert.mock.calls) {
        expect(call[0].update).toEqual({});
      }
      for (const call of mocks.subscriptionPlan.upsert.mock.calls) {
        expect(call[0].update).toEqual({});
      }
      for (const call of mocks.platformSetting.upsert.mock.calls) {
        expect(call[0].update).toEqual({});
      }

      // Simulate admin customizations in DB between deploys
      const agri = store.categories.get("agriculture")!;
      store.categories.set("agriculture", { ...agri, name: "Agri & Commodities", sortOrder: 42 });

      const tonne = store.measureUnits.get("TONNE")!;
      store.measureUnits.set("TONNE", { ...tonne, label: "Metric Ton" });

      const flatBody = store.vehicleTypes.get("FLAT_BODY")!;
      store.vehicleTypes.set("FLAT_BODY", { ...flatBody, isActive: false });

      const basicPlan = store.subscriptionPlans.get("BASIC")!;
      store.subscriptionPlans.set("BASIC", { ...basicPlan, priceMinor: 7500n, dailyUnlockBlockAt: 5 });

      const bidSetting = store.platformSettings.get("bids.validity_days")!;
      store.platformSettings.set("bids.validity_days", { ...bidSetting, valueJson: 7 });

      // Repeat run (second deploy)
      const secondPass = await seedReferenceData(client);

      // Identical IDs and identical counts (no duplicates)
      expect(secondPass).toEqual(firstPass);
      expect(store.categories.size).toBe(20);
      expect(store.measureUnits.size).toBe(10);
      expect(store.vehicleTypes.size).toBe(8);
      expect(store.subscriptionPlans.size).toBe(3);
      expect(store.platformSettings.size).toBe(10);

      // Admin edits survived untouched
      expect(store.categories.get("agriculture")).toMatchObject({ name: "Agri & Commodities", sortOrder: 42 });
      expect(store.measureUnits.get("TONNE")).toMatchObject({ label: "Metric Ton" });
      expect(store.vehicleTypes.get("FLAT_BODY")).toMatchObject({ isActive: false });
      expect(store.subscriptionPlans.get("BASIC")).toMatchObject({ priceMinor: 7500n, dailyUnlockBlockAt: 5 });
      expect(store.platformSettings.get("bids.validity_days")).toMatchObject({ valueJson: 7 });
    });

    it("throws a descriptive error if USD currency is missing when seeding subscription plans", async () => {
      const { client } = createStatefulMockPrisma();
      await expect(seedSubscriptionPlans(client, {})).rejects.toThrow(
        'Missing seeded currency "USD" for subscription plan "FREE".',
      );
    });
  });
});
