import { KybStatus } from "@afritrade/shared";
import { rankLogisticsProviders, type RankableLogisticsProvider } from "./provider-ranking";

describe("rankLogisticsProviders (pure ranking function)", () => {
  const NG = "c-ng";
  const GH = "c-gh";
  const ZA = "c-za";

  const makeProvider = (
    overrides: Partial<RankableLogisticsProvider> & { id: string; name: string },
  ): RankableLogisticsProvider => ({
    isActive: true,
    isAdminCurated: false,
    businessProfile: { kybStatus: KybStatus.APPROVED, userId: `u-${overrides.id}` },
    corridors: [],
    fleet: [],
    completedShipmentsOnCorridor: 0,
    confirmedComplaintCount: 0,
    ...overrides,
  });

  it("filters out inactive providers and non-curated providers without APPROVED KYB", () => {
    const providers: RankableLogisticsProvider[] = [
      makeProvider({ id: "p-inactive", name: "Inactive", isActive: false }),
      makeProvider({
        id: "p-curated-inactive",
        name: "Inactive Curated",
        isActive: false,
        isAdminCurated: true,
        businessProfile: null,
      }),
      makeProvider({
        id: "p-pending",
        name: "Pending KYB",
        businessProfile: { kybStatus: KybStatus.PENDING },
      }),
      makeProvider({
        id: "p-rejected",
        name: "Rejected KYB",
        businessProfile: { kybStatus: KybStatus.REJECTED },
      }),
      makeProvider({
        id: "p-no-bp",
        name: "Unverified No Profile",
        isAdminCurated: false,
        businessProfile: null,
      }),
      makeProvider({
        id: "p-curated",
        name: "Admin Curated",
        isAdminCurated: true,
        businessProfile: null,
      }),
      makeProvider({
        id: "p-approved",
        name: "Self Registered Approved",
        isAdminCurated: false,
        businessProfile: { kybStatus: KybStatus.APPROVED },
      }),
    ];

    const ranked = rankLogisticsProviders(providers, {
      originCountryId: NG,
      destinationCountryId: GH,
    });

    expect(ranked.map((r) => r.provider.id)).toEqual(["p-curated", "p-approved"]);
  });

  it("awards +50 for matching active origin -> destination corridor and ignores reverse or inactive corridors", () => {
    const providers: RankableLogisticsProvider[] = [
      makeProvider({
        id: "p-match",
        name: "Direct Corridor",
        corridors: [{ originCountryId: NG, destinationCountryId: GH, isActive: true }],
      }),
      makeProvider({
        id: "p-reverse",
        name: "Reverse Corridor Only",
        corridors: [{ originCountryId: GH, destinationCountryId: NG, isActive: true }],
      }),
      makeProvider({
        id: "p-inactive-corridor",
        name: "Inactive Corridor",
        corridors: [{ originCountryId: NG, destinationCountryId: GH, isActive: false }],
      }),
      makeProvider({
        id: "p-other-corridor",
        name: "Other Corridor",
        corridors: [{ originCountryId: ZA, destinationCountryId: GH, isActive: true }],
      }),
    ];

    const ranked = rankLogisticsProviders(providers, {
      originCountryId: NG,
      destinationCountryId: GH,
    });

    expect(ranked[0]).toMatchObject({
      provider: expect.objectContaining({ id: "p-match" }),
      corridorMatched: true,
      matchScore: 50,
      matchDetails: expect.objectContaining({
        corridorMatched: true,
        corridorPoints: 50,
      }),
    });

    for (const nonMatch of ranked.slice(1)) {
      expect(nonMatch.corridorMatched).toBe(false);
      expect(nonMatch.matchScore).toBe(0);
    }
  });

  it("awards +25 for vehicleFit when FleetEntry has quantity > 0 and maxPayloadKg >= requiredPayloadKg", () => {
    const providers: RankableLogisticsProvider[] = [
      makeProvider({
        id: "p-fits",
        name: "Heavy Truck",
        fleet: [{ vehicleTypeId: "vt-truck", quantity: 2, maxPayloadKg: 20_000 }],
      }),
      makeProvider({
        id: "p-too-small",
        name: "Mini Van",
        fleet: [{ vehicleTypeId: "vt-van", quantity: 5, maxPayloadKg: 3_500 }],
      }),
      makeProvider({
        id: "p-zero-qty",
        name: "Zero Quantity",
        fleet: [{ vehicleTypeId: "vt-truck", quantity: 0, maxPayloadKg: 30_000 }],
      }),
      makeProvider({
        id: "p-no-fleet",
        name: "No Fleet",
        fleet: [],
      }),
    ];

    const rankedWithWeight = rankLogisticsProviders(providers, {
      originCountryId: NG,
      destinationCountryId: GH,
      requiredPayloadKg: 10_000,
    });

    expect(rankedWithWeight.find((r) => r.provider.id === "p-fits")!.matchScore).toBe(25);
    expect(rankedWithWeight.find((r) => r.provider.id === "p-too-small")!.matchScore).toBe(0);
    expect(rankedWithWeight.find((r) => r.provider.id === "p-zero-qty")!.matchScore).toBe(0);
    expect(rankedWithWeight.find((r) => r.provider.id === "p-no-fleet")!.matchScore).toBe(0);

    // When requiredPayloadKg is omitted, defaults to 0 so any quantity > 0 vehicle fits (+25)
    const rankedDefaultWeight = rankLogisticsProviders(providers, {
      originCountryId: NG,
      destinationCountryId: GH,
    });
    expect(rankedDefaultWeight.find((r) => r.provider.id === "p-too-small")!.matchScore).toBe(25);
    expect(rankedDefaultWeight.find((r) => r.provider.id === "p-zero-qty")!.matchScore).toBe(0);
    expect(rankedDefaultWeight.find((r) => r.provider.id === "p-no-fleet")!.matchScore).toBe(0);
  });

  it("computes capped trackRecord: min(25, completed*5) - min(25, complaints*10) and sorts descending", () => {
    const providers: RankableLogisticsProvider[] = [
      makeProvider({
        id: "p-perfect",
        name: "Perfect Track Record",
        corridors: [{ originCountryId: NG, destinationCountryId: GH, isActive: true }],
        fleet: [{ quantity: 3, maxPayloadKg: 30_000 }],
        completedShipmentsOnCorridor: 8, // min(25, 40) = 25
        confirmedComplaintCount: 0, // min(25, 0) = 0
      }),
      makeProvider({
        id: "p-penalized",
        name: "Penalized Corridor Match",
        corridors: [{ originCountryId: NG, destinationCountryId: GH, isActive: true }],
        fleet: [{ quantity: 1, maxPayloadKg: 15_000 }],
        completedShipmentsOnCorridor: 2, // 10
        confirmedComplaintCount: 4, // min(25, 40) = 25 -> net -15
      }),
      makeProvider({
        id: "p-mid",
        name: "Steady Off-Corridor",
        corridors: [],
        fleet: [{ quantity: 4, maxPayloadKg: 20_000 }],
        completedShipmentsOnCorridor: 3, // 15
        confirmedComplaintCount: 1, // 10 -> net +5
      }),
    ];

    const ranked = rankLogisticsProviders(providers, {
      originCountryId: NG,
      destinationCountryId: GH,
      requiredPayloadKg: 10_000,
    });

    expect(ranked.map((r) => [r.provider.id, r.matchScore, r.corridorMatched])).toEqual([
      ["p-perfect", 100, true], // 50 + 25 + 25
      ["p-penalized", 60, true], // 50 + 25 + (10 - 25)
      ["p-mid", 30, false], // 0 + 25 + (15 - 10)
    ]);

    expect(ranked[1]!.matchDetails).toEqual({
      corridorMatched: true,
      corridorPoints: 50,
      vehicleFit: true,
      vehicleFitPoints: 25,
      requiredPayloadKg: 10_000,
      completedShipmentsOnCorridor: 2,
      confirmedComplaintCount: 4,
      completedPoints: 10,
      complaintPenalty: 25,
      trackRecordPoints: -15,
    });
  });

  it("handles negative total scores and does not mutate input array", () => {
    const providers: RankableLogisticsProvider[] = [
      makeProvider({
        id: "p-complaints",
        name: "Many Complaints",
        completedShipmentsOnCorridor: 0,
        confirmedComplaintCount: 2, // -20
      }),
      makeProvider({
        id: "p-clean",
        name: "Clean",
        completedShipmentsOnCorridor: 1, // +5
      }),
    ];

    const snapshot = providers.map((p) => p.id);
    const ranked = rankLogisticsProviders(providers, {
      originCountryId: NG,
      destinationCountryId: GH,
    });

    expect(providers.map((p) => p.id)).toEqual(snapshot);
    expect(ranked.map((r) => [r.provider.id, r.matchScore])).toEqual([
      ["p-clean", 5],
      ["p-complaints", -20],
    ]);
  });
});
