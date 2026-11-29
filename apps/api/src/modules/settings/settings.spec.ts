import { BadRequestException, InternalServerErrorException } from "@nestjs/common";
import {
  ErrorCode,
  PLATFORM_SETTING_DEFAULTS,
  Role,
} from "@afritrade/shared";
import { ROLES_KEY } from "../../common/decorators/roles.decorator";
import type { JwtUser } from "../../common/decorators/current-user.decorator";
import { PrismaService } from "../../prisma/prisma.service";
import { UpdatePlatformSettingDto } from "./dto/settings.dto";
import { SettingsController } from "./settings.controller";
import { SettingsService } from "./settings.service";

const SWAGGER_API_TAGS = "swagger/apiUseTags";
const SWAGGER_API_OPERATION = "swagger/apiOperation";

describe("SettingsService & SettingsController", () => {
  let service: SettingsService;
  let controller: SettingsController;
  let prisma: {
    platformSetting: {
      findUnique: jest.Mock;
      findMany: jest.Mock;
      upsert: jest.Mock;
    };
    adminAuditLog: {
      create: jest.Mock;
    };
    $transaction: jest.Mock;
  };

  const adminUser: JwtUser = {
    sub: "11111111-1111-4111-8111-111111111111",
    role: Role.ADMIN,
  };

  beforeEach(() => {
    prisma = {
      platformSetting: {
        findUnique: jest.fn(),
        findMany: jest.fn().mockResolvedValue([]),
        upsert: jest.fn(),
      },
      adminAuditLog: {
        create: jest.fn().mockResolvedValue({ id: "audit-1" }),
      },
      $transaction: jest.fn(async (cb: (tx: typeof prisma) => Promise<unknown>) => cb(prisma)),
    };
    service = new SettingsService(prisma as unknown as PrismaService);
    controller = new SettingsController(service);
    service.clearCache();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe("get()", () => {
    it("returns parsed DB value and caches it on repeat calls", async () => {
      prisma.platformSetting.findUnique.mockResolvedValueOnce({
        id: "setting-1",
        key: "bids.validity_days",
        valueJson: 10,
      });

      const first = await service.get("bids.validity_days");
      const second = await service.get("bids.validity_days");

      expect(first).toBe(10);
      expect(second).toBe(10);
      expect(prisma.platformSetting.findUnique).toHaveBeenCalledTimes(1);
      expect(prisma.platformSetting.findUnique).toHaveBeenCalledWith({
        where: { key: "bids.validity_days" },
      });
    });

    it("re-fetches from Prisma once cache TTL expires", async () => {
      const nowSpy = jest.spyOn(Date, "now");
      nowSpy.mockReturnValue(1_000_000);
      prisma.platformSetting.findUnique
        .mockResolvedValueOnce({
          id: "setting-1",
          key: "bids.validity_days",
          valueJson: 10,
        })
        .mockResolvedValueOnce({
          id: "setting-1",
          key: "bids.validity_days",
          valueJson: 14,
        });

      const first = await service.get("bids.validity_days");
      nowSpy.mockReturnValue(1_061_000); // > 60s TTL
      const second = await service.get("bids.validity_days");

      expect(first).toBe(10);
      expect(second).toBe(14);
      expect(prisma.platformSetting.findUnique).toHaveBeenCalledTimes(2);
    });

    it("falls back to PLATFORM_SETTING_DEFAULTS[key] when row is absent", async () => {
      prisma.platformSetting.findUnique.mockResolvedValueOnce(null);

      const value = await service.get("logistics.assignment_window_hours");

      expect(value).toBe(PLATFORM_SETTING_DEFAULTS["logistics.assignment_window_hours"]);
    });

    it("throws InternalServerErrorException with SETTING_INVALID_VALUE if stored DB valueJson is corrupted", async () => {
      prisma.platformSetting.findUnique.mockResolvedValueOnce({
        id: "setting-1",
        key: "bids.validity_days",
        valueJson: "corrupted-string",
      });

      await expect(service.get("bids.validity_days")).rejects.toThrow(
        InternalServerErrorException,
      );

      prisma.platformSetting.findUnique.mockResolvedValueOnce({
        id: "setting-1",
        key: "bids.validity_days",
        valueJson: 0,
      });

      await expect(service.get("bids.validity_days")).rejects.toMatchObject({
        response: expect.objectContaining({
          code: ErrorCode.SETTING_INVALID_VALUE,
        }),
      });
    });

    it("clearCache() forces subsequent get() to query Prisma again", async () => {
      prisma.platformSetting.findUnique
        .mockResolvedValueOnce({
          id: "setting-1",
          key: "media.max_file_mb",
          valueJson: 5,
        })
        .mockResolvedValueOnce({
          id: "setting-1",
          key: "media.max_file_mb",
          valueJson: 8,
        });

      expect(await service.get("media.max_file_mb")).toBe(5);
      service.clearCache();
      expect(await service.get("media.max_file_mb")).toBe(8);
      expect(prisma.platformSetting.findUnique).toHaveBeenCalledTimes(2);
    });
  });

  describe("listAll()", () => {
    it("returns all PlatformSetting rows ordered by key ascending", async () => {
      const rows = [
        { id: "s-1", key: "bids.validity_days", valueJson: 5 },
        { id: "s-2", key: "media.max_file_mb", valueJson: 5 },
      ];
      prisma.platformSetting.findMany.mockResolvedValueOnce(rows);

      const result = await service.listAll();

      expect(result).toEqual(rows);
      expect(prisma.platformSetting.findMany).toHaveBeenCalledWith({
        orderBy: { key: "asc" },
      });
    });
  });

  describe("update()", () => {
    it("validates via Zod, upserts PlatformSetting + writes AdminAuditLog inside $transaction, and invalidates cache", async () => {
      // Prime cache with old value
      prisma.platformSetting.findUnique.mockResolvedValueOnce({
        id: "setting-1",
        key: "bids.validity_days",
        valueJson: 5,
      });
      expect(await service.get("bids.validity_days")).toBe(5);

      const updatedRow = {
        id: "setting-1",
        key: "bids.validity_days",
        valueJson: 12,
        updatedById: adminUser.sub,
      };
      prisma.platformSetting.findUnique.mockResolvedValueOnce({
        id: "setting-1",
        key: "bids.validity_days",
        valueJson: 5,
      });
      prisma.platformSetting.upsert.mockResolvedValueOnce(updatedRow);

      const result = await service.update(adminUser.sub, {
        key: "bids.validity_days",
        valueJson: 12,
      });

      expect(result).toEqual(updatedRow);
      expect(prisma.$transaction).toHaveBeenCalledTimes(1);
      expect(prisma.platformSetting.upsert).toHaveBeenCalledWith({
        where: { key: "bids.validity_days" },
        update: {
          valueJson: 12,
          updatedById: adminUser.sub,
        },
        create: {
          key: "bids.validity_days",
          valueJson: 12,
          updatedById: adminUser.sub,
        },
      });
      expect(prisma.adminAuditLog.create).toHaveBeenCalledWith({
        data: {
          adminId: adminUser.sub,
          action: "PLATFORM_SETTING_UPDATED",
          targetType: "PlatformSetting",
          targetId: "setting-1",
          metadata: {
            key: "bids.validity_days",
            previousValue: 5,
            newValue: 12,
          },
        },
      });

      // Subsequent get() hits DB rather than stale cached 5
      prisma.platformSetting.findUnique.mockResolvedValueOnce(updatedRow);
      expect(await service.get("bids.validity_days")).toBe(12);
    });

    it("records previousValue as null in AdminAuditLog when setting was not previously stored", async () => {
      prisma.platformSetting.findUnique.mockResolvedValueOnce(null);
      prisma.platformSetting.upsert.mockResolvedValueOnce({
        id: "setting-new",
        key: "tickets.first_response_hours",
        valueJson: 12,
        updatedById: adminUser.sub,
      });

      await service.update(adminUser.sub, {
        key: "tickets.first_response_hours",
        valueJson: 12,
      });

      expect(prisma.adminAuditLog.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          action: "PLATFORM_SETTING_UPDATED",
          targetType: "PlatformSetting",
          targetId: "setting-new",
          metadata: {
            key: "tickets.first_response_hours",
            previousValue: null,
            newValue: 12,
          },
        }),
      });
    });

    it("rejects invalid value types (string or out-of-range) with BadRequestException(SETTING_INVALID_VALUE)", async () => {
      await expect(
        service.update(adminUser.sub, {
          key: "bids.validity_days",
          valueJson: "abc",
        }),
      ).rejects.toMatchObject({
        response: expect.objectContaining({
          code: ErrorCode.SETTING_INVALID_VALUE,
        }),
      });

      await expect(
        service.update(adminUser.sub, {
          key: "bids.validity_days",
          valueJson: 0,
        }),
      ).rejects.toThrow(BadRequestException);

      expect(prisma.$transaction).not.toHaveBeenCalled();
      expect(prisma.platformSetting.upsert).not.toHaveBeenCalled();
      expect(prisma.adminAuditLog.create).not.toHaveBeenCalled();
    });
  });

  describe("SettingsController & DTO", () => {
    it("delegates listAll() and update() properly to SettingsService", async () => {
      const listSpy = jest.spyOn(service, "listAll").mockResolvedValueOnce([
        { id: "s-1", key: "bids.validity_days", valueJson: 5 } as any,
      ]);
      const updateSpy = jest.spyOn(service, "update").mockResolvedValueOnce({
        id: "s-1",
        key: "bids.validity_days",
        valueJson: 7,
        updatedById: adminUser.sub,
      } as any);

      const listResult = await controller.listAll();
      expect(listSpy).toHaveBeenCalledTimes(1);
      expect(listResult).toHaveLength(1);

      const updateResult = await controller.update(adminUser, {
        key: "bids.validity_days",
        valueJson: 7,
      } as UpdatePlatformSettingDto);
      expect(updateSpy).toHaveBeenCalledWith(adminUser.sub, {
        key: "bids.validity_days",
        valueJson: 7,
      });
      expect(updateResult).toMatchObject({ valueJson: 7 });
    });

    it("binds UpdatePlatformSettingDto to UpdatePlatformSettingSchema", () => {
      expect(
        UpdatePlatformSettingDto.schema.safeParse({
          key: "bids.validity_days",
          valueJson: 7,
        }).success,
      ).toBe(true);
      expect(
        UpdatePlatformSettingDto.schema.safeParse({
          key: "bids.validity_days",
          valueJson: "abc",
        }).success,
      ).toBe(false);
      expect(
        UpdatePlatformSettingDto.schema.safeParse({
          key: "unknown.key",
          valueJson: 5,
        }).success,
      ).toBe(false);
    });

    it("annotates SettingsController with @ApiTags, @Roles(ADMIN), and @ApiOperation on handlers", () => {
      expect(Reflect.getMetadata(SWAGGER_API_TAGS, SettingsController)).toEqual([
        "Admin Settings",
      ]);
      expect(Reflect.getMetadata(ROLES_KEY, SettingsController)).toEqual([Role.ADMIN]);

      for (const method of ["listAll", "update"] as const) {
        const fn = (SettingsController.prototype as unknown as Record<string, object>)[method];
        expect(Reflect.getMetadata(SWAGGER_API_OPERATION, fn)).toBeDefined();
      }
    });
  });
});
