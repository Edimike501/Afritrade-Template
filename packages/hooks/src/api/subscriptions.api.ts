import {
  CreateSubscriptionPlanSchema,
  CreateSubscriptionSchema,
  Role,
  UnlockContactSchema,
  UnlockSource,
  UpdateSubscriptionPlanSchema,
  type CreateSubscriptionInput,
  type CreateSubscriptionPlanInput,
  type SubscriptionDto,
  type SubscriptionPlanDto,
  type UnlockContactInput,
  type UnlockedContactDto,
  type UpdateSubscriptionPlanInput,
} from "@afritrade/shared";
import { defaultApiClient, type ApiClient } from "../client";
import { buildQueryString } from "../utils/pagination";

export interface MyContactUnlockItem {
  id: string;
  targetUserId: string;
  sourceType: UnlockSource;
  sourceId: string;
  subscriptionId: string;
  unlockedAt: string;
  fullName: string;
  email: string;
  phone: string | null;
  businessName: string | null;
  businessEmail: string | null;
  contactPhone: string | null;
  businessAddress: string | null;
}

export type {
  CreateSubscriptionInput,
  CreateSubscriptionPlanInput,
  SubscriptionDto,
  SubscriptionPlanDto,
  UnlockContactInput,
  UnlockedContactDto,
  UpdateSubscriptionPlanInput,
};

export async function getActivePlans(
  role?: Role,
  client: ApiClient = defaultApiClient,
): Promise<SubscriptionPlanDto[]> {
  const qs = buildQueryString(role ? { role } : undefined);
  const res = await client.get<SubscriptionPlanDto[]>(`/subscription-plans${qs}`);
  return res.data;
}

export async function getAdminPlans(
  client: ApiClient = defaultApiClient,
): Promise<SubscriptionPlanDto[]> {
  const res = await client.get<SubscriptionPlanDto[]>("/admin/subscription-plans");
  return res.data;
}

export async function createPlan(
  input: CreateSubscriptionPlanInput,
  client: ApiClient = defaultApiClient,
): Promise<SubscriptionPlanDto> {
  const validated = CreateSubscriptionPlanSchema.parse(input);
  const res = await client.post<SubscriptionPlanDto>("/admin/subscription-plans", validated);
  return res.data;
}

export async function updatePlan(
  id: string,
  input: UpdateSubscriptionPlanInput,
  client: ApiClient = defaultApiClient,
): Promise<SubscriptionPlanDto> {
  const validated = UpdateSubscriptionPlanSchema.parse(input);
  const res = await client.patch<SubscriptionPlanDto>(`/admin/subscription-plans/${id}`, validated);
  return res.data;
}

export async function getMySubscription(
  client: ApiClient = defaultApiClient,
): Promise<SubscriptionDto | null> {
  const res = await client.get<SubscriptionDto | null>("/subscriptions/me");
  return res.data;
}

export async function createSubscription(
  input: CreateSubscriptionInput,
  client: ApiClient = defaultApiClient,
): Promise<SubscriptionDto> {
  const validated = CreateSubscriptionSchema.parse(input);
  const res = await client.post<SubscriptionDto>("/subscriptions", validated);
  return res.data;
}

export async function unlockContact(
  input: UnlockContactInput,
  client: ApiClient = defaultApiClient,
): Promise<UnlockedContactDto> {
  const validated = UnlockContactSchema.parse(input);
  const res = await client.post<UnlockedContactDto>("/contacts/unlock", validated);
  return res.data;
}

export async function getUnlockedContacts(
  client: ApiClient = defaultApiClient,
): Promise<MyContactUnlockItem[]> {
  const res = await client.get<MyContactUnlockItem[]>("/contacts/unlocked");
  return res.data;
}
