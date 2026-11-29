import { z } from "zod";

/**
 * Strict constant maps for extensible reference lists stored as `String` in PostgreSQL
 * (avoids painful DB enum migrations while maintaining compile-time & Zod safety).
 */

export const TICKET_REASONS = {
  FAKE_OR_MISLEADING: "FAKE_OR_MISLEADING",
  INAPPROPRIATE_CONTENT: "INAPPROPRIATE_CONTENT",
  PROHIBITED_GOODS: "PROHIBITED_GOODS",
  SUSPECTED_FRAUD: "SUSPECTED_FRAUD",
  CONTACT_MISUSE: "CONTACT_MISUSE",
  SELLER_UNRESPONSIVE: "SELLER_UNRESPONSIVE",
  BUYER_UNRESPONSIVE: "BUYER_UNRESPONSIVE",
  DELIVERY_DELAY: "DELIVERY_DELAY",
  DAMAGED_OR_WRONG_GOODS: "DAMAGED_OR_WRONG_GOODS",
  PAYMENT_DISPUTE: "PAYMENT_DISPUTE",
  ORDER_PROBLEM: "ORDER_PROBLEM",
  OTHER: "OTHER",
} as const;
export type TicketReason = (typeof TICKET_REASONS)[keyof typeof TICKET_REASONS];
export const TicketReasonSchema = z.enum(TICKET_REASONS);

export const MEASURE_UNIT_CODES = {
  TONNE: "TONNE",
  KG: "KG",
  BAG: "BAG",
  CARTON: "CARTON",
  PALLET: "PALLET",
  LITRE: "LITRE",
  DRUM: "DRUM",
  PIECE: "PIECE",
  CONTAINER_20FT: "CONTAINER_20FT",
  CONTAINER_40FT: "CONTAINER_40FT",
} as const;
export type MeasureUnitCode = (typeof MEASURE_UNIT_CODES)[keyof typeof MEASURE_UNIT_CODES];
export const MeasureUnitCodeSchema = z.enum(MEASURE_UNIT_CODES);

export const VEHICLE_TYPE_CODES = {
  FLAT_BODY: "FLAT_BODY",
  SIDED_BODY: "SIDED_BODY",
  VANAGON: "VANAGON",
  BUS: "BUS",
  TRUCK: "TRUCK",
  MINI_TRUCK: "MINI_TRUCK",
  REFRIGERATED_TRUCK: "REFRIGERATED_TRUCK",
  TANKER: "TANKER",
} as const;
export type VehicleTypeCode = (typeof VEHICLE_TYPE_CODES)[keyof typeof VEHICLE_TYPE_CODES];
export const VehicleTypeCodeSchema = z.enum(VEHICLE_TYPE_CODES);

export const NOTIFICATION_TYPES = {
  REQUIREMENT_APPROVED: "REQUIREMENT_APPROVED",
  REQUIREMENT_REJECTED: "REQUIREMENT_REJECTED",
  REQUIREMENT_EXPIRING_SOON: "REQUIREMENT_EXPIRING_SOON",
  REQUIREMENT_EXPIRED: "REQUIREMENT_EXPIRED",
  BID_RECEIVED: "BID_RECEIVED",
  BID_ACCEPTED: "BID_ACCEPTED",
  BID_NOT_SELECTED: "BID_NOT_SELECTED",
  BID_WITHDRAWN: "BID_WITHDRAWN",
  BID_REJECTED: "BID_REJECTED",
  ORDER_STATUS_UPDATED: "ORDER_STATUS_UPDATED",
  LOGISTICS_ASSIGNED: "LOGISTICS_ASSIGNED",
  LOGISTICS_ASSIGNMENT_RESPONSE: "LOGISTICS_ASSIGNMENT_RESPONSE",
  SUBSCRIPTION_ACTIVATED: "SUBSCRIPTION_ACTIVATED",
  FAIR_USE_ADMIN_ALERT: "FAIR_USE_ADMIN_ALERT",
  TICKET_CREATED: "TICKET_CREATED",
  TICKET_UPDATED: "TICKET_UPDATED",
  TICKET_RESOLVED: "TICKET_RESOLVED",
} as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[keyof typeof NOTIFICATION_TYPES];
export const NotificationTypeSchema = z.enum(NOTIFICATION_TYPES);

/**
 * Canonical Multi-Country & Multi-Currency Strategy (RULES §7).
 * Country-specific behavior (default currency, statutory KYB registry, phone format,
 * flag, and trade corridor focus) lives behind this single lookup instead of
 * scattered `if (country === "NG")` branches across modules.
 */
export const SUPPORTED_COUNTRY_CODES = ["NG", "ZA", "GH", "BJ", "TG"] as const;
export type SupportedCountryCode = (typeof SUPPORTED_COUNTRY_CODES)[number];
export const SupportedCountryCodeSchema = z.enum(SUPPORTED_COUNTRY_CODES);

export const SUPPORTED_CURRENCY_CODES = ["NGN", "ZAR", "GHS", "XOF", "USD"] as const;
export type SupportedCurrencyCode = (typeof SUPPORTED_CURRENCY_CODES)[number];
export const SupportedCurrencyCodeSchema = z.enum(SUPPORTED_CURRENCY_CODES);

export interface CountryMetadata {
  isoCode: SupportedCountryCode;
  name: string;
  flag: string;
  defaultCurrency: SupportedCurrencyCode;
  registryCode: string;
  registryFullName: string;
  regPrefix: string;
  samplePhone: string;
  hubSummary: string;
}

export const COUNTRY_CONFIG: Record<SupportedCountryCode, CountryMetadata> = {
  NG: {
    isoCode: "NG",
    name: "Nigeria",
    flag: "🇳🇬",
    defaultCurrency: "NGN",
    registryCode: "CAC",
    registryFullName: "Corporate Affairs Commission (CAC)",
    regPrefix: "RC",
    samplePhone: "+234 1 800 4000",
    hubSummary: "Grains, Oilseeds & Raw Tubers",
  },
  ZA: {
    isoCode: "ZA",
    name: "South Africa",
    flag: "🇿🇦",
    defaultCurrency: "ZAR",
    registryCode: "CIPC",
    registryFullName: "Companies and Intellectual Property Commission (CIPC)",
    regPrefix: "CIPC",
    samplePhone: "+27 21 555 0190",
    hubSummary: "Processed Goods, Machinery & Produce",
  },
  GH: {
    isoCode: "GH",
    name: "Ghana",
    flag: "🇬🇭",
    defaultCurrency: "GHS",
    registryCode: "RGD",
    registryFullName: "Registrar General's Department (RGD)",
    regPrefix: "BN",
    samplePhone: "+233 30 222 0140",
    hubSummary: "Cashew, Cocoa & Horticulture",
  },
  BJ: {
    isoCode: "BJ",
    name: "Benin",
    flag: "🇧🇯",
    defaultCurrency: "XOF",
    registryCode: "APIEx / RCCM",
    registryFullName: "APIEx / Registre du Commerce et du Crédit Mobilier (RCCM)",
    regPrefix: "RCCM-BJ",
    samplePhone: "+229 21 30 04 00",
    hubSummary: "Cotton, Cashew, Shea & Cotonou Port",
  },
  TG: {
    isoCode: "TG",
    name: "Togo",
    flag: "🇹🇬",
    defaultCurrency: "XOF",
    registryCode: "CFE / RCCM",
    registryFullName: "CFE / Registre du Commerce et du Crédit Mobilier (RCCM)",
    regPrefix: "RCCM-TG",
    samplePhone: "+228 22 21 05 00",
    hubSummary: "Organic Soy, Coffee, Cocoa & Lomé Port",
  },
};

export function getCountryConfig(isoCode?: string | null): CountryMetadata | undefined {
  if (!isoCode) return undefined;
  const upper = isoCode.trim().toUpperCase() as SupportedCountryCode;
  return COUNTRY_CONFIG[upper];
}

export function getDefaultCurrencyForCountry(isoCode?: string | null): SupportedCurrencyCode {
  return getCountryConfig(isoCode)?.defaultCurrency ?? "USD";
}

export function getCountryRegistryLabel(isoCode?: string | null): string {
  const cfg = getCountryConfig(isoCode);
  if (!cfg) {
    return isoCode ? `${isoCode.toUpperCase()} Registry` : "National Registry";
  }
  return `${cfg.name} (${cfg.registryCode})`;
}

