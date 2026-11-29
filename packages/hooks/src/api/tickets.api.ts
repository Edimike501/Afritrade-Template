import {
  CreateTicketMessageSchema,
  CreateTicketSchema,
  UpdateTicketAdminSchema,
  type CreateTicketInput,
  type CreateTicketMessageInput,
  type TicketDto,
  type TicketMessageDto,
  type TicketQuery,
  type UpdateTicketAdminInput,
} from "@afritrade/shared";
import { defaultApiClient, type ApiClient } from "../client";
import { buildQueryString, createPaginatedResult, type PaginatedResult } from "../utils/pagination";

export type TicketQueryParams = Partial<TicketQuery>;

export type {
  CreateTicketInput,
  CreateTicketMessageInput,
  TicketDto,
  TicketMessageDto,
  TicketQuery,
  UpdateTicketAdminInput,
};

function buildTicketQuery(params?: TicketQueryParams): string {
  return buildQueryString({
    status: params?.status,
    reason: params?.reason,
    orderId: params?.orderId,
    productId: params?.productId,
    requirementId: params?.requirementId,
    bidId: params?.bidId,
    shipmentId: params?.shipmentId,
    page: params?.page,
    limit: params?.limit,
  });
}

export async function createTicket(
  input: CreateTicketInput,
  client: ApiClient = defaultApiClient,
): Promise<TicketDto> {
  const validated = CreateTicketSchema.parse(input);
  const res = await client.post<TicketDto>("/tickets", validated);
  return res.data;
}

export async function getMyTickets(
  params?: TicketQueryParams,
  client: ApiClient = defaultApiClient,
): Promise<PaginatedResult<TicketDto>> {
  const qs = buildTicketQuery(params);
  const res = await client.get<TicketDto[]>(`/tickets${qs}`);
  const items = Array.isArray(res.data) ? res.data : [];
  return createPaginatedResult(items, {
    page: res.meta?.page ?? (params?.page ?? 1),
    limit: res.meta?.limit ?? (params?.limit ?? 20),
    total: res.meta?.total ?? items.length,
  });
}

export async function getTicketById(
  id: string,
  client: ApiClient = defaultApiClient,
): Promise<TicketDto> {
  const res = await client.get<TicketDto>(`/tickets/${id}`);
  return res.data;
}

export async function addTicketMessage(
  ticketId: string,
  input: CreateTicketMessageInput,
  client: ApiClient = defaultApiClient,
): Promise<TicketMessageDto> {
  const validated = CreateTicketMessageSchema.parse(input);
  const res = await client.post<TicketMessageDto>(`/tickets/${ticketId}/messages`, validated);
  return res.data;
}

export async function getAdminTickets(
  params?: TicketQueryParams,
  client: ApiClient = defaultApiClient,
): Promise<PaginatedResult<TicketDto>> {
  const qs = buildTicketQuery(params);
  const res = await client.get<TicketDto[]>(`/admin/tickets${qs}`);
  const items = Array.isArray(res.data) ? res.data : [];
  return createPaginatedResult(items, {
    page: res.meta?.page ?? (params?.page ?? 1),
    limit: res.meta?.limit ?? (params?.limit ?? 20),
    total: res.meta?.total ?? items.length,
  });
}

export async function updateAdminTicket(
  ticketId: string,
  input: UpdateTicketAdminInput,
  client: ApiClient = defaultApiClient,
): Promise<TicketDto> {
  const validated = UpdateTicketAdminSchema.parse(input);
  const res = await client.patch<TicketDto>(`/admin/tickets/${ticketId}`, validated);
  return res.data;
}
