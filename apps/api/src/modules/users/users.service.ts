import { Injectable, NotFoundException } from "@nestjs/common";
import type { AdminUserDto, AdminUsersQueryInput, AuthUser } from "@afritrade/shared";
import { AccountStatus, ErrorCode, Role, TrustLevel, getDefaultCurrencyForCountry, type KybStatus } from "@afritrade/shared";
import { PrismaService } from "../../prisma/prisma.service";

export type UserProfileDetails = AuthUser & {
  status: AccountStatus;
  trustLevel: TrustLevel;
  emailVerifiedAt: string | null;
  phoneVerifiedAt: string | null;
  phone: string | null;
};

export type AdminUserDetails = AdminUserDto & {
  status: AccountStatus;
  trustLevel: TrustLevel;
  emailVerifiedAt: string | null;
  phoneVerifiedAt: string | null;
  phone: string | null;
};

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  private toIsoOrNull(value: Date | string | null | undefined): string | null {
    if (!value) return null;
    return value instanceof Date ? value.toISOString() : String(value);
  }

  private toUserProfile(user: any, fallbackCurrency?: string): UserProfileDetails {
    const countryIso = user.country?.isoCode ?? "";
    const defaultCurrency = getDefaultCurrencyForCountry(countryIso);
    const preferredCurrency = user.preferredCurrency?.code ?? fallbackCurrency ?? defaultCurrency;

    return {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      role: user.role as unknown as Role,
      status: (user.status as unknown as AccountStatus) ?? AccountStatus.ACTIVE,
      trustLevel: (user.trustLevel as unknown as TrustLevel) ?? TrustLevel.NEW,
      emailVerifiedAt: this.toIsoOrNull(user.emailVerifiedAt),
      phoneVerifiedAt: this.toIsoOrNull(user.phoneVerifiedAt),
      phone: user.phone ?? null,
      countryCode: countryIso,
      preferredCurrency,
      kybStatus: (user.businessProfile?.kybStatus as unknown as KybStatus) ?? null,
    };
  }

  async getAuthUser(id: string): Promise<UserProfileDetails> {
    const user = await this.prisma.user.findUnique({
      where: { id },
      include: { country: true, businessProfile: true, preferredCurrency: true },
    });
    if (!user) {
      throw new NotFoundException({
        code: ErrorCode.USER_NOT_FOUND,
        message: "User not found",
      });
    }
    return this.toUserProfile(user);
  }

  async updatePreferences(userId: string, dto: { preferredCurrency: string }): Promise<UserProfileDetails> {
    const currency = await this.prisma.currency.findUnique({
      where: { code: dto.preferredCurrency },
    });
    if (!currency) {
      throw new NotFoundException({
        code: ErrorCode.GEO_CURRENCY_NOT_SUPPORTED,
        message: `Currency ${dto.preferredCurrency} not supported`,
      });
    }

    const user = await this.prisma.user.update({
      where: { id: userId },
      data: { preferredCurrencyId: currency.id },
      include: { country: true, businessProfile: true, preferredCurrency: true },
    });

    return this.toUserProfile(user, dto.preferredCurrency);
  }

  async updateProfile(
    userId: string,
    dto: { fullName?: string; preferredCurrency?: string; phone?: string | null },
  ): Promise<UserProfileDetails> {
    const data: { fullName?: string; preferredCurrencyId?: string; phone?: string | null } = {};

    if (dto.fullName) {
      data.fullName = dto.fullName.trim();
    }

    if (dto.preferredCurrency) {
      const currency = await this.prisma.currency.findUnique({
        where: { code: dto.preferredCurrency },
      });
      if (!currency) {
        throw new NotFoundException({
          code: ErrorCode.GEO_CURRENCY_NOT_SUPPORTED,
          message: `Currency ${dto.preferredCurrency} not supported`,
        });
      }
      data.preferredCurrencyId = currency.id;
    }

    if (dto.phone !== undefined) {
      data.phone = dto.phone === null ? null : dto.phone.trim();
    }

    const user = await this.prisma.user.update({
      where: { id: userId },
      data,
      include: { country: true, businessProfile: true, preferredCurrency: true },
    });

    return this.toUserProfile(user, dto.preferredCurrency || "USD");
  }

  async listAdminUsers(query: AdminUsersQueryInput = {}): Promise<AdminUserDetails[]> {
    const where: Record<string, any> = {};
    if (query.role) {
      where.role = query.role;
    }
    if (query.countryCode) {
      where.country = { isoCode: query.countryCode.toUpperCase() };
    }
    if (query.kybStatus) {
      where.businessProfile = { kybStatus: query.kybStatus };
    }
    if (query.search?.trim()) {
      const term = query.search.trim();
      where.OR = [
        { fullName: { contains: term, mode: "insensitive" } },
        { email: { contains: term, mode: "insensitive" } },
        { businessProfile: { businessName: { contains: term, mode: "insensitive" } } },
      ];
    }

    const users = await this.prisma.user.findMany({
      where,
      include: {
        country: true,
        preferredCurrency: true,
        ordersPlaced: { select: { id: true } },
        businessProfile: {
          include: {
            country: true,
            products: { where: { isActive: true }, select: { id: true } },
            documents: { orderBy: { createdAt: "desc" } },
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    return users.map((u: any) => {
      const countryIso = u.country?.isoCode ?? "NG";
      const defaultCurrency = getDefaultCurrencyForCountry(countryIso);
      const bp = u.businessProfile;

      return {
        id: u.id,
        email: u.email,
        fullName: u.fullName,
        role: u.role as Role,
        status: (u.status as AccountStatus) ?? AccountStatus.ACTIVE,
        trustLevel: (u.trustLevel as TrustLevel) ?? TrustLevel.NEW,
        emailVerifiedAt: this.toIsoOrNull(u.emailVerifiedAt),
        phoneVerifiedAt: this.toIsoOrNull(u.phoneVerifiedAt),
        phone: u.phone ?? null,
        countryCode: countryIso,
        preferredCurrency: u.preferredCurrency?.code ?? defaultCurrency,
        ordersCount: Array.isArray(u.ordersPlaced) ? u.ordersPlaced.length : 0,
        createdAt: u.createdAt instanceof Date ? u.createdAt.toISOString() : String(u.createdAt),
        businessProfile: bp
          ? {
              id: bp.id,
              businessName: bp.businessName,
              countryCode: bp.country?.isoCode ?? countryIso,
              contactPhone: bp.contactPhone ?? null,
              businessEmail: bp.businessEmail ?? null,
              businessAddress: bp.businessAddress ?? null,
              website: bp.website ?? null,
              description: bp.description ?? null,
              primaryCategory: bp.primaryCategory ?? null,
              registrationNumberMasked: bp.registrationNumberMasked ?? null,
              taxIdMasked: bp.taxIdMasked ?? null,
              kybStatus: bp.kybStatus as KybStatus,
              kybSubmittedAt: this.toIsoOrNull(bp.kybSubmittedAt),
              kybReviewedAt: this.toIsoOrNull(bp.kybReviewedAt),
              kybRejectReason: bp.kybRejectReason ?? null,
              activeListingsCount: Array.isArray(bp.products) ? bp.products.length : 0,
              documentsCount: Array.isArray(bp.documents) ? bp.documents.length : 0,
              documents: Array.isArray(bp.documents)
                ? bp.documents.map((d: any) => ({
                    id: d.id,
                    businessProfileId: d.businessProfileId,
                    documentType: d.documentType,
                    fileName: d.fileName,
                    mimeType: d.mimeType,
                    fileSizeBytes: d.fileSizeBytes,
                    createdAt:
                      d.createdAt instanceof Date ? d.createdAt.toISOString() : String(d.createdAt),
                  }))
                : [],
            }
          : null,
      };
    });
  }
}
