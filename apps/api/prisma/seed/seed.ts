import process from "node:process";
import * as crypto from "node:crypto";
import { Prisma, PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import * as bcrypt from "bcryptjs";
import { PRODUCT_CATEGORIES, getCountryConfig, type SupportedCountryCode } from "@afritrade/shared";
import { LEGACY_CATEGORY_SLUG_MAP } from "./data/categories";
import { COUNTRY_CURRENCY } from "./data/reference";
import { LOGISTICS_PARTNERS } from "./data/logistics-partners";
import { PRODUCT_TEMPLATES } from "./data/catalog";
import { seedReferenceData } from "./seed-reference";

export {
  seedCategories,
  seedCountriesAndCurrencies,
  seedMeasureUnits,
  seedPlatformSettings,
  seedReferenceData,
  seedSubscriptionPlans,
  seedVehicleTypes,
} from "./seed-reference";

try {
  process.loadEnvFile();
} catch {
  /* env already provided */
}

const DEMO_PASSWORD = process.env.SEED_DEMO_PASSWORD ?? "Demo12345!";

const sha256 = (str: string) => crypto.createHash("sha256").update(str).digest("hex");

// 16 approved sample suppliers across 5 supported markets.
const SUPPLIERS: { name: string; country: SupportedCountryCode }[] = [
  { name: "Lagos Agro Exports Ltd", country: "NG" },
  { name: "Kano Textile Mills", country: "NG" },
  { name: "Abuja Industrial Supplies", country: "NG" },
  { name: "Ibadan Foods & Beverages", country: "NG" },
  { name: "Cape Town Trade Co", country: "ZA" },
  { name: "Johannesburg Manufacturing Group", country: "ZA" },
  { name: "Durban Building Supplies", country: "ZA" },
  { name: "Stellenbosch Foods", country: "ZA" },
  { name: "Accra Agri Partners", country: "GH" },
  { name: "Kumasi Weavers Collective", country: "GH" },
  { name: "Tema Industrial Works", country: "GH" },
  { name: "Takoradi Electronics Hub", country: "GH" },
  { name: "Cotonou Agro & Cotton Exports", country: "BJ" },
  { name: "Porto-Novo Cashew & Shea Co", country: "BJ" },
  { name: "Lome Port Commodities", country: "TG" },
  { name: "Kara Organic Soy & Coffee", country: "TG" },
];

const DEMO_LOGISTICS_CORRIDORS: readonly { origin: SupportedCountryCode; destination: SupportedCountryCode }[] = [
  { origin: "NG", destination: "GH" },
  { origin: "GH", destination: "NG" },
  { origin: "ZA", destination: "NG" },
  { origin: "NG", destination: "BJ" },
  { origin: "BJ", destination: "TG" },
  { origin: "TG", destination: "GH" },
];

const DEMO_LOGISTICS_FLEET: readonly { vehicleCode: string; quantity: number; maxPayloadKg: number }[] = [
  { vehicleCode: "FLAT_BODY", quantity: 4, maxPayloadKg: 20_000 },
  { vehicleCode: "TRUCK", quantity: 6, maxPayloadKg: 30_000 },
  { vehicleCode: "MINI_TRUCK", quantity: 8, maxPayloadKg: 3_500 },
];

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");

function resolveCategoryId(
  categoriesBySlug: Record<string, string>,
  categoryName: (typeof PRODUCT_CATEGORIES)[number],
): string {
  const categorySlug = LEGACY_CATEGORY_SLUG_MAP[categoryName];
  const categoryId = categoriesBySlug[categorySlug];
  if (!categoryId) {
    throw new Error(`Missing seeded Category for "${categoryName}" (slug "${categorySlug}").`);
  }
  return categoryId;
}

async function upsertBusinessCategoryTag(
  prisma: PrismaClient,
  businessProfileId: string,
  categoryId: string,
): Promise<void> {
  await prisma.businessCategory.upsert({
    where: {
      businessProfileId_categoryId: {
        businessProfileId,
        categoryId,
      },
    },
    update: {},
    create: {
      businessProfileId,
      categoryId,
    },
  });
}

async function main() {
  const prisma = new PrismaClient({
    adapter: new PrismaPg({
      connectionString:
        process.env.DATABASE_URL ?? "postgresql://postgres:postgres@localhost:5432/afritrade?schema=public",
    }),
  });

  try {
    console.log("Seeding reference data and accounts...");
    const hash = await bcrypt.hash(sha256(DEMO_PASSWORD), 10);

    // 1–3b. Reference Data: Countries, Currencies, ExchangeRates, Categories, MeasureUnits,
    // VehicleTypes, SubscriptionPlans, PlatformSettings
    const { countries, currencies, categoriesBySlug, vehicleTypesByCode } = await seedReferenceData(prisma);

    // 4. Admin (no self-registration — this is the only way an admin exists)
    const adminEmail = process.env.SEED_ADMIN_EMAIL ?? "admin@afritrade.test";
    const adminPassword = process.env.SEED_ADMIN_PASSWORD ?? "ChangeMe123!";
    const adminHash = await bcrypt.hash(sha256(adminPassword), 10);
    await prisma.user.upsert({
      where: { email: adminEmail },
      update: {
        passwordHash: adminHash,
        preferredCurrencyId: currencies.USD,
      },
      create: {
        email: adminEmail,
        passwordHash: adminHash,
        fullName: "Platform Admin",
        role: "ADMIN",
        countryId: countries.NG!,
        preferredCurrencyId: currencies.USD,
      },
    });

    // 5. Demo buyer
    await prisma.user.upsert({
      where: { email: "buyer@afritrade.test" },
      update: {
        passwordHash: hash,
        preferredCurrencyId: currencies.GHS,
      },
      create: {
        email: "buyer@afritrade.test",
        passwordHash: hash,
        fullName: "Demo Buyer",
        role: "BUYER",
        countryId: countries.GH!,
        preferredCurrencyId: currencies.GHS,
      },
    });

    await prisma.user.upsert({
      where: { email: "buyer@example.com" },
      update: {
        passwordHash: hash,
        preferredCurrencyId: currencies.GHS,
      },
      create: {
        email: "buyer@example.com",
        passwordHash: hash,
        fullName: "Demo Buyer",
        role: "BUYER",
        countryId: countries.GH!,
        preferredCurrencyId: currencies.GHS,
      },
    });

    // 6. Approved suppliers (+ business profiles + BusinessCategory tags)
    const profileIds: string[] = [];
    for (let i = 0; i < SUPPLIERS.length; i++) {
      const s = SUPPLIERS[i]!;
      const email = `${slug(s.name)}@supplier.afritrade.test`;
      const supplierCurrency = COUNTRY_CURRENCY[s.country]!.code;
      const user = await prisma.user.upsert({
        where: { email },
        update: {
          passwordHash: hash,
          preferredCurrencyId: currencies[supplierCurrency],
        },
        create: {
          email,
          passwordHash: hash,
          fullName: s.name,
          role: "SUPPLIER",
          countryId: countries[s.country]!,
          preferredCurrencyId: currencies[supplierCurrency],
        },
      });

      const primaryCat = PRODUCT_CATEGORIES[i % 6]!;
      const secondaryCat = PRODUCT_CATEGORIES[(i + 1) % 6]!;

      if (i === 0) {
        const demoSup1 = await prisma.user.upsert({
          where: { email: "supplier@example.com" },
          update: {
            passwordHash: hash,
            preferredCurrencyId: currencies[supplierCurrency],
          },
          create: {
            email: "supplier@example.com",
            passwordHash: hash,
            fullName: s.name,
            role: "SUPPLIER",
            countryId: countries[s.country]!,
            preferredCurrencyId: currencies[supplierCurrency],
          },
        });
        const demoSup1Profile = await prisma.businessProfile.upsert({
          where: { userId: demoSup1.id },
          update: {},
          create: {
            userId: demoSup1.id,
            businessName: s.name,
            countryId: countries[s.country]!,
            contactPhone: "+234 800 100 2000",
            businessEmail: "export@lagosagro.ng",
            businessAddress: "14 Wharf Road, Apapa, Lagos",
            primaryCategory: PRODUCT_CATEGORIES[0],
            registrationNumberMasked: "RC-****9381",
            kybStatus: "APPROVED",
            kybSubmittedAt: new Date(),
            kybReviewedAt: new Date(),
          },
        });
        await upsertBusinessCategoryTag(
          prisma,
          demoSup1Profile.id,
          resolveCategoryId(categoriesBySlug, primaryCat),
        );
        await upsertBusinessCategoryTag(
          prisma,
          demoSup1Profile.id,
          resolveCategoryId(categoriesBySlug, secondaryCat),
        );

        const demoSup2 = await prisma.user.upsert({
          where: { email: "supplier@afritrade.test" },
          update: {
            passwordHash: hash,
            preferredCurrencyId: currencies[supplierCurrency],
          },
          create: {
            email: "supplier@afritrade.test",
            passwordHash: hash,
            fullName: s.name,
            role: "SUPPLIER",
            countryId: countries[s.country]!,
            preferredCurrencyId: currencies[supplierCurrency],
          },
        });
        const demoSup2Profile = await prisma.businessProfile.upsert({
          where: { userId: demoSup2.id },
          update: {},
          create: {
            userId: demoSup2.id,
            businessName: `${s.name} (Test Account)`,
            countryId: countries[s.country]!,
            contactPhone: "+234 800 100 2001",
            businessEmail: "compliance@lagosagro.ng",
            businessAddress: "14 Wharf Road, Apapa, Lagos",
            primaryCategory: PRODUCT_CATEGORIES[0],
            registrationNumberMasked: "RC-****9382",
            kybStatus: "APPROVED",
            kybSubmittedAt: new Date(),
            kybReviewedAt: new Date(),
          },
        });
        await upsertBusinessCategoryTag(
          prisma,
          demoSup2Profile.id,
          resolveCategoryId(categoriesBySlug, primaryCat),
        );
        await upsertBusinessCategoryTag(
          prisma,
          demoSup2Profile.id,
          resolveCategoryId(categoriesBySlug, secondaryCat),
        );
      }

      const countryCfg = getCountryConfig(s.country);
      const regPrefix = countryCfg?.regPrefix ?? "BN";
      const profile = await prisma.businessProfile.upsert({
        where: { userId: user.id },
        update: {
          kybStatus: "APPROVED",
          kybReviewedAt: new Date(),
          primaryCategory: primaryCat,
          registrationNumberMasked: `${regPrefix}-****${1000 + i}`,
        },
        create: {
          userId: user.id,
          businessName: s.name,
          countryId: countries[s.country]!,
          contactPhone: countryCfg?.samplePhone ?? "+234 1 800 4000",
          businessEmail: `trade@${slug(s.name)}.africa`,
          businessAddress: `${10 + i} Commercial Trade Zone, ${s.country}`,
          primaryCategory: primaryCat,
          registrationNumberMasked: `${regPrefix}-****${1000 + i}`,
          kybStatus: "APPROVED",
          kybSubmittedAt: new Date(),
          kybReviewedAt: new Date(),
        },
      });
      profileIds.push(profile.id);

      await upsertBusinessCategoryTag(prisma, profile.id, resolveCategoryId(categoriesBySlug, primaryCat));
      await upsertBusinessCategoryTag(prisma, profile.id, resolveCategoryId(categoriesBySlug, secondaryCat));

      const existingDocs = await prisma.kybDocument.count({
        where: { businessProfileId: profile.id },
      });
      if (existingDocs === 0) {
        await prisma.kybDocument.create({
          data: {
            businessProfileId: profile.id,
            documentType: "CERTIFICATE_OF_INCORPORATION",
            fileName: `${slug(s.name)}-incorporation-certificate.pdf`,
            mimeType: "application/pdf",
            fileSizeBytes: 245_760,
            objectKey: `kyb/${profile.id}/seed-incorporation-certificate.pdf`,
            uploadedById: user.id,
          },
        });
      }
    }

    // 6b. Demo LOGISTICS user + BusinessProfile + LogisticsProviderProfile + Corridors + Fleet
    const logisticsUser = await prisma.user.upsert({
      where: { email: "logistics@afritrade.test" },
      update: {
        passwordHash: hash,
        preferredCurrencyId: currencies.NGN,
      },
      create: {
        email: "logistics@afritrade.test",
        passwordHash: hash,
        fullName: "AfriHaul Pan-African Logistics",
        role: "LOGISTICS",
        countryId: countries.NG!,
        preferredCurrencyId: currencies.NGN,
      },
    });

    const logisticsBizProfile = await prisma.businessProfile.upsert({
      where: { userId: logisticsUser.id },
      update: {},
      create: {
        userId: logisticsUser.id,
        businessName: "AfriHaul Cross-Border Freight Ltd",
        countryId: countries.NG!,
        contactPhone: "+234 800 555 0199",
        businessEmail: "dispatch@afrihaul.afritrade.test",
        businessAddress: "22 Tin Can Island Expressway, Lagos",
        registrationNumberMasked: "RC-****7410",
        kybStatus: "APPROVED",
        kybSubmittedAt: new Date(),
        kybReviewedAt: new Date(),
      },
    });

    const existingLogisticsDocs = await prisma.kybDocument.count({
      where: { businessProfileId: logisticsBizProfile.id },
    });
    if (existingLogisticsDocs === 0) {
      await prisma.kybDocument.create({
        data: {
          businessProfileId: logisticsBizProfile.id,
          documentType: "CERTIFICATE_OF_INCORPORATION",
          fileName: "afrihaul-incorporation-certificate.pdf",
          mimeType: "application/pdf",
          fileSizeBytes: 245_760,
          objectKey: `kyb/${logisticsBizProfile.id}/seed-incorporation-certificate.pdf`,
          uploadedById: logisticsUser.id,
        },
      });
    }

    const demoLogisticsProvider = await prisma.logisticsProviderProfile.upsert({
      where: { businessProfileId: logisticsBizProfile.id },
      update: {},
      create: {
        businessProfileId: logisticsBizProfile.id,
        name: "AfriHaul Cross-Border Freight Ltd",
        contactEmail: "dispatch@afrihaul.afritrade.test",
        contactPhone: "+234 800 555 0199",
        notes: "Demo self-registered logistics provider operating West & Southern Africa routes.",
        isAdminCurated: false,
        isActive: true,
      },
    });

    for (const corridor of DEMO_LOGISTICS_CORRIDORS) {
      const originCountryId = countries[corridor.origin]!;
      const destinationCountryId = countries[corridor.destination]!;
      await prisma.logisticsCorridor.upsert({
        where: {
          providerId_originCountryId_destinationCountryId: {
            providerId: demoLogisticsProvider.id,
            originCountryId,
            destinationCountryId,
          },
        },
        update: {},
        create: {
          providerId: demoLogisticsProvider.id,
          originCountryId,
          destinationCountryId,
          isActive: true,
        },
      });
    }

    for (const fleetItem of DEMO_LOGISTICS_FLEET) {
      const vehicleTypeId = vehicleTypesByCode[fleetItem.vehicleCode];
      if (!vehicleTypeId) {
        throw new Error(`Missing seeded VehicleType "${fleetItem.vehicleCode}" for demo logistics fleet.`);
      }
      await prisma.fleetEntry.upsert({
        where: {
          providerId_vehicleTypeId: {
            providerId: demoLogisticsProvider.id,
            vehicleTypeId,
          },
        },
        update: {},
        create: {
          providerId: demoLogisticsProvider.id,
          vehicleTypeId,
          quantity: fleetItem.quantity,
          maxPayloadKg: fleetItem.maxPayloadKg,
        },
      });
    }

    // 6c. Second Demo LOGISTICS user + BusinessProfile + LogisticsProviderProfile + Corridors + Fleet
    const logisticsUser2 = await prisma.user.upsert({
      where: { email: "logistics2@afritrade.test" },
      update: {
        passwordHash: hash,
        preferredCurrencyId: currencies.GHS,
      },
      create: {
        email: "logistics2@afritrade.test",
        passwordHash: hash,
        fullName: "GoldCoast Freight & Haulage Ltd",
        role: "LOGISTICS",
        countryId: countries.GH!,
        preferredCurrencyId: currencies.GHS,
      },
    });

    const logisticsBizProfile2 = await prisma.businessProfile.upsert({
      where: { userId: logisticsUser2.id },
      update: {},
      create: {
        userId: logisticsUser2.id,
        businessName: "GoldCoast Freight & Haulage Ltd",
        countryId: countries.GH!,
        contactPhone: "+233 30 555 0142",
        businessEmail: "dispatch@goldcoastfreight.afritrade.test",
        businessAddress: "14 Tema Harbour Road, Tema",
        registrationNumberMasked: "CS-****8821",
        kybStatus: "APPROVED",
        kybSubmittedAt: new Date(),
        kybReviewedAt: new Date(),
      },
    });

    const demoLogisticsProvider2 = await prisma.logisticsProviderProfile.upsert({
      where: { businessProfileId: logisticsBizProfile2.id },
      update: {},
      create: {
        businessProfileId: logisticsBizProfile2.id,
        name: "GoldCoast Freight & Haulage Ltd",
        contactEmail: "dispatch@goldcoastfreight.afritrade.test",
        contactPhone: "+233 30 555 0142",
        notes: "Second seeded self-registered logistics partner operating Ghana-Nigeria-SA corridors.",
        isAdminCurated: false,
        isActive: true,
      },
    });

    for (const corridor of DEMO_LOGISTICS_CORRIDORS) {
      const originCountryId = countries[corridor.origin]!;
      const destinationCountryId = countries[corridor.destination]!;
      await prisma.logisticsCorridor.upsert({
        where: {
          providerId_originCountryId_destinationCountryId: {
            providerId: demoLogisticsProvider2.id,
            originCountryId,
            destinationCountryId,
          },
        },
        update: {},
        create: {
          providerId: demoLogisticsProvider2.id,
          originCountryId,
          destinationCountryId,
          isActive: true,
        },
      });
    }

    for (const fleetItem of DEMO_LOGISTICS_FLEET) {
      const vehicleTypeId = vehicleTypesByCode[fleetItem.vehicleCode];
      if (!vehicleTypeId) {
        throw new Error(`Missing seeded VehicleType for "${fleetItem.vehicleCode}".`);
      }
      await prisma.fleetEntry.upsert({
        where: {
          providerId_vehicleTypeId: {
            providerId: demoLogisticsProvider2.id,
            vehicleTypeId,
          },
        },
        update: {},
        create: {
          providerId: demoLogisticsProvider2.id,
          vehicleTypeId,
          quantity: fleetItem.quantity,
          maxPayloadKg: fleetItem.maxPayloadKg,
        },
      });
    }

    // 7. Admin-curated Logistics providers (matched by name + isAdminCurated: true) + Corridors
    for (const p of LOGISTICS_PARTNERS) {
      let provider = await prisma.logisticsProviderProfile.findFirst({
        where: { name: p.name, isAdminCurated: true },
      });
      if (!provider) {
        provider = await prisma.logisticsProviderProfile.create({
          data: {
            name: p.name,
            notes: p.notes,
            isAdminCurated: true,
            isActive: true,
          },
        });
      }

      for (const originCode of p.countryCoverage) {
        for (const destCode of p.countryCoverage) {
          if (originCode === destCode) continue;
          const originCountryId = countries[originCode];
          const destinationCountryId = countries[destCode];
          if (!originCountryId || !destinationCountryId) continue;

          await prisma.logisticsCorridor.upsert({
            where: {
              providerId_originCountryId_destinationCountryId: {
                providerId: provider.id,
                originCountryId,
                destinationCountryId,
              },
            },
            update: {},
            create: {
              providerId: provider.id,
              originCountryId,
              destinationCountryId,
              isActive: true,
            },
          });
        }
      }
    }

    // 8. Products — 6 categories × 10 templates × 2 suppliers = 120 (skipped if already seeded)
    const existing = await prisma.product.count();
    if (existing >= 100) {
      console.log(`Products already seeded (${existing}) — skipping.`);
    } else {
      const rows: Prisma.ProductCreateManyInput[] = [];
      PRODUCT_CATEGORIES.forEach((category, c) => {
        const categoryId = resolveCategoryId(categoriesBySlug, category);
        // Suppliers specialising in this category: i%6 === c or (i+1)%6 === c
        const idx = SUPPLIERS.map((_, i) => i).filter((i) => i % 6 === c || (i + 1) % 6 === c);
        PRODUCT_TEMPLATES[category].forEach(([name, description, usd], j) => {
          for (let v = 0; v < 2; v++) {
            const i = idx[(j + v) % idx.length]!;
            const { code, perUsd } = COUNTRY_CURRENCY[SUPPLIERS[i]!.country]!;
            const variation = 1 + ((j * 7 + v * 13 + i) % 9) / 100; // deterministic ±~8%
            rows.push({
              businessProfileId: profileIds[i]!,
              name,
              description,
              categoryId,
              price: (Math.round((usd * perUsd * variation) / 10) * 10).toFixed(2),
              currencyId: currencies[code]!,
            });
          }
        });
      });
      await prisma.product.createMany({ data: rows });
      console.log(`Seeded ${rows.length} products.`);
    }

    console.log("\nSeed finished successfully.");
    console.log(`  Admin:     ${adminEmail}`);
    console.log(`  Buyer:     buyer@afritrade.test / ${DEMO_PASSWORD}`);
    console.log(`  Logistics: logistics@afritrade.test / ${DEMO_PASSWORD}`);
    console.log(`  Logistics 2: logistics2@afritrade.test / ${DEMO_PASSWORD}`);
    console.log(`  Suppliers: *@supplier.afritrade.test / ${DEMO_PASSWORD}`);
  } finally {
    await prisma.$disconnect();
  }
}

if (require.main === module) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
