import {
  type AdminProductQuery,
  CreateProductSchema,
  UpdateProductSchema,
  type CreateProductInput,
  type MediaAssetDto,
  type ProductCategoryRef,
  type ProductQuery,
  type UpdateProductInput,
} from "@afritrade/shared";
import { defaultApiClient, type ApiClient } from "../client";
import { buildQueryString, createPaginatedResult, type PaginatedResult } from "../utils/pagination";

export interface ProductDto {
  id: string;
  name: string;
  description: string;
  categoryId: string;
  category?: ProductCategoryRef | null;
  price: string;
  currencyId?: string;
  currency?: {
    id?: string;
    code: string;
    isLive?: boolean;
  };
  currencyCode?: string;
  imageUrl: string | null;
  images?: MediaAssetDto[];
  isActive: boolean;
  createdAt?: string;
  sellerUserId?: string;
  businessProfile?: {
    id?: string;
    businessName: string | null;
    country?: { isoCode: string; name: string } | null;
    kybStatus?: string | null;
    sellerUserId?: string;
  };
  supplier?: {
    id: string;
    businessName: string;
    countryCode: string;
    countryName: string;
  };
}

export type ProductQueryParams = Partial<ProductQuery>;
export type AdminProductQueryParams = Partial<AdminProductQuery>;

export type PaginatedProducts = PaginatedResult<ProductDto>;

export type {
  AdminProductQuery,
  CreateProductInput,
  ProductCategoryRef,
  ProductQuery,
  UpdateProductInput,
};

type RawProductRecord = Partial<ProductDto> & {
  businessProfileId?: string;
  currency?: ProductDto["currency"] | string;
};

export function normalizeProduct(raw: unknown): ProductDto {
  const p = (raw ?? {}) as RawProductRecord;
  const currencyObj = typeof p.currency === "object" && p.currency !== null ? p.currency : undefined;
  const currencyCode =
    p.currencyCode ??
    currencyObj?.code ??
    (typeof p.currency === "string" ? p.currency : "USD");

  const businessName =
    p.supplier?.businessName ??
    p.businessProfile?.businessName ??
    "Verified Supplier";

  const countryName =
    p.supplier?.countryName ??
    p.businessProfile?.country?.name ??
    p.businessProfile?.country?.isoCode ??
    "";

  const countryCode =
    p.supplier?.countryCode ??
    p.businessProfile?.country?.isoCode ??
    "";

  const categoryRef: ProductCategoryRef | null =
    p.category && typeof p.category === "object"
      ? {
          id: p.category.id,
          slug: p.category.slug,
          name: p.category.name,
        }
      : null;

  const categoryId: string = p.categoryId ?? categoryRef?.id ?? "";
  const images: MediaAssetDto[] = Array.isArray(p.images) ? p.images : [];
  const imageUrl: string | null = p.imageUrl ?? images[0]?.url ?? null;

  return {
    ...(p as ProductDto),
    currency: currencyObj,
    categoryId,
    category: categoryRef,
    currencyCode,
    imageUrl,
    images,
    supplier: p.supplier ?? {
      id: p.businessProfile?.id ?? p.businessProfileId ?? "",
      businessName,
      countryCode,
      countryName,
    },
    businessProfile: p.businessProfile ?? {
      id: p.supplier?.id ?? "",
      businessName,
      country: { isoCode: countryCode, name: countryName },
    },
  };
}

export function createPaginatedProducts(
  items: ProductDto[],
  meta?: { page?: number; limit?: number; total?: number },
): PaginatedProducts {
  return createPaginatedResult(items, meta);
}

export async function getProducts(
  params?: ProductQueryParams,
  client: ApiClient = defaultApiClient,
): Promise<PaginatedProducts> {
  const qs = buildQueryString({
    country: params?.country,
    categoryId: params?.categoryId,
    q: params?.q,
    page: params?.page,
    limit: params?.limit,
  });
  const res = await client.get<ProductDto[]>(`/products${qs}`);
  const rawItems = Array.isArray(res.data) ? res.data : [];
  const items = rawItems.map(normalizeProduct);
  return createPaginatedProducts(items, {
    page: res.meta?.page ?? (params?.page ?? 1),
    limit: res.meta?.limit ?? (params?.limit ?? 12),
    total: res.meta?.total ?? items.length,
  });
}

export async function getAdminProducts(
  params?: AdminProductQueryParams,
  client: ApiClient = defaultApiClient,
): Promise<PaginatedProducts> {
  const qs = buildQueryString({
    country: params?.country,
    categoryId: params?.categoryId,
    q: params?.q,
    isActive: params?.isActive,
    page: params?.page,
    limit: params?.limit,
  });
  const res = await client.get<ProductDto[]>(`/admin/products${qs}`);
  const rawItems = Array.isArray(res.data) ? res.data : [];
  const items = rawItems.map(normalizeProduct);
  return createPaginatedProducts(items, {
    page: res.meta?.page ?? (params?.page ?? 1),
    limit: res.meta?.limit ?? (params?.limit ?? 20),
    total: res.meta?.total ?? items.length,
  });
}

export async function getProductById(
  id: string,
  client: ApiClient = defaultApiClient,
): Promise<ProductDto> {
  const res = await client.get<ProductDto>(`/products/${id}`);
  return normalizeProduct(res.data);
}

export async function getSupplierProducts(
  client: ApiClient = defaultApiClient,
): Promise<ProductDto[]> {
  const res = await client.get<ProductDto[]>("/supplier/products");
  return Array.isArray(res.data) ? res.data.map(normalizeProduct) : [];
}

export async function createProduct(
  input: CreateProductInput,
  client: ApiClient = defaultApiClient,
): Promise<ProductDto> {
  const validated = CreateProductSchema.parse(input);
  const res = await client.post<ProductDto>("/supplier/products", validated);
  return normalizeProduct(res.data);
}

export async function updateProduct(
  id: string,
  input: UpdateProductInput,
  client: ApiClient = defaultApiClient,
): Promise<ProductDto> {
  const validated = UpdateProductSchema.parse(input);
  const res = await client.patch<ProductDto>(`/supplier/products/${id}`, validated);
  return normalizeProduct(res.data);
}
