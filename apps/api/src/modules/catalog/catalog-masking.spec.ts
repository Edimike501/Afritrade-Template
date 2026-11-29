import { KybStatus } from "@afritrade/shared";
import {
  maskPublicProduct,
  PUBLIC_CATALOG_BUSINESS_PROFILE_SELECT,
} from "./catalog-masking";

describe("Catalog public contact masking", () => {
  it("defines a strict Prisma select projection excluding all contact and KYB hash fields", () => {
    expect(PUBLIC_CATALOG_BUSINESS_PROFILE_SELECT).toEqual({
      id: true,
      userId: true,
      businessName: true,
      country: true,
      kybStatus: true,
    });
  });

  it("strips contactPhone, businessEmail, businessAddress, user.email, user.phone, and KYB hashes while preserving sellerUserId, category, and images", () => {
    const rawProduct = {
      id: "prod-1",
      businessProfileId: "bp-1",
      name: "Raw Cocoa Beans",
      description: "Grade A cocoa",
      categoryId: "cat-1",
      category: { id: "cat-1", slug: "agriculture", name: "Agriculture" },
      images: [
        {
          id: "img-1",
          ownerId: "seller-user-1",
          objectKey: "media/seller-user-1/cocoa.jpg",
          mimeType: "image/jpeg",
          fileSizeBytes: 12345,
          sortOrder: 0,
          moderationStatus: "APPROVED",
        },
      ],
      price: "1500.00",
      currencyId: "curr-1",
      currency: { id: "curr-1", code: "NGN" },
      imageUrl: null,
      isActive: true,
      user: {
        id: "seller-user-1",
        email: "top-level-leak@africocoa.ng",
        phone: "+2348000000001",
      },
      businessProfile: {
        id: "bp-1",
        userId: "seller-user-1",
        businessName: "AfriCocoa Exports Ltd",
        country: { id: "ng-1", isoCode: "NG", name: "Nigeria" },
        kybStatus: KybStatus.APPROVED,
        contactPhone: "+2348099999999",
        businessEmail: "sales@africocoa.ng",
        businessAddress: "12 Marina Road, Lagos",
        website: "https://africocoa.ng",
        registrationNumberHash: "reg-hash",
        registrationNumberMasked: "***1234",
        taxIdHash: "tax-hash",
        taxIdMasked: "***5678",
        user: {
          id: "seller-user-1",
          email: "owner-leak@africocoa.ng",
          phone: "+2348011111111",
        },
      },
    };

    const masked = maskPublicProduct(rawProduct);

    expect(masked.sellerUserId).toBe("seller-user-1");
    expect((masked as Record<string, unknown>).user).toBeUndefined();
    expect(masked.businessProfileId).toBe("bp-1");
    expect(masked.category).toEqual({ id: "cat-1", slug: "agriculture", name: "Agriculture" });
    expect(masked.images).toHaveLength(1);
    expect(masked.businessProfile).toEqual({
      id: "bp-1",
      businessName: "AfriCocoa Exports Ltd",
      country: { id: "ng-1", isoCode: "NG", name: "Nigeria" },
      kybStatus: KybStatus.APPROVED,
      sellerUserId: "seller-user-1",
    });

    const bp = masked.businessProfile as unknown as Record<string, unknown>;
    expect(bp.contactPhone).toBeUndefined();
    expect(bp.businessEmail).toBeUndefined();
    expect(bp.businessAddress).toBeUndefined();
    expect(bp.user).toBeUndefined();
    expect(bp.userId).toBeUndefined();
    expect(bp.registrationNumberHash).toBeUndefined();
    expect(bp.taxIdHash).toBeUndefined();
  });

  it("handles minimal product fixtures without businessProfile cleanly", () => {
    const minimal = { id: "p-1", name: "Cocoa" };
    expect(maskPublicProduct(minimal)).toEqual({ id: "p-1", name: "Cocoa" });
  });
});
