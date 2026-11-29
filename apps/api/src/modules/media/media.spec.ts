import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  InternalServerErrorException,
  NotFoundException,
} from "@nestjs/common";
import type { ConfigService } from "@nestjs/config";
import { Test } from "@nestjs/testing";
import {
  AccountStatus,
  ErrorCode,
  MediaAssetDtoSchema,
  MediaModerationStatus,
  Role,
  TrustLevel,
} from "@afritrade/shared";
import { ROLES_KEY } from "../../common/decorators/roles.decorator";
import { IS_PUBLIC_KEY } from "../../common/decorators/public.decorator";
import type { JwtUser } from "../../common/decorators/current-user.decorator";
import type { Env } from "../../config/env.validation";
import { PrismaService } from "../../prisma/prisma.service";
import { SettingsService } from "../settings/settings.service";
import { ModerateMediaDto, UploadMediaDto } from "./dto/media.dto";
import { MediaController } from "./media.controller";
import { MediaModule } from "./media.module";
import { MediaService } from "./media.service";

const SWAGGER_API_TAGS = "swagger/apiUseTags";
const SWAGGER_API_OPERATION = "swagger/apiOperation";

describe("MediaService, MediaController & MediaModule", () => {
  const ownerId = "11111111-1111-4111-8111-111111111111";
  const otherUserId = "22222222-2222-4222-8222-222222222222";
  const adminId = "33333333-3333-4333-8333-333333333333";
  const assetId1 = "44444444-4444-4444-8444-444444444444";
  const assetId2 = "55555555-5555-4555-8555-555555555555";
  const productId = "66666666-6666-4666-8666-666666666666";
  const requirementId = "77777777-7777-4777-8777-777777777777";
  const bidId = "88888888-8888-4888-8888-888888888888";

  const sampleBytes = Buffer.from("fake-image-payload-bytes");
  const sampleBase64 = sampleBytes.toString("base64");

  let service: MediaService;
  let controller: MediaController;
  let prisma: {
    user: { findUnique: jest.Mock };
    mediaAsset: {
      create: jest.Mock;
      findUnique: jest.Mock;
      findMany: jest.Mock;
      count: jest.Mock;
      update: jest.Mock;
      delete: jest.Mock;
    };
    adminAuditLog: { create: jest.Mock };
    $transaction: jest.Mock;
  };
  let settings: { get: jest.Mock };
  let configValues: Record<string, string | undefined>;
  let config: { get: jest.Mock };

  beforeEach(() => {
    prisma = {
      user: {
        findUnique: jest.fn(),
      },
      mediaAsset: {
        create: jest.fn(),
        findUnique: jest.fn(),
        findMany: jest.fn(),
        count: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
      adminAuditLog: {
        create: jest.fn().mockResolvedValue({ id: "audit-1" }),
      },
      $transaction: jest.fn(async (cb: (tx: typeof prisma) => Promise<unknown>) => cb(prisma)),
    };

    settings = {
      get: jest.fn(async (key: string) => {
        if (key === "media.max_file_mb") return 5;
        if (key === "media.max_images_per_post") return 5;
        return 5;
      }),
    };

    configValues = {
      STORAGE_MODE: "simulated",
    };
    config = {
      get: jest.fn((key: string) => configValues[key]),
    };

    service = new MediaService(
      prisma as unknown as PrismaService,
      settings as unknown as SettingsService,
      config as unknown as ConfigService<Env, true>,
    );
    controller = new MediaController(service);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe("upload()", () => {
    it("rejects unsupported MIME types with BadRequestException(MEDIA_INVALID_TYPE)", async () => {
      await expect(
        service.upload(ownerId, {
          fileName: "doc.pdf",
          mimeType: "application/pdf" as unknown as "image/jpeg",
          fileSizeBytes: sampleBytes.byteLength,
          fileBase64: sampleBase64,
        }),
      ).rejects.toMatchObject({
        response: expect.objectContaining({ code: ErrorCode.MEDIA_INVALID_TYPE }),
      });

      await expect(
        service.upload(ownerId, {
          fileName: "vector.png",
          mimeType: "image/png",
          fileSizeBytes: sampleBytes.byteLength,
          fileBase64: `data:image/svg+xml;base64,${sampleBase64}`,
        }),
      ).rejects.toMatchObject({
        response: expect.objectContaining({ code: ErrorCode.MEDIA_INVALID_TYPE }),
      });

      await expect(
        service.upload(ownerId, {
          fileName: "inline-svg.png",
          mimeType: "image/png",
          fileSizeBytes: 32,
          fileBase64: "data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg'></svg>",
        }),
      ).rejects.toMatchObject({
        response: expect.objectContaining({ code: ErrorCode.MEDIA_INVALID_TYPE }),
      });

      await expect(
        service.upload(ownerId, {
          fileName: "non-base64-uri.png",
          mimeType: "image/png",
          fileSizeBytes: 12,
          fileBase64: "data:image/png,raw-utf8-text",
        }),
      ).rejects.toMatchObject({
        response: expect.objectContaining({ code: ErrorCode.MEDIA_INVALID_TYPE }),
      });

      expect(prisma.mediaAsset.create).not.toHaveBeenCalled();
    });

    it("rejects files exceeding media.max_file_mb via declared fileSizeBytes OR actual decoded base64 byte length", async () => {
      settings.get.mockResolvedValue(1); // 1 MB = 1_048_576 bytes

      // 1) Declared fileSizeBytes exceeds 1 MB even with tiny base64 payload
      await expect(
        service.upload(ownerId, {
          fileName: "oversized-declared.jpg",
          mimeType: "image/jpeg",
          fileSizeBytes: 1024 * 1024 + 1,
          fileBase64: sampleBase64,
        }),
      ).rejects.toMatchObject({
        response: expect.objectContaining({ code: ErrorCode.MEDIA_FILE_TOO_LARGE }),
      });

      // 2) Spoofed small fileSizeBytes, but actual decoded base64 exceeds 1 MB
      const oversizedBase64 = Buffer.alloc(1024 * 1024 + 64, 1).toString("base64");
      await expect(
        service.upload(ownerId, {
          fileName: "spoofed-size.png",
          mimeType: "image/png",
          fileSizeBytes: 512,
          fileBase64: oversizedBase64,
        }),
      ).rejects.toMatchObject({
        response: expect.objectContaining({ code: ErrorCode.MEDIA_FILE_TOO_LARGE }),
      });

      await expect(
        service.upload(ownerId, {
          fileName: "spoofed-size.png",
          mimeType: "image/png",
          fileSizeBytes: 512,
          fileBase64: oversizedBase64,
        }),
      ).rejects.toThrow(BadRequestException);

      expect(settings.get).toHaveBeenCalledWith("media.max_file_mb");
      expect(prisma.mediaAsset.create).not.toHaveBeenCalled();
    });

    it("rejects empty or invalid base64 payloads", async () => {
      await expect(
        service.upload(ownerId, {
          fileName: "empty.png",
          mimeType: "image/png",
          fileSizeBytes: 10,
          fileBase64: "data:image/png;base64,",
        }),
      ).rejects.toThrow(BadRequestException);

      for (const badPayload of ["not!valid@base64#", "abc", "a==b", "===="]) {
        await expect(
          service.upload(ownerId, {
            fileName: "corrupt.png",
            mimeType: "image/png",
            fileSizeBytes: 16,
            fileBase64: badPayload,
          }),
        ).rejects.toMatchObject({
          response: expect.objectContaining({ code: ErrorCode.VALIDATION_FAILED }),
        });
      }

      expect(prisma.mediaAsset.create).not.toHaveBeenCalled();
    });

    it("sets moderationStatus=PENDING for NEW and VERIFIED users, and APPROVED for TRUSTED and ADMIN users", async () => {
      const cases = [
        { role: Role.BUYER, trustLevel: TrustLevel.NEW, expected: MediaModerationStatus.PENDING },
        { role: Role.SUPPLIER, trustLevel: TrustLevel.VERIFIED, expected: MediaModerationStatus.PENDING },
        { role: Role.SUPPLIER, trustLevel: TrustLevel.TRUSTED, expected: MediaModerationStatus.APPROVED },
        { role: Role.ADMIN, trustLevel: TrustLevel.NEW, expected: MediaModerationStatus.APPROVED },
      ];

      for (const testCase of cases) {
        prisma.user.findUnique.mockResolvedValueOnce({
          id: ownerId,
          role: testCase.role,
          trustLevel: testCase.trustLevel,
          status: AccountStatus.ACTIVE,
        });
        prisma.mediaAsset.create.mockImplementationOnce(async ({ data }) => ({
          id: assetId1,
          ...data,
          rejectReason: null,
          productId: null,
          requirementId: null,
          bidId: null,
          createdAt: new Date("2026-11-22T10:00:00.000Z"),
        }));

        const result = await service.upload(ownerId, {
          fileName: "../../weird name/photo.webp",
          mimeType: "image/webp",
          fileSizeBytes: sampleBytes.byteLength,
          fileBase64: sampleBase64,
          width: 1024,
          height: 768,
        });

        expect(result.moderationStatus).toBe(testCase.expected);
        expect(result.objectKey).toMatch(
          new RegExp(`^media/${ownerId}/[0-9a-f-]{36}\\.webp$`),
        );
        expect(result.url).toBe(`data:image/webp;base64,${sampleBase64}`);
        expect(MediaAssetDtoSchema.safeParse(result).success).toBe(true);
      }
    });

    it("throws USER_NOT_FOUND when uploader does not exist", async () => {
      prisma.user.findUnique.mockResolvedValueOnce(null);

      await expect(
        service.upload(ownerId, {
          fileName: "photo.jpg",
          mimeType: "image/jpeg",
          fileSizeBytes: sampleBytes.byteLength,
          fileBase64: sampleBase64,
        }),
      ).rejects.toMatchObject({
        response: expect.objectContaining({ code: ErrorCode.USER_NOT_FOUND }),
      });
    });

    it("uploads via AWS SigV4 presigned PUT when STORAGE_MODE=r2 and cleans up if R2 fails", async () => {
      configValues = {
        STORAGE_MODE: "r2",
        R2_ACCOUNT_ID: "acct-123",
        R2_ACCESS_KEY_ID: "access-123",
        R2_SECRET_ACCESS_KEY: "secret-123",
        R2_BUCKET_NAME: "afritrade-media",
      };

      const fetchMock = jest
        .spyOn(globalThis, "fetch")
        .mockResolvedValueOnce({ ok: true, status: 200 } as Response);

      prisma.user.findUnique.mockResolvedValueOnce({
        id: ownerId,
        role: Role.SUPPLIER,
        trustLevel: TrustLevel.TRUSTED,
        status: AccountStatus.ACTIVE,
      });
      prisma.mediaAsset.create.mockImplementationOnce(async ({ data }) => ({
        id: assetId1,
        ...data,
        rejectReason: null,
        productId: null,
        requirementId: null,
        bidId: null,
        createdAt: new Date("2026-11-22T10:00:00.000Z"),
      }));

      const result = await service.upload(ownerId, {
        fileName: "product.png",
        mimeType: "image/png",
        fileSizeBytes: sampleBytes.byteLength,
        fileBase64: `data:image/png;base64,${sampleBase64}`,
      });

      expect(fetchMock).toHaveBeenCalledTimes(1);
      const [putUrl, putInit] = fetchMock.mock.calls[0];
      expect(String(putUrl)).toContain("https://acct-123.r2.cloudflarestorage.com/afritrade-media/media/");
      expect(String(putUrl)).toContain("X-Amz-Algorithm=AWS4-HMAC-SHA256");
      expect(putInit?.method).toBe("PUT");
      expect(result.url).toContain("https://acct-123.r2.cloudflarestorage.com/afritrade-media/");
      expect(result.url).toContain("X-Amz-Signature=");

      // Failure path
      fetchMock.mockResolvedValueOnce({ ok: false, status: 502 } as Response);
      prisma.user.findUnique.mockResolvedValueOnce({
        id: ownerId,
        role: Role.SUPPLIER,
        trustLevel: TrustLevel.TRUSTED,
        status: AccountStatus.ACTIVE,
      });

      await expect(
        service.upload(ownerId, {
          fileName: "fail.png",
          mimeType: "image/png",
          fileSizeBytes: sampleBytes.byteLength,
          fileBase64: sampleBase64,
        }),
      ).rejects.toThrow(InternalServerErrorException);
      expect(prisma.mediaAsset.create).toHaveBeenCalledTimes(1);
    });
  });

  describe("attachAssets()", () => {
    it("enforces media.max_images_per_post (5 max -> 6th fails with MEDIA_LIMIT_EXCEEDED)", async () => {
      settings.get.mockResolvedValue(5);
      const sixIds = [
        "10000000-0000-4000-8000-000000000001",
        "10000000-0000-4000-8000-000000000002",
        "10000000-0000-4000-8000-000000000003",
        "10000000-0000-4000-8000-000000000004",
        "10000000-0000-4000-8000-000000000005",
        "10000000-0000-4000-8000-000000000006",
      ];

      prisma.mediaAsset.count.mockResolvedValueOnce(0);
      await expect(
        service.attachAssets({
          ownerId,
          assetIds: sixIds,
          target: { type: "product", id: productId },
        }),
      ).rejects.toMatchObject({
        response: expect.objectContaining({ code: ErrorCode.MEDIA_LIMIT_EXCEEDED }),
      });

      // Existing 4 + 2 new = 6 > 5
      prisma.mediaAsset.count.mockResolvedValueOnce(4);
      await expect(
        service.attachAssets({
          ownerId,
          assetIds: [assetId1, assetId2],
          target: { type: "requirement", id: requirementId },
        }),
      ).rejects.toMatchObject({
        response: expect.objectContaining({ code: ErrorCode.MEDIA_LIMIT_EXCEEDED }),
      });

      expect(settings.get).toHaveBeenCalledWith("media.max_images_per_post");
      expect(prisma.mediaAsset.update).not.toHaveBeenCalled();
    });

    it("rejects missing assets (MEDIA_NOT_FOUND), non-owner assets (MEDIA_FORBIDDEN), and already-attached assets (MEDIA_ALREADY_ATTACHED)", async () => {
      prisma.mediaAsset.count.mockResolvedValue(0);

      // Missing asset
      prisma.mediaAsset.findMany.mockResolvedValueOnce([]);
      await expect(
        service.attachAssets({
          ownerId,
          assetIds: [assetId1],
          target: { type: "product", id: productId },
        }),
      ).rejects.toMatchObject({
        response: expect.objectContaining({ code: ErrorCode.MEDIA_NOT_FOUND }),
      });

      // Owned by another user
      prisma.mediaAsset.findMany.mockResolvedValueOnce([
        {
          id: assetId1,
          ownerId: otherUserId,
          productId: null,
          requirementId: null,
          bidId: null,
        },
      ]);
      await expect(
        service.attachAssets({
          ownerId,
          assetIds: [assetId1],
          target: { type: "product", id: productId },
        }),
      ).rejects.toMatchObject({
        response: expect.objectContaining({ code: ErrorCode.MEDIA_FORBIDDEN }),
      });

      // Already attached to another parent (single-parent invariant)
      prisma.mediaAsset.findMany.mockResolvedValueOnce([
        {
          id: assetId1,
          ownerId,
          productId: null,
          requirementId,
          bidId: null,
        },
      ]);
      await expect(
        service.attachAssets({
          ownerId,
          assetIds: [assetId1],
          target: { type: "bid", id: bidId },
        }),
      ).rejects.toMatchObject({
        response: expect.objectContaining({ code: ErrorCode.MEDIA_ALREADY_ATTACHED }),
      });
      await expect(
        (() => {
          prisma.mediaAsset.findMany.mockResolvedValueOnce([
            {
              id: assetId1,
              ownerId,
              productId,
              requirementId: null,
              bidId: null,
            },
          ]);
          return service.attachAssets({
            ownerId,
            assetIds: [assetId1],
            target: { type: "bid", id: bidId },
          });
        })(),
      ).rejects.toThrow(ConflictException);
    });

    it("attaches assets with target FK and sequential sortOrder, and reuses caller tx when provided", async () => {
      const txMock = {
        mediaAsset: {
          count: jest.fn().mockResolvedValue(0),
          findMany: jest.fn().mockResolvedValue([
            {
              id: assetId2,
              ownerId,
              objectKey: `media/${ownerId}/b.png`,
              mimeType: "image/png",
              fileSizeBytes: 200,
              sortOrder: 0,
              moderationStatus: MediaModerationStatus.PENDING,
              productId: null,
              requirementId: null,
              bidId: null,
              createdAt: new Date("2026-11-22T10:00:00.000Z"),
            },
            {
              id: assetId1,
              ownerId,
              objectKey: `media/${ownerId}/a.jpg`,
              mimeType: "image/jpeg",
              fileSizeBytes: 150,
              sortOrder: 0,
              moderationStatus: MediaModerationStatus.PENDING,
              productId: null,
              requirementId: null,
              bidId: null,
              createdAt: new Date("2026-11-22T10:00:00.000Z"),
            },
          ]),
          update: jest.fn().mockImplementation(async ({ where, data }) => ({
            id: where.id,
            ownerId,
            objectKey: `media/${ownerId}/${where.id}.png`,
            mimeType: "image/png",
            fileSizeBytes: 200,
            sortOrder: data.sortOrder,
            moderationStatus: MediaModerationStatus.PENDING,
            rejectReason: null,
            productId: data.productId ?? null,
            requirementId: data.requirementId ?? null,
            bidId: data.bidId ?? null,
            createdAt: new Date("2026-11-22T10:00:00.000Z"),
          })),
        },
      };

      const attached = await service.attachAssets(
        {
          ownerId,
          assetIds: [assetId1, assetId2],
          target: { type: "requirement", id: requirementId },
        },
        txMock as unknown as any,
      );

      expect(prisma.$transaction).not.toHaveBeenCalled();
      expect(txMock.mediaAsset.update).toHaveBeenNthCalledWith(1, {
        where: { id: assetId1 },
        data: { requirementId, sortOrder: 0 },
      });
      expect(txMock.mediaAsset.update).toHaveBeenNthCalledWith(2, {
        where: { id: assetId2 },
        data: { requirementId, sortOrder: 1 },
      });
      expect(attached.map((a) => ({ id: a.id, sortOrder: a.sortOrder, requirementId: a.requirementId }))).toEqual([
        { id: assetId1, sortOrder: 0, requirementId },
        { id: assetId2, sortOrder: 1, requirementId },
      ]);
    });
  });

  describe("moderate()", () => {
    it("updates moderation fields and writes AdminAuditLog inside a single transaction", async () => {
      prisma.mediaAsset.findUnique.mockResolvedValueOnce({
        id: assetId1,
        ownerId,
        objectKey: `media/${ownerId}/img.jpg`,
        mimeType: "image/jpeg",
        fileSizeBytes: 500,
        sortOrder: 0,
        moderationStatus: MediaModerationStatus.PENDING,
        createdAt: new Date("2026-11-22T10:00:00.000Z"),
      });
      prisma.mediaAsset.update.mockResolvedValueOnce({
        id: assetId1,
        ownerId,
        objectKey: `media/${ownerId}/img.jpg`,
        mimeType: "image/jpeg",
        fileSizeBytes: 500,
        sortOrder: 0,
        moderationStatus: MediaModerationStatus.REJECTED,
        reviewedById: adminId,
        reviewedAt: new Date("2026-11-22T11:00:00.000Z"),
        rejectReason: "Blurry photo with unreadable label",
        productId: null,
        requirementId: null,
        bidId: null,
        createdAt: new Date("2026-11-22T10:00:00.000Z"),
      });

      const moderated = await service.moderate(adminId, assetId1, {
        status: MediaModerationStatus.REJECTED,
        rejectReason: "Blurry photo with unreadable label",
      });

      expect(prisma.$transaction).toHaveBeenCalledTimes(1);
      expect(prisma.mediaAsset.update).toHaveBeenCalledWith({
        where: { id: assetId1 },
        data: expect.objectContaining({
          moderationStatus: MediaModerationStatus.REJECTED,
          reviewedById: adminId,
          reviewedAt: expect.any(Date),
          rejectReason: "Blurry photo with unreadable label",
        }),
      });
      expect(prisma.adminAuditLog.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          adminId,
          action: "MEDIA_REJECT",
          targetType: "MediaAsset",
          targetId: assetId1,
          reason: "Blurry photo with unreadable label",
        }),
      });
      expect(moderated.moderationStatus).toBe(MediaModerationStatus.REJECTED);
      expect(moderated.rejectReason).toBe("Blurry photo with unreadable label");
    });

    it("approves media asset and clears rejectReason with MEDIA_APPROVE audit log", async () => {
      prisma.mediaAsset.findUnique.mockResolvedValueOnce({
        id: assetId1,
        ownerId,
        objectKey: `media/${ownerId}/img.jpg`,
        mimeType: "image/jpeg",
        fileSizeBytes: 500,
        sortOrder: 0,
        moderationStatus: MediaModerationStatus.PENDING,
        createdAt: new Date("2026-11-22T10:00:00.000Z"),
      });
      prisma.mediaAsset.update.mockResolvedValueOnce({
        id: assetId1,
        ownerId,
        objectKey: `media/${ownerId}/img.jpg`,
        mimeType: "image/jpeg",
        fileSizeBytes: 500,
        sortOrder: 0,
        moderationStatus: MediaModerationStatus.APPROVED,
        reviewedById: adminId,
        reviewedAt: new Date("2026-11-22T11:00:00.000Z"),
        rejectReason: null,
        productId: null,
        requirementId: null,
        bidId: null,
        createdAt: new Date("2026-11-22T10:00:00.000Z"),
      });

      const approved = await service.moderate(adminId, assetId1, {
        status: MediaModerationStatus.APPROVED,
      });

      expect(approved.moderationStatus).toBe(MediaModerationStatus.APPROVED);
      expect(approved.rejectReason).toBeNull();
      expect(prisma.adminAuditLog.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          adminId,
          action: "MEDIA_APPROVE",
          targetType: "MediaAsset",
          targetId: assetId1,
        }),
      });
    });

    it("throws NotFoundException(MEDIA_NOT_FOUND) when asset does not exist", async () => {
      prisma.mediaAsset.findUnique.mockResolvedValueOnce(null);

      await expect(
        service.moderate(adminId, assetId1, { status: MediaModerationStatus.APPROVED }),
      ).rejects.toMatchObject({
        response: expect.objectContaining({ code: ErrorCode.MEDIA_NOT_FOUND }),
      });
    });
  });

  describe("getAsset() & deleteAsset()", () => {
    it("allows owner or ADMIN, and rejects non-owners with ForbiddenException(MEDIA_FORBIDDEN)", async () => {
      const storedAsset = {
        id: assetId1,
        ownerId,
        objectKey: `media/${ownerId}/img.png`,
        mimeType: "image/png",
        fileSizeBytes: 120,
        sortOrder: 0,
        moderationStatus: MediaModerationStatus.PENDING,
        rejectReason: null,
        productId: null,
        requirementId: null,
        bidId: null,
        createdAt: new Date("2026-11-22T10:00:00.000Z"),
      };

      prisma.mediaAsset.findUnique.mockResolvedValue(storedAsset);

      // Non-owner rejected
      await expect(service.getAsset(otherUserId, Role.BUYER, assetId1)).rejects.toThrow(
        ForbiddenException,
      );
      await expect(service.deleteAsset(otherUserId, Role.SUPPLIER, assetId1)).rejects.toMatchObject(
        { response: expect.objectContaining({ code: ErrorCode.MEDIA_FORBIDDEN }) },
      );

      // Owner allowed
      const asset = await service.getAsset(ownerId, Role.BUYER, assetId1);
      expect(asset.id).toBe(assetId1);
      expect(asset.url).toContain("data:image/svg+xml;base64,");

      // Admin allowed
      const adminAsset = await service.getAsset(adminId, Role.ADMIN, assetId1);
      expect(adminAsset.id).toBe(assetId1);

      // Delete allowed for owner
      prisma.mediaAsset.delete.mockResolvedValueOnce(storedAsset);
      const deleted = await service.deleteAsset(ownerId, Role.BUYER, assetId1);
      expect(deleted).toEqual({ deleted: true, id: assetId1 });
      expect(prisma.mediaAsset.delete).toHaveBeenCalledWith({ where: { id: assetId1 } });
    });

    it("throws NotFoundException(MEDIA_NOT_FOUND) when missing", async () => {
      prisma.mediaAsset.findUnique.mockResolvedValue(null);
      await expect(service.getAsset(ownerId, Role.BUYER, assetId1)).rejects.toThrow(
        NotFoundException,
      );
      await expect(service.deleteAsset(ownerId, Role.BUYER, assetId1)).rejects.toMatchObject({
        response: expect.objectContaining({ code: ErrorCode.MEDIA_NOT_FOUND }),
      });
    });

    it("preserves stored object if DB delete fails during deleteAsset()", async () => {
      prisma.user.findUnique.mockResolvedValueOnce({
        id: ownerId,
        role: Role.SUPPLIER,
        trustLevel: TrustLevel.TRUSTED,
        status: AccountStatus.ACTIVE,
      });
      prisma.mediaAsset.create.mockImplementationOnce(async ({ data }) => ({
        id: assetId1,
        ...data,
        rejectReason: null,
        productId: null,
        requirementId: null,
        bidId: null,
        createdAt: new Date("2026-11-22T10:00:00.000Z"),
      }));

      const uploaded = await service.upload(ownerId, {
        fileName: "evidence.png",
        mimeType: "image/png",
        fileSizeBytes: sampleBytes.byteLength,
        fileBase64: sampleBase64,
      });

      const dbAsset = {
        id: assetId1,
        ownerId,
        objectKey: uploaded.objectKey,
        mimeType: "image/png",
        fileSizeBytes: sampleBytes.byteLength,
        sortOrder: 0,
        moderationStatus: MediaModerationStatus.APPROVED,
        rejectReason: null,
        productId: null,
        requirementId: null,
        bidId: null,
        createdAt: new Date("2026-11-22T10:00:00.000Z"),
      };
      prisma.mediaAsset.findUnique.mockResolvedValue(dbAsset);
      prisma.mediaAsset.delete.mockRejectedValueOnce(new Error("FK constraint violation"));

      await expect(service.deleteAsset(ownerId, Role.SUPPLIER, assetId1)).rejects.toThrow(
        "FK constraint violation",
      );

      // Backing simulated payload must still be intact because DB delete failed
      const stillPresent = await service.getAsset(ownerId, Role.SUPPLIER, assetId1);
      expect(stillPresent.url).toBe(`data:image/png;base64,${sampleBase64}`);
    });

    it("writes AdminAuditLog inside $transaction before deleting storage object when ADMIN deletes another user's asset", async () => {
      const callOrder: string[] = [];
      const dbAsset = {
        id: assetId1,
        ownerId,
        objectKey: `media/${ownerId}/admin-del.png`,
        mimeType: "image/png",
        fileSizeBytes: sampleBytes.byteLength,
        sortOrder: 0,
        moderationStatus: MediaModerationStatus.PENDING,
        rejectReason: null,
        productId: null,
        requirementId: null,
        bidId: null,
        createdAt: new Date("2026-11-22T10:00:00.000Z"),
      };

      configValues = {
        STORAGE_MODE: "r2",
        R2_ACCOUNT_ID: "acct-123",
        R2_ACCESS_KEY_ID: "access-123",
        R2_SECRET_ACCESS_KEY: "secret-123",
        R2_BUCKET_NAME: "afritrade-media",
      };

      const fetchMock = jest.spyOn(globalThis, "fetch").mockImplementation(async () => {
        callOrder.push("storage.delete");
        return { ok: true, status: 204 } as Response;
      });

      prisma.mediaAsset.findUnique.mockResolvedValueOnce(dbAsset);
      prisma.$transaction.mockImplementationOnce(async (cb: (tx: any) => Promise<unknown>) => {
        callOrder.push("tx.start");
        const res = await cb({
          mediaAsset: {
            delete: jest.fn(async () => {
              callOrder.push("tx.mediaAsset.delete");
              return dbAsset;
            }),
          },
          adminAuditLog: {
            create: jest.fn(async (args: any) => {
              callOrder.push("tx.adminAuditLog.create");
              expect(args.data).toMatchObject({
                adminId,
                action: "MEDIA_DELETE",
                targetType: "MediaAsset",
                targetId: assetId1,
              });
              return { id: "audit-del-1" };
            }),
          },
        });
        callOrder.push("tx.commit");
        return res;
      });

      const deleted = await service.deleteAsset(adminId, Role.ADMIN, assetId1);

      expect(deleted).toEqual({ deleted: true, id: assetId1 });
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(callOrder).toEqual([
        "tx.start",
        "tx.mediaAsset.delete",
        "tx.adminAuditLog.create",
        "tx.commit",
        "storage.delete",
      ]);
    });
  });

  describe("MediaController, DTOs & Module DI", () => {
    const buyerJwt: JwtUser = { sub: ownerId, role: Role.BUYER };
    const adminJwt: JwtUser = { sub: adminId, role: Role.ADMIN };

    it("delegates upload, getAsset, deleteAsset, and moderate to MediaService", async () => {
      const uploadSpy = jest.spyOn(service, "upload").mockResolvedValueOnce({ id: assetId1 } as any);
      const getSpy = jest.spyOn(service, "getAsset").mockResolvedValueOnce({ id: assetId1 } as any);
      const delSpy = jest
        .spyOn(service, "deleteAsset")
        .mockResolvedValueOnce({ deleted: true, id: assetId1 });
      const modSpy = jest
        .spyOn(service, "moderate")
        .mockResolvedValueOnce({ id: assetId1, moderationStatus: MediaModerationStatus.APPROVED } as any);

      await controller.upload(buyerJwt, {
        fileName: "item.png",
        mimeType: "image/png",
        fileSizeBytes: 100,
        fileBase64: sampleBase64,
      } as UploadMediaDto);
      expect(uploadSpy).toHaveBeenCalledWith(ownerId, expect.objectContaining({ fileName: "item.png" }));

      await controller.getAsset(buyerJwt, assetId1);
      expect(getSpy).toHaveBeenCalledWith(ownerId, Role.BUYER, assetId1);

      await controller.deleteAsset(buyerJwt, assetId1);
      expect(delSpy).toHaveBeenCalledWith(ownerId, Role.BUYER, assetId1);

      await controller.moderate(adminJwt, assetId1, {
        status: MediaModerationStatus.APPROVED,
      } as ModerateMediaDto);
      expect(modSpy).toHaveBeenCalledWith(adminId, assetId1, {
        status: MediaModerationStatus.APPROVED,
      });
    });

    it("binds UploadMediaDto and ModerateMediaDto to canonical Zod schemas", () => {
      expect(
        UploadMediaDto.schema.safeParse({
          fileName: "photo.jpg",
          mimeType: "image/jpeg",
          fileSizeBytes: 1024,
          fileBase64: sampleBase64,
        }).success,
      ).toBe(true);
      expect(
        UploadMediaDto.schema.safeParse({
          fileName: "doc.pdf",
          mimeType: "application/pdf",
          fileSizeBytes: 1024,
          fileBase64: sampleBase64,
        }).success,
      ).toBe(false);
      expect(
        ModerateMediaDto.schema.safeParse({
          status: MediaModerationStatus.REJECTED,
        }).success,
      ).toBe(false);
    });

    it("annotates MediaController with @ApiTags('Media'), @ApiOperation, and @Roles(ADMIN) only on moderation", () => {
      expect(Reflect.getMetadata(SWAGGER_API_TAGS, MediaController)).toEqual(["Media"]);

      for (const method of ["upload", "getAsset", "deleteAsset", "moderate"] as const) {
        const fn = (MediaController.prototype as unknown as Record<string, object>)[method];
        expect(Reflect.getMetadata(IS_PUBLIC_KEY, fn)).toBeUndefined();
        expect(Reflect.getMetadata(SWAGGER_API_OPERATION, fn)).toBeDefined();
      }

      const moderateFn = MediaController.prototype.moderate;
      expect(Reflect.getMetadata(ROLES_KEY, moderateFn)).toEqual([Role.ADMIN]);

      const uploadFn = MediaController.prototype.upload;
      expect(Reflect.getMetadata(ROLES_KEY, uploadFn)).toBeUndefined();
    });

    it("compiles MediaModule cleanly with NestJS DI and exports MediaService", async () => {
      const moduleRef = await Test.createTestingModule({
        imports: [MediaModule],
      })
        .useMocker((token) => {
          if (token === PrismaService) return prisma;
          if (token === SettingsService) return settings;
          return {};
        })
        .compile();

      const resolvedService = moduleRef.get(MediaService);
      expect(resolvedService).toBeInstanceOf(MediaService);
      await moduleRef.close();
    });
  });
});
