import {
  CreateBidSchema,
  RejectBidSchema,
  type BidDto,
  type CreateBidInput,
  type OrderDto,
  type RejectBidInput,
} from "@afritrade/shared";
import { defaultApiClient, type ApiClient } from "../client";

export interface AcceptBidResult {
  bid: BidDto;
  order: OrderDto;
}

export type { BidDto, CreateBidInput, RejectBidInput };

export async function submitBid(
  requirementId: string,
  input: CreateBidInput,
  client: ApiClient = defaultApiClient,
): Promise<BidDto> {
  const validated = CreateBidSchema.parse(input);
  const res = await client.post<BidDto>(`/requirements/${requirementId}/bids`, validated);
  return res.data;
}

export async function getRequirementBids(
  requirementId: string,
  client: ApiClient = defaultApiClient,
): Promise<BidDto[]> {
  const res = await client.get<BidDto[]>(`/requirements/${requirementId}/bids`);
  return res.data;
}

export async function getMyBids(client: ApiClient = defaultApiClient): Promise<BidDto[]> {
  const res = await client.get<BidDto[]>("/supplier/bids");
  return res.data;
}

export async function withdrawBid(
  bidId: string,
  client: ApiClient = defaultApiClient,
): Promise<BidDto> {
  const res = await client.patch<BidDto>(`/bids/${bidId}/withdraw`);
  return res.data;
}

export async function rejectBid(
  bidId: string,
  input: RejectBidInput = {},
  client: ApiClient = defaultApiClient,
): Promise<BidDto> {
  const validated = RejectBidSchema.parse(input);
  const res = await client.patch<BidDto>(`/bids/${bidId}/reject`, validated);
  return res.data;
}

export async function acceptBid(
  requirementId: string,
  bidId: string,
  client: ApiClient = defaultApiClient,
): Promise<AcceptBidResult> {
  const res = await client.post<AcceptBidResult>(
    `/requirements/${requirementId}/bids/${bidId}/accept`,
  );
  return res.data;
}
