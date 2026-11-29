import { ForbiddenException, NotFoundException } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { ErrorCode, KybStatus, MediaModerationStatus } from "@afritrade/shared";
import { PrismaModule } from "../../prisma/prisma.module";
import { PrismaService } from "../../prisma/prisma.service";
import { GeoService } from "../geo/geo.service";
import { MediaService } from "../media/media.service";
import { SettingsModule } from "../settings/settings.module";
import { CatalogController } from "./catalog.controller";
import { CatalogModule } from "./catalog.module";
import { CatalogService } from "./catalog.service";

describe("CatalogService", () => {
  let service: CatalogService;
  let prisma: any;
  let geo: {
    requireCategory: jest.Mock;
    requireCurrency: jest.Mock;
  };
  let mediaService: {
    attachAssets: jest.Mock;
    toMediaAssetDto: jest.Mock;
  };

  const categoryId = "11111111-1111-4111-8111-111111111111";
  const categoryId2 = "22222222-2222-4222-8222-222222222222";
  const assetId1 = "33333333-3333-4333-8333-333333333333";
  const assetId2 = "44444444-4444-4444-8444-444444444444";

  const mockCategory = {
    id: categoryId,
    slug: "agriculture",
    name: "Agriculture",
    isActive: true,
    sortOrder: 1,
  };

  const mockCurrency = {
    id: "curr-ngn",
    code: "NGN",
    minorUnitExponent: 2,
  };

  beforeEach(() => {
    prisma = {
      product: {
        count: jest.fn().mockResolvedValue(1),
        findMany: jest.fn().mockResolvedValue([
          {
            id: "p-1",
            name: "Cocoa",
            categoryId,
            category: { id: categoryId, slug: "agriculture", name: "Agriculture" },
            images: [],
          },
        ]),
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
      },
      businessProfile: {
        findUnique: jest.fn(),
      },
      $transaction: jest.fn((cb: (tx: any) => any) => cb(prisma)),
    };

    geo = {
      requireCategory: jest.fn().mockResolvedValue(mockCategory),
      requireCurrency: jest.fn().mockResolvedValue(mockCurrency),
    };

    mediaService = {
      attachAssets: jest.fn().mockResolvedValue([
        {
          id: assetId1,
          ownerId: "u-1",
          objectKey: "media/u-1/img1.jpg",
          url: "data:image/jpeg;base64,abc",
          mimeType: "image/jpeg",
          fileSizeBytes: 1024,
          width: null,
          height: null,
          sortOrder: 0,
          moderationStatus: MediaModerationStatus.PENDING,
          rejectReason: null,
          productId: "p-new",
          requirementId: null,
          bidId: null,
          createdAt: new Date().toISOString(),
        },
      ]),
      toMediaAssetDto: jest.fn((img: any) => ({
        ...img,
        url: img.url ?? `https://mock-storage.local/${img.objectKey}`,
      })),
    };

    service = new CatalogService(
      prisma as unknown as PrismaService,
      geo as unknown as GeoService,
      mediaService as unknown as MediaService,
    );
  });

  describe("list & get", () => {
    it("lists active products filtered by categoryId, country, and q with approved images and category relation", async () => {
      const products = await service.list({
        page: 2,
        limit: 10,
        categoryId,
        country: "ng",
        q: "cocoa",
      });

      expect(products).toHaveLength(1);
      expect(products[0].name).toBe("Cocoa");
      expect(products.meta).toEqual({ page: 2, limit: 10, total: 1 });
      expect(prisma.product.findMany).toHaveBeenCalledWith({
        where: {
          isActive: true,
          categoryId,
          businessProfile: { country: { isoCode: "NG" } },
          OR: [
            { name: { contains: "cocoa", mode: "insensitive" } },
            { description: { contains: "cocoa", mode: "insensitive" } },
          ],
        },
        skip: 10,
        take: 10,
        include: {
          currency: true,
          category: { select: { id: true, slug: true, name: true } },
          images: {
            where: { moderationStatus: MediaModerationStatus.APPROVED },
            orderBy: { sortOrder: "asc" },
          },
          businessProfile: {
            select: {
              id: true,
              userId: true,
              businessName: true,
              country: true,
              kybStatus: true,
            },
          },
        },
        orderBy: { createdAt: "desc" },
      });
    });

    it("get throws NotFoundException with CATALOG_PRODUCT_NOT_FOUND when product is not found", async () => {
      prisma.product.findUnique.mockResolvedValue(null);
      await expect(service.get("missing-p")).rejects.toMatchObject({
        response: expect.objectContaining({ code: ErrorCode.CATALOG_PRODUCT_NOT_FOUND }),
      });
    });
  });

  describe("create", () => {
    it("rejects with KYB_SUPPLIER_NOT_APPROVED if supplier KYB is not APPROVED", async () => {
      prisma.businessProfile.findUnique.mockResolvedValue({
        id: "bp-1",
        kybStatus: KybStatus.PENDING,
      });

      await expect(
        service.create("u-1", {
          name: "Coffee Beans",
          description: "Fresh",
          categoryId,
          price: "500.00",
          currencyCode: "NGN",
        }),
      ).rejects.toMatchObject({
        response: expect.objectContaining({ code: ErrorCode.KYB_SUPPLIER_NOT_APPROVED }),
      });
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it("rejects with CATEGORY_NOT_FOUND when categoryId does not resolve", async () => {
      prisma.businessProfile.findUnique.mockResolvedValue({
        id: "bp-1",
        kybStatus: KybStatus.APPROVED,
      });
      geo.requireCategory.mockRejectedValue(
        new NotFoundException({
          code: ErrorCode.CATEGORY_NOT_FOUND,
          message: "Category not found",
        }),
      );

      await expect(
        service.create("u-1", {
          name: "Coffee Beans",
          description: "Fresh",
          categoryId,
          price: "500.00",
          currencyCode: "NGN",
        }),
      ).rejects.toThrow(NotFoundException);
    });

    it("rejects with GEO_CURRENCY_NOT_SUPPORTED when currencyCode is unsupported", async () => {
      prisma.businessProfile.findUnique.mockResolvedValue({
        id: "bp-1",
        kybStatus: KybStatus.APPROVED,
      });
      geo.requireCurrency.mockRejectedValue(
        new NotFoundException({
          code: ErrorCode.GEO_CURRENCY_NOT_SUPPORTED,
          message: "Currency EUR not supported",
        }),
      );

      await expect(
        service.create("u-1", {
          name: "Coffee Beans",
          description: "Fresh",
          categoryId,
          price: "500.00",
          currencyCode: "EUR",
        }),
      ).rejects.toThrow(NotFoundException);
    });

    it("creates product inside $transaction with categoryId and attaches media assets", async () => {
      prisma.businessProfile.findUnique.mockResolvedValue({
        id: "bp-1",
        kybStatus: KybStatus.APPROVED,
      });
      prisma.product.create.mockResolvedValue({
        id: "p-new",
        businessProfileId: "bp-1",
        name: "Coffee Beans",
        description: "Fresh",
        categoryId,
        category: { id: categoryId, slug: "agriculture", name: "Agriculture" },
        price: "500.00",
        currencyId: "curr-ngn",
        currency: mockCurrency,
        images: [],
      });

      const product = await service.create("u-1", {
        name: "Coffee Beans",
        description: "Fresh",
        categoryId,
        price: "500.00",
        currencyCode: "NGN",
        mediaAssetIds: [assetId1],
      });

      expect(geo.requireCategory).toHaveBeenCalledWith(categoryId);
      expect(geo.requireCurrency).toHaveBeenCalledWith("NGN");
      expect(prisma.$transaction).toHaveBeenCalledTimes(1);
      expect(prisma.product.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            businessProfileId: "bp-1",
            name: "Coffee Beans",
            description: "Fresh",
            categoryId,
            price: "500.00",
            currencyId: "curr-ngn",
          }),
        }),
      );
      const createData = prisma.product.create.mock.calls[0][0].data;
      expect("category" in createData).toBe(false);
      expect(mediaService.attachAssets).toHaveBeenCalledWith(
        {
          ownerId: "u-1",
          assetIds: [assetId1],
          target: { type: "product", id: "p-new" },
        },
        prisma,
      );
      expect(product.name).toBe("Coffee Beans");
      expect(product.images).toHaveLength(1);
      expect(product.images[0].id).toBe(assetId1);
    });

    it("creates product without calling mediaService.attachAssets when mediaAssetIds is omitted", async () => {
      prisma.businessProfile.findUnique.mockResolvedValue({
        id: "bp-1",
        kybStatus: KybStatus.APPROVED,
      });
      prisma.product.create.mockResolvedValue({
        id: "p-new",
        name: "Shea Butter",
        categoryId,
        images: [],
      });

      const product = await service.create("u-1", {
        name: "Shea Butter",
        description: "Unrefined",
        categoryId,
        price: "250.00",
        currencyCode: "NGN",
      });

      expect(product.name).toBe("Shea Butter");
      expect(mediaService.attachAssets).not.toHaveBeenCalled();
    });
  });

  describe("listMine", () => {
    it("returns empty array if supplier has no business profile", async () => {
      prisma.businessProfile.findUnique.mockResolvedValue(null);
      expect(await service.listMine("u-1")).toEqual([]);
    });

    it("returns products belonging to supplier with currency, category, and all images ordered by sortOrder", async () => {
      prisma.businessProfile.findUnique.mockResolvedValue({
        id: "bp-1",
        kybStatus: KybStatus.APPROVED,
      });
      prisma.product.findMany.mockResolvedValue([
        {
          id: "p-1",
          name: "Cocoa",
          businessProfileId: "bp-1",
          categoryId,
          category: { id: categoryId, slug: "agriculture", name: "Agriculture" },
          images: [{ id: assetId1, moderationStatus: MediaModerationStatus.PENDING, sortOrder: 0 }],
        },
      ]);

      const products = await service.listMine("u-1");
      expect(products).toHaveLength(1);
      expect(prisma.product.findMany).toHaveBeenCalledWith({
        where: { businessProfileId: "bp-1" },
        include: {
          currency: true,
          category: { select: { id: true, slug: true, name: true } },
          images: { orderBy: { sortOrder: "asc" } },
        },
        orderBy: { createdAt: "desc" },
      });
    });
  });

  describe("update", () => {
    it("rejects if supplier does not own the product", async () => {
      prisma.product.findUnique.mockResolvedValue({
        id: "p-1",
        businessProfileId: "bp-other",
        images: [],
      });
      prisma.businessProfile.findUnique.mockResolvedValue({
        id: "bp-1",
        kybStatus: KybStatus.APPROVED,
      });

      await expect(
        service.update("u-1", "p-1", { name: "Updated Name" }),
      ).rejects.toThrow(ForbiddenException);
    });

    it("validates categoryId, resolves currencyCode, attaches new media assets, and updates product", async () => {
      const updatedCategory = {
        id: categoryId2,
        slug: "textiles",
        name: "Textiles",
        isActive: true,
      };
      geo.requireCategory.mockResolvedValue(updatedCategory);
      geo.requireCurrency.mockResolvedValue({ id: "curr-ghs", code: "GHS", minorUnitExponent: 2 });

      prisma.product.findUnique.mockResolvedValue({
        id: "p-1",
        businessProfileId: "bp-1",
        categoryId,
        images: [{ id: assetId1 }],
      });
      prisma.businessProfile.findUnique.mockResolvedValue({
        id: "bp-1",
        kybStatus: KybStatus.APPROVED,
      });
      mediaService.attachAssets.mockResolvedValue([
        {
          id: assetId2,
          ownerId: "u-1",
          objectKey: "media/u-1/img2.jpg",
          mimeType: "image/jpeg",
          fileSizeBytes: 2048,
          sortOrder: 1,
          moderationStatus: MediaModerationStatus.PENDING,
          productId: "p-1",
          createdAt: new Date().toISOString(),
        },
      ]);
      prisma.product.update.mockResolvedValue({
        id: "p-1",
        name: "Updated Ginger",
        categoryId: categoryId2,
        category: { id: categoryId2, slug: "textiles", name: "Textiles" },
        price: "1200.00",
        currencyId: "curr-ghs",
        imageUrl: null,
        isActive: false,
        images: [{ id: assetId1, sortOrder: 0 }],
      });

      const updated = await service.update("u-1", "p-1", {
        name: "Updated Ginger",
        categoryId: categoryId2,
        price: "1200.00",
        currencyCode: "GHS",
        imageUrl: null,
        isActive: false,
        mediaAssetIds: [assetId1, assetId2],
      });

      expect(geo.requireCategory).toHaveBeenCalledWith(categoryId2);
      expect(geo.requireCurrency).toHaveBeenCalledWith("GHS");
      expect(mediaService.attachAssets).toHaveBeenCalledWith(
        {
          ownerId: "u-1",
          assetIds: [assetId2],
          target: { type: "product", id: "p-1" },
        },
        prisma,
      );
      expect(prisma.product.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "p-1" },
          data: expect.objectContaining({
            name: "Updated Ginger",
            categoryId: categoryId2,
            price: "1200.00",
            currencyId: "curr-ghs",
            imageUrl: null,
            isActive: false,
          }),
        }),
      );
      expect(updated.name).toBe("Updated Ginger");
      expect(updated.images.map((i: any) => i.id)).toEqual([assetId1, assetId2]);
    });

    it("rejects with NotFoundException when currencyCode is unsupported", async () => {
      prisma.product.findUnique.mockResolvedValue({
        id: "p-1",
        businessProfileId: "bp-1",
        images: [],
      });
      prisma.businessProfile.findUnique.mockResolvedValue({
        id: "bp-1",
        kybStatus: KybStatus.APPROVED,
      });
      geo.requireCurrency.mockRejectedValue(
        new NotFoundException({
          code: ErrorCode.GEO_CURRENCY_NOT_SUPPORTED,
          message: "Currency EUR not supported",
        }),
      );

      await expect(
        service.update("u-1", "p-1", { currencyCode: "EUR" }),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe("public contact masking", () => {
    const rawProductWithLeaks = {
      id: "p-1",
      businessProfileId: "bp-1",
      name: "Raw Cocoa Beans",
      description: "Grade A cocoa",
      categoryId,
      category: { id: categoryId, slug: "agriculture", name: "Agriculture" },
      images: [
        {
          id: assetId1,
          objectKey: "media/seller-u-1/cocoa.jpg",
          mimeType: "image/jpeg",
          sortOrder: 0,
          moderationStatus: MediaModerationStatus.APPROVED,
        },
      ],
      price: "1500.00",
      currencyId: "curr-1",
      currency: { id: "curr-1", code: "NGN" },
      imageUrl: null,
      isActive: true,
      user: {
        id: "seller-u-1",
        email: "top-level-leak@africocoa.ng",
        phone: "+2348000000001",
      },
      businessProfile: {
        id: "bp-1",
        userId: "seller-u-1",
        businessName: "AfriCocoa Exports Ltd",
        country: { id: "ng-1", isoCode: "NG", name: "Nigeria" },
        kybStatus: KybStatus.APPROVED,
        contactPhone: "+2348099999999",
        businessEmail: "sales@africocoa.ng",
        businessAddress: "12 Marina Road, Lagos",
        registrationNumberHash: "hash-reg",
        taxIdHash: "hash-tax",
        user: {
          id: "seller-u-1",
          email: "owner-leak@africocoa.ng",
          phone: "+2348011111111",
        },
      },
    };

    it("strips all contact fields from GET /products (list) and exposes category, approved images, businessName, country, kybStatus, and sellerUserId", async () => {
      prisma.product.findMany.mockResolvedValue([rawProductWithLeaks]);

      const products = await service.list({ page: 1, limit: 20 });

      expect(prisma.product.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          include: {
            currency: true,
            category: { select: { id: true, slug: true, name: true } },
            images: {
              where: { moderationStatus: MediaModerationStatus.APPROVED },
              orderBy: { sortOrder: "asc" },
            },
            businessProfile: {
              select: {
                id: true,
                userId: true,
                businessName: true,
                country: true,
                kybStatus: true,
              },
            },
          },
        }),
      );

      const item = products[0] as any;
      expect(item.sellerUserId).toBe("seller-u-1");
      expect(item.user).toBeUndefined();
      expect(item.category).toEqual({ id: categoryId, slug: "agriculture", name: "Agriculture" });
      expect(item.images).toHaveLength(1);
      expect(item.businessProfile).toEqual({
        id: "bp-1",
        businessName: "AfriCocoa Exports Ltd",
        country: { id: "ng-1", isoCode: "NG", name: "Nigeria" },
        kybStatus: KybStatus.APPROVED,
        sellerUserId: "seller-u-1",
      });
      expect(item.businessProfile.contactPhone).toBeUndefined();
      expect(item.businessProfile.businessEmail).toBeUndefined();
      expect(item.businessProfile.businessAddress).toBeUndefined();
      expect(item.businessProfile.user).toBeUndefined();
      expect(item.businessProfile.registrationNumberHash).toBeUndefined();
      expect(item.businessProfile.taxIdHash).toBeUndefined();
    });

    it("strips all contact fields from GET /products/:id (get) and exposes category, approved images, businessName, country, kybStatus, and sellerUserId", async () => {
      prisma.product.findUnique.mockResolvedValue(rawProductWithLeaks);

      const product = (await service.get("p-1")) as any;

      expect(prisma.product.findUnique).toHaveBeenCalledWith({
        where: { id: "p-1" },
        include: {
          currency: true,
          category: { select: { id: true, slug: true, name: true } },
          images: {
            where: { moderationStatus: MediaModerationStatus.APPROVED },
            orderBy: { sortOrder: "asc" },
          },
          businessProfile: {
            select: {
              id: true,
              userId: true,
              businessName: true,
              country: true,
              kybStatus: true,
            },
          },
        },
      });

      expect(product.sellerUserId).toBe("seller-u-1");
      expect(product.user).toBeUndefined();
      expect(product.category).toEqual({ id: categoryId, slug: "agriculture", name: "Agriculture" });
      expect(product.images).toHaveLength(1);
      expect(product.businessProfile).toEqual({
        id: "bp-1",
        businessName: "AfriCocoa Exports Ltd",
        country: { id: "ng-1", isoCode: "NG", name: "Nigeria" },
        kybStatus: KybStatus.APPROVED,
        sellerUserId: "seller-u-1",
      });
      expect(product.businessProfile.contactPhone).toBeUndefined();
      expect(product.businessProfile.businessEmail).toBeUndefined();
      expect(product.businessProfile.businessAddress).toBeUndefined();
      expect(product.businessProfile.user).toBeUndefined();
    });
  });

  describe("listAdmin()", () => {
    it("returns all products regardless of isActive when isActive filter is omitted", async () => {
      prisma.product.count.mockResolvedValueOnce(2);
      prisma.product.findMany.mockResolvedValueOnce([
        { id: "p-1", name: "Active Product", isActive: true, images: [] },
        { id: "p-2", name: "Inactive Product", isActive: false, images: [] },
      ]);

      const result = await service.listAdmin({ page: 1, limit: 20 });

      expect(prisma.product.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {},
        }),
      );
      expect(result.data).toHaveLength(2);
    });

    it("filters by isActive, categoryId, country, and q when provided", async () => {
      prisma.product.count.mockResolvedValueOnce(1);
      prisma.product.findMany.mockResolvedValueOnce([
        { id: "p-2", name: "Inactive Cocoa", isActive: false, images: [] },
      ]);

      const result = await service.listAdmin({
        page: 1,
        limit: 10,
        isActive: false,
        categoryId,
        country: "NG",
        q: "Cocoa",
      });

      expect(prisma.product.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            isActive: false,
            categoryId,
            businessProfile: { country: { isoCode: "NG" } },
            OR: [
              { name: { contains: "Cocoa", mode: "insensitive" } },
              { description: { contains: "Cocoa", mode: "insensitive" } },
            ],
          },
        }),
      );
      expect(result.data).toHaveLength(1);
    });
  });

  describe("CatalogModule DI wiring", () => {
    it("wires CatalogController and CatalogService with GeoModule and MediaModule", async () => {
      const moduleRef = await Test.createTestingModule({
        imports: [PrismaModule, SettingsModule, CatalogModule],
      })
        .overrideProvider(PrismaService)
        .useValue(prisma)
        .compile();

      const controller = moduleRef.get(CatalogController);
      const wiredService = moduleRef.get(CatalogService);
      expect(controller).toBeInstanceOf(CatalogController);
      expect(wiredService).toBeInstanceOf(CatalogService);
      await moduleRef.close();
    });
  });
});
