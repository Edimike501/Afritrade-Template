import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from "@nestjs/common";
import {
  AssignmentStatus,
  ErrorCode,
  KybStatus,
  NOTIFICATION_TYPES,
  OrderStatus,
  Role,
  TicketStatus,
} from "@afritrade/shared";
import { ROLES_KEY } from "../../common/decorators/roles.decorator";
import { PrismaService } from "../../prisma/prisma.service";
import { GeoService } from "../geo/geo.service";
import { SettingsService } from "../settings/settings.service";
import {
  AssignLogisticsProviderDto,
  LogisticsShipmentStatusUpdateDto,
  LogisticsSuggestionsQueryDto,
  RespondLogisticsAssignmentDto,
  UpdatePartnerDto,
  UpdateShipmentDto,
  UpsertCorridorsDto,
  UpsertFleetDto,
  UpsertLogisticsPartnerDto,
  UpsertLogisticsProfileDto,
} from "./dto/logistics.dto";
import { LogisticsController } from "./logistics.controller";
import { LogisticsService } from "./logistics.service";

describe("LogisticsService & LogisticsController", () => {
  let service: LogisticsService;
  let controller: LogisticsController;
  let prisma: any;
  let geo: {
    requireCountry: jest.Mock;
    requireVehicleType: jest.Mock;
  };
  let settings: {
    get: jest.Mock;
  };

  const countryNg = { id: "11111111-1111-4111-8111-111111111101", isoCode: "NG", name: "Nigeria" };
  const countryGh = { id: "11111111-1111-4111-8111-111111111102", isoCode: "GH", name: "Ghana" };
  const countryZa = { id: "11111111-1111-4111-8111-111111111103", isoCode: "ZA", name: "South Africa" };
  const vehicleTruckId = "22222222-2222-4222-8222-222222222201";
  const vehicleVanId = "22222222-2222-4222-8222-222222222202";

  const providerId1 = "33333333-3333-4333-8333-333333333301";
  const providerId2 = "33333333-3333-4333-8333-333333333302";
  const orderId1 = "44444444-4444-4444-8444-444444444401";
  const shipmentId1 = "55555555-5555-4555-8555-555555555501";
  const assignmentId1 = "66666666-6666-4666-8666-666666666601";
  const adminId = "77777777-7777-4777-8777-777777777701";
  const supplierUserId = "88888888-8888-4888-8888-888888888801";
  const supplierProfileId = "88888888-8888-4888-8888-888888888802";
  const buyerUserId = "99999999-9999-4999-8999-999999999901";
  const logisticsUserId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

  beforeEach(() => {
    prisma = {
      logisticsProviderProfile: {
        findMany: jest.fn().mockResolvedValue([]),
        findUnique: jest.fn(),
        findFirst: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        upsert: jest.fn(),
      },
      logisticsCorridor: {
        deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
        createMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
      fleetEntry: {
        deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
        createMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
      businessProfile: {
        findUnique: jest.fn(),
      },
      order: {
        findUnique: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      shipment: {
        findMany: jest.fn().mockResolvedValue([]),
        findUnique: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      shipmentAssignment: {
        findUnique: jest.fn(),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        create: jest.fn(),
        update: jest.fn(),
      },
      shipmentEvent: {
        create: jest.fn(),
      },
      supportTicket: {
        findMany: jest.fn().mockResolvedValue([]),
      },
      notification: {
        create: jest.fn().mockResolvedValue({ id: "notif-1" }),
      },
      user: {
        findMany: jest.fn().mockResolvedValue([{ id: adminId }]),
      },
      adminAuditLog: {
        create: jest.fn(),
      },
      $transaction: jest.fn((cb: (tx: any) => any) => cb(prisma)),
    };

    geo = {
      requireCountry: jest.fn().mockImplementation(async (code: string) => {
        const upper = code.toUpperCase();
        if (upper === "NG") return countryNg;
        if (upper === "GH") return countryGh;
        if (upper === "ZA") return countryZa;
        throw new NotFoundException({
          code: ErrorCode.GEO_COUNTRY_NOT_FOUND,
          message: `Country ${code} not found`,
        });
      }),
      requireVehicleType: jest.fn().mockImplementation(async (id: string) => {
        if (id === vehicleTruckId) return { id: vehicleTruckId, code: "TRUCK", label: "Heavy Truck" };
        if (id === vehicleVanId) return { id: vehicleVanId, code: "VANAGON", label: "Cargo Van" };
        throw new NotFoundException({
          code: ErrorCode.VEHICLE_TYPE_NOT_FOUND,
          message: `Vehicle type ${id} not found`,
        });
      }),
    };

    settings = {
      get: jest.fn().mockResolvedValue(48),
    };

    service = new LogisticsService(
      prisma as unknown as PrismaService,
      geo as unknown as GeoService,
      settings as unknown as SettingsService,
    );
    controller = new LogisticsController(service);
  });

  describe("DTO bindings & Controller route role metadata", () => {
    it("binds all logistics DTOs to canonical @afritrade/shared Zod schemas", () => {
      expect(
        UpsertLogisticsPartnerDto.schema.safeParse({
          name: "Curated Freight",
          countryCoverage: ["NG", "GH"],
        }).success,
      ).toBe(true);
      expect(UpdatePartnerDto.schema.safeParse({ isActive: false }).success).toBe(true);
      expect(
        UpsertLogisticsProfileDto.schema.safeParse({ name: "AfriHaul" }).success,
      ).toBe(true);
      expect(
        UpsertCorridorsDto.schema.safeParse({
          corridors: [{ originCountryCode: "ng", destinationCountryCode: "gh" }],
        }).success,
      ).toBe(true);
      expect(
        UpsertFleetDto.schema.safeParse({
          entries: [{ vehicleTypeId: vehicleTruckId, quantity: 3, maxPayloadKg: 25000 }],
        }).success,
      ).toBe(true);
      expect(
        AssignLogisticsProviderDto.schema.safeParse({ providerId: providerId1 }).success,
      ).toBe(true);
      expect(
        RespondLogisticsAssignmentDto.schema.safeParse({ decision: "ACCEPTED" }).success,
      ).toBe(true);
      expect(
        LogisticsShipmentStatusUpdateDto.schema.safeParse({ status: OrderStatus.IN_TRANSIT }).success,
      ).toBe(true);
      expect(
        UpdateShipmentDto.schema.safeParse({
          status: OrderStatus.LOGISTICS_ASSIGNED,
          providerId: providerId1,
          notes: "Admin override",
        }).success,
      ).toBe(true);
      expect(
        LogisticsSuggestionsQueryDto.schema.safeParse({ requiredPayloadKg: "5000" }).success,
      ).toBe(true);
    });

    it("enforces @Roles metadata on every LogisticsController endpoint", () => {
      for (const method of [
        "list",
        "create",
        "update",
        "assignByAdmin",
        "updateShipment",
      ] as const) {
        expect(Reflect.getMetadata(ROLES_KEY, (LogisticsController.prototype as any)[method])).toEqual([
          Role.ADMIN,
        ]);
      }

      expect(
        Reflect.getMetadata(ROLES_KEY, LogisticsController.prototype.getSuggestions),
      ).toEqual([Role.SUPPLIER, Role.ADMIN]);

      expect(
        Reflect.getMetadata(ROLES_KEY, LogisticsController.prototype.assignBySupplier),
      ).toEqual([Role.SUPPLIER]);

      for (const method of [
        "getMyProfile",
        "upsertMyProfile",
        "upsertMyCorridors",
        "upsertMyFleet",
        "listMyShipments",
        "respondToAssignment",
        "updateProviderShipmentStatus",
      ] as const) {
        expect(Reflect.getMetadata(ROLES_KEY, (LogisticsController.prototype as any)[method])).toEqual([
          Role.LOGISTICS,
        ]);
      }
    });
  });

  describe("Admin Curated Partners CRUD (LogisticsProviderProfile + LogisticsCorridor + AdminAuditLog)", () => {
    it("lists curated logistics partners with derived countryCoverage", async () => {
      prisma.logisticsProviderProfile.findMany.mockResolvedValue([
        {
          id: providerId1,
          name: "PanAfrica Haulage",
          isAdminCurated: true,
          isActive: true,
          corridors: [
            {
              id: "cor-1",
              originCountryId: countryNg.id,
              destinationCountryId: countryGh.id,
              origin: countryNg,
              destination: countryGh,
              isActive: true,
            },
          ],
          fleet: [],
        },
      ]);

      const partners = await controller.list();
      expect(prisma.logisticsProviderProfile.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { isAdminCurated: true },
        }),
      );
      expect(partners).toHaveLength(1);
      expect(partners[0]!.countryCoverage).toEqual(["GH", "NG"]);
    });

    it("creates curated partner, syncs LogisticsCorridor rows via GeoService inside $transaction, and writes AdminAuditLog", async () => {
      const createdPartner = {
        id: providerId1,
        name: "West Coast Cargo",
        contactEmail: "ops@westcoast.africa",
        contactPhone: "+234800000",
        notes: "Cross-border",
        isAdminCurated: true,
        isActive: true,
      };
      prisma.logisticsProviderProfile.create.mockResolvedValue(createdPartner);
      prisma.logisticsProviderProfile.findUnique.mockResolvedValue({
        ...createdPartner,
        corridors: [
          { origin: countryNg, destination: countryGh, isActive: true },
          { origin: countryGh, destination: countryNg, isActive: true },
        ],
        fleet: [],
      });

      const result = await controller.create(
        { sub: adminId, role: Role.ADMIN },
        {
          name: "West Coast Cargo",
          countryCoverage: ["ng", "gh"],
          contactEmail: "ops@westcoast.africa",
          contactPhone: "+234800000",
          notes: "Cross-border",
        } as any,
      );

      expect(geo.requireCountry).toHaveBeenCalledWith("NG");
      expect(geo.requireCountry).toHaveBeenCalledWith("GH");
      expect(prisma.$transaction).toHaveBeenCalledTimes(1);
      expect(prisma.logisticsProviderProfile.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          name: "West Coast Cargo",
          isAdminCurated: true,
          isActive: true,
        }),
      });
      expect(prisma.logisticsCorridor.createMany).toHaveBeenCalledWith({
        data: [
          {
            providerId: providerId1,
            originCountryId: countryNg.id,
            destinationCountryId: countryGh.id,
            isActive: true,
          },
          {
            providerId: providerId1,
            originCountryId: countryGh.id,
            destinationCountryId: countryNg.id,
            isActive: true,
          },
        ],
      });
      expect(prisma.adminAuditLog.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          adminId,
          action: "CREATE_LOGISTICS_PARTNER",
          targetType: "LogisticsProviderProfile",
          targetId: providerId1,
        }),
      });
      expect(result.countryCoverage).toEqual(["GH", "NG"]);
    });

    it("updates curated partner, replaces corridors if countryCoverage provided, and writes AdminAuditLog", async () => {
      prisma.logisticsProviderProfile.findUnique
        .mockResolvedValueOnce({ id: providerId1, name: "Old", isAdminCurated: true })
        .mockResolvedValueOnce({
          id: providerId1,
          name: "Renamed Partner",
          isAdminCurated: true,
          isActive: true,
          corridors: [
            { origin: countryNg, destination: countryZa, isActive: true },
            { origin: countryZa, destination: countryNg, isActive: true },
          ],
          fleet: [],
        });
      prisma.logisticsProviderProfile.update.mockResolvedValue({
        id: providerId1,
        name: "Renamed Partner",
      });

      const updated = await controller.update(
        { sub: adminId, role: Role.ADMIN },
        providerId1,
        { name: "Renamed Partner", countryCoverage: ["NG", "ZA"] } as any,
      );

      expect(prisma.logisticsCorridor.deleteMany).toHaveBeenCalledWith({
        where: { providerId: providerId1 },
      });
      expect(prisma.logisticsCorridor.createMany).toHaveBeenCalledWith({
        data: [
          {
            providerId: providerId1,
            originCountryId: countryNg.id,
            destinationCountryId: countryZa.id,
            isActive: true,
          },
          {
            providerId: providerId1,
            originCountryId: countryZa.id,
            destinationCountryId: countryNg.id,
            isActive: true,
          },
        ],
      });
      expect(prisma.adminAuditLog.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          adminId,
          action: "UPDATE_LOGISTICS_PARTNER",
          targetId: providerId1,
        }),
      });
      expect(updated.countryCoverage).toEqual(["NG", "ZA"]);
    });

    it("throws LOGISTICS_PARTNER_NOT_FOUND when updating unknown or non-curated partner", async () => {
      prisma.logisticsProviderProfile.findUnique.mockResolvedValue(null);
      await expect(
        service.updatePartner("missing-id", adminId, { name: "X" }),
      ).rejects.toMatchObject({
        response: expect.objectContaining({ code: ErrorCode.LOGISTICS_PARTNER_NOT_FOUND }),
      });
    });
  });

  describe("Logistics Provider Self-Onboarding & Fleet (@Roles(Role.LOGISTICS))", () => {
    it("GET /logistics/profile/me returns profile with corridors, fleet, and businessProfile.kybStatus", async () => {
      prisma.logisticsProviderProfile.findFirst.mockResolvedValue({
        id: providerId1,
        name: "AfriHaul",
        isAdminCurated: false,
        isActive: true,
        businessProfile: {
          id: "bp-log",
          userId: logisticsUserId,
          businessName: "AfriHaul Ltd",
          kybStatus: KybStatus.APPROVED,
        },
        corridors: [
          {
            id: "cor-1",
            originCountryId: countryNg.id,
            destinationCountryId: countryGh.id,
            origin: countryNg,
            destination: countryGh,
            isActive: true,
          },
        ],
        fleet: [
          {
            id: "fl-1",
            vehicleTypeId: vehicleTruckId,
            quantity: 5,
            maxPayloadKg: 30_000,
            vehicleType: { id: vehicleTruckId, code: "TRUCK", label: "Heavy Truck" },
          },
        ],
      });

      const res = await controller.getMyProfile({ sub: logisticsUserId, role: Role.LOGISTICS });
      expect(res.name).toBe("AfriHaul");
      expect(res.businessProfile?.kybStatus).toBe(KybStatus.APPROVED);
      expect(res.corridors).toHaveLength(1);
      expect(res.fleet).toHaveLength(1);
    });

    it("GET /logistics/profile/me throws LOGISTICS_PROFILE_NOT_FOUND when profile does not exist", async () => {
      prisma.logisticsProviderProfile.findFirst.mockResolvedValue(null);
      await expect(service.getMyProfile(logisticsUserId)).rejects.toMatchObject({
        response: expect.objectContaining({ code: ErrorCode.LOGISTICS_PROFILE_NOT_FOUND }),
      });
    });

    it("PUT /logistics/profile/me upserts logistics profile operational info", async () => {
      prisma.businessProfile.findUnique.mockResolvedValue({
        id: "bp-log",
        userId: logisticsUserId,
        kybStatus: KybStatus.PENDING,
      });
      prisma.logisticsProviderProfile.upsert.mockResolvedValue({
        id: providerId1,
        businessProfileId: "bp-log",
        name: "AfriHaul Express",
        contactEmail: "dispatch@afrihaul.africa",
        contactPhone: "+2348001234",
        notes: "24/7 dispatch",
        isAdminCurated: false,
        isActive: true,
        businessProfile: { id: "bp-log", kybStatus: KybStatus.PENDING },
        corridors: [],
        fleet: [],
      });

      const res = await controller.upsertMyProfile(
        { sub: logisticsUserId, role: Role.LOGISTICS },
        {
          name: "AfriHaul Express",
          contactEmail: "dispatch@afrihaul.africa",
          contactPhone: "+2348001234",
          notes: "24/7 dispatch",
        } as any,
      );

      expect(prisma.logisticsProviderProfile.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { businessProfileId: "bp-log" },
          update: expect.objectContaining({
            name: "AfriHaul Express",
            contactEmail: "dispatch@afrihaul.africa",
          }),
        }),
      );
      expect(res.name).toBe("AfriHaul Express");
    });

    it("PUT /logistics/profile/me/corridors validates countries via GeoService and replaces rows inside $transaction", async () => {
      prisma.logisticsProviderProfile.findFirst.mockResolvedValue({ id: providerId1 });
      prisma.logisticsProviderProfile.findUnique.mockResolvedValue({
        id: providerId1,
        name: "AfriHaul",
        corridors: [{ origin: countryNg, destination: countryGh, isActive: true }],
        fleet: [],
        businessProfile: { kybStatus: KybStatus.APPROVED },
      });

      const res = await controller.upsertMyCorridors(
        { sub: logisticsUserId, role: Role.LOGISTICS },
        {
          corridors: [
            { originCountryCode: "NG", destinationCountryCode: "GH" },
            { originCountryCode: "ng", destinationCountryCode: "gh" }, // duplicate should dedup
          ],
        } as any,
      );

      expect(geo.requireCountry).toHaveBeenCalledWith("NG");
      expect(geo.requireCountry).toHaveBeenCalledWith("GH");
      expect(prisma.$transaction).toHaveBeenCalledTimes(1);
      expect(prisma.logisticsCorridor.deleteMany).toHaveBeenCalledWith({
        where: { providerId: providerId1 },
      });
      expect(prisma.logisticsCorridor.createMany).toHaveBeenCalledWith({
        data: [
          {
            providerId: providerId1,
            originCountryId: countryNg.id,
            destinationCountryId: countryGh.id,
            isActive: true,
          },
        ],
      });
      expect(res.corridors).toHaveLength(1);
    });

    it("PUT /logistics/profile/me/corridors rejects unknown country code with GEO_COUNTRY_NOT_FOUND", async () => {
      prisma.logisticsProviderProfile.findFirst.mockResolvedValue({ id: providerId1 });

      await expect(
        service.upsertMyCorridors(logisticsUserId, {
          corridors: [{ originCountryCode: "NG", destinationCountryCode: "XX" }],
        }),
      ).rejects.toMatchObject({
        response: expect.objectContaining({ code: ErrorCode.GEO_COUNTRY_NOT_FOUND }),
      });
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it("PUT /logistics/profile/me/fleet validates vehicleTypeId via GeoService and replaces FleetEntry rows inside $transaction", async () => {
      prisma.logisticsProviderProfile.findFirst.mockResolvedValue({ id: providerId1 });
      prisma.logisticsProviderProfile.findUnique.mockResolvedValue({
        id: providerId1,
        name: "AfriHaul",
        corridors: [],
        fleet: [
          {
            vehicleTypeId: vehicleTruckId,
            quantity: 4,
            maxPayloadKg: 30_000,
            vehicleType: { id: vehicleTruckId, code: "TRUCK" },
          },
        ],
        businessProfile: { kybStatus: KybStatus.APPROVED },
      });

      const res = await controller.upsertMyFleet(
        { sub: logisticsUserId, role: Role.LOGISTICS },
        {
          entries: [
            { vehicleTypeId: vehicleTruckId, quantity: 4, maxPayloadKg: 30_000 },
            { vehicleTypeId: vehicleVanId, quantity: 2, maxPayloadKg: 3_500 },
          ],
        } as any,
      );

      expect(geo.requireVehicleType).toHaveBeenCalledWith(vehicleTruckId);
      expect(geo.requireVehicleType).toHaveBeenCalledWith(vehicleVanId);
      expect(prisma.fleetEntry.deleteMany).toHaveBeenCalledWith({
        where: { providerId: providerId1 },
      });
      expect(prisma.fleetEntry.createMany).toHaveBeenCalledWith({
        data: [
          { providerId: providerId1, vehicleTypeId: vehicleTruckId, quantity: 4, maxPayloadKg: 30_000 },
          { providerId: providerId1, vehicleTypeId: vehicleVanId, quantity: 2, maxPayloadKg: 3_500 },
        ],
      });
      expect(res.fleet).toHaveLength(1);
    });

    it("PUT /logistics/profile/me/fleet rejects duplicate vehicleTypeId or unknown vehicleTypeId", async () => {
      prisma.logisticsProviderProfile.findFirst.mockResolvedValue({ id: providerId1 });

      await expect(
        service.upsertMyFleet(logisticsUserId, {
          entries: [
            { vehicleTypeId: vehicleTruckId, quantity: 1, maxPayloadKg: 1000 },
            { vehicleTypeId: vehicleTruckId, quantity: 2, maxPayloadKg: 2000 },
          ],
        }),
      ).rejects.toMatchObject({
        response: expect.objectContaining({ code: ErrorCode.VALIDATION_FAILED }),
      });

      await expect(
        service.upsertMyFleet(logisticsUserId, {
          entries: [{ vehicleTypeId: "99999999-9999-4999-8999-999999999999", quantity: 1, maxPayloadKg: 1000 }],
        }),
      ).rejects.toMatchObject({
        response: expect.objectContaining({ code: ErrorCode.VEHICLE_TYPE_NOT_FOUND }),
      });
    });
  });

  describe("Suggestions & 48h Window Seller-then-Admin Assignment", () => {
    const makeOrder = (overrides: any = {}) => ({
      id: orderId1,
      buyerId: buyerUserId,
      sellerId: supplierProfileId,
      status: OrderStatus.PAYMENT_CONFIRMED,
      updatedAt: new Date(Date.now() - 2 * 3_600_000), // 2 hours ago
      seller: {
        id: supplierProfileId,
        userId: supplierUserId,
        countryId: countryNg.id,
        businessName: "Lagos Agro",
      },
      buyer: { id: buyerUserId, countryId: countryGh.id },
      requirement: {
        id: "req-1",
        destinationCountryId: countryGh.id,
        quantity: 10,
        unit: { code: "TONNE" },
      },
      items: [],
      shipment: {
        id: shipmentId1,
        orderId: orderId1,
        providerId: null,
        status: OrderStatus.PAYMENT_CONFIRMED,
        assignmentDueAt: new Date(Date.now() + 46 * 3_600_000),
        updatedAt: new Date(Date.now() - 2 * 3_600_000),
        assignments: [],
      },
      ...overrides,
    });

    it("GET /orders/:id/logistics-suggestions verifies supplier ownership and partitions suggested vs others", async () => {
      prisma.order.findUnique.mockResolvedValue(makeOrder());
      prisma.businessProfile.findUnique.mockResolvedValue({ id: "other-supplier-bp" });

      await expect(
        service.getSuggestions(orderId1, "other-supplier-user", Role.SUPPLIER),
      ).rejects.toThrow(ForbiddenException);

      // Now owning supplier
      prisma.businessProfile.findUnique.mockResolvedValue({ id: supplierProfileId });
      prisma.logisticsProviderProfile.findMany.mockResolvedValue([
        {
          id: providerId1,
          name: "Corridor Match Pro",
          isActive: true,
          isAdminCurated: false,
          businessProfile: { userId: logisticsUserId, kybStatus: KybStatus.APPROVED },
          corridors: [{ originCountryId: countryNg.id, destinationCountryId: countryGh.id, isActive: true }],
          fleet: [{ vehicleTypeId: vehicleTruckId, quantity: 3, maxPayloadKg: 25_000 }],
        },
        {
          id: providerId2,
          name: "Southern Freight Only",
          isActive: true,
          isAdminCurated: true,
          businessProfile: null,
          corridors: [{ originCountryId: countryZa.id, destinationCountryId: countryGh.id, isActive: true }],
          fleet: [],
        },
        {
          id: "p-pending",
          name: "Unapproved Provider",
          isActive: true,
          isAdminCurated: false,
          businessProfile: { userId: "u-pend", kybStatus: KybStatus.PENDING },
          corridors: [{ originCountryId: countryNg.id, destinationCountryId: countryGh.id, isActive: true }],
          fleet: [],
        },
      ]);
      prisma.shipment.findMany.mockResolvedValue([
        {
          providerId: providerId1,
          order: {
            seller: { countryId: countryNg.id },
            buyer: { countryId: countryGh.id },
            requirement: { destinationCountryId: countryGh.id },
          },
        },
      ]);
      prisma.supportTicket.findMany.mockResolvedValue([
        {
          id: "t-1",
          reportedUserId: logisticsUserId,
          shipment: { providerId: providerId1 }, // same ticket referencing both shouldn't double-count
        },
      ]);

      const res = await controller.getSuggestions(
        { sub: supplierUserId, role: Role.SUPPLIER },
        orderId1,
        {},
      );

      expect(res.suggested).toHaveLength(1);
      expect(res.suggested[0]!.provider.id).toBe(providerId1);
      expect(res.suggested[0]!.corridorMatched).toBe(true);
      // 50 (corridor) + 25 (10 TONNE = 10000kg <= 25000kg) + (5 - 10) = 70
      expect(res.suggested[0]!.matchScore).toBe(70);
      expect(res.others).toHaveLength(1);
      expect(res.others[0]!.provider.id).toBe(providerId2);
      expect(res.assignmentDueAt).toBeTruthy();
    });

    it("computes assignmentDueAt lazily from shipment.updatedAt / order.updatedAt + 48h when assignmentDueAt is null", async () => {
      const updatedAt = new Date("2026-11-20T00:00:00.000Z");
      prisma.order.findUnique.mockResolvedValue(
        makeOrder({
          updatedAt,
          shipment: {
            id: shipmentId1,
            orderId: orderId1,
            status: OrderStatus.PAYMENT_CONFIRMED,
            assignmentDueAt: null,
            updatedAt,
            assignments: [],
          },
        }),
      );

      const res = await controller.getSuggestions(
        { sub: adminId, role: Role.ADMIN },
        orderId1,
        {},
      );

      expect(settings.get).toHaveBeenCalledWith("logistics.assignment_window_hours");
      expect(res.assignmentDueAt).toBe("2026-11-22T00:00:00.000Z");
    });

    it("allows seller to pick an off-suggestion approved provider anytime after PAYMENT_CONFIRMED and replaces active assignment", async () => {
      prisma.order.findUnique.mockResolvedValue(
        makeOrder({
          status: OrderStatus.READY_FOR_PICKUP,
          shipment: {
            id: shipmentId1,
            orderId: orderId1,
            status: OrderStatus.READY_FOR_PICKUP,
            assignmentDueAt: new Date(Date.now() + 40 * 3_600_000),
            assignments: [{ id: "old-assign", status: AssignmentStatus.ACTIVE }],
          },
        }),
      );
      prisma.businessProfile.findUnique.mockResolvedValue({ id: supplierProfileId });
      prisma.logisticsProviderProfile.findUnique.mockResolvedValue({
        id: providerId2,
        name: "Off-Corridor Provider",
        isActive: true,
        isAdminCurated: false,
        businessProfile: { userId: logisticsUserId, kybStatus: KybStatus.APPROVED },
        corridors: [{ originCountryId: countryZa.id, destinationCountryId: countryGh.id, isActive: true }],
        fleet: [],
      });
      prisma.shipmentAssignment.create.mockResolvedValue({
        id: assignmentId1,
        providerId: providerId2,
        status: AssignmentStatus.ACTIVE,
        wasSuggested: false,
        corridorMatched: false,
      });
      prisma.shipment.findUnique.mockResolvedValue({
        id: shipmentId1,
        providerId: providerId2,
        status: OrderStatus.LOGISTICS_ASSIGNED,
      });

      const res = await controller.assignBySupplier(
        { sub: supplierUserId, role: Role.SUPPLIER },
        orderId1,
        { providerId: providerId2, wasSuggested: false } as any,
      );

      expect(prisma.shipment.updateMany).toHaveBeenCalledWith({
        where: { id: shipmentId1, status: OrderStatus.READY_FOR_PICKUP },
        data: expect.objectContaining({
          providerId: providerId2,
          status: OrderStatus.LOGISTICS_ASSIGNED,
          lastUpdatedBy: supplierUserId,
        }),
      });
      expect(prisma.order.updateMany).toHaveBeenCalledWith({
        where: { id: orderId1, status: OrderStatus.READY_FOR_PICKUP },
        data: { status: OrderStatus.LOGISTICS_ASSIGNED },
      });
      expect(prisma.shipmentAssignment.updateMany).toHaveBeenCalledWith({
        where: { shipmentId: shipmentId1, status: AssignmentStatus.ACTIVE },
        data: { status: AssignmentStatus.REPLACED },
      });
      expect(prisma.shipmentAssignment.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          shipmentId: shipmentId1,
          providerId: providerId2,
          assignedById: supplierUserId,
          assignedByRole: Role.SUPPLIER,
          wasSuggested: false,
          corridorMatched: false,
          status: AssignmentStatus.ACTIVE,
        }),
      });
      expect(prisma.shipmentEvent.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          shipmentId: shipmentId1,
          status: OrderStatus.LOGISTICS_ASSIGNED,
          actorId: supplierUserId,
          actorRole: Role.SUPPLIER,
        }),
      });
      // Notifies BOTH buyer and self-registered provider with human-readable shipment context
      expect(prisma.notification.create).toHaveBeenCalledTimes(2);
      expect(prisma.notification.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          userId: buyerUserId,
          type: NOTIFICATION_TYPES.LOGISTICS_ASSIGNED,
          body: expect.not.stringContaining(shipmentId1),
        }),
      });
      const providerNotificationCall = prisma.notification.create.mock.calls.find(
        (call: any[]) => call[0]?.data?.userId === logisticsUserId,
      )?.[0]?.data;
      expect(providerNotificationCall).toBeDefined();
      expect(providerNotificationCall.type).toBe(NOTIFICATION_TYPES.LOGISTICS_ASSIGNED);
      expect(providerNotificationCall.title).toBe("New shipment assignment");
      expect(providerNotificationCall.body).not.toContain(shipmentId1);
      expect(providerNotificationCall.body).not.toContain(orderId1);
      expect(providerNotificationCall.body).toContain(`Order #${orderId1.slice(0, 8).toUpperCase()}`);
      expect(providerNotificationCall.payload).toEqual(
        expect.objectContaining({
          orderId: orderId1,
          shipmentId: shipmentId1,
          cargoSummary: expect.any(String),
        }),
      );
      expect(prisma.adminAuditLog.create).not.toHaveBeenCalled();
      const orderLookupArgs = prisma.order.findUnique.mock.calls[0]?.[0];
      expect(orderLookupArgs?.include?.items?.include?.product?.include).not.toHaveProperty("unit");
      expect(res.status).toBe(OrderStatus.LOGISTICS_ASSIGNED);
    });

    it("rejects admin assignment inside seller's 48h window with LOGISTICS_ASSIGNMENT_WINDOW_ACTIVE (both explicit and lazy assignmentDueAt)", async () => {
      // Case 1: explicit future assignmentDueAt
      prisma.order.findUnique.mockResolvedValueOnce(
        makeOrder({
          shipment: {
            id: shipmentId1,
            orderId: orderId1,
            status: OrderStatus.PAYMENT_CONFIRMED,
            assignmentDueAt: new Date(Date.now() + 10 * 3_600_000),
          },
        }),
      );

      await expect(
        controller.assignByAdmin(
          { sub: adminId, role: Role.ADMIN },
          orderId1,
          { providerId: providerId1 } as any,
        ),
      ).rejects.toMatchObject({
        response: expect.objectContaining({ code: ErrorCode.LOGISTICS_ASSIGNMENT_WINDOW_ACTIVE }),
      });

      // Case 2: assignmentDueAt === null and order updated 5 hours ago (< 48h)
      prisma.order.findUnique.mockResolvedValueOnce(
        makeOrder({
          updatedAt: new Date(Date.now() - 5 * 3_600_000),
          shipment: {
            id: shipmentId1,
            orderId: orderId1,
            status: OrderStatus.PAYMENT_CONFIRMED,
            assignmentDueAt: null,
            updatedAt: new Date(Date.now() - 5 * 3_600_000),
          },
        }),
      );

      await expect(
        service.assignProvider(orderId1, adminId, Role.ADMIN, { providerId: providerId1 }),
      ).rejects.toMatchObject({
        response: expect.objectContaining({ code: ErrorCode.LOGISTICS_ASSIGNMENT_WINDOW_ACTIVE }),
      });
    });

    it("allows admin assignment after 48h window expires and records AdminAuditLog", async () => {
      const fiftyHoursAgo = new Date(Date.now() - 50 * 3_600_000);
      prisma.order.findUnique.mockResolvedValue(
        makeOrder({
          updatedAt: fiftyHoursAgo,
          shipment: {
            id: shipmentId1,
            orderId: orderId1,
            status: OrderStatus.PAYMENT_CONFIRMED,
            assignmentDueAt: null,
            updatedAt: fiftyHoursAgo,
            assignments: [],
          },
        }),
      );
      prisma.logisticsProviderProfile.findUnique.mockResolvedValue({
        id: providerId1,
        name: "Curated Partner",
        isActive: true,
        isAdminCurated: true,
        businessProfile: null,
        corridors: [{ originCountryId: countryNg.id, destinationCountryId: countryGh.id, isActive: true }],
        fleet: [],
      });
      prisma.shipmentAssignment.create.mockResolvedValue({
        id: assignmentId1,
        providerId: providerId1,
        status: AssignmentStatus.ACTIVE,
      });
      prisma.shipment.findUnique.mockResolvedValue({
        id: shipmentId1,
        providerId: providerId1,
        status: OrderStatus.LOGISTICS_ASSIGNED,
      });

      await service.assignProvider(orderId1, adminId, Role.ADMIN, { providerId: providerId1 });

      expect(prisma.adminAuditLog.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          adminId,
          action: "ASSIGN_LOGISTICS_PROVIDER",
          targetType: "Shipment",
          targetId: shipmentId1,
        }),
      });
      // Curated partner has no businessProfile.userId, so only buyer is notified
      expect(prisma.notification.create).toHaveBeenCalledTimes(1);
    });

    it("rejects assigning an unapproved non-curated provider or unpaid order", async () => {
      prisma.order.findUnique.mockResolvedValueOnce(
        makeOrder({
          status: OrderStatus.ORDER_PLACED,
          shipment: { id: shipmentId1, status: OrderStatus.ORDER_PLACED },
        }),
      );
      prisma.businessProfile.findUnique.mockResolvedValue({ id: supplierProfileId });

      await expect(
        service.assignProvider(orderId1, supplierUserId, Role.SUPPLIER, { providerId: providerId1 }),
      ).rejects.toMatchObject({
        response: expect.objectContaining({ code: ErrorCode.SHIPMENT_INVALID_TRANSITION }),
      });

      prisma.order.findUnique.mockResolvedValueOnce(makeOrder());
      prisma.logisticsProviderProfile.findUnique.mockResolvedValueOnce({
        id: providerId1,
        name: "Pending KYB Carrier",
        isActive: true,
        isAdminCurated: false,
        businessProfile: { userId: logisticsUserId, kybStatus: KybStatus.PENDING },
      });

      await expect(
        service.assignProvider(orderId1, supplierUserId, Role.SUPPLIER, { providerId: providerId1 }),
      ).rejects.toMatchObject({
        response: expect.objectContaining({ code: ErrorCode.LOGISTICS_PROVIDER_NOT_APPROVED }),
      });
    });

    it("rejects admin assignment on unpaid ORDER_PLACED order with SHIPMENT_INVALID_TRANSITION even if >48h old", async () => {
      const fiftyHoursAgo = new Date(Date.now() - 50 * 3_600_000);
      prisma.order.findUnique.mockResolvedValue(
        makeOrder({
          status: OrderStatus.ORDER_PLACED,
          updatedAt: fiftyHoursAgo,
          shipment: {
            id: shipmentId1,
            status: OrderStatus.ORDER_PLACED,
            assignmentDueAt: null,
            updatedAt: fiftyHoursAgo,
          },
        }),
      );

      await expect(
        service.assignProvider(orderId1, adminId, Role.ADMIN, { providerId: providerId1 }),
      ).rejects.toMatchObject({
        response: expect.objectContaining({ code: ErrorCode.SHIPMENT_INVALID_TRANSITION }),
      });
    });

    it("resolves DIRECT order origin from seller and destination from buyer when requirement is absent", async () => {
      prisma.order.findUnique.mockResolvedValue(
        makeOrder({
          requirement: null,
          buyer: { id: buyerUserId, countryId: countryZa.id },
        }),
      );
      prisma.logisticsProviderProfile.findMany.mockResolvedValue([
        {
          id: providerId1,
          name: "NG-ZA Express",
          isActive: true,
          isAdminCurated: true,
          businessProfile: null,
          corridors: [{ originCountryId: countryNg.id, destinationCountryId: countryZa.id, isActive: true }],
          fleet: [],
        },
      ]);

      const res = await service.getSuggestions(orderId1, adminId, Role.ADMIN);
      expect(res.suggested).toHaveLength(1);
      expect(res.suggested[0]!.corridorMatched).toBe(true);
    });

    it("does NOT penalize carrier for a RESOLVED ticket targeting seller/buyer on the shipment, but penalizes null-reportedUserId shipment complaints", async () => {
      prisma.order.findUnique.mockResolvedValue(makeOrder());
      prisma.logisticsProviderProfile.findMany.mockResolvedValue([
        {
          id: providerId1,
          name: "Self Registered Carrier",
          isActive: true,
          isAdminCurated: false,
          businessProfile: { userId: logisticsUserId, kybStatus: KybStatus.APPROVED },
          corridors: [{ originCountryId: countryNg.id, destinationCountryId: countryGh.id, isActive: true }],
          fleet: [],
        },
        {
          id: providerId2,
          name: "Curated Carrier",
          isActive: true,
          isAdminCurated: true,
          businessProfile: null,
          corridors: [{ originCountryId: countryNg.id, destinationCountryId: countryGh.id, isActive: true }],
          fleet: [],
        },
      ]);
      prisma.supportTicket.findMany.mockResolvedValue([
        {
          // Ticket attached to shipmentId of providerId1, but reportedUserId is the SELLER!
          id: "t-seller-fault",
          reportedUserId: supplierUserId,
          shipment: { providerId: providerId1 },
        },
        {
          // Ticket attached to shipmentId of providerId1, reportedUserId is the BUYER!
          id: "t-buyer-fault",
          reportedUserId: buyerUserId,
          shipment: { providerId: providerId1 },
        },
        {
          // Shipment-level ticket with reportedUserId: null against admin-curated providerId2
          id: "t-curated-carrier",
          reportedUserId: null,
          shipment: { providerId: providerId2 },
        },
      ]);

      const res = await service.getSuggestions(orderId1, adminId, Role.ADMIN);
      const selfReg = res.suggested.find((r) => r.provider.id === providerId1)!;
      const curated = res.suggested.find((r) => r.provider.id === providerId2)!;

      expect(selfReg.matchDetails.confirmedComplaintCount).toBe(0);
      expect(selfReg.matchDetails.complaintPenalty).toBe(0);
      expect(selfReg.matchScore).toBe(50);

      expect(curated.matchDetails.confirmedComplaintCount).toBe(1);
      expect(curated.matchDetails.complaintPenalty).toBe(10);
      expect(curated.matchScore).toBe(40);
    });

    it("throws SHIPMENT_INVALID_TRANSITION when assignProvider encounters a concurrent shipment or order status change", async () => {
      prisma.order.findUnique.mockResolvedValue(makeOrder());
      prisma.businessProfile.findUnique.mockResolvedValue({ id: supplierProfileId });
      prisma.logisticsProviderProfile.findUnique.mockResolvedValue({
        id: providerId1,
        name: "Corridor Match Pro",
        isActive: true,
        isAdminCurated: true,
        businessProfile: null,
        corridors: [],
        fleet: [],
      });

      // Case 1: shipment.updateMany returns count 0
      prisma.shipment.updateMany.mockResolvedValueOnce({ count: 0 });
      await expect(
        service.assignProvider(orderId1, supplierUserId, Role.SUPPLIER, { providerId: providerId1 }),
      ).rejects.toMatchObject({
        response: expect.objectContaining({ code: ErrorCode.SHIPMENT_INVALID_TRANSITION }),
      });
      expect(prisma.shipmentAssignment.create).not.toHaveBeenCalled();
      expect(prisma.notification.create).not.toHaveBeenCalled();

      // Case 2: shipment.updateMany succeeds (1), order.updateMany returns count 0
      prisma.shipment.updateMany.mockResolvedValueOnce({ count: 1 });
      prisma.order.updateMany.mockResolvedValueOnce({ count: 0 });
      await expect(
        service.assignProvider(orderId1, supplierUserId, Role.SUPPLIER, { providerId: providerId1 }),
      ).rejects.toMatchObject({
        response: expect.objectContaining({ code: ErrorCode.SHIPMENT_INVALID_TRANSITION }),
      });
      expect(prisma.shipmentAssignment.create).not.toHaveBeenCalled();
    });
  });

  describe("Logistics Provider Shipment Console", () => {
    it("GET /logistics/shipments lists shipments assigned to the logged-in provider", async () => {
      prisma.logisticsProviderProfile.findFirst.mockResolvedValue({ id: providerId1 });
      prisma.shipment.findMany.mockResolvedValue([
        { id: shipmentId1, providerId: providerId1, status: OrderStatus.LOGISTICS_ASSIGNED },
      ]);

      const shipments = await controller.listMyShipments({
        sub: logisticsUserId,
        role: Role.LOGISTICS,
      });

      expect(prisma.logisticsProviderProfile.findFirst).toHaveBeenCalledWith({
        where: { businessProfile: { userId: logisticsUserId } },
        select: { id: true },
      });
      expect(prisma.shipment.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { providerId: providerId1 },
          include: expect.objectContaining({
            order: expect.objectContaining({
              include: expect.objectContaining({
                requirement: {
                  select: {
                    id: true,
                    title: true,
                    quantity: true,
                    destinationCity: true,
                    destinationCountry: true,
                    unit: true,
                  },
                },
              }),
            }),
          }),
        }),
      );
      expect(shipments).toHaveLength(1);
    });

    it("PATCH /logistics/shipments/:id/assignment handles ACCEPTED and DECLINED (clearing providerId and notifying seller + admin)", async () => {
      prisma.logisticsProviderProfile.findFirst.mockResolvedValue({
        id: providerId1,
        name: "AfriHaul",
      });
      prisma.shipment.findUnique.mockResolvedValue({
        id: shipmentId1,
        orderId: orderId1,
        providerId: providerId1,
        status: OrderStatus.LOGISTICS_ASSIGNED,
        order: {
          id: orderId1,
          buyerId: buyerUserId,
          seller: { id: supplierProfileId, userId: supplierUserId },
          items: [],
        },
        assignments: [
          {
            id: assignmentId1,
            providerId: providerId1,
            assignedById: supplierUserId,
            assignedByRole: Role.SUPPLIER,
            status: AssignmentStatus.ACTIVE,
          },
        ],
      });
      prisma.shipmentAssignment.findUnique.mockResolvedValue({
        id: assignmentId1,
        status: AssignmentStatus.DECLINED,
        respondedAt: new Date(),
      });

      const declined = await controller.respondToAssignment(
        { sub: logisticsUserId, role: Role.LOGISTICS },
        shipmentId1,
        { decision: "DECLINED", note: "Trucks fully booked" } as any,
      );

      expect(prisma.shipmentAssignment.updateMany).toHaveBeenCalledWith({
        where: { id: assignmentId1, status: AssignmentStatus.ACTIVE },
        data: { status: AssignmentStatus.DECLINED, respondedAt: expect.any(Date) },
      });
      expect(prisma.shipment.updateMany).toHaveBeenCalledWith({
        where: {
          id: shipmentId1,
          status: OrderStatus.LOGISTICS_ASSIGNED,
          providerId: providerId1,
        },
        data: { providerId: null, lastUpdatedBy: logisticsUserId },
      });
      expect(prisma.notification.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          userId: supplierUserId,
          type: NOTIFICATION_TYPES.LOGISTICS_ASSIGNMENT_RESPONSE,
        }),
      });
      expect(prisma.notification.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          userId: adminId,
          type: NOTIFICATION_TYPES.LOGISTICS_ASSIGNMENT_RESPONSE,
        }),
      });
      expect(declined.providerId).toBeNull();
    });

    it("PATCH /logistics/shipments/:id/assignment rejects when shipment left LOGISTICS_ASSIGNED (e.g. PICKED_UP or CANCELLED) and handles stale assignment races", async () => {
      prisma.logisticsProviderProfile.findFirst.mockResolvedValue({
        id: providerId1,
        name: "AfriHaul",
      });

      for (const nonAssignableStatus of [OrderStatus.PICKED_UP, OrderStatus.CANCELLED]) {
        prisma.shipment.findUnique.mockResolvedValueOnce({
          id: shipmentId1,
          orderId: orderId1,
          providerId: providerId1,
          status: nonAssignableStatus,
          assignments: [
            {
              id: assignmentId1,
              providerId: providerId1,
              status: AssignmentStatus.ACTIVE,
            },
          ],
        });

        await expect(
          service.respondToAssignment(shipmentId1, logisticsUserId, { decision: "DECLINED" }),
        ).rejects.toMatchObject({
          response: expect.objectContaining({ code: ErrorCode.SHIPMENT_INVALID_TRANSITION }),
        });
      }
      expect(prisma.$transaction).not.toHaveBeenCalled();

      // Stale assignment race: updateMany returns count 0
      prisma.shipment.findUnique.mockResolvedValueOnce({
        id: shipmentId1,
        orderId: orderId1,
        providerId: providerId1,
        status: OrderStatus.LOGISTICS_ASSIGNED,
        order: { id: orderId1, buyerId: buyerUserId, seller: { userId: supplierUserId }, items: [] },
        assignments: [
          {
            id: assignmentId1,
            providerId: providerId1,
            assignedById: supplierUserId,
            assignedByRole: Role.SUPPLIER,
            status: AssignmentStatus.ACTIVE,
          },
        ],
      });
      prisma.shipmentAssignment.updateMany.mockResolvedValueOnce({ count: 0 });
      await expect(
        service.respondToAssignment(shipmentId1, logisticsUserId, { decision: "ACCEPTED" }),
      ).rejects.toMatchObject({
        response: expect.objectContaining({ code: ErrorCode.LOGISTICS_ASSIGNMENT_NOT_FOUND }),
      });

      // Concurrent shipment mismatch on DECLINED: shipment.updateMany returns count 0
      prisma.shipment.findUnique.mockResolvedValueOnce({
        id: shipmentId1,
        orderId: orderId1,
        providerId: providerId1,
        status: OrderStatus.LOGISTICS_ASSIGNED,
        order: { id: orderId1, buyerId: buyerUserId, seller: { userId: supplierUserId }, items: [] },
        assignments: [
          {
            id: assignmentId1,
            providerId: providerId1,
            assignedById: supplierUserId,
            assignedByRole: Role.SUPPLIER,
            status: AssignmentStatus.ACTIVE,
          },
        ],
      });
      prisma.shipmentAssignment.updateMany.mockResolvedValueOnce({ count: 1 });
      prisma.shipment.updateMany.mockResolvedValueOnce({ count: 0 });
      await expect(
        service.respondToAssignment(shipmentId1, logisticsUserId, { decision: "DECLINED" }),
      ).rejects.toMatchObject({
        response: expect.objectContaining({ code: ErrorCode.SHIPMENT_INVALID_TRANSITION }),
      });
    });

    it("PATCH /logistics/shipments/:id/assignment handles ACCEPTED, keeps providerId, and enforces ownership & active assignment", async () => {
      prisma.logisticsProviderProfile.findFirst.mockResolvedValue({
        id: providerId1,
        name: "AfriHaul",
      });

      // Wrong provider
      prisma.shipment.findUnique.mockResolvedValueOnce({
        id: shipmentId1,
        orderId: orderId1,
        providerId: providerId2,
        status: OrderStatus.LOGISTICS_ASSIGNED,
        assignments: [],
      });
      await expect(
        service.respondToAssignment(shipmentId1, logisticsUserId, { decision: "ACCEPTED" }),
      ).rejects.toMatchObject({
        response: expect.objectContaining({ code: ErrorCode.AUTH_FORBIDDEN }),
      });

      // No active assignment
      prisma.shipment.findUnique.mockResolvedValueOnce({
        id: shipmentId1,
        orderId: orderId1,
        providerId: providerId1,
        status: OrderStatus.LOGISTICS_ASSIGNED,
        assignments: [],
      });
      await expect(
        service.respondToAssignment(shipmentId1, logisticsUserId, { decision: "ACCEPTED" }),
      ).rejects.toMatchObject({
        response: expect.objectContaining({ code: ErrorCode.LOGISTICS_ASSIGNMENT_NOT_FOUND }),
      });

      // Valid ACCEPTED
      prisma.shipment.findUnique.mockResolvedValueOnce({
        id: shipmentId1,
        orderId: orderId1,
        providerId: providerId1,
        status: OrderStatus.LOGISTICS_ASSIGNED,
        order: {
          id: orderId1,
          buyerId: buyerUserId,
          seller: { id: supplierProfileId, userId: supplierUserId },
          items: [],
        },
        assignments: [
          {
            id: assignmentId1,
            providerId: providerId1,
            assignedById: supplierUserId,
            assignedByRole: Role.SUPPLIER,
            status: AssignmentStatus.ACTIVE,
          },
        ],
      });
      prisma.shipmentAssignment.findUnique.mockResolvedValue({
        id: assignmentId1,
        status: AssignmentStatus.ACCEPTED,
        respondedAt: new Date(),
      });

      const accepted = await service.respondToAssignment(shipmentId1, logisticsUserId, {
        decision: "ACCEPTED",
        note: "Dispatch confirmed",
      });
      expect(accepted.providerId).toBe(providerId1);
      expect(accepted.assignment!.status).toBe(AssignmentStatus.ACCEPTED);
      expect(prisma.notification.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          userId: supplierUserId,
          type: NOTIFICATION_TYPES.LOGISTICS_ASSIGNMENT_RESPONSE,
        }),
      });
    });

    it("PATCH /logistics/shipments/:id/status enforces ownership and canActorTransitionOrder(Role.LOGISTICS)", async () => {
      prisma.logisticsProviderProfile.findFirst.mockResolvedValue({
        id: providerId1,
        name: "AfriHaul",
      });

      // Assigned to a different provider -> AUTH_FORBIDDEN
      prisma.shipment.findUnique.mockResolvedValueOnce({
        id: shipmentId1,
        orderId: orderId1,
        providerId: providerId2,
        status: OrderStatus.LOGISTICS_ASSIGNED,
      });
      await expect(
        service.updateProviderShipmentStatus(shipmentId1, logisticsUserId, {
          status: OrderStatus.PICKED_UP,
        }),
      ).rejects.toMatchObject({
        response: expect.objectContaining({ code: ErrorCode.AUTH_FORBIDDEN }),
      });

      // Invalid jump LOGISTICS_ASSIGNED -> DELIVERED -> SHIPMENT_INVALID_TRANSITION
      prisma.shipment.findUnique.mockResolvedValueOnce({
        id: shipmentId1,
        orderId: orderId1,
        providerId: providerId1,
        status: OrderStatus.LOGISTICS_ASSIGNED,
      });
      await expect(
        service.updateProviderShipmentStatus(shipmentId1, logisticsUserId, {
          status: OrderStatus.DELIVERED,
        }),
      ).rejects.toMatchObject({
        response: expect.objectContaining({ code: ErrorCode.SHIPMENT_INVALID_TRANSITION }),
      });

      // Valid global transition (READY_FOR_PICKUP -> LOGISTICS_ASSIGNED), but forbidden for Role.LOGISTICS -> ORDER_ACTOR_FORBIDDEN
      prisma.shipment.findUnique.mockResolvedValueOnce({
        id: shipmentId1,
        orderId: orderId1,
        providerId: providerId1,
        status: OrderStatus.READY_FOR_PICKUP,
      });
      await expect(
        service.updateProviderShipmentStatus(shipmentId1, logisticsUserId, {
          status: OrderStatus.LOGISTICS_ASSIGNED as any,
        }),
      ).rejects.toMatchObject({
        response: expect.objectContaining({ code: ErrorCode.ORDER_ACTOR_FORBIDDEN }),
      });
    });

    it.each([
      [OrderStatus.LOGISTICS_ASSIGNED, OrderStatus.PICKED_UP],
      [OrderStatus.PICKED_UP, OrderStatus.IN_TRANSIT],
      [OrderStatus.IN_TRANSIT, OrderStatus.CUSTOMS],
      [OrderStatus.CUSTOMS, OrderStatus.DELIVERED],
      [OrderStatus.IN_TRANSIT, OrderStatus.DELIVERED],
    ])(
      "PATCH /logistics/shipments/:id/status transitions %s -> %s, logs actorRole LOGISTICS, and notifies buyer & seller",
      async (fromStatus, toStatus) => {
        prisma.logisticsProviderProfile.findFirst.mockResolvedValue({
          id: providerId1,
          name: "AfriHaul",
        });
        prisma.shipment.findUnique
          .mockResolvedValueOnce({
            id: shipmentId1,
            orderId: orderId1,
            providerId: providerId1,
            status: fromStatus,
            order: {
              id: orderId1,
              status: fromStatus,
              buyerId: buyerUserId,
              seller: { id: supplierProfileId, userId: supplierUserId },
              items: [],
            },
          })
          .mockResolvedValueOnce({
            id: shipmentId1,
            orderId: orderId1,
            providerId: providerId1,
            status: toStatus,
          });

        const updated = await controller.updateProviderShipmentStatus(
          { sub: logisticsUserId, role: Role.LOGISTICS },
          shipmentId1,
          { status: toStatus as any, note: `Moved to ${toStatus}` } as any,
        );

        expect(updated!.status).toBe(toStatus);
        expect(prisma.shipment.updateMany).toHaveBeenCalledWith({
          where: {
            id: shipmentId1,
            status: fromStatus,
            providerId: providerId1,
          },
          data: {
            status: toStatus,
            lastUpdatedBy: logisticsUserId,
          },
        });
        expect(prisma.order.updateMany).toHaveBeenCalledWith({
          where: { id: orderId1, status: fromStatus },
          data: { status: toStatus },
        });
        if (toStatus === OrderStatus.PICKED_UP) {
          expect(prisma.shipmentAssignment.updateMany).toHaveBeenCalledWith({
            where: {
              shipmentId: shipmentId1,
              providerId: providerId1,
              status: AssignmentStatus.ACTIVE,
            },
            data: {
              status: AssignmentStatus.ACCEPTED,
              respondedAt: expect.any(Date),
            },
          });
        } else {
          expect(prisma.shipmentAssignment.updateMany).not.toHaveBeenCalled();
        }
        expect(prisma.shipmentEvent.create).toHaveBeenCalledWith({
          data: {
            shipmentId: shipmentId1,
            status: toStatus,
            note: `Moved to ${toStatus}`,
            actorId: logisticsUserId,
            actorRole: Role.LOGISTICS,
          },
        });
        expect(prisma.notification.create).toHaveBeenCalledTimes(2);
        expect(prisma.notification.create).toHaveBeenCalledWith({
          data: expect.objectContaining({
            userId: buyerUserId,
            type: NOTIFICATION_TYPES.ORDER_STATUS_UPDATED,
          }),
        });
        expect(prisma.notification.create).toHaveBeenCalledWith({
          data: expect.objectContaining({
            userId: supplierUserId,
            type: NOTIFICATION_TYPES.ORDER_STATUS_UPDATED,
          }),
        });
      },
    );

    it("throws SHIPMENT_INVALID_TRANSITION if provider shipment status or ownership changes concurrently", async () => {
      prisma.logisticsProviderProfile.findFirst.mockResolvedValue({
        id: providerId1,
        name: "AfriHaul",
      });
      prisma.shipment.findUnique.mockResolvedValue({
        id: shipmentId1,
        orderId: orderId1,
        providerId: providerId1,
        status: OrderStatus.LOGISTICS_ASSIGNED,
        order: { id: orderId1, status: OrderStatus.LOGISTICS_ASSIGNED, buyerId: buyerUserId, items: [] },
      });
      prisma.shipment.updateMany.mockResolvedValueOnce({ count: 0 });

      await expect(
        service.updateProviderShipmentStatus(shipmentId1, logisticsUserId, {
          status: OrderStatus.PICKED_UP,
        }),
      ).rejects.toMatchObject({
        response: expect.objectContaining({ code: ErrorCode.SHIPMENT_INVALID_TRANSITION }),
      });
      expect(prisma.shipmentEvent.create).not.toHaveBeenCalled();
    });
  });

  describe("Admin Audited Override (PATCH /admin/orders/:orderId/shipment)", () => {
    it("throws ORDER_NOT_FOUND if order or shipment does not exist", async () => {
      prisma.order.findUnique.mockResolvedValue(null);

      await expect(
        service.updateShipment("ord-none", adminId, {
          status: OrderStatus.LOGISTICS_ASSIGNED,
          notes: "override",
        }),
      ).rejects.toMatchObject({
        response: expect.objectContaining({ code: ErrorCode.ORDER_NOT_FOUND }),
      });
    });

    it("asserts admin cannot manually move order into or out of payment states (RULES §12 & §15)", async () => {
      prisma.order.findUnique.mockResolvedValue({
        id: orderId1,
        shipment: { id: shipmentId1, status: OrderStatus.ORDER_PLACED },
      });
      await expect(
        service.updateShipment(orderId1, adminId, {
          status: OrderStatus.PAYMENT_CONFIRMED,
          notes: "Attempt bypass",
        }),
      ).rejects.toMatchObject({
        response: expect.objectContaining({ code: ErrorCode.SHIPMENT_INVALID_TRANSITION }),
      });

      prisma.order.findUnique.mockResolvedValue({
        id: orderId1,
        shipment: { id: shipmentId1, status: OrderStatus.PAYMENT_PENDING },
      });
      await expect(
        service.updateShipment(orderId1, adminId, {
          status: OrderStatus.PAYMENT_CONFIRMED,
          notes: "Attempt bypass from pending",
        }),
      ).rejects.toMatchObject({
        response: expect.objectContaining({ code: ErrorCode.SHIPMENT_INVALID_TRANSITION }),
      });
    });

    it("requires written notes/reason on admin shipment override", async () => {
      prisma.order.findUnique.mockResolvedValue({
        id: orderId1,
        shipment: { id: shipmentId1, status: OrderStatus.PICKED_UP },
      });

      await expect(
        service.updateShipment(orderId1, adminId, { status: OrderStatus.IN_TRANSIT }),
      ).rejects.toMatchObject({
        response: expect.objectContaining({ code: ErrorCode.VALIDATION_FAILED }),
      });
    });

    it("requires active approved/curated LogisticsProviderProfile when overriding to LOGISTICS_ASSIGNED and logs AdminAuditLog + ShipmentEvent(ADMIN)", async () => {
      prisma.order.findUnique.mockResolvedValue({
        id: orderId1,
        status: OrderStatus.PAYMENT_CONFIRMED,
        shipment: { id: shipmentId1, status: OrderStatus.PAYMENT_CONFIRMED },
      });
      prisma.logisticsProviderProfile.findUnique.mockResolvedValue({
        id: providerId1,
        name: "Curated Express",
        isActive: true,
        isAdminCurated: true,
      });
      prisma.shipment.findUnique.mockResolvedValue({
        id: shipmentId1,
        status: OrderStatus.LOGISTICS_ASSIGNED,
        providerId: providerId1,
      });

      const result = await controller.updateShipment(
        { sub: adminId, role: Role.ADMIN },
        orderId1,
        {
          status: OrderStatus.LOGISTICS_ASSIGNED,
          providerId: providerId1,
          notes: "Admin dispatch override after escalation",
        } as any,
      );

      expect(result!.status).toBe(OrderStatus.LOGISTICS_ASSIGNED);
      expect(prisma.shipment.updateMany).toHaveBeenCalledWith({
        where: { id: shipmentId1, status: OrderStatus.PAYMENT_CONFIRMED },
        data: expect.objectContaining({
          status: OrderStatus.LOGISTICS_ASSIGNED,
          providerId: providerId1,
          lastUpdatedBy: adminId,
        }),
      });
      expect(prisma.order.updateMany).toHaveBeenCalledWith({
        where: { id: orderId1, status: OrderStatus.PAYMENT_CONFIRMED },
        data: { status: OrderStatus.LOGISTICS_ASSIGNED },
      });
      expect(prisma.shipmentEvent.create).toHaveBeenCalledWith({
        data: {
          shipmentId: shipmentId1,
          status: OrderStatus.LOGISTICS_ASSIGNED,
          note: "Admin dispatch override after escalation",
          actorId: adminId,
          actorRole: Role.ADMIN,
        },
      });
      expect(prisma.adminAuditLog.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          adminId,
          action: "UPDATE_SHIPMENT_STATUS",
          targetType: "Shipment",
          targetId: shipmentId1,
          reason: "Admin dispatch override after escalation",
        }),
      });
    });

    it("throws SHIPMENT_INVALID_TRANSITION on concurrent status mismatch during admin override", async () => {
      prisma.order.findUnique.mockResolvedValue({
        id: orderId1,
        status: OrderStatus.PICKED_UP,
        shipment: { id: shipmentId1, status: OrderStatus.PICKED_UP },
      });
      prisma.shipment.updateMany.mockResolvedValueOnce({ count: 0 });

      await expect(
        service.updateShipment(orderId1, adminId, {
          status: OrderStatus.IN_TRANSIT,
          notes: "Concurrent race test",
        }),
      ).rejects.toMatchObject({
        response: expect.objectContaining({ code: ErrorCode.SHIPMENT_INVALID_TRANSITION }),
      });
      expect(prisma.adminAuditLog.create).not.toHaveBeenCalled();
    });
  });
});
