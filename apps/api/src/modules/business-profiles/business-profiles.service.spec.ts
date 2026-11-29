import { BadRequestException, NotFoundException } from "@nestjs/common";
import { ErrorCode, KybDocumentType, KybStatus, Role } from "@afritrade/shared";
import { ROLES_KEY } from "../../common/decorators/roles.decorator";
import { BusinessProfilesController } from "./business-profiles.controller";
import { BusinessProfilesService } from "./business-profiles.service";
import { UpdateBusinessCategoriesDto } from "./dto/kyb.dto";
import { PrismaService } from "../../prisma/prisma.service";
import { R2StorageService } from "./r2-storage.service";
import { GeoService } from "../geo/geo.service";

describe("BusinessProfilesService & BusinessProfilesController", () => {
  let service: BusinessProfilesService;
  let controller: BusinessProfilesController;
  let prisma: any;
  let storage: any;
  let geo: { requireCategory: jest.Mock };

  beforeEach(() => {
    prisma = {
      businessProfile: {
        findUnique: jest.fn(),
        upsert: jest.fn(),
        findMany: jest.fn(),
        update: jest.fn(),
      },
      businessCategory: {
        deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
        createMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
      category: {
        findMany: jest.fn(),
      },
      kybDocument: {
        create: jest.fn(),
        findUnique: jest.fn(),
        delete: jest.fn(),
      },
      verificationAccessLog: {
        create: jest.fn(),
      },
      adminAuditLog: {
        create: jest.fn(),
      },
      country: {
        findUnique: jest.fn(),
      },
      user: {
        findUnique: jest.fn(),
      },
      $transaction: jest.fn((cb) => cb(prisma)),
    };
    storage = {
      uploadPrivateObject: jest.fn().mockResolvedValue({
        objectKey: "kyb/bp-1/doc.pdf",
        storageMode: "simulated",
      }),
      deletePrivateObject: jest.fn().mockResolvedValue(undefined),
      getSignedReadUrl: jest.fn().mockResolvedValue({
        signedUrl: "data:application/pdf;base64,abc",
        expiresAt: new Date(Date.now() + 300_000).toISOString(),
        storageMode: "simulated",
      }),
    };
    geo = {
      requireCategory: jest.fn().mockImplementation(async (id: string) => ({
        id,
        slug: `cat-${id.slice(0, 4)}`,
        name: "Category",
        isActive: true,
      })),
    };
    service = new BusinessProfilesService(
      prisma as unknown as PrismaService,
      storage as unknown as R2StorageService,
      geo as unknown as GeoService,
    );
    controller = new BusinessProfilesController(service);
  });

  it("getMine returns profile if found", async () => {
    prisma.businessProfile.findUnique.mockResolvedValue({
      id: "bp-1",
      businessName: "Agro Ltd",
      country: { isoCode: "NG" },
      documents: [],
    });
    const profile = await service.getMine("u-1");
    expect(profile.businessName).toBe("Agro Ltd");
    expect(profile.countryCode).toBe("NG");
  });

  it("getMine throws NotFoundException if not found", async () => {
    prisma.businessProfile.findUnique.mockResolvedValue(null);
    await expect(service.getMine("u-1")).rejects.toThrow(NotFoundException);
  });

  it("submit rejects if already approved", async () => {
    prisma.businessProfile.findUnique.mockResolvedValue({
      id: "bp-1",
      kybStatus: KybStatus.APPROVED,
    });
    await expect(
      service.submit("u-1", { businessName: "Agro Ltd", countryCode: "NG", contactPhone: "12345" }),
    ).rejects.toThrow(BadRequestException);
  });

  it("submit allows updating KYB details while PENDING and resets kybSubmittedAt", async () => {
    prisma.businessProfile.findUnique.mockResolvedValue({
      id: "bp-1",
      kybStatus: KybStatus.PENDING,
      contactPhone: "+234800",
    });
    prisma.user.findUnique.mockResolvedValue({ id: "u-1", countryId: "c-ng" });
    prisma.country.findUnique.mockResolvedValue({ id: "c-gh", isoCode: "GH" });
    prisma.businessProfile.upsert.mockResolvedValue({
      id: "bp-1",
      businessName: "Updated Agro GH",
      kybStatus: KybStatus.PENDING,
      registrationNumberMasked: "RC-****9381",
      country: { isoCode: "GH" },
    });

    const res = await service.submit("u-1", {
      businessName: "Updated Agro GH",
      countryCode: "GH",
      registrationNumber: "RC-1029381",
    });
    expect(res.businessName).toBe("Updated Agro GH");
    expect(prisma.businessProfile.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        update: expect.objectContaining({
          businessName: "Updated Agro GH",
          countryId: "c-gh",
          kybStatus: KybStatus.PENDING,
          kybSubmittedAt: expect.any(Date),
        }),
      }),
    );
  });

  it("updateDetails updates operational fields even when APPROVED", async () => {
    prisma.businessProfile.findUnique.mockResolvedValue({
      id: "bp-1",
      userId: "u-1",
      kybStatus: KybStatus.APPROVED,
    });
    prisma.businessProfile.update.mockResolvedValue({
      id: "bp-1",
      userId: "u-1",
      contactPhone: "+234900111222",
      businessEmail: "ops@agroltd.ng",
      businessAddress: "14 Wharf Road, Apapa, Lagos",
      kybStatus: KybStatus.APPROVED,
    });

    const updated = await service.updateDetails("u-1", {
      contactPhone: "+234900111222",
      businessEmail: "ops@agroltd.ng",
      businessAddress: "14 Wharf Road, Apapa, Lagos",
    });

    expect(updated.contactPhone).toBe("+234900111222");
    expect(updated.businessEmail).toBe("ops@agroltd.ng");
  });

  it("uploadDocument rejects if profile is already APPROVED", async () => {
    prisma.businessProfile.findUnique.mockResolvedValue({
      id: "bp-1",
      userId: "u-1",
      kybStatus: KybStatus.APPROVED,
    });

    await expect(
      service.uploadDocument("u-1", {
        documentType: KybDocumentType.CERTIFICATE_OF_INCORPORATION,
        fileName: "cac-cert.pdf",
        mimeType: "application/pdf",
        fileSizeBytes: 120_000,
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it("uploadDocument stores in R2 and resets kybSubmittedAt when PENDING/REJECTED", async () => {
    prisma.businessProfile.findUnique.mockResolvedValue({
      id: "bp-1",
      userId: "u-1",
      kybStatus: KybStatus.PENDING,
    });
    prisma.kybDocument.create.mockResolvedValue({
      id: "doc-1",
      businessProfileId: "bp-1",
      documentType: KybDocumentType.CERTIFICATE_OF_INCORPORATION,
      fileName: "cac-cert.pdf",
      mimeType: "application/pdf",
      fileSizeBytes: 120_000,
      createdAt: new Date("2026-10-16T07:00:00Z"),
    });
    prisma.businessProfile.update.mockResolvedValue({});

    const doc = await service.uploadDocument("u-1", {
      documentType: KybDocumentType.CERTIFICATE_OF_INCORPORATION,
      fileName: "cac-cert.pdf",
      mimeType: "application/pdf",
      fileSizeBytes: 120_000,
    });

    expect(doc.id).toBe("doc-1");
    expect(storage.uploadPrivateObject).toHaveBeenCalled();
    expect(prisma.businessProfile.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "bp-1" },
        data: expect.objectContaining({
          kybStatus: KybStatus.PENDING,
          kybSubmittedAt: expect.any(Date),
        }),
      }),
    );
  });

  it("getAdminDocumentSignedUrl records verificationAccessLog and returns signed URL", async () => {
    prisma.kybDocument.findUnique.mockResolvedValue({
      id: "doc-1",
      businessProfileId: "bp-1",
      objectKey: "kyb/bp-1/doc-1.pdf",
      fileName: "cac-cert.pdf",
      mimeType: "application/pdf",
    });

    const res = await service.getAdminDocumentSignedUrl("admin-1", "doc-1");
    expect(res.documentId).toBe("doc-1");
    expect(res.signedUrl).toContain("data:application/pdf;base64");
    expect(prisma.verificationAccessLog.create).toHaveBeenCalledWith({
      data: {
        adminId: "admin-1",
        documentId: "doc-1",
        target: "bp-1",
      },
    });
  });

  it("decide approves profile and records adminAuditLog", async () => {
    prisma.businessProfile.findUnique.mockResolvedValue({ id: "bp-1", kybStatus: KybStatus.PENDING });
    prisma.businessProfile.update.mockResolvedValue({ id: "bp-1", kybStatus: KybStatus.APPROVED });

    const updated = await service.decide("bp-1", "admin-1", { decision: "APPROVE" });
    expect(updated.kybStatus).toBe(KybStatus.APPROVED);
    expect(prisma.businessProfile.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "bp-1" },
        data: expect.objectContaining({ kybStatus: KybStatus.APPROVED, kybReviewedBy: "admin-1" }),
      }),
    );
    expect(prisma.adminAuditLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        adminId: "admin-1",
        action: "KYB_APPROVE",
        targetType: "BusinessProfile",
        targetId: "bp-1",
      }),
    });
  });

  it("decide allows admin to edit KYB status even after APPROVED (e.g. reset to PENDING or REJECT)", async () => {
    prisma.businessProfile.findUnique.mockResolvedValue({ id: "bp-1", kybStatus: KybStatus.APPROVED });
    prisma.businessProfile.update.mockResolvedValue({ id: "bp-1", kybStatus: KybStatus.PENDING });

    const updated = await service.decide("bp-1", "admin-1", {
      decision: "PENDING",
      reason: "Re-opened for compliance re-verification",
    });
    expect(updated.kybStatus).toBe(KybStatus.PENDING);
    expect(prisma.adminAuditLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        adminId: "admin-1",
        action: "KYB_RESET_PENDING",
        targetType: "BusinessProfile",
        targetId: "bp-1",
      }),
    });
  });

  it("allows LOGISTICS user to submit KYB and retrieve profile via shared KYB flow", async () => {
    prisma.businessProfile.findUnique
      .mockResolvedValueOnce({
        id: "bp-log-1",
        userId: "log-user-1",
        kybStatus: KybStatus.NOT_SUBMITTED,
        contactPhone: null,
      })
      .mockResolvedValueOnce({
        id: "bp-log-1",
        userId: "log-user-1",
        businessName: "AfriHaul Freight Ltd",
        kybStatus: KybStatus.PENDING,
        country: { isoCode: "NG" },
        documents: [],
        categories: [],
      });
    prisma.user.findUnique.mockResolvedValue({
      id: "log-user-1",
      role: Role.LOGISTICS,
      countryId: "c-ng",
    });
    prisma.country.findUnique.mockResolvedValue({ id: "c-ng", isoCode: "NG" });
    prisma.businessProfile.upsert.mockResolvedValue({
      id: "bp-log-1",
      userId: "log-user-1",
      businessName: "AfriHaul Freight Ltd",
      kybStatus: KybStatus.PENDING,
      registrationNumberMasked: "RC-****7410",
      country: { isoCode: "NG" },
      documents: [],
    });

    const submitted = await service.submit("log-user-1", {
      businessName: "AfriHaul Freight Ltd",
      countryCode: "NG",
      contactPhone: "+2348005550199",
      registrationNumber: "RC-7777410",
    });

    expect(submitted.kybStatus).toBe(KybStatus.PENDING);
    expect(submitted.businessName).toBe("AfriHaul Freight Ltd");
    expect(submitted.countryCode).toBe("NG");

    const mine = await service.getMine("log-user-1");
    expect(mine.id).toBe("bp-log-1");
    expect(mine.kybStatus).toBe(KybStatus.PENDING);
  });

  describe("updateCategories", () => {
    const catId1 = "11111111-1111-4111-8111-111111111111";
    const catId2 = "22222222-2222-4222-8222-222222222222";

    it("validates UpdateBusinessCategoriesDto bounds and UUID format", () => {
      expect(UpdateBusinessCategoriesDto.schema.safeParse({ categoryIds: [] }).success).toBe(false);
      expect(
        UpdateBusinessCategoriesDto.schema.safeParse({ categoryIds: ["not-a-uuid"] }).success,
      ).toBe(false);
      expect(
        UpdateBusinessCategoriesDto.schema.safeParse({
          categoryIds: Array.from({ length: 11 }, (_, i) => `11111111-1111-4111-8111-00000000000${i}`),
        }).success,
      ).toBe(false);
      expect(
        UpdateBusinessCategoriesDto.schema.safeParse({ categoryIds: [catId1, catId2] }).success,
      ).toBe(true);
    });

    it("throws KYB_PROFILE_NOT_FOUND when supplier has no business profile", async () => {
      prisma.businessProfile.findUnique.mockResolvedValue(null);

      await expect(service.updateCategories("sup-1", { categoryIds: [catId1] })).rejects.toMatchObject({
        response: expect.objectContaining({ code: ErrorCode.KYB_PROFILE_NOT_FOUND }),
      });
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it("throws CATEGORY_NOT_FOUND when any categoryId does not exist", async () => {
      prisma.businessProfile.findUnique.mockResolvedValue({ id: "bp-1", userId: "sup-1" });
      geo.requireCategory.mockRejectedValueOnce(
        new NotFoundException({
          code: ErrorCode.CATEGORY_NOT_FOUND,
          message: "Category not found",
        }),
      );

      await expect(
        service.updateCategories("sup-1", { categoryIds: [catId1, catId2] }),
      ).rejects.toMatchObject({
        response: expect.objectContaining({ code: ErrorCode.CATEGORY_NOT_FOUND }),
      });
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it("replaces BusinessCategory rows inside $transaction and deduplicates IDs", async () => {
      prisma.businessProfile.findUnique
        .mockResolvedValueOnce({ id: "bp-1", userId: "sup-1" })
        .mockResolvedValueOnce({
          id: "bp-1",
          userId: "sup-1",
          businessName: "Agro Ltd",
          country: { isoCode: "NG" },
          documents: [],
          categories: [
            { categoryId: catId1, category: { id: catId1, slug: "agriculture", name: "Agriculture" } },
            { categoryId: catId2, category: { id: catId2, slug: "textiles", name: "Textiles" } },
          ],
        });

      const updated = await controller.updateCategories(
        { sub: "sup-1", role: Role.SUPPLIER },
        { categoryIds: [catId1, catId2, catId1] } as any,
      );

      expect(geo.requireCategory).toHaveBeenCalledTimes(2);
      expect(prisma.$transaction).toHaveBeenCalledTimes(1);
      expect(prisma.businessCategory.deleteMany).toHaveBeenCalledWith({
        where: { businessProfileId: "bp-1" },
      });
      expect(prisma.businessCategory.createMany).toHaveBeenCalledWith({
        data: [
          { businessProfileId: "bp-1", categoryId: catId1 },
          { businessProfileId: "bp-1", categoryId: catId2 },
        ],
      });
      expect(updated.categories).toEqual([
        { id: catId1, slug: "agriculture", name: "Agriculture" },
        { id: catId2, slug: "textiles", name: "Textiles" },
      ]);
    });
  });

  describe("Controller role authorization metadata", () => {
    it("allows both SUPPLIER and LOGISTICS on /business-profile/me* and POST /business-profile", () => {
      for (const method of [
        "mine",
        "updateDetails",
        "submit",
        "updateKyb",
        "uploadDocument",
        "getSupplierDocUrl",
        "deleteDocument",
      ] as const) {
        const fn = (BusinessProfilesController.prototype as any)[method];
        expect(Reflect.getMetadata(ROLES_KEY, fn)).toEqual([Role.SUPPLIER, Role.LOGISTICS]);
      }
    });

    it("restricts updateCategories to Role.SUPPLIER and admin KYB routes to Role.ADMIN", () => {
      expect(
        Reflect.getMetadata(ROLES_KEY, BusinessProfilesController.prototype.updateCategories),
      ).toEqual([Role.SUPPLIER]);

      for (const method of ["queue", "getAdminDocUrl", "getAdminProfile", "decide"] as const) {
        const fn = (BusinessProfilesController.prototype as any)[method];
        expect(Reflect.getMetadata(ROLES_KEY, fn)).toEqual([Role.ADMIN]);
      }
    });
  });
});
