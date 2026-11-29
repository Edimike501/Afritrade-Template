import { ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import {
  type AdminProductQuery,
  ErrorCode,
  KybStatus,
  MediaModerationStatus,
  type CreateProductInput,
  type ProductQuery,
  type UpdateProductInput,
} from "@afritrade/shared";
import { Paginated } from "../../common/paginated";
import { PrismaService } from "../../prisma/prisma.service";
import { GeoService } from "../geo/geo.service";
import { MediaService } from "../media/media.service";
import {
  maskPublicProduct,
  PUBLIC_CATALOG_BUSINESS_PROFILE_SELECT,
} from "./catalog-masking";

const PUBLIC_PRODUCT_INCLUDE = {
  currency: true,
  category: { select: { id: true, slug: true, name: true } },
  images: {
    where: { moderationStatus: MediaModerationStatus.APPROVED },
    orderBy: { sortOrder: "asc" as const },
  },
  businessProfile: { select: PUBLIC_CATALOG_BUSINESS_PROFILE_SELECT },
} as const;

const SUPPLIER_PRODUCT_INCLUDE = {
  currency: true,
  category: { select: { id: true, slug: true, name: true } },
  images: { orderBy: { sortOrder: "asc" as const } },
  businessProfile: { include: { country: true } },
} as const;

const MINE_PRODUCT_INCLUDE = {
  currency: true,
  category: { select: { id: true, slug: true, name: true } },
  images: { orderBy: { sortOrder: "asc" as const } },
} as const;

@Injectable()
export class CatalogService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly geo: GeoService,
    private readonly mediaService: MediaService,
  ) {}

  async list(query: ProductQuery) {
    const where: Prisma.ProductWhereInput = { isActive: true };
    if (query.categoryId) {
      where.categoryId = query.categoryId;
    }
    if (query.country) {
      where.businessProfile = { country: { isoCode: query.country.toUpperCase() } };
    }
    if (query.q) {
      where.OR = [
        { name: { contains: query.q, mode: "insensitive" } },
        { description: { contains: query.q, mode: "insensitive" } },
      ];
    }

    const page = query.page ?? 1;
    const limit = query.limit ?? 20;

    const [total, items] = await Promise.all([
      this.prisma.product.count ? this.prisma.product.count({ where }) : Promise.resolve(0),
      this.prisma.product.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        include: PUBLIC_PRODUCT_INCLUDE,
        orderBy: { createdAt: "desc" },
      }),
    ]);

    const finalTotal = typeof total === "number" && total > 0 ? total : items.length;
    return new Paginated(
      items.map((item) => maskPublicProduct(this.withResolvedImages(item))),
      { page, limit, total: finalTotal },
    );
  }

  async listAdmin(query: AdminProductQuery) {
    const where: Prisma.ProductWhereInput = {};
    if (query.isActive !== undefined) {
      where.isActive = query.isActive;
    }
    if (query.categoryId) {
      where.categoryId = query.categoryId;
    }
    if (query.country) {
      where.businessProfile = { country: { isoCode: query.country.toUpperCase() } };
    }
    if (query.q) {
      where.OR = [
        { name: { contains: query.q, mode: "insensitive" } },
        { description: { contains: query.q, mode: "insensitive" } },
      ];
    }

    const page = query.page ?? 1;
    const limit = query.limit ?? 20;

    const [total, items] = await Promise.all([
      this.prisma.product.count ? this.prisma.product.count({ where }) : Promise.resolve(0),
      this.prisma.product.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        include: SUPPLIER_PRODUCT_INCLUDE,
        orderBy: { createdAt: "desc" },
      }),
    ]);

    const finalTotal = typeof total === "number" && total > 0 ? total : items.length;
    return new Paginated(
      items.map((item) => this.withResolvedImages(item)),
      { page, limit, total: finalTotal },
    );
  }

  async get(id: string) {
    const product = await this.prisma.product.findUnique({
      where: { id },
      include: PUBLIC_PRODUCT_INCLUDE,
    });
    if (!product) {
      throw new NotFoundException({
        code: ErrorCode.CATALOG_PRODUCT_NOT_FOUND,
        message: "Product not found",
      });
    }
    return maskPublicProduct(this.withResolvedImages(product));
  }

  async listMine(userId: string) {
    const profile = await this.prisma.businessProfile.findUnique({ where: { userId } });
    if (!profile) return [];
    const items = await this.prisma.product.findMany({
      where: { businessProfileId: profile.id },
      include: MINE_PRODUCT_INCLUDE,
      orderBy: { createdAt: "desc" },
    });
    return items.map((item) => this.withResolvedImages(item));
  }

  async create(userId: string, input: CreateProductInput) {
    const profile = await this.prisma.businessProfile.findUnique({ where: { userId } });
    if (!profile || (profile.kybStatus as unknown as KybStatus) !== KybStatus.APPROVED) {
      throw new ForbiddenException({
        code: ErrorCode.KYB_SUPPLIER_NOT_APPROVED,
        message: "Only approved suppliers can create products",
      });
    }

    const [category, currency] = await Promise.all([
      this.geo.requireCategory(input.categoryId),
      this.geo.requireCurrency(input.currencyCode),
    ]);

    return this.prisma.$transaction(async (tx) => {
      const created = await tx.product.create({
        data: {
          businessProfileId: profile.id,
          name: input.name,
          description: input.description,
          categoryId: category.id,
          price: input.price,
          currencyId: currency.id,
          imageUrl: input.imageUrl ?? null,
        },
        include: SUPPLIER_PRODUCT_INCLUDE,
      });

      if (input.mediaAssetIds?.length) {
        const attachedImages = await this.mediaService.attachAssets(
          {
            ownerId: userId,
            assetIds: input.mediaAssetIds,
            target: { type: "product", id: created.id },
          },
          tx,
        );
        return {
          ...created,
          images: attachedImages,
        };
      }

      return created;
    });
  }

  async update(userId: string, id: string, input: UpdateProductInput) {
    const existing = await this.prisma.product.findUnique({
      where: { id },
      include: { images: { orderBy: { sortOrder: "asc" } } },
    });
    if (!existing) {
      throw new NotFoundException({
        code: ErrorCode.CATALOG_PRODUCT_NOT_FOUND,
        message: "Product not found",
      });
    }

    const profile = await this.prisma.businessProfile.findUnique({ where: { userId } });
    if (!profile || existing.businessProfileId !== profile.id) {
      throw new ForbiddenException({
        code: ErrorCode.CATALOG_UNAUTHORIZED_ACCESS,
        message: "You can only update your own products",
      });
    }

    const [category, currency] = await Promise.all([
      input.categoryId !== undefined ? this.geo.requireCategory(input.categoryId) : Promise.resolve(null),
      input.currencyCode !== undefined ? this.geo.requireCurrency(input.currencyCode) : Promise.resolve(null),
    ]);

    const existingAssetIds = new Set((existing.images ?? []).map((img) => img.id));
    const newAssetIds = (input.mediaAssetIds ?? []).filter(
      (assetId) => !existingAssetIds.has(assetId),
    );

    return this.prisma.$transaction(async (tx) => {
      const attachedImages =
        newAssetIds.length > 0
          ? await this.mediaService.attachAssets(
              {
                ownerId: userId,
                assetIds: newAssetIds,
                target: { type: "product", id },
              },
              tx,
            )
          : [];

      const saved = await tx.product.update({
        where: { id },
        data: {
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.description !== undefined ? { description: input.description } : {}),
          ...(category ? { categoryId: category.id } : {}),
          ...(input.price !== undefined ? { price: input.price } : {}),
          ...(currency ? { currencyId: currency.id } : {}),
          ...(input.imageUrl !== undefined ? { imageUrl: input.imageUrl } : {}),
          ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        },
        include: SUPPLIER_PRODUCT_INCLUDE,
      });

      if (attachedImages.length > 0) {
        const savedImages = saved.images ?? [];
        const savedIds = new Set(savedImages.map((img) => img.id));
        return this.withResolvedImages({
          ...saved,
          images: [...savedImages, ...attachedImages.filter((img) => !savedIds.has(img.id))],
        });
      }

      return this.withResolvedImages(saved);
    });
  }

  private withResolvedImages<T extends { images?: any[] }>(product: T): T {
    if (!Array.isArray(product.images)) {
      return product;
    }
    return {
      ...product,
      images: product.images.map((img) => this.mediaService.toMediaAssetDto(img)),
    };
  }
}
