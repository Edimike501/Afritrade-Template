export interface MeasureUnitSeedInput {
  code: string;
  label: string;
  sortOrder: number;
  isActive: boolean;
}

export interface VehicleTypeSeedInput {
  code: string;
  label: string;
  sortOrder: number;
  isActive: boolean;
}

/**
 * Canonical quantity measurement units for buyer requirements.
 * Idempotency: seeded via `upsert` with `update: {}` so admin edits persist across deploys.
 */
export const MEASURE_UNITS: readonly MeasureUnitSeedInput[] = [
  { code: "TONNE", label: "Metric Tonne (t)", sortOrder: 1, isActive: true },
  { code: "KG", label: "Kilogram (kg)", sortOrder: 2, isActive: true },
  { code: "BAG", label: "Bag / Sack", sortOrder: 3, isActive: true },
  { code: "CARTON", label: "Carton / Box", sortOrder: 4, isActive: true },
  { code: "PALLET", label: "Pallet", sortOrder: 5, isActive: true },
  { code: "LITRE", label: "Litre (L)", sortOrder: 6, isActive: true },
  { code: "DRUM", label: "Drum (200L)", sortOrder: 7, isActive: true },
  { code: "PIECE", label: "Piece / Unit", sortOrder: 8, isActive: true },
  { code: "CONTAINER_20FT", label: "20ft Container (TEU)", sortOrder: 9, isActive: true },
  { code: "CONTAINER_40FT", label: "40ft Container (FEU)", sortOrder: 10, isActive: true },
] as const;

/**
 * Canonical logistics fleet body types.
 * Idempotency: seeded via `upsert` with `update: {}` so admin edits persist across deploys.
 */
export const VEHICLE_TYPES: readonly VehicleTypeSeedInput[] = [
  { code: "FLAT_BODY", label: "Flat Body Truck", sortOrder: 1, isActive: true },
  { code: "SIDED_BODY", label: "Sided Body Truck", sortOrder: 2, isActive: true },
  { code: "VANAGON", label: "Vanagon / Cargo Van", sortOrder: 3, isActive: true },
  { code: "BUS", label: "Commercial Bus", sortOrder: 4, isActive: true },
  { code: "TRUCK", label: "Heavy Cargo Truck", sortOrder: 5, isActive: true },
  { code: "MINI_TRUCK", label: "Mini Truck / Pickup", sortOrder: 6, isActive: true },
  { code: "REFRIGERATED_TRUCK", label: "Refrigerated Truck (Reefer)", sortOrder: 7, isActive: true },
  { code: "TANKER", label: "Liquid / Bulk Tanker", sortOrder: 8, isActive: true },
] as const;
