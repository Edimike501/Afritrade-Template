export const PUBLIC_CATALOG_BUSINESS_PROFILE_SELECT = {
  id: true,
  userId: true,
  businessName: true,
  country: true,
  kybStatus: true,
} as const;

export interface MaskedPublicBusinessProfile {
  id?: string;
  businessName: string | null;
  country: unknown;
  kybStatus: unknown;
  sellerUserId?: string;
}

export type MaskedPublicProduct<T extends Record<string, any>> = Omit<
  T,
  "user" | "businessProfile"
> & {
  sellerUserId?: string;
  businessProfile?: MaskedPublicBusinessProfile;
};

export function maskPublicProduct<T extends Record<string, any>>(
  product: T,
): MaskedPublicProduct<T> {
  if (!product || typeof product !== "object") {
    return product;
  }

  const { user: _leakedUser, businessProfile, ...rest } = product;

  if (!businessProfile || typeof businessProfile !== "object") {
    return rest as MaskedPublicProduct<T>;
  }

  const sellerUserId: string | null =
    businessProfile.userId ?? businessProfile.sellerUserId ?? product.sellerUserId ?? null;

  return {
    ...rest,
    ...(sellerUserId !== null && sellerUserId !== undefined ? { sellerUserId } : {}),
    businessProfile: {
      ...(businessProfile.id !== undefined ? { id: businessProfile.id } : {}),
      businessName: businessProfile.businessName ?? null,
      country: businessProfile.country ?? null,
      kybStatus: businessProfile.kybStatus ?? null,
      ...(sellerUserId !== null && sellerUserId !== undefined ? { sellerUserId } : {}),
    },
  } as MaskedPublicProduct<T>;
}
