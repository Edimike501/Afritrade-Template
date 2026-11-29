import { ConflictException, ForbiddenException, UnauthorizedException } from "@nestjs/common";
import { PATH_METADATA, VERSION_METADATA } from "@nestjs/common/constants";
import { JwtService } from "@nestjs/jwt";
import * as bcrypt from "bcryptjs";
import {
  AccountStatus,
  ErrorCode,
  KybStatus,
  RegisterSchema,
  Role,
  SelfRegistrableRole,
  TrustLevel,
} from "@afritrade/shared";
import { AuthController } from "./auth.controller";
import { AuthService } from "./auth.service";
import { TokenCacheService } from "./token-cache.service";
import { PrismaService } from "../../prisma/prisma.service";
import { UsersService } from "../users/users.service";

describe("AuthService", () => {
  let service: AuthService;
  let prisma: any;
  let jwt: any;
  let users: any;
  let tokenCache: any;

  beforeEach(() => {
    prisma = {
      user: {
        findUnique: jest.fn(),
        create: jest.fn(),
      },
      country: {
        findUnique: jest.fn(),
      },
      currency: {
        findUnique: jest.fn(),
      },
    };
    jwt = {
      signAsync: jest.fn().mockResolvedValue("mock_access_token_jwt"),
    };
    users = {
      getAuthUser: jest.fn(),
    };
    tokenCache = {
      generateRawToken: jest.fn().mockReturnValue("mock_raw_refresh_token"),
      saveToken: jest.fn().mockResolvedValue({ tokenHash: "hash123", familyId: "fam123" }),
      rotateToken: jest.fn().mockResolvedValue({ userId: "u-123", newRawToken: "new_raw_token" }),
      revokeToken: jest.fn().mockResolvedValue(undefined),
    };

    service = new AuthService(
      prisma as unknown as PrismaService,
      jwt as unknown as JwtService,
      users as unknown as UsersService,
      tokenCache as unknown as TokenCacheService,
    );
  });

  describe("login", () => {
    it("successfully logs in with valid credentials and issues tokens", async () => {
      const passwordHash = await bcrypt.hash("validpassword", 10);
      prisma.user.findUnique.mockResolvedValue({
        id: "u-123",
        email: "test@example.com",
        passwordHash,
        fullName: "Test User",
        role: "BUYER",
        country: { isoCode: "NG" },
        businessProfile: null,
      });

      const result = await service.login(
        { email: "test@example.com", password: "validpassword" },
        { userAgent: "Agent", ipAddress: "127.0.0.1" },
      );

      expect(result.authResult.accessToken).toBe("mock_access_token_jwt");
      expect(result.authResult.user.email).toBe("test@example.com");
      expect(result.rawRefreshToken).toBe("mock_raw_refresh_token");
      expect(tokenCache.saveToken).toHaveBeenCalledWith(
        "u-123",
        "mock_raw_refresh_token",
        expect.objectContaining({ userAgent: "Agent", ipAddress: "127.0.0.1" }),
      );
    });

    it("throws UnauthorizedException when an ADMIN user attempts to log in via public login", async () => {
      const passwordHash = await bcrypt.hash("adminpassword", 10);
      prisma.user.findUnique.mockResolvedValue({
        id: "admin-1",
        email: "admin@afritrade.test",
        passwordHash,
        fullName: "Platform Admin",
        role: "ADMIN",
        country: { isoCode: "NG" },
        businessProfile: null,
      });

      await expect(
        service.login({ email: "admin@afritrade.test", password: "adminpassword" }),
      ).rejects.toThrow(UnauthorizedException);
    });

    it("throws UnauthorizedException on invalid password", async () => {
      const passwordHash = await bcrypt.hash("correctpass", 10);
      prisma.user.findUnique.mockResolvedValue({
        id: "u-123",
        email: "test@example.com",
        passwordHash,
        role: "BUYER",
        status: AccountStatus.ACTIVE,
        trustLevel: TrustLevel.NEW,
      });

      await expect(
        service.login({ email: "test@example.com", password: "wrongpassword" }),
      ).rejects.toThrow(UnauthorizedException);
    });

    it("logs in a LOGISTICS user and includes status and trustLevel on AuthUser", async () => {
      const passwordHash = await bcrypt.hash("logisticspass", 10);
      prisma.user.findUnique.mockResolvedValue({
        id: "log-1",
        email: "fleet@afritrade.test",
        passwordHash,
        fullName: "TransAfrica Haulage",
        role: Role.LOGISTICS,
        status: AccountStatus.ACTIVE,
        trustLevel: TrustLevel.VERIFIED,
        country: { isoCode: "GH" },
        preferredCurrency: { code: "GHS" },
        businessProfile: { kybStatus: KybStatus.APPROVED },
      });

      const result = await service.login({
        email: "fleet@afritrade.test",
        password: "logisticspass",
      });

      expect(result.authResult.user).toEqual({
        id: "log-1",
        email: "fleet@afritrade.test",
        fullName: "TransAfrica Haulage",
        role: Role.LOGISTICS,
        status: AccountStatus.ACTIVE,
        trustLevel: TrustLevel.VERIFIED,
        countryCode: "GH",
        preferredCurrency: "GHS",
        kybStatus: KybStatus.APPROVED,
      });
    });

    it("blocks SUSPENDED users on login with ForbiddenException and ErrorCode.AUTH_FORBIDDEN", async () => {
      const passwordHash = await bcrypt.hash("validpassword", 10);
      prisma.user.findUnique.mockResolvedValue({
        id: "u-susp",
        email: "suspended@example.com",
        passwordHash,
        fullName: "Suspended User",
        role: Role.BUYER,
        status: AccountStatus.SUSPENDED,
        trustLevel: TrustLevel.NEW,
        country: { isoCode: "NG" },
        preferredCurrency: { code: "NGN" },
        businessProfile: null,
      });

      await expect(
        service.login({ email: "suspended@example.com", password: "validpassword" }),
      ).rejects.toMatchObject({
        response: { code: ErrorCode.AUTH_FORBIDDEN },
      });
      await expect(
        service.login({ email: "suspended@example.com", password: "validpassword" }),
      ).rejects.toThrow(ForbiddenException);
      expect(tokenCache.saveToken).not.toHaveBeenCalled();
    });

    it("blocks BLACKLISTED users on login with ForbiddenException and ErrorCode.AUTH_FORBIDDEN", async () => {
      const passwordHash = await bcrypt.hash("validpassword", 10);
      prisma.user.findUnique.mockResolvedValue({
        id: "u-blk",
        email: "blacklisted@example.com",
        passwordHash,
        fullName: "Blacklisted User",
        role: Role.SUPPLIER,
        status: AccountStatus.BLACKLISTED,
        trustLevel: TrustLevel.NEW,
        country: { isoCode: "ZA" },
        preferredCurrency: { code: "ZAR" },
        businessProfile: { kybStatus: KybStatus.REJECTED },
      });

      await expect(
        service.login({ email: "blacklisted@example.com", password: "validpassword" }),
      ).rejects.toMatchObject({
        response: { code: ErrorCode.AUTH_FORBIDDEN },
      });
      expect(tokenCache.saveToken).not.toHaveBeenCalled();
    });

    it("still throws UnauthorizedException for invalid password on suspended account", async () => {
      const passwordHash = await bcrypt.hash("validpassword", 10);
      prisma.user.findUnique.mockResolvedValue({
        id: "u-susp",
        email: "suspended@example.com",
        passwordHash,
        role: Role.BUYER,
        status: AccountStatus.SUSPENDED,
      });

      await expect(
        service.login({ email: "suspended@example.com", password: "wrongpassword" }),
      ).rejects.toThrow(UnauthorizedException);
    });
  });

  describe("adminLogin", () => {
    it("successfully logs in an ADMIN account and issues tokens", async () => {
      const passwordHash = await bcrypt.hash("adminpassword", 10);
      prisma.user.findUnique.mockResolvedValue({
        id: "admin-1",
        email: "admin@afritrade.test",
        passwordHash,
        fullName: "Platform Admin",
        role: "ADMIN",
        status: AccountStatus.ACTIVE,
        trustLevel: TrustLevel.TRUSTED,
        country: { isoCode: "NG" },
        businessProfile: null,
        preferredCurrency: { code: "USD" },
      });

      const result = await service.adminLogin(
        { email: "admin@afritrade.test", password: "adminpassword" },
        { userAgent: "AdminBrowser", ipAddress: "127.0.0.1" },
      );

      expect(result.authResult.accessToken).toBe("mock_access_token_jwt");
      expect(result.authResult.user.role).toBe(Role.ADMIN);
      expect(result.authResult.user.status).toBe(AccountStatus.ACTIVE);
      expect(result.authResult.user.trustLevel).toBe(TrustLevel.TRUSTED);
      expect(result.rawRefreshToken).toBe("mock_raw_refresh_token");
      expect(tokenCache.saveToken).toHaveBeenCalledWith(
        "admin-1",
        "mock_raw_refresh_token",
        expect.objectContaining({ userAgent: "AdminBrowser", ipAddress: "127.0.0.1" }),
      );
    });

    it("blocks SUSPENDED admin accounts with ForbiddenException", async () => {
      const passwordHash = await bcrypt.hash("adminpassword", 10);
      prisma.user.findUnique.mockResolvedValue({
        id: "admin-susp",
        email: "admin2@afritrade.test",
        passwordHash,
        fullName: "Suspended Admin",
        role: "ADMIN",
        status: AccountStatus.SUSPENDED,
        trustLevel: TrustLevel.NEW,
        country: { isoCode: "NG" },
        businessProfile: null,
        preferredCurrency: { code: "USD" },
      });

      await expect(
        service.adminLogin({ email: "admin2@afritrade.test", password: "adminpassword" }),
      ).rejects.toMatchObject({
        response: { code: ErrorCode.AUTH_FORBIDDEN },
      });
    });

    it("rejects non-admin users attempting to log in via adminLogin", async () => {
      const passwordHash = await bcrypt.hash("buyerpass", 10);
      prisma.user.findUnique.mockResolvedValue({
        id: "buyer-1",
        email: "buyer@example.com",
        passwordHash,
        role: "BUYER",
      });

      await expect(
        service.adminLogin({ email: "buyer@example.com", password: "buyerpass" }),
      ).rejects.toThrow(UnauthorizedException);
    });
  });

  describe("register", () => {
    it("throws ConflictException if email exists", async () => {
      prisma.user.findUnique.mockResolvedValue({ id: "existing-id" });

      await expect(
        service.register({
          email: "exists@example.com",
          password: "password123",
          fullName: "User",
          role: SelfRegistrableRole.BUYER,
          countryCode: "NG",
        }),
      ).rejects.toThrow(ConflictException);
    });

    it("rejects ADMIN self-registration via schema and service guard", async () => {
      const parsed = RegisterSchema.safeParse({
        email: "admin2@example.com",
        password: "password123",
        fullName: "Rogue Admin",
        role: Role.ADMIN,
        countryCode: "NG",
      });
      expect(parsed.success).toBe(false);

      await expect(
        service.register({
          email: "admin2@example.com",
          password: "password123",
          fullName: "Rogue Admin",
          role: Role.ADMIN as unknown as SelfRegistrableRole,
          countryCode: "NG",
        }),
      ).rejects.toThrow(ForbiddenException);
    });

    it("successfully registers a user with preferredCurrencyId and issues tokens", async () => {
      prisma.user.findUnique.mockResolvedValue(null);
      prisma.country.findUnique.mockResolvedValue({ id: "c-ng", isoCode: "NG", name: "Nigeria" });
      prisma.currency.findUnique.mockResolvedValue({ id: "cur-ngn", code: "NGN" });
      prisma.user.create.mockResolvedValue({
        id: "u-new",
        email: "newbuyer@example.com",
        fullName: "New Buyer",
        role: "BUYER",
        status: AccountStatus.ACTIVE,
        trustLevel: TrustLevel.NEW,
        countryId: "c-ng",
        preferredCurrencyId: "cur-ngn",
        country: { isoCode: "NG" },
        preferredCurrency: { code: "NGN" },
        businessProfile: null,
      });

      const result = await service.register(
        {
          email: "newbuyer@example.com",
          password: "password123",
          fullName: "New Buyer",
          role: SelfRegistrableRole.BUYER,
          countryCode: "NG",
        },
        { userAgent: "Browser", ipAddress: "127.0.0.1" },
      );

      expect(prisma.currency.findUnique).toHaveBeenCalledWith({ where: { code: "NGN" } });
      expect(prisma.user.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            email: "newbuyer@example.com",
            countryId: "c-ng",
            preferredCurrencyId: "cur-ngn",
          }),
        }),
      );
      expect(result.authResult.accessToken).toBe("mock_access_token_jwt");
      expect(result.authResult.user.preferredCurrency).toBe("NGN");
      expect(result.authResult.user.status).toBe(AccountStatus.ACTIVE);
      expect(result.authResult.user.trustLevel).toBe(TrustLevel.NEW);
      expect(result.rawRefreshToken).toBe("mock_raw_refresh_token");
    });

    it("registers a SUPPLIER with BusinessProfile (NOT_SUBMITTED) and no logisticsProfile", async () => {
      prisma.user.findUnique.mockResolvedValue(null);
      prisma.country.findUnique.mockResolvedValue({ id: "c-za", isoCode: "ZA", name: "South Africa" });
      prisma.currency.findUnique.mockResolvedValue({ id: "cur-zar", code: "ZAR" });
      prisma.user.create.mockResolvedValue({
        id: "sup-new",
        email: "newsupplier@example.com",
        fullName: "Cape Minerals",
        role: Role.SUPPLIER,
        status: AccountStatus.ACTIVE,
        trustLevel: TrustLevel.NEW,
        countryId: "c-za",
        preferredCurrencyId: "cur-zar",
        country: { isoCode: "ZA" },
        preferredCurrency: { code: "ZAR" },
        businessProfile: { kybStatus: KybStatus.NOT_SUBMITTED },
      });

      const result = await service.register({
        email: "newsupplier@example.com",
        password: "password123",
        fullName: "Cape Minerals",
        role: SelfRegistrableRole.SUPPLIER,
        countryCode: "ZA",
      });

      const createCall = prisma.user.create.mock.calls[0][0];
      expect(createCall.data.businessProfile).toEqual({
        create: {
          businessName: "Cape Minerals",
          countryId: "c-za",
          kybStatus: KybStatus.NOT_SUBMITTED,
        },
      });
      expect(result.authResult.user.kybStatus).toBe(KybStatus.NOT_SUBMITTED);
      expect(result.authResult.user.status).toBe(AccountStatus.ACTIVE);
      expect(result.authResult.user.trustLevel).toBe(TrustLevel.NEW);
    });

    it("registers a LOGISTICS user creating BusinessProfile + LogisticsProviderProfile in the same nested write", async () => {
      prisma.user.findUnique.mockResolvedValue(null);
      prisma.country.findUnique.mockResolvedValue({ id: "c-gh", isoCode: "GH", name: "Ghana" });
      prisma.currency.findUnique.mockResolvedValue({ id: "cur-ghs", code: "GHS" });
      prisma.user.create.mockResolvedValue({
        id: "log-new",
        email: "fleet@example.com",
        fullName: "Accra Freight Co",
        role: Role.LOGISTICS,
        status: AccountStatus.ACTIVE,
        trustLevel: TrustLevel.NEW,
        countryId: "c-gh",
        preferredCurrencyId: "cur-ghs",
        country: { isoCode: "GH" },
        preferredCurrency: { code: "GHS" },
        businessProfile: {
          id: "bp-log-1",
          kybStatus: KybStatus.NOT_SUBMITTED,
          logisticsProfile: {
            id: "lp-1",
            name: "Accra Freight Co",
            isAdminCurated: false,
            isActive: true,
          },
        },
      });

      const result = await service.register({
        email: "fleet@example.com",
        password: "password123",
        fullName: "Accra Freight Co",
        role: SelfRegistrableRole.LOGISTICS,
        countryCode: "GH",
      });

      expect(prisma.user.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            role: Role.LOGISTICS,
            businessProfile: {
              create: {
                businessName: "Accra Freight Co",
                countryId: "c-gh",
                kybStatus: KybStatus.NOT_SUBMITTED,
                logisticsProfile: {
                  create: {
                    name: "Accra Freight Co",
                    isAdminCurated: false,
                    isActive: true,
                  },
                },
              },
            },
          }),
        }),
      );
      expect(result.authResult.user).toEqual({
        id: "log-new",
        email: "fleet@example.com",
        fullName: "Accra Freight Co",
        role: Role.LOGISTICS,
        status: AccountStatus.ACTIVE,
        trustLevel: TrustLevel.NEW,
        countryCode: "GH",
        preferredCurrency: "GHS",
        kybStatus: KybStatus.NOT_SUBMITTED,
      });
    });
  });

  describe("refresh", () => {
    it("rotates refresh token and generates new access token", async () => {
      users.getAuthUser.mockResolvedValue({
        id: "u-123",
        email: "refreshed@example.com",
        fullName: "User",
        role: Role.BUYER,
        status: AccountStatus.ACTIVE,
        trustLevel: TrustLevel.VERIFIED,
        countryCode: "NG",
        preferredCurrency: "NGN",
        kybStatus: null,
      });

      const result = await service.refresh("incoming_token", {
        userAgent: "NewAgent",
        ipAddress: "127.0.0.1",
      });

      expect(tokenCache.rotateToken).toHaveBeenCalledWith("incoming_token", {
        userAgent: "NewAgent",
        ipAddress: "127.0.0.1",
      });
      expect(result.refreshResult.accessToken).toBe("mock_access_token_jwt");
      expect(result.refreshResult.user.status).toBe(AccountStatus.ACTIVE);
      expect(result.refreshResult.user.trustLevel).toBe(TrustLevel.VERIFIED);
      expect(result.newRawRefreshToken).toBe("new_raw_token");
    });

    it("revokes token family and throws ForbiddenException when SUSPENDED user refreshes", async () => {
      users.getAuthUser.mockResolvedValue({
        id: "u-susp",
        email: "susp@example.com",
        fullName: "Suspended",
        role: Role.BUYER,
        status: AccountStatus.SUSPENDED,
        trustLevel: TrustLevel.NEW,
        countryCode: "NG",
        preferredCurrency: "NGN",
        kybStatus: null,
      });

      await expect(service.refresh("incoming_token")).rejects.toMatchObject({
        response: { code: ErrorCode.AUTH_FORBIDDEN },
      });
      expect(tokenCache.revokeToken).toHaveBeenCalledWith("new_raw_token");
      expect(jwt.signAsync).not.toHaveBeenCalled();
    });

    it("revokes token family and throws ForbiddenException when BLACKLISTED user refreshes", async () => {
      users.getAuthUser.mockResolvedValue({
        id: "u-blk",
        email: "blk@example.com",
        fullName: "Blacklisted",
        role: Role.LOGISTICS,
        status: AccountStatus.BLACKLISTED,
        trustLevel: TrustLevel.NEW,
        countryCode: "GH",
        preferredCurrency: "GHS",
        kybStatus: KybStatus.NOT_SUBMITTED,
      });

      await expect(service.refresh("incoming_token")).rejects.toThrow(ForbiddenException);
      expect(tokenCache.revokeToken).toHaveBeenCalledWith("new_raw_token");
      expect(jwt.signAsync).not.toHaveBeenCalled();
    });
  });

  describe("logout", () => {
    it("calls tokenCache.revokeToken", async () => {
      await service.logout("token_to_revoke");
      expect(tokenCache.revokeToken).toHaveBeenCalledWith("token_to_revoke");
    });
  });

  describe("AuthController", () => {
    it("remains pinned to version '1' at path 'auth' per RULES §11a", () => {
      expect(Reflect.getMetadata(PATH_METADATA, AuthController)).toBe("auth");
      expect(Reflect.getMetadata(VERSION_METADATA, AuthController)).toBe("1");
    });

    it("clears refresh cookie and rethrows when refresh fails", async () => {
      const mockAuth = {
        refresh: jest.fn().mockRejectedValue(
          new ForbiddenException({
            code: ErrorCode.AUTH_FORBIDDEN,
            message: "Account is suspended or blacklisted",
          }),
        ),
      } as unknown as AuthService;
      const controller = new AuthController(mockAuth);
      const req = {
        cookies: { refreshToken: "raw-tok" },
        headers: {},
        ip: "127.0.0.1",
      } as any;
      const res = {
        cookie: jest.fn(),
        clearCookie: jest.fn(),
      } as any;

      await expect(controller.refresh(req, res)).rejects.toThrow(ForbiddenException);
      expect(res.clearCookie).toHaveBeenCalledWith(
        "refreshToken",
        expect.objectContaining({ path: "/api/v1/auth/refresh", httpOnly: true }),
      );
    });
  });
});
