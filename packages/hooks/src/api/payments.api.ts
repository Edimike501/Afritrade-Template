import {
  PaymentInitInputSchema,
  SubscriptionPaymentInitInputSchema,
  type PaymentInitInput,
  type PaymentInitResult,
  type PaymentStatus,
  type SubscriptionPaymentInitInput,
} from "@afritrade/shared";
import { defaultApiClient, type ApiClient } from "../client";

export type { PaymentInitInput, PaymentInitResult, SubscriptionPaymentInitInput };

export async function payOrder(
  orderId: string,
  client: ApiClient = defaultApiClient,
): Promise<PaymentInitResult> {
  const res = await client.post<PaymentInitResult>(`/orders/${orderId}/pay`);
  return res.data;
}

export async function initiatePayment(
  input: PaymentInitInput,
  client: ApiClient = defaultApiClient,
): Promise<PaymentInitResult> {
  // Fail-fast client validation (RULES §10b, §20)
  const validated = PaymentInitInputSchema.parse(input);
  const res = await client.post<PaymentInitResult>("/payments/initiate", validated);
  return res.data;
}

export async function paySubscription(
  subscriptionId: string,
  client: ApiClient = defaultApiClient,
): Promise<PaymentInitResult> {
  const validated = SubscriptionPaymentInitInputSchema.parse({ subscriptionId });
  const res = await client.post<PaymentInitResult>(`/subscriptions/${validated.subscriptionId}/pay`);
  return res.data;
}

export async function verifyPayment(
  reference: string,
  client: ApiClient = defaultApiClient,
): Promise<{ reference: string; status: PaymentStatus }> {
  const res = await client.get<{ reference: string; status: PaymentStatus }>(
    `/payments/verify/${encodeURIComponent(reference)}`,
  );
  return res.data;
}
