import { NotFoundException } from "@nestjs/common";
import { AccountStatus, Role, TrustLevel } from "@afritrade/shared";
import { UpdateUserProfileDto } from "./dto/update-user-profile.dto";
import { UsersController } from "./users.controller";
import { UsersService } from "./users.service";
import { PrismaService } from "../../prisma/prisma.service";

describe("UsersService", () => {
  let service: UsersService;
  let prisma: {
    user: { findUnique: jest.Mock; update: jest.Mock; findMany: jest.Mock };
    currency: { findUnique: jest.Mock };
  };

  beforeEach(() => {
    prisma = {
      user: {
        findUnique: jest.fn(),
        update: jest.fn(),
        findMany: jest.fn(),
      },
      currency: {
        findUnique: jest.fn(),
      },
    };
    service = new UsersService(prisma as unknown as PrismaService);
  });

  it("returns mapped AuthUser with status, trustLevel, verification timestamps, and phone", async () => {
    const emailVerifiedAt = new Date("2026-07-02T10:00:00Z");
    prisma.user.findUnique.mockResolvedValue({
      id: "u-123",
      email: "buyer@example.com",
      fullName: "Test Buyer",
      role: "BUYER",
      status: AccountStatus.ACTIVE,
      trustLevel: TrustLevel.VERIFIED,
      emailVerifiedAt,
      phoneVerifiedAt: null,
      phone: "+2348011112222",
      country: { isoCode: "NG" },
      preferredCurrency: { code: "USD" },
      businessProfile: null,
    });

    const user = await service.getAuthUser("u-123");
    expect(user).toEqual({
      id: "u-123",
      email: "buyer@example.com",
      fullName: "Test Buyer",
      role: "BUYER",
      status: AccountStatus.ACTIVE,
      trustLevel: TrustLevel.VERIFIED,
      emailVerifiedAt: "2026-07-02T10:00:00.000Z",
      phoneVerifiedAt: null,
      phone: "+2348011112222",
      countryCode: "NG",
      preferredCurrency: "USD",
      kybStatus: null,
    });
  });

  it("throws NotFoundException when user does not exist", async () => {
    prisma.user.findUnique.mockResolvedValue(null);

    await expect(service.getAuthUser("missing-id")).rejects.toThrow(NotFoundException);
  });

  it("updates user preferred currency successfully and preserves status/trustLevel/phone", async () => {
    prisma.currency.findUnique.mockResolvedValue({
      id: "cur-zar",
      code: "ZAR",
    });

    prisma.user.update.mockResolvedValue({
      id: "u-123",
      email: "buyer@example.com",
      fullName: "Test Buyer",
      role: "BUYER",
      status: AccountStatus.ACTIVE,
      trustLevel: TrustLevel.NEW,
      emailVerifiedAt: null,
      phoneVerifiedAt: null,
      phone: null,
      country: { isoCode: "NG" },
      preferredCurrency: { code: "ZAR" },
      businessProfile: null,
    });

    const updated = await service.updatePreferences("u-123", { preferredCurrency: "ZAR" });
    expect(prisma.currency.findUnique).toHaveBeenCalledWith({ where: { code: "ZAR" } });
    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: "u-123" },
      data: { preferredCurrencyId: "cur-zar" },
      include: { country: true, businessProfile: true, preferredCurrency: true },
    });
    expect(updated.preferredCurrency).toBe("ZAR");
    expect(updated.status).toBe(AccountStatus.ACTIVE);
    expect(updated.trustLevel).toBe(TrustLevel.NEW);
  });

  it("throws NotFoundException when updating to unsupported currency", async () => {
    prisma.currency.findUnique.mockResolvedValue(null);

    await expect(service.updatePreferences("u-123", { preferredCurrency: "INVALID" })).rejects.toThrow(
      NotFoundException,
    );
  });

  describe("updateProfile", () => {
    it("updates full name, preferred currency, and phone successfully", async () => {
      prisma.currency.findUnique.mockResolvedValue({
        id: "cur-ghs",
        code: "GHS",
      });

      prisma.user.update.mockResolvedValue({
        id: "u-123",
        email: "buyer@example.com",
        fullName: "Updated Name",
        role: "BUYER",
        status: AccountStatus.ACTIVE,
        trustLevel: TrustLevel.VERIFIED,
        emailVerifiedAt: new Date("2026-07-01T00:00:00Z"),
        phoneVerifiedAt: null,
        phone: "+233240001122",
        country: { isoCode: "GH" },
        preferredCurrency: { code: "GHS" },
        businessProfile: null,
      });

      const updated = await service.updateProfile("u-123", {
        fullName: "Updated Name",
        preferredCurrency: "GHS",
        phone: "+233240001122",
      } as any);

      expect(prisma.currency.findUnique).toHaveBeenCalledWith({ where: { code: "GHS" } });
      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: "u-123" },
        data: { fullName: "Updated Name", preferredCurrencyId: "cur-ghs", phone: "+233240001122" },
        include: { country: true, businessProfile: true, preferredCurrency: true },
      });
      expect(updated.fullName).toBe("Updated Name");
      expect(updated.preferredCurrency).toBe("GHS");
      expect((updated as any).phone).toBe("+233240001122");
    });

    it("updates only phone when fullName and preferredCurrency are omitted and allows clearing phone with null", async () => {
      prisma.user.update.mockResolvedValue({
        id: "u-123",
        email: "buyer@example.com",
        fullName: "Kofi Annan",
        role: "BUYER",
        status: AccountStatus.ACTIVE,
        trustLevel: TrustLevel.NEW,
        emailVerifiedAt: null,
        phoneVerifiedAt: null,
        phone: null,
        country: { isoCode: "GH" },
        preferredCurrency: { code: "USD" },
        businessProfile: null,
      });

      const updated = await service.updateProfile("u-123", {
        phone: null,
      } as any);

      expect(prisma.currency.findUnique).not.toHaveBeenCalled();
      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: "u-123" },
        data: { phone: null },
        include: { country: true, businessProfile: true, preferredCurrency: true },
      });
      expect((updated as any).phone).toBeNull();
    });

    it("updates only full name when preferredCurrency is not supplied", async () => {
      prisma.user.update.mockResolvedValue({
        id: "u-123",
        email: "buyer@example.com",
        fullName: "Kofi Annan",
        role: "BUYER",
        status: AccountStatus.ACTIVE,
        trustLevel: TrustLevel.NEW,
        emailVerifiedAt: null,
        phoneVerifiedAt: null,
        phone: null,
        country: { isoCode: "GH" },
        preferredCurrency: { code: "USD" },
        businessProfile: null,
      });

      const updated = await service.updateProfile("u-123", {
        fullName: "Kofi Annan",
      });

      expect(prisma.currency.findUnique).not.toHaveBeenCalled();
      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: "u-123" },
        data: { fullName: "Kofi Annan" },
        include: { country: true, businessProfile: true, preferredCurrency: true },
      });
      expect(updated.fullName).toBe("Kofi Annan");
    });

    it("never allows clients to self-modify role, status, or trustLevel via DTO schema or service", async () => {
      const parsed = UpdateUserProfileDto.schema.safeParse({
        fullName: "Ada Lovelace",
        phone: "+2348099990000",
        role: Role.ADMIN,
        status: AccountStatus.SUSPENDED,
        trustLevel: TrustLevel.TRUSTED,
      });
      expect(parsed.success).toBe(true);
      expect(parsed.success && parsed.data).toEqual({
        fullName: "Ada Lovelace",
        phone: "+2348099990000",
      });

      const invalidPhone = UpdateUserProfileDto.schema.safeParse({ phone: "12" });
      expect(invalidPhone.success).toBe(false);

      prisma.user.update.mockResolvedValue({
        id: "u-123",
        email: "buyer@example.com",
        fullName: "Ada Lovelace",
        role: Role.BUYER,
        status: AccountStatus.ACTIVE,
        trustLevel: TrustLevel.NEW,
        emailVerifiedAt: null,
        phoneVerifiedAt: null,
        phone: "+2348099990000",
        country: { isoCode: "NG" },
        preferredCurrency: { code: "NGN" },
        businessProfile: null,
      });

      await service.updateProfile("u-123", {
        fullName: "Ada Lovelace",
        phone: "+2348099990000",
        role: Role.ADMIN,
        status: AccountStatus.BLACKLISTED,
        trustLevel: TrustLevel.TRUSTED,
      } as any);

      const updateArg = prisma.user.update.mock.calls[0][0];
      expect(updateArg.data).toEqual({
        fullName: "Ada Lovelace",
        phone: "+2348099990000",
      });
      expect(updateArg.data).not.toHaveProperty("role");
      expect(updateArg.data).not.toHaveProperty("status");
      expect(updateArg.data).not.toHaveProperty("trustLevel");
    });

    it("throws NotFoundException if updating profile with unsupported currency", async () => {
      prisma.currency.findUnique.mockResolvedValue(null);

      await expect(
        service.updateProfile("u-123", { preferredCurrency: "UNSUPPORTED" }),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe("listAdminUsers", () => {
    it("returns users with status, trustLevel, verification timestamps, phone, and businessProfile", async () => {
      const emailVerifiedAt = new Date("2026-07-01T01:00:00Z");
      const phoneVerifiedAt = new Date("2026-07-01T02:00:00Z");

      prisma.user.findMany.mockResolvedValue([
        {
          id: "sup-1",
          email: "supplier@example.com",
          fullName: "Demo Supplier",
          role: "SUPPLIER",
          status: AccountStatus.ACTIVE,
          trustLevel: TrustLevel.TRUSTED,
          emailVerifiedAt,
          phoneVerifiedAt,
          phone: "+2348012345678",
          country: { isoCode: "NG" },
          preferredCurrency: { code: "NGN" },
          ordersPlaced: [],
          createdAt: new Date("2026-07-01T00:00:00Z"),
          businessProfile: {
            id: "bp-1",
            businessName: "Lagos Agro Exports Ltd",
            country: { isoCode: "NG" },
            contactPhone: "+234800000",
            primaryCategory: "Agriculture",
            registrationNumberMasked: "RC-****9381",
            kybStatus: "APPROVED",
            products: [{ id: "p-1" }, { id: "p-2" }],
            documents: [
              {
                id: "doc-1",
                businessProfileId: "bp-1",
                documentType: "CERTIFICATE_OF_INCORPORATION",
                fileName: "cac.pdf",
                mimeType: "application/pdf",
                fileSizeBytes: 50000,
                createdAt: new Date("2026-07-01T00:00:00Z"),
              },
            ],
          },
        },
      ]);

      const list = await service.listAdminUsers({ role: Role.SUPPLIER });
      expect(list).toHaveLength(1);
      expect(list[0]).toMatchObject({
        status: AccountStatus.ACTIVE,
        trustLevel: TrustLevel.TRUSTED,
        emailVerifiedAt: "2026-07-01T01:00:00.000Z",
        phoneVerifiedAt: "2026-07-01T02:00:00.000Z",
        phone: "+2348012345678",
      });
      expect(list[0].businessProfile?.businessName).toBe("Lagos Agro Exports Ltd");
      expect(list[0].businessProfile?.activeListingsCount).toBe(2);
      expect(list[0].businessProfile?.documentsCount).toBe(1);
    });

    it("supports filtering admin user directory by LOGISTICS role", async () => {
      prisma.user.findMany.mockResolvedValue([
        {
          id: "log-1",
          email: "carrier@example.com",
          fullName: "Gold Coast Haulage",
          role: Role.LOGISTICS,
          status: AccountStatus.ACTIVE,
          trustLevel: TrustLevel.NEW,
          emailVerifiedAt: null,
          phoneVerifiedAt: null,
          phone: "+233200000001",
          country: { isoCode: "GH" },
          preferredCurrency: { code: "GHS" },
          ordersPlaced: [],
          createdAt: new Date("2026-07-03T00:00:00Z"),
          businessProfile: {
            id: "bp-log-1",
            businessName: "Gold Coast Haulage",
            country: { isoCode: "GH" },
            contactPhone: null,
            kybStatus: "NOT_SUBMITTED",
            products: [],
            documents: [],
          },
        },
      ]);

      const controller = new UsersController(service);
      const list = await controller.listAdminUsers("LOGISTICS");

      expect(prisma.user.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { role: Role.LOGISTICS },
        }),
      );
      expect(list).toHaveLength(1);
      expect(list[0]).toMatchObject({
        role: Role.LOGISTICS,
        status: AccountStatus.ACTIVE,
        trustLevel: TrustLevel.NEW,
        emailVerifiedAt: null,
        phoneVerifiedAt: null,
        phone: "+233200000001",
      });
    });
  });
});
