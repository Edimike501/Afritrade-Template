import {
  CancelOrderSchema,
  CreateOrderSchema,
  SupplierOrderStatusUpdateSchema,
  type CancelOrderInput,
  type CreateOrderInput,
  type OrderDto,
  type OrderItemDto,
  type SupplierOrderStatusUpdateInput,
} from "@afritrade/shared";
import { defaultApiClient, type ApiClient } from "../client";

export type {
  CancelOrderInput,
  CreateOrderInput,
  OrderDto,
  OrderItemDto,
  SupplierOrderStatusUpdateInput,
};

export async function getOrders(client: ApiClient = defaultApiClient): Promise<OrderDto[]> {
  const res = await client.get<OrderDto[]>("/orders");
  return res.data;
}

export const getBuyerOrders = getOrders;

export async function getAdminOrders(client: ApiClient = defaultApiClient): Promise<OrderDto[]> {
  const res = await client.get<OrderDto[]>("/admin/orders");
  return res.data;
}

export async function getSupplierOrders(client: ApiClient = defaultApiClient): Promise<OrderDto[]> {
  const res = await client.get<OrderDto[]>("/supplier/orders");
  return res.data;
}

export async function getOrderById(
  id: string,
  client: ApiClient = defaultApiClient,
): Promise<OrderDto> {
  const res = await client.get<OrderDto>(`/orders/${id}`);
  return res.data;
}

export const getOrder = getOrderById;

export async function createOrder(
  input: CreateOrderInput,
  client: ApiClient = defaultApiClient,
): Promise<OrderDto> {
  // Fail-fast client validation (RULES §10b, §20)
  const validated = CreateOrderSchema.parse(input);
  const res = await client.post<OrderDto>("/orders", validated);
  return res.data;
}

export async function cancelOrder(
  orderId: string,
  input: CancelOrderInput,
  client: ApiClient = defaultApiClient,
): Promise<OrderDto> {
  // Fail-fast client validation (RULES §10b, §20)
  const validated = CancelOrderSchema.parse(input);
  const res = await client.post<OrderDto>(`/orders/${orderId}/cancel`, validated);
  return res.data;
}

export async function updateSupplierOrderStatus(
  orderId: string,
  input: SupplierOrderStatusUpdateInput,
  client: ApiClient = defaultApiClient,
): Promise<OrderDto> {
  const validated = SupplierOrderStatusUpdateSchema.parse(input);
  const res = await client.patch<OrderDto>(`/supplier/orders/${orderId}/status`, validated);
  return res.data;
}

export async function confirmOrderReceipt(
  orderId: string,
  client: ApiClient = defaultApiClient,
): Promise<OrderDto> {
  const res = await client.post<OrderDto>(`/orders/${orderId}/confirm-receipt`);
  return res.data;
}
