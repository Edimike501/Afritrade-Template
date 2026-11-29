import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  createRequirement,
  getAdminPendingRequirements,
  getAdminRequirements,
  getMyRequirements,
  getPublicRequirementById,
  getPublicRequirements,
  moderateRequirement,
  renewRequirement,
  updateRequirement,
  type CreateRequirementInput,
  type ModerateRequirementInput,
  type RequirementQueryParams,
  type UpdateRequirementInput,
} from "../api/requirements.api";
import { dashboardKeys } from "./dashboard.hooks";

export interface RequirementQueryOptions {
  refetchInterval?: number | false;
}

export const requirementKeys = {
  all: ["requirements"] as const,
  publicList: (params?: RequirementQueryParams) =>
    [...requirementKeys.all, "public", "list", params ?? {}] as const,
  publicDetail: (id: string) => [...requirementKeys.all, "public", "detail", id] as const,
  mine: (params?: RequirementQueryParams) =>
    [...requirementKeys.all, "mine", params ?? {}] as const,
  adminList: (params?: RequirementQueryParams) =>
    [...requirementKeys.all, "admin-list", params ?? {}] as const,
  adminPending: (params?: RequirementQueryParams) =>
    [...requirementKeys.all, "admin-pending", params ?? {}] as const,
};

export function usePublicRequirements(
  params?: RequirementQueryParams,
  options?: RequirementQueryOptions,
) {
  return useQuery({
    queryKey: requirementKeys.publicList(params),
    queryFn: () => getPublicRequirements(params),
    refetchInterval: options?.refetchInterval,
  });
}

export function usePublicRequirement(id: string, options?: RequirementQueryOptions) {
  return useQuery({
    queryKey: requirementKeys.publicDetail(id),
    queryFn: () => getPublicRequirementById(id),
    enabled: Boolean(id),
    refetchInterval: options?.refetchInterval,
  });
}

export function useMyRequirements(
  params?: RequirementQueryParams,
  options?: RequirementQueryOptions,
) {
  return useQuery({
    queryKey: requirementKeys.mine(params),
    queryFn: () => getMyRequirements(params),
    refetchInterval: options?.refetchInterval,
  });
}

export function useAdminRequirements(
  params?: RequirementQueryParams,
  options?: RequirementQueryOptions,
) {
  return useQuery({
    queryKey: requirementKeys.adminList(params),
    queryFn: () => getAdminRequirements(params),
    refetchInterval: options?.refetchInterval,
  });
}

export function useAdminPendingRequirements(
  params?: RequirementQueryParams,
  options?: RequirementQueryOptions,
) {
  return useQuery({
    queryKey: requirementKeys.adminPending(params),
    queryFn: () => getAdminPendingRequirements(params),
    refetchInterval: options?.refetchInterval,
  });
}

export function useCreateRequirement() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: CreateRequirementInput) => createRequirement(input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: requirementKeys.all });
      queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
    },
  });
}

export function useUpdateRequirement() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdateRequirementInput }) =>
      updateRequirement(id, input),
    onSuccess: (_, { id }) => {
      queryClient.invalidateQueries({ queryKey: requirementKeys.publicDetail(id) });
      queryClient.invalidateQueries({ queryKey: requirementKeys.all });
    },
  });
}

export function useRenewRequirement() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => renewRequirement(id),
    onSuccess: (_, id) => {
      queryClient.invalidateQueries({ queryKey: requirementKeys.publicDetail(id) });
      queryClient.invalidateQueries({ queryKey: requirementKeys.all });
      queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
    },
  });
}

export function useModerateRequirement() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: ModerateRequirementInput }) =>
      moderateRequirement(id, input),
    onSuccess: (_, { id }) => {
      queryClient.invalidateQueries({ queryKey: requirementKeys.publicDetail(id) });
      queryClient.invalidateQueries({ queryKey: requirementKeys.all });
      queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
    },
  });
}
