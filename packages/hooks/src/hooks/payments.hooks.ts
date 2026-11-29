import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  initiatePayment,
  payOrder,
  paySubscription,
  verifyPayment,
  type PaymentInitInput,
} from "../api/payments.api";
import { dashboardKeys } from "./dashboard.hooks";
import { orderKeys } from "./orders.hooks";
import { subscriptionKeys } from "./subscriptions.hooks";

export const paymentKeys = {
  all: ["payments"] as const,
  verify: (reference: string) => [...paymentKeys.all, "verify", reference] as const,
};

export function usePayOrder() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (orderId: string) => payOrder(orderId),
    onSuccess: (_, orderId) => {
      queryClient.invalidateQueries({ queryKey: orderKeys.detail(orderId) });
      queryClient.invalidateQueries({ queryKey: orderKeys.all });
      queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
    },
  });
}

export function useInitiatePayment() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: PaymentInitInput) => initiatePayment(input),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: orderKeys.detail(variables.orderId) });
      queryClient.invalidateQueries({ queryKey: orderKeys.all });
      queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
    },
  });
}

export function usePaySubscription() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (subscriptionId: string) => paySubscription(subscriptionId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: subscriptionKeys.me() });
      queryClient.invalidateQueries({ queryKey: subscriptionKeys.all });
      queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
    },
  });
}

export function useVerifyPayment(reference: string) {
  return useQuery({
    queryKey: paymentKeys.verify(reference),
    queryFn: () => verifyPayment(reference),
    enabled: Boolean(reference),
  });
}
