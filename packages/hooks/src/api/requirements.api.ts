import {
  CreateRequirementSchema,
  ModerateRequirementSchema,
  UpdateRequirementSchema,
  type CreateRequirementInput,
  type ModerateRequirementInput,
  type RequirementDto,
  type RequirementQuery,
  type UpdateRequirementInput,
} from "@afritrade/shared";
import { defaultApiClient, type ApiClient } from "../client";
import { buildQueryString, createPaginatedResult, type PaginatedResult } from "../utils/pagination";

export type RequirementQueryParams = Partial<RequirementQuery>;

export type {
  CreateRequirementInput,
  ModerateRequirementInput,
  RequirementDto,
  RequirementQuery,
  UpdateRequirementInput,
};

function buildRequirementQuery(params?: RequirementQueryParams): string {
  return buildQueryString({
    categoryId: params?.categoryId,
    country: params?.country,
    status: params?.status,
    q: params?.q,
    page: params?.page,
    limit: params?.limit,
  });
}

export async function getPublicRequirements(
  params?: RequirementQueryParams,
  client: ApiClient = defaultApiClient,
): Promise<PaginatedResult<RequirementDto>> {
  const qs = buildRequirementQuery(params);
  const res = await client.get<RequirementDto[]>(`/requirements${qs}`);
  const items = Array.isArray(res.data) ? res.data : [];
  return createPaginatedResult(items, {
    page: res.meta?.page ?? (params?.page ?? 1),
    limit: res.meta?.limit ?? (params?.limit ?? 20),
    total: res.meta?.total ?? items.length,
  });
}

export async function getPublicRequirementById(
  id: string,
  client: ApiClient = defaultApiClient,
): Promise<RequirementDto> {
  const res = await client.get<RequirementDto>(`/requirements/${id}`);
  return res.data;
}

export async function getMyRequirements(
  params?: RequirementQueryParams,
  client: ApiClient = defaultApiClient,
): Promise<PaginatedResult<RequirementDto>> {
  const qs = buildRequirementQuery(params);
  const res = await client.get<RequirementDto[]>(`/buyer/requirements${qs}`);
  const items = Array.isArray(res.data) ? res.data : [];
  return createPaginatedResult(items, {
    page: res.meta?.page ?? (params?.page ?? 1),
    limit: res.meta?.limit ?? (params?.limit ?? 20),
    total: res.meta?.total ?? items.length,
  });
}

export async function createRequirement(
  input: CreateRequirementInput,
  client: ApiClient = defaultApiClient,
): Promise<RequirementDto> {
  const validated = CreateRequirementSchema.parse(input);
  const res = await client.post<RequirementDto>("/requirements", validated);
  return res.data;
}

export async function updateRequirement(
  id: string,
  input: UpdateRequirementInput,
  client: ApiClient = defaultApiClient,
): Promise<RequirementDto> {
  const validated = UpdateRequirementSchema.parse(input);
  const res = await client.patch<RequirementDto>(`/requirements/${id}`, validated);
  return res.data;
}

export async function renewRequirement(
  id: string,
  client: ApiClient = defaultApiClient,
): Promise<RequirementDto> {
  const res = await client.post<RequirementDto>(`/requirements/${id}/renew`);
  return res.data;
}

export async function getAdminRequirements(
  params?: RequirementQueryParams,
  client: ApiClient = defaultApiClient,
): Promise<PaginatedResult<RequirementDto>> {
  const qs = buildRequirementQuery(params);
  const res = await client.get<RequirementDto[]>(`/admin/requirements${qs}`);
  const items = Array.isArray(res.data) ? res.data : [];
  return createPaginatedResult(items, {
    page: res.meta?.page ?? (params?.page ?? 1),
    limit: res.meta?.limit ?? (params?.limit ?? 20),
    total: res.meta?.total ?? items.length,
  });
}

export async function getAdminPendingRequirements(
  params?: RequirementQueryParams,
  client: ApiClient = defaultApiClient,
): Promise<PaginatedResult<RequirementDto>> {
  const qs = buildRequirementQuery(params);
  const res = await client.get<RequirementDto[]>(`/admin/moderation/requirements${qs}`);
  const items = Array.isArray(res.data) ? res.data : [];
  return createPaginatedResult(items, {
    page: res.meta?.page ?? (params?.page ?? 1),
    limit: res.meta?.limit ?? (params?.limit ?? 20),
    total: res.meta?.total ?? items.length,
  });
}

export async function moderateRequirement(
  id: string,
  input: ModerateRequirementInput,
  client: ApiClient = defaultApiClient,
): Promise<RequirementDto> {
  const validated = ModerateRequirementSchema.parse(input);
  const res = await client.post<RequirementDto>(
    `/admin/moderation/requirements/${id}/decision`,
    validated,
  );
  return res.data;
}
