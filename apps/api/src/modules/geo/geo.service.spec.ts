import { ConflictException, NotFoundException } from "@nestjs/common";
import { ErrorCode, Role } from "@afritrade/shared";
import { IS_PUBLIC_KEY } from "../../common/decorators/public.decorator";
import { ROLES_KEY } from "../../common/decorators/roles.decorator";
import {
  CreateCategoryDto,
  CreateMeasureUnitDto,
  CreateVehicleTypeDto,
  UpdateCategoryDto,
  UpdateMeasureUnitDto,
  UpdateVehicleTypeDto,
} from "./dto/geo.dto";
import { GeoController } from "./geo.controller";
import { GeoService } from "./geo.service";
import { PrismaService } from "../../prisma/prisma.service";

const SWAGGER_API_TAGS = "swagger/apiUseTags";
const SWAGGER_API_OPERATION = "swagger/apiOperation";

describe("GeoService & GeoController", () => {
  let service: GeoService;
  let controller: GeoController;
  let prisma: any;

  beforeEach(() => {
    prisma = {
      country: {
        findMany: jest.fn().mockResolvedValue([{ id: "1", name: "Nigeria", isoCode: "NG" }]),
        findUnique: jest.fn(),
      },
      currency: {
        findMany: jest.fn().mockResolvedValue([{ id: "1", code: "NGN" }]),
        findUnique: jest.fn(),
      },
      exchangeRate: {
        findMany: jest.fn().mockResolvedValue([
          { targetCurrency: "NGN", ratePerUsd: 1550 },
          { targetCurrency: "ZAR", ratePerUsd: 18.5 },
        ]),
      },
      category: {
        findMany: jest.fn().mockResolvedValue([]),
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
      },
      measureUnit: {
        findMany: jest.fn().mockResolvedValue([]),
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
      },
      vehicleType: {
        findMany: jest.fn().mockResolvedValue([]),
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
      },
      adminAuditLog: {
        create: jest.fn().mockResolvedValue({ id: "audit-1" }),
      },
      $transaction: jest.fn(async (cb: (tx: any) => Promise<any>) => cb(prisma)),
    };
    service = new GeoService(prisma as unknown as PrismaService);
    controller = new GeoController(service);
  });

  it("lists countries", async () => {
    const countries = await service.countries();
    expect(countries).toHaveLength(1);
    expect(countries[0].isoCode).toBe("NG");
  });

  it("lists currencies", async () => {
    const currencies = await service.currencies();
    expect(currencies).toHaveLength(1);
    expect(currencies[0].code).toBe("NGN");
  });

  it("returns exchange rate map", async () => {
    const rates = await service.rates();
    expect(rates["NGN"]).toBe(1550);
    expect(rates["ZAR"]).toBe(18.5);
  });

  it("returns fallback rates when no DB rates exist", async () => {
    prisma.exchangeRate.findMany.mockResolvedValueOnce([]);
    const rates = await service.rates();
    expect(rates["USD"]).toBe(1.0);
    expect(rates["NGN"]).toBe(1550.0);
    expect(rates["XOF"]).toBe(605);
  });

  it("requireCountry returns country if found", async () => {
    prisma.country.findUnique.mockResolvedValue({ id: "1", name: "Ghana", isoCode: "GH" });
    const c = await service.requireCountry("GH");
    expect(c.isoCode).toBe("GH");
  });

  it("requireCountry throws NotFoundException if not found", async () => {
    prisma.country.findUnique.mockResolvedValue(null);
    await expect(service.requireCountry("XX")).rejects.toThrow(NotFoundException);
  });

  it("requireCurrency throws NotFoundException if not found", async () => {
    prisma.currency.findUnique.mockResolvedValue(null);
    await expect(service.requireCurrency("XYZ")).rejects.toThrow(NotFoundException);
  });

  describe("Public reference lookups", () => {
    it("lists active categories ordered by sortOrder asc then name asc and ignores includeInactive", async () => {
      const activeCats = [
        { id: "cat-1", slug: "agriculture", name: "Agriculture", isActive: true, sortOrder: 1 },
      ];
      prisma.category.findMany.mockResolvedValue(activeCats);

      const res = await controller.categories("true");

      expect(prisma.category.findMany).toHaveBeenCalledWith({
        where: { isActive: true },
        orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      });
      expect(res).toEqual(activeCats);
    });

    it("lists active measure units ordered by sortOrder asc then label asc", async () => {
      const units = [
        { id: "unit-1", code: "TONNE", label: "Metric Tonne (t)", isActive: true, sortOrder: 1 },
      ];
      prisma.measureUnit.findMany.mockResolvedValue(units);

      const res = await controller.measureUnits();

      expect(prisma.measureUnit.findMany).toHaveBeenCalledWith({
        where: { isActive: true },
        orderBy: [{ sortOrder: "asc" }, { label: "asc" }],
      });
      expect(res).toEqual(units);
    });

    it("lists active vehicle types ordered by sortOrder asc then label asc", async () => {
      const vehicles = [
        { id: "veh-1", code: "TRUCK", label: "Heavy Cargo Truck", isActive: true, sortOrder: 1 },
      ];
      prisma.vehicleType.findMany.mockResolvedValue(vehicles);

      const res = await controller.vehicleTypes();

      expect(prisma.vehicleType.findMany).toHaveBeenCalledWith({
        where: { isActive: true },
        orderBy: [{ sortOrder: "asc" }, { label: "asc" }],
      });
      expect(res).toEqual(vehicles);
    });
  });

  describe("require* helpers", () => {
    it("requireCategory returns category or throws CATEGORY_NOT_FOUND", async () => {
      prisma.category.findUnique.mockResolvedValueOnce({ id: "cat-1", slug: "agriculture" });
      await expect((service as any).requireCategory("cat-1")).resolves.toMatchObject({ id: "cat-1" });

      prisma.category.findUnique.mockResolvedValueOnce(null);
      await expect((service as any).requireCategory("missing")).rejects.toMatchObject({
        response: { code: ErrorCode.CATEGORY_NOT_FOUND },
      });
    });

    it("requireMeasureUnit returns unit or throws MEASURE_UNIT_NOT_FOUND", async () => {
      prisma.measureUnit.findUnique.mockResolvedValueOnce({ id: "unit-1", code: "TONNE" });
      await expect((service as any).requireMeasureUnit("unit-1")).resolves.toMatchObject({
        id: "unit-1",
      });

      prisma.measureUnit.findUnique.mockResolvedValueOnce(null);
      await expect((service as any).requireMeasureUnit("missing")).rejects.toMatchObject({
        response: { code: ErrorCode.MEASURE_UNIT_NOT_FOUND },
      });
    });

    it("requireVehicleType returns vehicle type or throws VEHICLE_TYPE_NOT_FOUND", async () => {
      prisma.vehicleType.findUnique.mockResolvedValueOnce({ id: "veh-1", code: "TRUCK" });
      await expect((service as any).requireVehicleType("veh-1")).resolves.toMatchObject({
        id: "veh-1",
      });

      prisma.vehicleType.findUnique.mockResolvedValueOnce(null);
      await expect((service as any).requireVehicleType("missing")).rejects.toMatchObject({
        response: { code: ErrorCode.VEHICLE_TYPE_NOT_FOUND },
      });
    });
  });

  describe("Admin reference CRUD & AdminAuditLog", () => {
    const adminUser = { sub: "admin-1", role: Role.ADMIN };

    it("lists all categories (including inactive) for admin", async () => {
      await controller.adminCategories();
      expect(prisma.category.findMany).toHaveBeenCalledWith({
        orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      });
    });

    it("creates a category and writes AdminAuditLog", async () => {
      prisma.category.findUnique.mockResolvedValue(null);
      prisma.category.create.mockResolvedValue({
        id: "cat-9",
        slug: "cold-chain",
        name: "Cold Chain",
        isActive: true,
        sortOrder: 12,
      });

      const created = await controller.createCategory(adminUser, {
        slug: "cold-chain",
        name: "Cold Chain",
        isActive: true,
        sortOrder: 12,
      } as any);

      expect(created).toMatchObject({ id: "cat-9", slug: "cold-chain" });
      expect(prisma.adminAuditLog.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          adminId: "admin-1",
          action: "CREATE_CATEGORY",
          targetType: "Category",
          targetId: "cat-9",
        }),
      });
    });

    it("throws ConflictException(CATEGORY_SLUG_EXISTS) when creating duplicate category slug", async () => {
      prisma.category.findUnique.mockResolvedValue({ id: "cat-1", slug: "agriculture" });

      await expect(
        controller.createCategory(adminUser, {
          slug: "agriculture",
          name: "Agriculture",
          isActive: true,
          sortOrder: 1,
        } as any),
      ).rejects.toMatchObject({
        response: { code: ErrorCode.CATEGORY_SLUG_EXISTS },
      });
      await expect(
        controller.createCategory(adminUser, {
          slug: "agriculture",
          name: "Agriculture",
          isActive: true,
          sortOrder: 1,
        } as any),
      ).rejects.toThrow(ConflictException);
      expect(prisma.adminAuditLog.create).not.toHaveBeenCalled();
    });

    it("updates a category and writes AdminAuditLog, or rejects missing ID / conflicting slug", async () => {
      prisma.category.findUnique.mockResolvedValueOnce(null);
      await expect(
        controller.updateCategory(adminUser, "missing-id", { name: "Renamed" } as any),
      ).rejects.toMatchObject({
        response: { code: ErrorCode.CATEGORY_NOT_FOUND },
      });

      prisma.category.findUnique
        .mockResolvedValueOnce({ id: "cat-1", slug: "agriculture", name: "Agriculture" })
        .mockResolvedValueOnce({ id: "cat-2", slug: "textiles" });
      await expect(
        controller.updateCategory(adminUser, "cat-1", { slug: "textiles" } as any),
      ).rejects.toMatchObject({
        response: { code: ErrorCode.CATEGORY_SLUG_EXISTS },
      });

      prisma.category.findUnique.mockResolvedValueOnce({
        id: "cat-1",
        slug: "agriculture",
        name: "Agriculture",
        isActive: true,
        sortOrder: 1,
      });
      prisma.category.update.mockResolvedValue({
        id: "cat-1",
        slug: "agriculture",
        name: "Agri & Commodities",
        isActive: true,
        sortOrder: 2,
      });

      const updated = await controller.updateCategory(adminUser, "cat-1", {
        name: "Agri & Commodities",
        sortOrder: 2,
      } as any);

      expect(updated).toMatchObject({ name: "Agri & Commodities", sortOrder: 2 });
      expect(prisma.adminAuditLog.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          adminId: "admin-1",
          action: "UPDATE_CATEGORY",
          targetType: "Category",
          targetId: "cat-1",
        }),
      });
    });

    it("manages measure units CRUD + AdminAuditLog + missing ID error", async () => {
      await controller.adminMeasureUnits();
      expect(prisma.measureUnit.findMany).toHaveBeenCalledWith({
        orderBy: [{ sortOrder: "asc" }, { label: "asc" }],
      });

      prisma.measureUnit.findUnique.mockResolvedValueOnce(null);
      prisma.measureUnit.create.mockResolvedValueOnce({
        id: "unit-9",
        code: "BALE",
        label: "Bale",
        isActive: true,
        sortOrder: 11,
      });

      const created = await controller.createMeasureUnit(adminUser, {
        code: "BALE",
        label: "Bale",
        isActive: true,
        sortOrder: 11,
      } as any);
      expect(created).toMatchObject({ id: "unit-9", code: "BALE" });
      expect(prisma.adminAuditLog.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          adminId: "admin-1",
          action: "CREATE_MEASURE_UNIT",
          targetType: "MeasureUnit",
          targetId: "unit-9",
        }),
      });

      prisma.measureUnit.findUnique.mockResolvedValueOnce(null);
      await expect(
        controller.updateMeasureUnit(adminUser, "missing-unit", { label: "X" } as any),
      ).rejects.toMatchObject({
        response: { code: ErrorCode.MEASURE_UNIT_NOT_FOUND },
      });

      prisma.measureUnit.findUnique.mockResolvedValueOnce({
        id: "unit-9",
        code: "BALE",
        label: "Bale",
        isActive: true,
        sortOrder: 11,
      });
      prisma.measureUnit.update.mockResolvedValueOnce({
        id: "unit-9",
        code: "BALE",
        label: "Standard Bale",
        isActive: false,
        sortOrder: 12,
      });

      const updated = await controller.updateMeasureUnit(adminUser, "unit-9", {
        label: "Standard Bale",
        isActive: false,
        sortOrder: 12,
      } as any);
      expect(updated).toMatchObject({ label: "Standard Bale", isActive: false });
      expect(prisma.adminAuditLog.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          adminId: "admin-1",
          action: "UPDATE_MEASURE_UNIT",
          targetType: "MeasureUnit",
          targetId: "unit-9",
        }),
      });
    });

    it("manages vehicle types CRUD + AdminAuditLog + missing ID error", async () => {
      await controller.adminVehicleTypes();
      expect(prisma.vehicleType.findMany).toHaveBeenCalledWith({
        orderBy: [{ sortOrder: "asc" }, { label: "asc" }],
      });

      prisma.vehicleType.findUnique.mockResolvedValueOnce(null);
      prisma.vehicleType.create.mockResolvedValueOnce({
        id: "veh-9",
        code: "LOWBED",
        label: "Lowbed Trailer",
        isActive: true,
        sortOrder: 9,
      });

      const created = await controller.createVehicleType(adminUser, {
        code: "LOWBED",
        label: "Lowbed Trailer",
        isActive: true,
        sortOrder: 9,
      } as any);
      expect(created).toMatchObject({ id: "veh-9", code: "LOWBED" });
      expect(prisma.adminAuditLog.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          adminId: "admin-1",
          action: "CREATE_VEHICLE_TYPE",
          targetType: "VehicleType",
          targetId: "veh-9",
        }),
      });

      prisma.vehicleType.findUnique.mockResolvedValueOnce(null);
      await expect(
        controller.updateVehicleType(adminUser, "missing-veh", { label: "X" } as any),
      ).rejects.toMatchObject({
        response: { code: ErrorCode.VEHICLE_TYPE_NOT_FOUND },
      });

      prisma.vehicleType.findUnique.mockResolvedValueOnce({
        id: "veh-9",
        code: "LOWBED",
        label: "Lowbed Trailer",
        isActive: true,
        sortOrder: 9,
      });
      prisma.vehicleType.update.mockResolvedValueOnce({
        id: "veh-9",
        code: "LOWBED",
        label: "Heavy Lowbed Trailer",
        isActive: true,
        sortOrder: 10,
      });

      const updated = await controller.updateVehicleType(adminUser, "veh-9", {
        label: "Heavy Lowbed Trailer",
        sortOrder: 10,
      } as any);
      expect(updated).toMatchObject({ label: "Heavy Lowbed Trailer", sortOrder: 10 });
      expect(prisma.adminAuditLog.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          adminId: "admin-1",
          action: "UPDATE_VEHICLE_TYPE",
          targetType: "VehicleType",
          targetId: "veh-9",
        }),
      });
    });

    it("rejects duplicate MeasureUnit or VehicleType codes with ConflictException", async () => {
      prisma.measureUnit.findUnique.mockResolvedValueOnce({ id: "unit-1", code: "TONNE" });
      await expect(
        controller.createMeasureUnit(adminUser, {
          code: "TONNE",
          label: "Metric Tonne",
          isActive: true,
          sortOrder: 1,
        } as any),
      ).rejects.toThrow(ConflictException);

      prisma.vehicleType.findUnique.mockResolvedValueOnce({ id: "veh-1", code: "TRUCK" });
      await expect(
        controller.createVehicleType(adminUser, {
          code: "TRUCK",
          label: "Truck",
          isActive: true,
          sortOrder: 1,
        } as any),
      ).rejects.toThrow(ConflictException);
    });

    it("binds all geo DTO classes to canonical @afritrade/shared Zod schemas", () => {
      expect(
        CreateCategoryDto.schema.safeParse({ slug: "BAD SLUG", name: "X" }).success,
      ).toBe(false);
      expect(
        UpdateCategoryDto.schema.safeParse({ name: "Updated" }).success,
      ).toBe(true);
      expect(
        CreateMeasureUnitDto.schema.safeParse({ code: "bad_code", label: "Bad" }).success,
      ).toBe(false);
      expect(
        UpdateMeasureUnitDto.schema.safeParse({ sortOrder: 3 }).success,
      ).toBe(true);
      expect(
        CreateVehicleTypeDto.schema.safeParse({ code: "TANKER", label: "Tanker" }).success,
      ).toBe(true);
      expect(
        UpdateVehicleTypeDto.schema.safeParse({ isActive: false }).success,
      ).toBe(true);
    });

    it("annotates GeoController routes with @ApiTags, @ApiOperation, @Public, and @Roles(ADMIN)", () => {
      expect(Reflect.getMetadata(SWAGGER_API_TAGS, GeoController)).toEqual(["geo"]);

      for (const method of ["categories", "measureUnits", "vehicleTypes"] as const) {
        const fn = (GeoController.prototype as any)[method];
        expect(Reflect.getMetadata(IS_PUBLIC_KEY, fn)).toBe(true);
        expect(Reflect.getMetadata(SWAGGER_API_OPERATION, fn)).toBeDefined();
      }

      for (const method of [
        "adminCategories",
        "createCategory",
        "updateCategory",
        "adminMeasureUnits",
        "createMeasureUnit",
        "updateMeasureUnit",
        "adminVehicleTypes",
        "createVehicleType",
        "updateVehicleType",
      ] as const) {
        const fn = (GeoController.prototype as any)[method];
        expect(Reflect.getMetadata(IS_PUBLIC_KEY, fn)).toBeUndefined();
        expect(Reflect.getMetadata(ROLES_KEY, fn)).toEqual([Role.ADMIN]);
        expect(Reflect.getMetadata(SWAGGER_API_OPERATION, fn)).toBeDefined();
      }
    });
  });
});
