import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
} from "@nestjs/common";
import { Prisma } from "@prisma/client";
import {
  ErrorCode,
  PLATFORM_SETTING_DEFAULTS,
  parsePlatformSettingValue,
  type PlatformSettingKey,
  type PlatformSettingValue,
  type UpdatePlatformSettingInput,
} from "@afritrade/shared";
import { PrismaService } from "../../prisma/prisma.service";

const SETTINGS_CACHE_TTL_MS = 60_000;

interface CachedSettingEntry {
  value: unknown;
  expiresAt: number;
}

@Injectable()
export class SettingsService {
  private readonly cache = new Map<PlatformSettingKey, CachedSettingEntry>();

  constructor(private readonly prisma: PrismaService) {}

  async get<K extends PlatformSettingKey>(key: K): Promise<PlatformSettingValue<K>> {
    const now = Date.now();
    const cached = this.cache.get(key);
    if (cached && cached.expiresAt > now) {
      return cached.value as PlatformSettingValue<K>;
    }
    if (cached) {
      this.cache.delete(key);
    }

    const row = await this.prisma.platformSetting.findUnique({ where: { key } });
    if (!row) {
      const fallback = PLATFORM_SETTING_DEFAULTS[key];
      this.cache.set(key, { value: fallback, expiresAt: now + SETTINGS_CACHE_TTL_MS });
      return fallback;
    }

    let parsed: PlatformSettingValue<K>;
    try {
      parsed = parsePlatformSettingValue(key, row.valueJson);
    } catch {
      throw new InternalServerErrorException({
        code: ErrorCode.SETTING_INVALID_VALUE,
        message: `Stored platform setting "${key}" has an invalid value`,
      });
    }

    this.cache.set(key, { value: parsed, expiresAt: now + SETTINGS_CACHE_TTL_MS });
    return parsed;
  }

  async listAll() {
    return this.prisma.platformSetting.findMany({
      orderBy: { key: "asc" },
    });
  }

  async update(adminId: string, input: UpdatePlatformSettingInput) {
    let parsedValue: PlatformSettingValue<typeof input.key>;
    try {
      parsedValue = parsePlatformSettingValue(input.key, input.valueJson);
    } catch (error) {
      throw new BadRequestException({
        code: ErrorCode.SETTING_INVALID_VALUE,
        message:
          error instanceof Error
            ? `Invalid value for platform setting "${input.key}": ${error.message}`
            : `Invalid value for platform setting "${input.key}"`,
      });
    }

    const jsonValue = parsedValue as Prisma.InputJsonValue;

    const updated = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.platformSetting.findUnique({
        where: { key: input.key },
      });

      const saved = await tx.platformSetting.upsert({
        where: { key: input.key },
        update: {
          valueJson: jsonValue,
          updatedById: adminId,
        },
        create: {
          key: input.key,
          valueJson: jsonValue,
          updatedById: adminId,
        },
      });

      await tx.adminAuditLog.create({
        data: {
          adminId,
          action: "PLATFORM_SETTING_UPDATED",
          targetType: "PlatformSetting",
          targetId: saved.id,
          metadata: {
            key: input.key,
            previousValue: existing ? (existing.valueJson as Prisma.InputJsonValue) : null,
            newValue: jsonValue,
          },
        },
      });

      return saved;
    });

    this.cache.delete(input.key);
    return updated;
  }

  clearCache(): void {
    this.cache.clear();
  }
}
