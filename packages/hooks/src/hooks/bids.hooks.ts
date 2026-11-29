import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  acceptBid,
  getMyBids,
  getRequirementBids,
  rejectBid,
  submitBid,
  withdrawBid,
  type CreateBidInput,
  type RejectBidInput,
} from "../api/bids.api";
import { dashboardKeys } from "./dashboard.hooks";
import { orderKeys } from "./orders.hooks";
import { requirementKeys } from "./requirements.hooks";
import { subscriptionKeys } from "./subscriptions.hooks";

export const bidKeys = {
  all: ["bids"] as const,
  forRequirement: (requirementId: string) =>
    [...bidKeys.all, "requirement", requirementId] as const,
  mine: () => [...bidKeys.all, "mine"] as const,
};

export function useRequirementBids(requirementId: string) {
  return useQuery({
    queryKey: bidKeys.forRequirement(requirementId),
    queryFn: () => getRequirementBids(requirementId),
    enabled: Boolean(requirementId),
  });
}

export function useMyBids() {
  return useQuery({
    queryKey: bidKeys.mine(),
    queryFn: () => getMyBids(),
  });
}

export function useSubmitBid() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ requirementId, input }: { requirementId: string; input: CreateBidInput }) =>
      submitBid(requirementId, input),
    onSuccess: (_, { requirementId }) => {
      queryClient.invalidateQueries({ queryKey: bidKeys.forRequirement(requirementId) });
      queryClient.invalidateQueries({ queryKey: bidKeys.all });
      queryClient.invalidateQueries({ queryKey: requirementKeys.publicDetail(requirementId) });
      queryClient.invalidateQueries({ queryKey: requirementKeys.all });
      queryClient.invalidateQueries({ queryKey: subscriptionKeys.all });
      queryClient.invalidateQueries({ queryKey: subscriptionKeys.unlockedContacts() });
      queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
    },
  });
}

export function useWithdrawBid() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (bidId: string) => withdrawBid(bidId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: bidKeys.all });
      queryClient.invalidateQueries({ queryKey: requirementKeys.all });
      queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
    },
  });
}

export function useRejectBid() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ bidId, input }: { bidId: string; input?: RejectBidInput }) =>
      rejectBid(bidId, input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: bidKeys.all });
      queryClient.invalidateQueries({ queryKey: requirementKeys.all });
      queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
    },
  });
}

export function useAcceptBid() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ requirementId, bidId }: { requirementId: string; bidId: string }) =>
      acceptBid(requirementId, bidId),
    onSuccess: (_, { requirementId }) => {
      queryClient.invalidateQueries({ queryKey: bidKeys.forRequirement(requirementId) });
      queryClient.invalidateQueries({ queryKey: bidKeys.all });
      queryClient.invalidateQueries({ queryKey: requirementKeys.publicDetail(requirementId) });
      queryClient.invalidateQueries({ queryKey: requirementKeys.all });
      queryClient.invalidateQueries({ queryKey: orderKeys.all });
      queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
    },
  });
}
