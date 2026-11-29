import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
  Optional,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { Prisma } from "@prisma/client";
import { createHash, createHmac, randomUUID } from "crypto";
import {
  ALLOWED_MEDIA_MIME_TYPES,
  AccountStatus,
  ErrorCode,
  MediaModerationStatus,
  Role,
  TrustLevel,
  type AllowedMediaMimeType,
  type MediaAssetDto,
  type ModerateMediaInput,
  type UploadMediaInput,
} from "@afritrade/shared";
import type { Env } from "../../config/env.validation";
import { PrismaService } from "../../prisma/prisma.service";
import { SettingsService } from "../settings/settings.service";

export type AttachMediaTarget =
  | { type: "product"; id: string }
  | { type: "requirement"; id: string }
  | { type: "bid"; id: string };

const MIME_TO_EXTENSION: Record<AllowedMediaMimeType, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

const TARGET_FIELD_MAP = {
  product: "productId",
  requirement: "requirementId",
  bid: "bidId",
} as const;

const R2_PRESIGN_TTL_SECONDS = 300;

@Injectable()
export class MediaService {
  private readonly simulatedStore = new Map<string, { mimeType: string; base64: string }>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
    @Optional() private readonly config?: ConfigService<Env, true>,
  ) {}

  async upload(userId: string, input: UploadMediaInput): Promise<MediaAssetDto> {
    if (!ALLOWED_MEDIA_MIME_TYPES.includes(input.mimeType as AllowedMediaMimeType)) {
      throw new BadRequestException({
        code: ErrorCode.MEDIA_INVALID_TYPE,
        message: `Unsupported media MIME type: ${input.mimeType}. Allowed types: ${ALLOWED_MEDIA_MIME_TYPES.join(", ")}`,
      });
    }

    const trimmedPayload = input.fileBase64.trim();
    if (/^data:/i.test(trimmedPayload)) {
      const dataUriMatch = trimmedPayload.match(/^data:([^;]+);base64,/i);
      if (!dataUriMatch) {
        throw new BadRequestException({
          code: ErrorCode.MEDIA_INVALID_TYPE,
          message: "Data URI payload must use base64 encoding with a matching MIME type",
        });
      }
      if (dataUriMatch[1].toLowerCase() !== input.mimeType) {
        throw new BadRequestException({
          code: ErrorCode.MEDIA_INVALID_TYPE,
          message: "Data URI MIME type does not match declared mimeType",
        });
      }
    }

    const cleanBase64 = trimmedPayload
      .replace(/^data:[^;]+;base64,/i, "")
      .replace(/\s+/g, "");

    if (
      !cleanBase64 ||
      cleanBase64.length % 4 !== 0 ||
      !/^[A-Za-z0-9+/]+={0,2}$/.test(cleanBase64)
    ) {
      throw new BadRequestException({
        code: ErrorCode.VALIDATION_FAILED,
        message: "Image payload cannot be empty or invalid base64",
      });
    }

    const decodedBuffer = Buffer.from(cleanBase64, "base64");
    if (decodedBuffer.byteLength === 0) {
      throw new BadRequestException({
        code: ErrorCode.VALIDATION_FAILED,
        message: "Image payload cannot be empty or invalid base64",
      });
    }

    if (!Number.isInteger(input.fileSizeBytes) || input.fileSizeBytes <= 0) {
      throw new BadRequestException({
        code: ErrorCode.VALIDATION_FAILED,
        message: "fileSizeBytes must be a positive integer",
      });
    }

    const maxFileMb = await this.settings.get("media.max_file_mb");
    const maxBytes = maxFileMb * 1024 * 1024;
    if (input.fileSizeBytes > maxBytes || decodedBuffer.byteLength > maxBytes) {
      throw new BadRequestException({
        code: ErrorCode.MEDIA_FILE_TOO_LARGE,
        message: `Media file exceeds maximum allowed size of ${maxFileMb} MB`,
      });
    }

    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, role: true, trustLevel: true, status: true },
    });
    if (!user) {
      throw new NotFoundException({
        code: ErrorCode.USER_NOT_FOUND,
        message: "User not found",
      });
    }
    if (user.status && (user.status as unknown as AccountStatus) !== AccountStatus.ACTIVE) {
      throw new ForbiddenException({
        code: ErrorCode.AUTH_FORBIDDEN,
        message: "Account is suspended or blacklisted",
      });
    }

    const moderationStatus =
      (user.role as unknown as Role) === Role.ADMIN ||
      (user.trustLevel as unknown as TrustLevel) === TrustLevel.TRUSTED
        ? MediaModerationStatus.APPROVED
        : MediaModerationStatus.PENDING;

    const ext = MIME_TO_EXTENSION[input.mimeType as AllowedMediaMimeType];
    const objectKey = `media/${userId}/${randomUUID()}.${ext}`;

    await this.storeObject({
      objectKey,
      mimeType: input.mimeType,
      cleanBase64,
      bodyBuffer: decodedBuffer,
    });

    try {
      const created = await this.prisma.mediaAsset.create({
        data: {
          ownerId: userId,
          objectKey,
          mimeType: input.mimeType,
          fileSizeBytes: decodedBuffer.byteLength,
          width: input.width ?? null,
          height: input.height ?? null,
          sortOrder: 0,
          moderationStatus,
        },
      });
      return this.toMediaAssetDto(created);
    } catch (error) {
      await this.deleteStoredObject(objectKey);
      throw error;
    }
  }

  async attachAssets(
    params: {
      ownerId: string;
      assetIds: string[];
      target: AttachMediaTarget;
    },
    tx?: Prisma.TransactionClient,
  ): Promise<MediaAssetDto[]> {
    if (params.assetIds.length === 0) {
      return [];
    }

    const uniqueAssetIds = Array.from(new Set(params.assetIds));
    const maxImages = await this.settings.get("media.max_images_per_post");

    const runAttach = async (db: Prisma.TransactionClient | PrismaService) => {
      const targetField = TARGET_FIELD_MAP[params.target.type];
      const existingCount = await db.mediaAsset.count({
        where: { [targetField]: params.target.id },
      });

      if (existingCount + uniqueAssetIds.length > maxImages) {
        throw new BadRequestException({
          code: ErrorCode.MEDIA_LIMIT_EXCEEDED,
          message: `Cannot attach more than ${maxImages} images per ${params.target.type}`,
        });
      }

      const assets = await db.mediaAsset.findMany({
        where: { id: { in: uniqueAssetIds } },
      });
      const assetsById = new Map(assets.map((asset) => [asset.id, asset]));

      for (const assetId of uniqueAssetIds) {
        const asset = assetsById.get(assetId);
        if (!asset) {
          throw new NotFoundException({
            code: ErrorCode.MEDIA_NOT_FOUND,
            message: `Media asset ${assetId} not found`,
          });
        }
        if (asset.ownerId !== params.ownerId) {
          throw new ForbiddenException({
            code: ErrorCode.MEDIA_FORBIDDEN,
            message: "You do not own one or more media assets",
          });
        }
        if (
          asset.productId != null ||
          asset.requirementId != null ||
          asset.bidId != null
        ) {
          throw new ConflictException({
            code: ErrorCode.MEDIA_ALREADY_ATTACHED,
            message: `Media asset ${assetId} is already attached to another post`,
          });
        }
      }

      const attachedAssets: MediaAssetDto[] = [];
      for (let index = 0; index < uniqueAssetIds.length; index++) {
        const assetId = uniqueAssetIds[index];
        const updated = await db.mediaAsset.update({
          where: { id: assetId },
          data: {
            [targetField]: params.target.id,
            sortOrder: existingCount + index,
          },
        });
        attachedAssets.push(this.toMediaAssetDto(updated));
      }

      return attachedAssets;
    };

    if (tx) {
      return runAttach(tx);
    }
    return this.prisma.$transaction((trx) => runAttach(trx));
  }

  async moderate(
    adminId: string,
    assetId: string,
    input: ModerateMediaInput,
  ): Promise<MediaAssetDto> {
    const existing = await this.prisma.mediaAsset.findUnique({ where: { id: assetId } });
    if (!existing) {
      throw new NotFoundException({
        code: ErrorCode.MEDIA_NOT_FOUND,
        message: `Media asset ${assetId} not found`,
      });
    }

    if (
      input.status === MediaModerationStatus.REJECTED &&
      (!input.rejectReason || input.rejectReason.trim().length < 3)
    ) {
      throw new BadRequestException({
        code: ErrorCode.VALIDATION_FAILED,
        message: "rejectReason is required when rejecting media",
      });
    }

    const rejectReason =
      input.status === MediaModerationStatus.REJECTED ? input.rejectReason!.trim() : null;

    const updated = await this.prisma.$transaction(async (tx) => {
      const saved = await tx.mediaAsset.update({
        where: { id: assetId },
        data: {
          moderationStatus: input.status,
          reviewedById: adminId,
          reviewedAt: new Date(),
          rejectReason,
        },
      });

      await tx.adminAuditLog.create({
        data: {
          adminId,
          action:
            input.status === MediaModerationStatus.APPROVED
              ? "MEDIA_APPROVE"
              : "MEDIA_REJECT",
          targetType: "MediaAsset",
          targetId: assetId,
          reason: rejectReason,
          metadata: {
            previousStatus: existing.moderationStatus,
            newStatus: input.status,
            ownerId: existing.ownerId,
            objectKey: existing.objectKey,
          },
        },
      });

      return saved;
    });

    return this.toMediaAssetDto(updated);
  }

  async getAsset(userId: string, role: Role, assetId: string): Promise<MediaAssetDto> {
    const asset = await this.requireAuthorizedAsset(userId, role, assetId);
    return this.toMediaAssetDto(asset);
  }

  async deleteAsset(
    userId: string,
    role: Role,
    assetId: string,
  ): Promise<{ deleted: true; id: string }> {
    const asset = await this.requireAuthorizedAsset(userId, role, assetId);

    await this.prisma.$transaction(async (tx) => {
      await tx.mediaAsset.delete({ where: { id: assetId } });

      if (role === Role.ADMIN && asset.ownerId !== userId) {
        await tx.adminAuditLog.create({
          data: {
            adminId: userId,
            action: "MEDIA_DELETE",
            targetType: "MediaAsset",
            targetId: assetId,
            metadata: {
              ownerId: asset.ownerId,
              objectKey: asset.objectKey,
            },
          },
        });
      }
    });

    await this.deleteStoredObject(asset.objectKey);

    return { deleted: true, id: assetId };
  }

  private async requireAuthorizedAsset(userId: string, role: Role, assetId: string) {
    const asset = await this.prisma.mediaAsset.findUnique({ where: { id: assetId } });
    if (!asset) {
      throw new NotFoundException({
        code: ErrorCode.MEDIA_NOT_FOUND,
        message: `Media asset ${assetId} not found`,
      });
    }
    if (asset.ownerId !== userId && role !== Role.ADMIN) {
      throw new ForbiddenException({
        code: ErrorCode.MEDIA_FORBIDDEN,
        message: "You do not have permission to access this media asset",
      });
    }
    return asset;
  }

  public toMediaAssetDto(asset: any): MediaAssetDto {
    return {
      id: asset.id,
      ownerId: asset.ownerId,
      objectKey: asset.objectKey,
      url: this.resolveAssetUrl(asset),
      mimeType: asset.mimeType,
      fileSizeBytes: asset.fileSizeBytes,
      width: asset.width ?? null,
      height: asset.height ?? null,
      sortOrder: asset.sortOrder,
      moderationStatus: asset.moderationStatus as MediaModerationStatus,
      rejectReason: asset.rejectReason ?? null,
      productId: asset.productId ?? null,
      requirementId: asset.requirementId ?? null,
      bidId: asset.bidId ?? null,
      createdAt:
        asset.createdAt instanceof Date
          ? asset.createdAt.toISOString()
          : String(asset.createdAt),
    };
  }

  private getStorageMode(): "simulated" | "r2" {
    return this.config?.get("STORAGE_MODE", { infer: true }) ?? "simulated";
  }

  private getR2Config() {
    const accountId = this.config?.get("R2_ACCOUNT_ID", { infer: true });
    const accessKeyId = this.config?.get("R2_ACCESS_KEY_ID", { infer: true });
    const secretAccessKey = this.config?.get("R2_SECRET_ACCESS_KEY", { infer: true });
    const bucket = this.config?.get("R2_BUCKET_NAME", { infer: true });
    const configuredEndpoint = this.config?.get("R2_ENDPOINT", { infer: true });

    if (!accountId || !accessKeyId || !secretAccessKey || !bucket) {
      throw new InternalServerErrorException({
        code: ErrorCode.STORAGE_PRESIGN_FAILED,
        message: "Cloudflare R2 storage configuration is incomplete",
      });
    }

    return {
      accessKeyId,
      secretAccessKey,
      bucket,
      endpoint: configuredEndpoint || `https://${accountId}.r2.cloudflarestorage.com`,
    };
  }

  private async storeObject(params: {
    objectKey: string;
    mimeType: string;
    cleanBase64: string;
    bodyBuffer: Buffer;
  }): Promise<void> {
    if (this.getStorageMode() === "simulated") {
      this.simulatedStore.set(params.objectKey, {
        mimeType: params.mimeType,
        base64: params.cleanBase64,
      });
      return;
    }

    const r2 = this.getR2Config();
    try {
      const putUrl = this.createPresignedS3Url({
        method: "PUT",
        endpoint: r2.endpoint,
        bucket: r2.bucket,
        objectKey: params.objectKey,
        accessKeyId: r2.accessKeyId,
        secretAccessKey: r2.secretAccessKey,
        expiresInSeconds: R2_PRESIGN_TTL_SECONDS,
      });

      const response = await fetch(putUrl, {
        method: "PUT",
        headers: {
          "Content-Type": params.mimeType,
          "Content-Length": String(params.bodyBuffer.byteLength),
        },
        body: new Uint8Array(params.bodyBuffer),
      });

      if (!response.ok) {
        throw new Error(`R2 PUT failed with status ${response.status}`);
      }
    } catch {
      throw new InternalServerErrorException({
        code: ErrorCode.STORAGE_PRESIGN_FAILED,
        message: "Failed to upload media asset to Cloudflare R2 storage",
      });
    }
  }

  private async deleteStoredObject(objectKey: string): Promise<void> {
    if (this.getStorageMode() === "simulated") {
      this.simulatedStore.delete(objectKey);
      return;
    }

    try {
      const r2 = this.getR2Config();
      const deleteUrl = this.createPresignedS3Url({
        method: "DELETE",
        endpoint: r2.endpoint,
        bucket: r2.bucket,
        objectKey,
        accessKeyId: r2.accessKeyId,
        secretAccessKey: r2.secretAccessKey,
        expiresInSeconds: R2_PRESIGN_TTL_SECONDS,
      });
      await fetch(deleteUrl, { method: "DELETE" });
    } catch {
      // Ignore cleanup errors on object removal
    }
  }

  private resolveAssetUrl(asset: { objectKey: string; mimeType: string }): string {
    if (this.getStorageMode() === "simulated") {
      const stored = this.simulatedStore.get(asset.objectKey);
      if (stored?.base64) {
        return `data:${stored.mimeType};base64,${stored.base64}`;
      }

      const svgPreview = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="480" viewBox="0 0 640 480">
        <rect width="100%" height="100%" fill="#f6f7f5"/>
        <rect x="24" y="24" width="592" height="432" rx="12" fill="#ffffff" stroke="#0f6b4f" stroke-width="2"/>
        <text x="48" y="84" font-family="sans-serif" font-size="20" font-weight="bold" fill="#0f6b4f">AfriTrade Connect — Simulated Media Preview</text>
        <text x="48" y="130" font-family="monospace" font-size="13" fill="#1b2420">Key: ${this.escapeXml(asset.objectKey)}</text>
        <text x="48" y="160" font-family="monospace" font-size="13" fill="#5f6b65">MIME: ${this.escapeXml(asset.mimeType)}</text>
      </svg>`;
      return `data:image/svg+xml;base64,${Buffer.from(svgPreview, "utf-8").toString("base64")}`;
    }

    try {
      const r2 = this.getR2Config();
      return this.createPresignedS3Url({
        method: "GET",
        endpoint: r2.endpoint,
        bucket: r2.bucket,
        objectKey: asset.objectKey,
        accessKeyId: r2.accessKeyId,
        secretAccessKey: r2.secretAccessKey,
        expiresInSeconds: R2_PRESIGN_TTL_SECONDS,
      });
    } catch {
      throw new InternalServerErrorException({
        code: ErrorCode.STORAGE_PRESIGN_FAILED,
        message: "Failed to generate signed URL for media asset",
      });
    }
  }

  private createPresignedS3Url(params: {
    method: "GET" | "PUT" | "DELETE";
    endpoint: string;
    bucket: string;
    objectKey: string;
    accessKeyId: string;
    secretAccessKey: string;
    expiresInSeconds: number;
    now?: Date;
  }): string {
    const now = params.now ?? new Date();
    const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
    const dateStamp = amzDate.slice(0, 8);
    const region = "auto";
    const service = "s3";

    const parsedUrl = new URL(params.endpoint);
    const host = parsedUrl.host;
    const encodedKey = params.objectKey
      .split("/")
      .map((segment) => encodeURIComponent(segment))
      .join("/");
    const canonicalUri = `/${encodeURIComponent(params.bucket)}/${encodedKey}`;

    const credentialScope = `${dateStamp}/${region}/${service}/aws4_request`;
    const queryParams = new URLSearchParams({
      "X-Amz-Algorithm": "AWS4-HMAC-SHA256",
      "X-Amz-Credential": `${params.accessKeyId}/${credentialScope}`,
      "X-Amz-Date": amzDate,
      "X-Amz-Expires": String(params.expiresInSeconds),
      "X-Amz-SignedHeaders": "host",
    });
    queryParams.sort();

    const canonicalQueryString = queryParams.toString();
    const canonicalHeaders = `host:${host}\n`;
    const signedHeaders = "host";
    const payloadHash = "UNSIGNED-PAYLOAD";

    const canonicalRequest = [
      params.method,
      canonicalUri,
      canonicalQueryString,
      canonicalHeaders,
      signedHeaders,
      payloadHash,
    ].join("\n");

    const hashedCanonicalRequest = createHash("sha256")
      .update(canonicalRequest, "utf8")
      .digest("hex");

    const stringToSign = [
      "AWS4-HMAC-SHA256",
      amzDate,
      credentialScope,
      hashedCanonicalRequest,
    ].join("\n");

    const kDate = createHmac("sha256", `AWS4${params.secretAccessKey}`).update(dateStamp).digest();
    const kRegion = createHmac("sha256", kDate).update(region).digest();
    const kService = createHmac("sha256", kRegion).update(service).digest();
    const kSigning = createHmac("sha256", kService).update("aws4_request").digest();
    const signature = createHmac("sha256", kSigning).update(stringToSign).digest("hex");

    return `${parsedUrl.protocol}//${host}${canonicalUri}?${canonicalQueryString}&X-Amz-Signature=${signature}`;
  }

  private escapeXml(unsafe: string): string {
    return unsafe.replace(/[<>&'"]/g, (c) => {
      switch (c) {
        case "<":
          return "&lt;";
        case ">":
          return "&gt;";
        case "&":
          return "&amp;";
        case "'":
          return "&apos;";
        case '"':
          return "&quot;";
        default:
          return c;
      }
    });
  }
}
