import type { PRODUCT_CATEGORIES } from "@afritrade/shared";

export interface CategorySeedInput {
  slug: string;
  name: string;
  sortOrder: number;
  isActive: boolean;
}

/**
 * 20 canonical Intra-African B2B trade categories.
 * The first 6 match legacy `PRODUCT_CATEGORIES` 1:1 via `LEGACY_CATEGORY_SLUG_MAP`.
 * Idempotency: seeded via `upsert` with `update: {}` so admin edits persist across deploys.
 */
export const CATEGORIES: readonly CategorySeedInput[] = [
  { slug: "agriculture", name: "Agriculture", sortOrder: 1, isActive: true },
  { slug: "textiles", name: "Textiles", sortOrder: 2, isActive: true },
  { slug: "manufacturing", name: "Manufacturing", sortOrder: 3, isActive: true },
  { slug: "electronics", name: "Electronics", sortOrder: 4, isActive: true },
  { slug: "food-beverage", name: "Food & Beverage", sortOrder: 5, isActive: true },
  { slug: "building-materials", name: "Building Materials", sortOrder: 6, isActive: true },
  { slug: "cocoa-coffee-spices", name: "Cocoa, Coffee & Spices", sortOrder: 7, isActive: true },
  { slug: "oil-gas-petrochemicals", name: "Oil, Gas & Petrochemicals", sortOrder: 8, isActive: true },
  { slug: "metals-minerals", name: "Metals & Minerals", sortOrder: 9, isActive: true },
  { slug: "industrial-machinery", name: "Industrial Machinery & Equipment", sortOrder: 10, isActive: true },
  { slug: "packaging-plastics", name: "Packaging & Plastics", sortOrder: 11, isActive: true },
  { slug: "chemicals-fertilizers", name: "Chemicals & Fertilizers", sortOrder: 12, isActive: true },
  { slug: "pharmaceuticals-healthcare", name: "Pharmaceuticals & Healthcare Supplies", sortOrder: 13, isActive: true },
  { slug: "timber-wood-products", name: "Timber & Wood Products", sortOrder: 14, isActive: true },
  { slug: "automotive-parts", name: "Automotive Parts & Vehicles", sortOrder: 15, isActive: true },
  { slug: "fmcg-consumer-goods", name: "Consumer Goods & FMCG", sortOrder: 16, isActive: true },
  { slug: "renewable-energy-solar", name: "Renewable Energy & Solar", sortOrder: 17, isActive: true },
  { slug: "livestock-fisheries", name: "Livestock & Fisheries", sortOrder: 18, isActive: true },
  { slug: "leather-footwear", name: "Leather & Footwear", sortOrder: 19, isActive: true },
  { slug: "other", name: "Other Trade Goods", sortOrder: 999, isActive: true },
] as const;

export const LEGACY_CATEGORY_SLUG_MAP: Record<(typeof PRODUCT_CATEGORIES)[number], string> = {
  Agriculture: "agriculture",
  Textiles: "textiles",
  Manufacturing: "manufacturing",
  Electronics: "electronics",
  "Food & Beverage": "food-beverage",
  "Building Materials": "building-materials",
};
