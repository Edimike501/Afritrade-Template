import {
  AccountStatus,
  AccountStatusSchema,
  ADMIN_SHIPMENT_TRANSITIONS,
  AssignmentStatus,
  AssignmentStatusSchema,
  BidStatus,
  BidStatusSchema,
  canActorTransitionOrder,
  canAdminTransition,
  canTransition,
  getAllowedNextStatusesForActor,
  MediaModerationStatus,
  MediaModerationStatusSchema,
  ORDER_STATUS_ACTOR_TRANSITIONS,
  ORDER_STATUS_LABELS,
  ORDER_STATUS_TRANSITIONS,
  OrderSource,
  OrderSourceSchema,
  OrderStatus,
  OrderStatusSchema,
  type OrderTransitionActor,
  PaymentPurpose,
  PaymentPurposeSchema,
  RequirementStatus,
  RequirementStatusSchema,
  Role,
  RoleSchema,
  SelfRegistrableRole,
  SelfRegistrableRoleSchema,
  SubscriptionStatus,
  SubscriptionStatusSchema,
  TicketStatus,
  TicketStatusSchema,
  TrustLevel,
  TrustLevelSchema,
  UnlockSource,
  UnlockSourceSchema,
} from "./enums";
import { ErrorCode } from "./error-codes";
import {
  bigintToSafeInt,
  calculateIndicativeEquivalent,
  decimalStringToMinor,
  formatMinorMoney,
  formatMoney,
  minorToDecimalString,
  MoneySchema,
  multiplyMoney,
} from "./money";

describe("shared domain enums", () => {
  it("exposes all Role and SelfRegistrableRole values including LOGISTICS (never ADMIN for self-registration)", () => {
    expect(Object.values(Role).sort()).toEqual(["ADMIN", "BUYER", "LOGISTICS", "SUPPLIER"]);
    expect(Object.values(SelfRegistrableRole).sort()).toEqual(["BUYER", "LOGISTICS", "SUPPLIER"]);
    expect(RoleSchema.parse("LOGISTICS")).toBe(Role.LOGISTICS);
    expect(SelfRegistrableRoleSchema.parse("LOGISTICS")).toBe(SelfRegistrableRole.LOGISTICS);
    expect(() => SelfRegistrableRoleSchema.parse("ADMIN")).toThrow();
  });

  it("exposes all new Prisma-mirrored enums and Zod schemas", () => {
    expect(Object.values(AccountStatus)).toEqual(["ACTIVE", "SUSPENDED", "BLACKLISTED"]);
    expect(AccountStatusSchema.parse("SUSPENDED")).toBe(AccountStatus.SUSPENDED);

    expect(Object.values(TrustLevel)).toEqual(["NEW", "VERIFIED", "TRUSTED"]);
    expect(TrustLevelSchema.parse("TRUSTED")).toBe(TrustLevel.TRUSTED);

    expect(Object.values(OrderSource)).toEqual(["DIRECT", "BID"]);
    expect(OrderSourceSchema.parse("BID")).toBe(OrderSource.BID);

    expect(Object.values(PaymentPurpose)).toEqual(["ORDER", "SUBSCRIPTION"]);
    expect(PaymentPurposeSchema.parse("SUBSCRIPTION")).toBe(PaymentPurpose.SUBSCRIPTION);

    expect(Object.values(RequirementStatus)).toEqual([
      "PENDING_REVIEW",
      "OPEN",
      "AWARDED",
      "EXPIRED",
      "CANCELLED",
      "REJECTED",
    ]);
    expect(RequirementStatusSchema.parse("OPEN")).toBe(RequirementStatus.OPEN);

    expect(Object.values(BidStatus)).toEqual([
      "SUBMITTED",
      "WITHDRAWN",
      "REJECTED",
      "ACCEPTED",
      "NOT_SELECTED",
      "EXPIRED",
    ]);
    expect(BidStatusSchema.parse("ACCEPTED")).toBe(BidStatus.ACCEPTED);

    expect(Object.values(MediaModerationStatus)).toEqual(["PENDING", "APPROVED", "REJECTED"]);
    expect(MediaModerationStatusSchema.parse("APPROVED")).toBe(MediaModerationStatus.APPROVED);

    expect(Object.values(SubscriptionStatus)).toEqual([
      "PENDING_PAYMENT",
      "ACTIVE",
      "EXPIRED",
      "CANCELLED",
    ]);
    expect(SubscriptionStatusSchema.parse("ACTIVE")).toBe(SubscriptionStatus.ACTIVE);

    expect(Object.values(UnlockSource)).toEqual(["LISTING", "REQUIREMENT", "BID", "PROFILE"]);
    expect(UnlockSourceSchema.parse("REQUIREMENT")).toBe(UnlockSource.REQUIREMENT);

    expect(Object.values(AssignmentStatus)).toEqual([
      "ACTIVE",
      "ACCEPTED",
      "DECLINED",
      "REPLACED",
    ]);
    expect(AssignmentStatusSchema.parse("DECLINED")).toBe(AssignmentStatus.DECLINED);

    expect(Object.values(TicketStatus)).toEqual(["OPEN", "IN_REVIEW", "RESOLVED", "DISMISSED"]);
    expect(TicketStatusSchema.parse("IN_REVIEW")).toBe(TicketStatus.IN_REVIEW);
  });

  it("exposes all 13 OrderStatus values with non-empty labels", () => {
    const expectedStatuses = [
      "ORDER_PLACED",
      "PAYMENT_PENDING",
      "PAYMENT_CONFIRMED",
      "PREPARING",
      "READY_FOR_PICKUP",
      "LOGISTICS_ASSIGNED",
      "PICKED_UP",
      "IN_TRANSIT",
      "CUSTOMS",
      "DELIVERED",
      "COMPLETED",
      "CANCELLED",
      "DISPUTED",
    ];
    expect(Object.values(OrderStatus)).toEqual(expectedStatuses);
    for (const status of Object.values(OrderStatus)) {
      expect(OrderStatusSchema.parse(status)).toBe(status);
      expect(typeof ORDER_STATUS_LABELS[status]).toBe("string");
      expect(ORDER_STATUS_LABELS[status].trim().length).toBeGreaterThan(0);
    }
  });
});

describe("order lifecycle & per-actor state machine", () => {
  const allActors: OrderTransitionActor[] = [
    "SYSTEM",
    Role.BUYER,
    Role.SUPPLIER,
    Role.LOGISTICS,
    Role.ADMIN,
  ];
  const allStatuses = Object.values(OrderStatus);

  const expectedMatrix: Record<
    OrderStatus,
    Partial<Record<OrderStatus, readonly OrderTransitionActor[]>>
  > = {
    [OrderStatus.ORDER_PLACED]: {
      [OrderStatus.PAYMENT_PENDING]: ["SYSTEM"],
      [OrderStatus.CANCELLED]: [Role.BUYER, Role.ADMIN],
    },
    [OrderStatus.PAYMENT_PENDING]: {
      [OrderStatus.PAYMENT_CONFIRMED]: ["SYSTEM"],
      [OrderStatus.CANCELLED]: [Role.BUYER, Role.ADMIN],
    },
    [OrderStatus.PAYMENT_CONFIRMED]: {
      [OrderStatus.PREPARING]: [Role.SUPPLIER],
      [OrderStatus.LOGISTICS_ASSIGNED]: [Role.SUPPLIER, Role.ADMIN],
      [OrderStatus.CANCELLED]: [Role.ADMIN],
      [OrderStatus.DISPUTED]: [Role.BUYER, Role.SUPPLIER, Role.ADMIN],
    },
    [OrderStatus.PREPARING]: {
      [OrderStatus.READY_FOR_PICKUP]: [Role.SUPPLIER],
      [OrderStatus.LOGISTICS_ASSIGNED]: [Role.SUPPLIER, Role.ADMIN],
      [OrderStatus.DISPUTED]: [Role.BUYER, Role.SUPPLIER, Role.ADMIN],
    },
    [OrderStatus.READY_FOR_PICKUP]: {
      [OrderStatus.LOGISTICS_ASSIGNED]: [Role.SUPPLIER, Role.ADMIN],
      [OrderStatus.PICKED_UP]: [Role.LOGISTICS],
      [OrderStatus.DISPUTED]: [Role.BUYER, Role.SUPPLIER, Role.ADMIN],
    },
    [OrderStatus.LOGISTICS_ASSIGNED]: {
      [OrderStatus.PICKED_UP]: [Role.LOGISTICS],
      [OrderStatus.CANCELLED]: [Role.ADMIN],
      [OrderStatus.DISPUTED]: [Role.BUYER, Role.SUPPLIER, Role.LOGISTICS, Role.ADMIN],
    },
    [OrderStatus.PICKED_UP]: {
      [OrderStatus.IN_TRANSIT]: [Role.LOGISTICS],
      [OrderStatus.DISPUTED]: [Role.BUYER, Role.SUPPLIER, Role.LOGISTICS, Role.ADMIN],
    },
    [OrderStatus.IN_TRANSIT]: {
      [OrderStatus.CUSTOMS]: [Role.LOGISTICS],
      [OrderStatus.DELIVERED]: [Role.LOGISTICS],
      [OrderStatus.DISPUTED]: [Role.BUYER, Role.SUPPLIER, Role.LOGISTICS, Role.ADMIN],
    },
    [OrderStatus.CUSTOMS]: {
      [OrderStatus.DELIVERED]: [Role.LOGISTICS],
      [OrderStatus.DISPUTED]: [Role.BUYER, Role.SUPPLIER, Role.LOGISTICS, Role.ADMIN],
    },
    [OrderStatus.DELIVERED]: {
      [OrderStatus.COMPLETED]: [Role.BUYER, "SYSTEM"],
      [OrderStatus.DISPUTED]: [Role.BUYER, Role.SUPPLIER, Role.ADMIN],
    },
    [OrderStatus.COMPLETED]: {},
    [OrderStatus.CANCELLED]: {},
    [OrderStatus.DISPUTED]: {
      [OrderStatus.COMPLETED]: [Role.ADMIN],
      [OrderStatus.CANCELLED]: [Role.ADMIN],
    },
  };

  it("enforces every allowed and disallowed (from, to, actor) combination across all 13 statuses and 5 actors", () => {
    expect(Object.keys(ORDER_STATUS_ACTOR_TRANSITIONS).sort()).toEqual([...allStatuses].sort());

    for (const from of allStatuses) {
      for (const to of allStatuses) {
        for (const actor of allActors) {
          const expectedAllowed = expectedMatrix[from]?.[to]?.includes(actor) ?? false;
          expect(canActorTransitionOrder(from, to, actor)).toBe(expectedAllowed);
        }
      }
    }
  });

  it("strictly guarantees ONLY SYSTEM can perform PAYMENT_PENDING -> PAYMENT_CONFIRMED (never ADMIN, BUYER, SUPPLIER, or LOGISTICS)", () => {
    expect(
      canActorTransitionOrder(OrderStatus.PAYMENT_PENDING, OrderStatus.PAYMENT_CONFIRMED, "SYSTEM"),
    ).toBe(true);
    expect(
      canActorTransitionOrder(OrderStatus.PAYMENT_PENDING, OrderStatus.PAYMENT_CONFIRMED, Role.ADMIN),
    ).toBe(false);
    expect(
      canActorTransitionOrder(OrderStatus.PAYMENT_PENDING, OrderStatus.PAYMENT_CONFIRMED, Role.BUYER),
    ).toBe(false);
    expect(
      canActorTransitionOrder(
        OrderStatus.PAYMENT_PENDING,
        OrderStatus.PAYMENT_CONFIRMED,
        Role.SUPPLIER,
      ),
    ).toBe(false);
    expect(
      canActorTransitionOrder(
        OrderStatus.PAYMENT_PENDING,
        OrderStatus.PAYMENT_CONFIRMED,
        Role.LOGISTICS,
      ),
    ).toBe(false);
  });

  it("prevents actor privilege escalation (supplier cannot mark DELIVERED, logistics cannot mark COMPLETED or CANCELLED)", () => {
    expect(
      canActorTransitionOrder(OrderStatus.IN_TRANSIT, OrderStatus.DELIVERED, Role.SUPPLIER),
    ).toBe(false);
    expect(
      canActorTransitionOrder(OrderStatus.DELIVERED, OrderStatus.COMPLETED, Role.SUPPLIER),
    ).toBe(false);
    expect(
      canActorTransitionOrder(OrderStatus.DELIVERED, OrderStatus.COMPLETED, Role.LOGISTICS),
    ).toBe(false);
    expect(
      canActorTransitionOrder(OrderStatus.LOGISTICS_ASSIGNED, OrderStatus.CANCELLED, Role.LOGISTICS),
    ).toBe(false);
    expect(
      canActorTransitionOrder(OrderStatus.PAYMENT_CONFIRMED, OrderStatus.PREPARING, Role.BUYER),
    ).toBe(false);
  });

  it("returns accurate allowed next statuses per actor via getAllowedNextStatusesForActor", () => {
    expect(getAllowedNextStatusesForActor(OrderStatus.PAYMENT_PENDING, "SYSTEM")).toEqual([
      OrderStatus.PAYMENT_CONFIRMED,
    ]);
    expect(getAllowedNextStatusesForActor(OrderStatus.PAYMENT_PENDING, Role.ADMIN)).toEqual([
      OrderStatus.CANCELLED,
    ]);
    expect(getAllowedNextStatusesForActor(OrderStatus.PAYMENT_PENDING, Role.SUPPLIER)).toEqual([]);
    expect(getAllowedNextStatusesForActor(OrderStatus.IN_TRANSIT, Role.LOGISTICS)).toEqual([
      OrderStatus.CUSTOMS,
      OrderStatus.DELIVERED,
      OrderStatus.DISPUTED,
    ]);
    expect(getAllowedNextStatusesForActor(OrderStatus.COMPLETED, Role.ADMIN)).toEqual([]);
    expect(getAllowedNextStatusesForActor(OrderStatus.CANCELLED, "SYSTEM")).toEqual([]);
    expect(getAllowedNextStatusesForActor("UNKNOWN" as OrderStatus, Role.ADMIN)).toEqual([]);
  });

  it("derives backward-compatible ORDER_STATUS_TRANSITIONS and blocks skipping steps or leaving terminal states", () => {
    expect(canTransition(OrderStatus.PAYMENT_CONFIRMED, OrderStatus.PREPARING)).toBe(true);
    expect(canTransition(OrderStatus.PAYMENT_CONFIRMED, OrderStatus.LOGISTICS_ASSIGNED)).toBe(true);
    expect(canTransition(OrderStatus.LOGISTICS_ASSIGNED, OrderStatus.PICKED_UP)).toBe(true);
    expect(canTransition(OrderStatus.CUSTOMS, OrderStatus.DELIVERED)).toBe(true);
    expect(canTransition(OrderStatus.DELIVERED, OrderStatus.COMPLETED)).toBe(true);

    expect(canTransition(OrderStatus.PAYMENT_CONFIRMED, OrderStatus.DELIVERED)).toBe(false);
    expect(canTransition("UNKNOWN" as OrderStatus, OrderStatus.DELIVERED)).toBe(false);
    expect(ORDER_STATUS_TRANSITIONS[OrderStatus.COMPLETED]).toHaveLength(0);
    expect(ORDER_STATUS_TRANSITIONS[OrderStatus.CANCELLED]).toHaveLength(0);
  });

  it("keeps ADMIN_SHIPMENT_TRANSITIONS isolated from payment states (RULES §12 & §15)", () => {
    for (const from of allStatuses) {
      expect(canAdminTransition(from, OrderStatus.ORDER_PLACED)).toBe(false);
      expect(canAdminTransition(from, OrderStatus.PAYMENT_PENDING)).toBe(false);
      expect(canAdminTransition(from, OrderStatus.PAYMENT_CONFIRMED)).toBe(false);
    }
    expect(canAdminTransition("UNKNOWN" as OrderStatus, OrderStatus.DELIVERED)).toBe(false);

    expect(ADMIN_SHIPMENT_TRANSITIONS[OrderStatus.ORDER_PLACED]).toEqual([]);
    expect(ADMIN_SHIPMENT_TRANSITIONS[OrderStatus.PAYMENT_PENDING]).toEqual([]);
    expect(ADMIN_SHIPMENT_TRANSITIONS[OrderStatus.COMPLETED]).toEqual([]);
    expect(ADMIN_SHIPMENT_TRANSITIONS[OrderStatus.CANCELLED]).toEqual([]);

    expect(canAdminTransition(OrderStatus.PAYMENT_CONFIRMED, OrderStatus.LOGISTICS_ASSIGNED)).toBe(
      true,
    );
    expect(canAdminTransition(OrderStatus.PREPARING, OrderStatus.LOGISTICS_ASSIGNED)).toBe(true);
    expect(canAdminTransition(OrderStatus.READY_FOR_PICKUP, OrderStatus.PICKED_UP)).toBe(true);
    expect(canAdminTransition(OrderStatus.LOGISTICS_ASSIGNED, OrderStatus.PICKED_UP)).toBe(true);
    expect(canAdminTransition(OrderStatus.PICKED_UP, OrderStatus.IN_TRANSIT)).toBe(true);
    expect(canAdminTransition(OrderStatus.IN_TRANSIT, OrderStatus.CUSTOMS)).toBe(true);
    expect(canAdminTransition(OrderStatus.IN_TRANSIT, OrderStatus.DELIVERED)).toBe(true);
    expect(canAdminTransition(OrderStatus.CUSTOMS, OrderStatus.DELIVERED)).toBe(true);
    expect(canAdminTransition(OrderStatus.DISPUTED, OrderStatus.COMPLETED)).toBe(true);
    expect(canAdminTransition(OrderStatus.DISPUTED, OrderStatus.CANCELLED)).toBe(true);
  });
});

describe("money", () => {
  it("multiplies without float drift", () => {
    expect(multiplyMoney("19.99", 3)).toBe("59.97");
  });

  it("formats with the given currency", () => {
    expect(formatMoney("1500", "NGN")).toContain("1,500.00");
    expect(formatMoney(1500, "INVALID")).toBe("INVALID 1500.00");
  });

  it("calculates indicative equivalent across currencies correctly", () => {
    const rates = { NGN: 1500, ZAR: 18, GHS: 15, USD: 1 };
    const toUsd = calculateIndicativeEquivalent(1500, "GHS", "USD", rates);
    expect(toUsd).not.toBeNull();
    expect(toUsd?.amountMinor).toBe(100);

    const toNgn = calculateIndicativeEquivalent(1500, "GHS", "NGN", rates);
    expect(toNgn).not.toBeNull();
    expect(toNgn?.amountMinor).toBe(150000);

    const same = calculateIndicativeEquivalent(1500, "GHS", "GHS", rates);
    expect(same).toBeNull();
  });

  describe("MoneySchema", () => {
    it("accepts non-negative safe integers and uppercases 3-letter currency codes", () => {
      expect(MoneySchema.parse({ amountMinor: 0, currency: "ngn" })).toEqual({
        amountMinor: 0,
        currency: "NGN",
      });
      expect(
        MoneySchema.parse({ amountMinor: Number.MAX_SAFE_INTEGER, currency: "USD" }),
      ).toEqual({
        amountMinor: Number.MAX_SAFE_INTEGER,
        currency: "USD",
      });
    });

    it("rejects negative amounts, floats, unsafe integers, and malformed currency codes", () => {
      expect(() => MoneySchema.parse({ amountMinor: -1, currency: "USD" })).toThrow();
      expect(() => MoneySchema.parse({ amountMinor: 12.5, currency: "USD" })).toThrow();
      expect(() =>
        MoneySchema.parse({ amountMinor: Number.MAX_SAFE_INTEGER + 1, currency: "USD" }),
      ).toThrow();
      expect(() => MoneySchema.parse({ amountMinor: 500, currency: "US" })).toThrow();
      expect(() => MoneySchema.parse({ amountMinor: 500, currency: "USDT" })).toThrow();
    });
  });

  describe("bigintToSafeInt", () => {
    it("converts safe bigint values including bounds", () => {
      expect(bigintToSafeInt(0n)).toBe(0);
      expect(bigintToSafeInt(5000n)).toBe(5000);
      expect(bigintToSafeInt(BigInt(Number.MAX_SAFE_INTEGER))).toBe(Number.MAX_SAFE_INTEGER);
      expect(bigintToSafeInt(BigInt(Number.MIN_SAFE_INTEGER))).toBe(Number.MIN_SAFE_INTEGER);
    });

    it("throws RangeError when bigint exceeds JS safe integer bounds", () => {
      expect(() => bigintToSafeInt(BigInt(Number.MAX_SAFE_INTEGER) + 1n)).toThrow(RangeError);
      expect(() => bigintToSafeInt(BigInt(Number.MIN_SAFE_INTEGER) - 1n)).toThrow(RangeError);
    });
  });

  describe("minorToDecimalString", () => {
    it("converts bigint and number minor units to exact decimal strings without float drift", () => {
      expect(minorToDecimalString(0n)).toBe("0.00");
      expect(minorToDecimalString(0)).toBe("0.00");
      expect(minorToDecimalString(5n)).toBe("0.05");
      expect(minorToDecimalString(50n)).toBe("0.50");
      expect(minorToDecimalString(5997n)).toBe("59.97");
      expect(minorToDecimalString(-505n)).toBe("-5.05");
      expect(minorToDecimalString(-5)).toBe("-0.05");
      expect(minorToDecimalString(900719925474099312n)).toBe("9007199254740993.12");
      expect(minorToDecimalString(150n, 0)).toBe("150");
      expect(minorToDecimalString(5n, 3)).toBe("0.005");
    });

    it("rejects non-safe-integer numbers and invalid exponents", () => {
      expect(() => minorToDecimalString(12.34)).toThrow(RangeError);
      expect(() => minorToDecimalString(Number.MAX_SAFE_INTEGER + 1)).toThrow(RangeError);
      expect(() => minorToDecimalString(100n, -1)).toThrow(RangeError);
      expect(() => minorToDecimalString(100n, 1.5)).toThrow(RangeError);
    });
  });

  describe("decimalStringToMinor", () => {
    it("parses exact decimal strings into BigInt minor units with zero float drift", () => {
      expect(decimalStringToMinor("0")).toBe(0n);
      expect(decimalStringToMinor("0.00")).toBe(0n);
      expect(decimalStringToMinor("0.05")).toBe(5n);
      expect(decimalStringToMinor("19.9")).toBe(1990n);
      expect(decimalStringToMinor("19.99")).toBe(1999n);
      expect(decimalStringToMinor("-5.05")).toBe(-505n);
      expect(decimalStringToMinor("+10.25")).toBe(1025n);
      expect(decimalStringToMinor("9007199254740993.12")).toBe(900719925474099312n);
      expect(decimalStringToMinor("0.1") + decimalStringToMinor("0.2")).toBe(30n);
      expect(minorToDecimalString(decimalStringToMinor("0.1") + decimalStringToMinor("0.2"))).toBe(
        "0.30",
      );
      expect(decimalStringToMinor("150", 0)).toBe(150n);
      expect(decimalStringToMinor("1.005", 3)).toBe(1005n);
    });

    it("rejects excess decimal precision, malformed strings, and invalid exponents", () => {
      expect(() => decimalStringToMinor("19.999", 2)).toThrow();
      expect(() => decimalStringToMinor("10.5", 0)).toThrow();
      expect(() => decimalStringToMinor("")).toThrow();
      expect(() => decimalStringToMinor(".")).toThrow();
      expect(() => decimalStringToMinor(".50")).toThrow();
      expect(() => decimalStringToMinor("10.")).toThrow();
      expect(() => decimalStringToMinor("abc")).toThrow();
      expect(() => decimalStringToMinor("1,500.00")).toThrow();
      expect(() => decimalStringToMinor("1e5")).toThrow();
      expect(() => decimalStringToMinor("10.00", -1)).toThrow(RangeError);
      expect(() => decimalStringToMinor(null as unknown as string)).toThrow(TypeError);
    });
  });

  describe("formatMinorMoney", () => {
    it("formats supported currencies and large BigInts accurately", () => {
      expect(formatMinorMoney(5000n, "USD")).toBe("$50.00");
      expect(formatMinorMoney(150000n, "NGN")).toContain("1,500.00");
      expect(formatMinorMoney(123450, "ZAR")).toContain("1,234.50");
      expect(formatMinorMoney(9999n, "GHS")).toContain("99.99");
      expect(formatMinorMoney(900719925474099312n, "USD")).toContain("9,007,199,254,740,993.12");
      expect(formatMinorMoney(150n, "JPY", 0)).toContain("150");
      expect(formatMinorMoney(5000n, "INVALID")).toBe("INVALID 50.00");
    });
  });
});

describe("ErrorCode registry", () => {
  it("uses unique SCREAMING_SNAKE_CASE key-value pairs and includes all expansion error codes", () => {
    const entries = Object.entries(ErrorCode);
    const values = entries.map(([, v]) => v);
    expect(new Set(values).size).toBe(values.length);

    for (const [key, value] of entries) {
      expect(key).toBe(value);
      expect(value).toMatch(/^[A-Z][A-Z0-9_]*$/);
    }

    const requiredNewCodes = [
      "CATEGORY_NOT_FOUND",
      "CATEGORY_SLUG_EXISTS",
      "MEASURE_UNIT_NOT_FOUND",
      "VEHICLE_TYPE_NOT_FOUND",
      "SETTING_NOT_FOUND",
      "SETTING_INVALID_VALUE",
      "MEDIA_NOT_FOUND",
      "MEDIA_INVALID_TYPE",
      "MEDIA_FILE_TOO_LARGE",
      "MEDIA_LIMIT_EXCEEDED",
      "MEDIA_ALREADY_ATTACHED",
      "MEDIA_FORBIDDEN",
      "SUBSCRIPTION_PLAN_NOT_FOUND",
      "SUBSCRIPTION_PLAN_INACTIVE",
      "SUBSCRIPTION_NOT_FOUND",
      "SUBSCRIPTION_ALREADY_ACTIVE",
      "SUBSCRIPTION_REQUIRED",
      "UNLOCK_QUOTA_EXHAUSTED",
      "UNLOCK_DAILY_FAIR_USE_BLOCKED",
      "UNLOCK_SELF_FORBIDDEN",
      "UNLOCK_TARGET_NOT_FOUND",
      "REQUIREMENT_NOT_FOUND",
      "REQUIREMENT_NOT_OPEN",
      "REQUIREMENT_CONTACT_LEAK_DETECTED",
      "REQUIREMENT_FORBIDDEN",
      "REQUIREMENT_CANNOT_RENEW",
      "BID_NOT_FOUND",
      "BID_EXPIRED",
      "BID_ALREADY_EXISTS",
      "BID_NOT_SUBMITTED",
      "BID_ALREADY_ACCEPTED",
      "BID_FORBIDDEN",
      "ORDER_ACTOR_FORBIDDEN",
      "LOGISTICS_PROFILE_NOT_FOUND",
      "LOGISTICS_PROVIDER_NOT_APPROVED",
      "LOGISTICS_CORRIDOR_MISMATCH",
      "LOGISTICS_ASSIGNMENT_WINDOW_ACTIVE",
      "LOGISTICS_ASSIGNMENT_NOT_FOUND",
      "TICKET_NOT_FOUND",
      "TICKET_TARGET_REQUIRED",
      "TICKET_INVALID_REASON",
      "TICKET_ALREADY_CLOSED",
      "TICKET_FORBIDDEN",
      "NOTIFICATION_NOT_FOUND",
    ];

    for (const code of requiredNewCodes) {
      expect(ErrorCode[code as keyof typeof ErrorCode]).toBe(code);
    }

    // Existing core codes preserved
    expect(ErrorCode.AUTH_INVALID_CREDENTIALS).toBe("AUTH_INVALID_CREDENTIALS");
    expect(ErrorCode.ORDER_CROSS_CURRENCY_REJECTED).toBe("ORDER_CROSS_CURRENCY_REJECTED");
    expect(ErrorCode.LEDGER_IMMUTABLE_RECORD).toBe("LEDGER_IMMUTABLE_RECORD");
  });
});
