import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { Role } from "@afritrade/shared";
import {
  createPlan,
  createSubscription,
  getActivePlans,
  getAdminPlans,
  getMySubscription,
  getUnlockedContacts,
  unlockContact,
  updatePlan,
  type CreateSubscriptionInput,
  type CreateSubscriptionPlanInput,
  type UnlockContactInput,
  type UpdateSubscriptionPlanInput,
} from "../api/subscriptions.api";
import { dashboardKeys } from "./dashboard.hooks";

export const subscriptionKeys = {
  all: ["subscriptions"] as const,
  plans: (role?: Role) =>
    role
      ? ([...subscriptionKeys.all, "plans", role] as const)
      : ([...subscriptionKeys.all, "plans"] as const),
  adminPlans: () => [...subscriptionKeys.all, "admin-plans"] as const,
  me: () => [...subscriptionKeys.all, "me"] as const,
  unlockedContacts: () => [...subscriptionKeys.all, "unlocked-contacts"] as const,
};

export function useActivePlans(role?: Role) {
  return useQuery({
    queryKey: subscriptionKeys.plans(role),
    queryFn: () => getActivePlans(role),
  });
}

export function useAdminPlans() {
  return useQuery({
    queryKey: subscriptionKeys.adminPlans(),
    queryFn: () => getAdminPlans(),
  });
}

export function useMySubscription() {
  return useQuery({
    queryKey: subscriptionKeys.me(),
    queryFn: () => getMySubscription(),
  });
}

export function useUnlockedContacts() {
  return useQuery({
    queryKey: subscriptionKeys.unlockedContacts(),
    queryFn: () => getUnlockedContacts(),
  });
}

export function useCreatePlan() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: CreateSubscriptionPlanInput) => createPlan(input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: subscriptionKeys.all });
    },
  });
}

export function useUpdatePlan() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdateSubscriptionPlanInput }) =>
      updatePlan(id, input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: subscriptionKeys.all });
    },
  });
}

export function useCreateSubscription() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: CreateSubscriptionInput) => createSubscription(input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: subscriptionKeys.me() });
      queryClient.invalidateQueries({ queryKey: subscriptionKeys.all });
      queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
    },
  });
}

export function useUnlockContact() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: UnlockContactInput) => unlockContact(input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: subscriptionKeys.me() });
      queryClient.invalidateQueries({ queryKey: subscriptionKeys.unlockedContacts() });
      queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
    },
  });
}
