import { ZodError } from "zod";
import {
  MEASURE_UNIT_CODES,
  MeasureUnitCodeSchema,
  NOTIFICATION_TYPES,
  NotificationTypeSchema,
  parsePlatformSettingValue,
  PLATFORM_SETTING_DEFAULTS,
  PLATFORM_SETTING_KEYS,
  PLATFORM_SETTING_SCHEMAS,
  type PlatformSettingKey,
  PlatformSettingKeySchema,
  TICKET_REASONS,
  TicketReasonSchema,
  VEHICLE_TYPE_CODES,
  VehicleTypeCodeSchema,
  SUPPORTED_COUNTRY_CODES,
  SUPPORTED_CURRENCY_CODES,
  COUNTRY_CONFIG,
  getCountryConfig,
  getDefaultCurrencyForCountry,
  getCountryRegistryLabel,
  DEFAULT_INDICATIVE_RATES,
} from "../index";

describe("PLATFORM_SETTING_SCHEMAS & parsePlatformSettingValue", () => {
  const expectedBounds: ReadonlyArray<{
    key: PlatformSettingKey;
    defaultVal: number;
    min: number;
    max: number;
  }> = [
    { key: "bids.validity_days", defaultVal: 5, min: 1, max: 90 },
    { key: "logistics.assignment_window_hours", defaultVal: 48, min: 1, max: 720 },
    { key: "trust.trusted_min_approved_posts", defaultVal: 5, min: 1, max: 100 },
    { key: "trust.demote_on_confirmed_reports", defaultVal: 5, min: 1, max: 100 },
    { key: "requirements.default_expiry_days", defaultVal: 14, min: 1, max: 180 },
    { key: "requirements.expiry_warning_days_before", defaultVal: 4, min: 1, max: 30 },
    { key: "media.max_images_per_post", defaultVal: 5, min: 1, max: 20 },
    { key: "media.max_file_mb", defaultVal: 5, min: 1, max: 25 },
    { key: "tickets.first_response_hours", defaultVal: 24, min: 1, max: 168 },
    { key: "tickets.resolution_hours", defaultVal: 72, min: 1, max: 720 },
  ];

  it("registers all 10 finalized platform setting keys and defaults", () => {
    expect(PLATFORM_SETTING_KEYS).toHaveLength(10);
    expect([...PLATFORM_SETTING_KEYS]).toEqual(expectedBounds.map((b) => b.key));
    expect(Object.keys(PLATFORM_SETTING_SCHEMAS)).toEqual(expectedBounds.map((b) => b.key));
    expect(Object.keys(PLATFORM_SETTING_DEFAULTS)).toEqual(expectedBounds.map((b) => b.key));

    for (const { key, defaultVal } of expectedBounds) {
      expect(PlatformSettingKeySchema.parse(key)).toBe(key);
      expect(PLATFORM_SETTING_DEFAULTS[key]).toBe(defaultVal);
      expect(parsePlatformSettingValue(key, defaultVal)).toBe(defaultVal);
    }

    expect(() => PlatformSettingKeySchema.parse("unknown.setting")).toThrow(ZodError);
  });

  it.each(expectedBounds)(
    "validates $key at min=$min, max=$max, default=$defaultVal and rejects invalid types/ranges",
    ({ key, defaultVal, min, max }) => {
      expect(parsePlatformSettingValue(key, min)).toBe(min);
      expect(parsePlatformSettingValue(key, max)).toBe(max);
      expect(parsePlatformSettingValue(key, defaultVal)).toBe(defaultVal);

      expect(() => parsePlatformSettingValue(key, min - 1)).toThrow(ZodError);
      expect(() => parsePlatformSettingValue(key, -5)).toThrow(ZodError);
      expect(() => parsePlatformSettingValue(key, max + 1)).toThrow(ZodError);
      expect(() => parsePlatformSettingValue(key, 1.5)).toThrow(ZodError);
      expect(() => parsePlatformSettingValue(key, String(defaultVal))).toThrow(ZodError);
      expect(() => parsePlatformSettingValue(key, true)).toThrow(ZodError);
      expect(() => parsePlatformSettingValue(key, null)).toThrow(ZodError);
      expect(() => parsePlatformSettingValue(key, undefined)).toThrow(ZodError);
    },
  );

  it("throws when parsePlatformSettingValue is called with an unknown setting key", () => {
    expect(() => parsePlatformSettingValue("bogus.key" as PlatformSettingKey, 10)).toThrow();
  });
});

describe("strict constant reference maps", () => {
  it("defines all 12 TICKET_REASONS and validates via TicketReasonSchema", () => {
    const expected = [
      "FAKE_OR_MISLEADING",
      "INAPPROPRIATE_CONTENT",
      "PROHIBITED_GOODS",
      "SUSPECTED_FRAUD",
      "CONTACT_MISUSE",
      "SELLER_UNRESPONSIVE",
      "BUYER_UNRESPONSIVE",
      "DELIVERY_DELAY",
      "DAMAGED_OR_WRONG_GOODS",
      "PAYMENT_DISPUTE",
      "ORDER_PROBLEM",
      "OTHER",
    ];
    expect(Object.keys(TICKET_REASONS)).toEqual(expected);
    for (const reason of expected) {
      expect(TICKET_REASONS[reason as keyof typeof TICKET_REASONS]).toBe(reason);
      expect(TicketReasonSchema.parse(reason)).toBe(reason);
    }
    expect(() => TicketReasonSchema.parse("SPAM")).toThrow(ZodError);
    expect(() => TicketReasonSchema.parse("")).toThrow(ZodError);
  });

  it("defines all 10 MEASURE_UNIT_CODES matching seed data and validates via MeasureUnitCodeSchema", () => {
    const expected = [
      "TONNE",
      "KG",
      "BAG",
      "CARTON",
      "PALLET",
      "LITRE",
      "DRUM",
      "PIECE",
      "CONTAINER_20FT",
      "CONTAINER_40FT",
    ];
    expect(Object.keys(MEASURE_UNIT_CODES)).toEqual(expected);
    for (const code of expected) {
      expect(MEASURE_UNIT_CODES[code as keyof typeof MEASURE_UNIT_CODES]).toBe(code);
      expect(MeasureUnitCodeSchema.parse(code)).toBe(code);
    }
    expect(() => MeasureUnitCodeSchema.parse("tonne")).toThrow(ZodError);
    expect(() => MeasureUnitCodeSchema.parse("POUND")).toThrow(ZodError);
  });

  it("defines all 8 VEHICLE_TYPE_CODES matching seed data and validates via VehicleTypeCodeSchema", () => {
    const expected = [
      "FLAT_BODY",
      "SIDED_BODY",
      "VANAGON",
      "BUS",
      "TRUCK",
      "MINI_TRUCK",
      "REFRIGERATED_TRUCK",
      "TANKER",
    ];
    expect(Object.keys(VEHICLE_TYPE_CODES)).toEqual(expected);
    for (const code of expected) {
      expect(VEHICLE_TYPE_CODES[code as keyof typeof VEHICLE_TYPE_CODES]).toBe(code);
      expect(VehicleTypeCodeSchema.parse(code)).toBe(code);
    }
    expect(() => VehicleTypeCodeSchema.parse("MOTORCYCLE")).toThrow(ZodError);
  });

  it("defines all 17 NOTIFICATION_TYPES and validates via NotificationTypeSchema", () => {
    const expected = [
      "REQUIREMENT_APPROVED",
      "REQUIREMENT_REJECTED",
      "REQUIREMENT_EXPIRING_SOON",
      "REQUIREMENT_EXPIRED",
      "BID_RECEIVED",
      "BID_ACCEPTED",
      "BID_NOT_SELECTED",
      "BID_WITHDRAWN",
      "BID_REJECTED",
      "ORDER_STATUS_UPDATED",
      "LOGISTICS_ASSIGNED",
      "LOGISTICS_ASSIGNMENT_RESPONSE",
      "SUBSCRIPTION_ACTIVATED",
      "FAIR_USE_ADMIN_ALERT",
      "TICKET_CREATED",
      "TICKET_UPDATED",
      "TICKET_RESOLVED",
    ];
    expect(Object.keys(NOTIFICATION_TYPES)).toEqual(expected);
    for (const type of expected) {
      expect(NOTIFICATION_TYPES[type as keyof typeof NOTIFICATION_TYPES]).toBe(type);
      expect(NotificationTypeSchema.parse(type)).toBe(type);
    }
    expect(() => NotificationTypeSchema.parse("EMAIL_SENT")).toThrow(ZodError);
  });

  it("defines canonical 5-country (NG, ZA, GH, BJ, TG) and 5-currency (NGN, ZAR, GHS, XOF, USD) strategy lookup", () => {
    expect([...SUPPORTED_COUNTRY_CODES]).toEqual(["NG", "ZA", "GH", "BJ", "TG"]);
    expect([...SUPPORTED_CURRENCY_CODES]).toEqual(["NGN", "ZAR", "GHS", "XOF", "USD"]);
    expect(DEFAULT_INDICATIVE_RATES.XOF).toBe(605.0);

    expect(getCountryConfig("bj")).toMatchObject({
      isoCode: "BJ",
      name: "Benin",
      flag: "🇧🇯",
      defaultCurrency: "XOF",
      registryCode: "APIEx / RCCM",
      regPrefix: "RCCM-BJ",
    });
    expect(getCountryConfig("TG")).toMatchObject({
      isoCode: "TG",
      name: "Togo",
      flag: "🇹🇬",
      defaultCurrency: "XOF",
      registryCode: "CFE / RCCM",
      regPrefix: "RCCM-TG",
    });

    expect(getDefaultCurrencyForCountry("NG")).toBe("NGN");
    expect(getDefaultCurrencyForCountry("ZA")).toBe("ZAR");
    expect(getDefaultCurrencyForCountry("GH")).toBe("GHS");
    expect(getDefaultCurrencyForCountry("BJ")).toBe("XOF");
    expect(getDefaultCurrencyForCountry("TG")).toBe("XOF");
    expect(getDefaultCurrencyForCountry("XX")).toBe("USD");
    expect(getDefaultCurrencyForCountry(undefined)).toBe("USD");

    expect(getCountryRegistryLabel("NG")).toBe("Nigeria (CAC)");
    expect(getCountryRegistryLabel("ZA")).toBe("South Africa (CIPC)");
    expect(getCountryRegistryLabel("GH")).toBe("Ghana (RGD)");
    expect(getCountryRegistryLabel("BJ")).toBe("Benin (APIEx / RCCM)");
    expect(getCountryRegistryLabel("TG")).toBe("Togo (CFE / RCCM)");
    expect(getCountryRegistryLabel("KE")).toBe("KE Registry");
    expect(getCountryRegistryLabel(null)).toBe("National Registry");
  });
});
