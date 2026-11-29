import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  adminAssignOrderLogistics,
  assignOrderLogistics,
  createLogisticsPartner,
  getLogisticsPartners,
  getMyLogisticsProfile,
  getMyLogisticsShipments,
  getOrderLogisticsSuggestions,
  respondLogisticsAssignment,
  updateLogisticsPartner,
  updateLogisticsShipmentStatus,
  updateOrderShipment,
  upsertMyCorridors,
  upsertMyFleet,
  upsertMyLogisticsProfile,
  type AssignLogisticsProviderInput,
  type LogisticsShipmentStatusUpdateInput,
  type RespondLogisticsAssignmentInput,
  type UpdateShipmentInput,
  type UpsertCorridorsInput,
  type UpsertFleetInput,
  type UpsertLogisticsPartnerInput,
  type UpsertLogisticsProfileInput,
} from "../api/logistics.api";
import { dashboardKeys } from "./dashboard.hooks";
import { orderKeys } from "./orders.hooks";

export const logisticsKeys = {
  all: ["logistics"] as const,
  partners: () => [...logisticsKeys.all, "partners"] as const,
  myProfile: () => [...logisticsKeys.all, "profile", "me"] as const,
  suggestions: (orderId: string, requiredPayloadKg?: number) =>
    [...logisticsKeys.all, "suggestions", orderId, requiredPayloadKg ?? null] as const,
  myShipments: () => [...logisticsKeys.all, "shipments", "me"] as const,
};

export function useLogisticsPartners() {
  return useQuery({
    queryKey: logisticsKeys.partners(),
    queryFn: () => getLogisticsPartners(),
  });
}

export function useMyLogisticsProfile() {
  return useQuery({
    queryKey: logisticsKeys.myProfile(),
    queryFn: () => getMyLogisticsProfile(),
  });
}

export function useOrderLogisticsSuggestions(orderId: string, requiredPayloadKg?: number) {
  return useQuery({
    queryKey: logisticsKeys.suggestions(orderId, requiredPayloadKg),
    queryFn: () => getOrderLogisticsSuggestions(orderId, requiredPayloadKg),
    enabled: Boolean(orderId),
  });
}

export function useMyLogisticsShipments() {
  return useQuery({
    queryKey: logisticsKeys.myShipments(),
    queryFn: () => getMyLogisticsShipments(),
  });
}

export function useUpdateOrderShipment() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ orderId, input }: { orderId: string; input: UpdateShipmentInput }) =>
      updateOrderShipment(orderId, input),
    onSuccess: (_, { orderId }) => {
      queryClient.invalidateQueries({ queryKey: orderKeys.detail(orderId) });
      queryClient.invalidateQueries({ queryKey: orderKeys.all });
      queryClient.invalidateQueries({ queryKey: logisticsKeys.all });
      queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
    },
  });
}

export function useCreateLogisticsPartner() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: UpsertLogisticsPartnerInput) => createLogisticsPartner(input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: logisticsKeys.partners() });
    },
  });
}

export function useUpdateLogisticsPartner() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: Partial<UpsertLogisticsPartnerInput> }) =>
      updateLogisticsPartner(id, input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: logisticsKeys.partners() });
    },
  });
}

export function useUpsertMyLogisticsProfile() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: UpsertLogisticsProfileInput) => upsertMyLogisticsProfile(input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: logisticsKeys.myProfile() });
      queryClient.invalidateQueries({ queryKey: logisticsKeys.all });
      queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
    },
  });
}

export function useUpsertMyCorridors() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: UpsertCorridorsInput) => upsertMyCorridors(input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: logisticsKeys.myProfile() });
      queryClient.invalidateQueries({ queryKey: logisticsKeys.all });
    },
  });
}

export function useUpsertMyFleet() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: UpsertFleetInput) => upsertMyFleet(input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: logisticsKeys.myProfile() });
      queryClient.invalidateQueries({ queryKey: logisticsKeys.all });
    },
  });
}

export function useAssignOrderLogistics() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ orderId, input }: { orderId: string; input: AssignLogisticsProviderInput }) =>
      assignOrderLogistics(orderId, input),
    onSuccess: (_, { orderId }) => {
      queryClient.invalidateQueries({ queryKey: orderKeys.detail(orderId) });
      queryClient.invalidateQueries({ queryKey: orderKeys.all });
      queryClient.invalidateQueries({ queryKey: logisticsKeys.all });
      queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
    },
  });
}

export function useAdminAssignOrderLogistics() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ orderId, input }: { orderId: string; input: AssignLogisticsProviderInput }) =>
      adminAssignOrderLogistics(orderId, input),
    onSuccess: (_, { orderId }) => {
      queryClient.invalidateQueries({ queryKey: orderKeys.detail(orderId) });
      queryClient.invalidateQueries({ queryKey: orderKeys.all });
      queryClient.invalidateQueries({ queryKey: logisticsKeys.all });
      queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
    },
  });
}

export function useRespondLogisticsAssignment() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      shipmentId,
      input,
    }: {
      shipmentId: string;
      input: RespondLogisticsAssignmentInput;
    }) => respondLogisticsAssignment(shipmentId, input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: logisticsKeys.myShipments() });
      queryClient.invalidateQueries({ queryKey: logisticsKeys.all });
      queryClient.invalidateQueries({ queryKey: orderKeys.all });
      queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
    },
  });
}

export function useUpdateLogisticsShipmentStatus() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      shipmentId,
      input,
    }: {
      shipmentId: string;
      input: LogisticsShipmentStatusUpdateInput;
    }) => updateLogisticsShipmentStatus(shipmentId, input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: logisticsKeys.myShipments() });
      queryClient.invalidateQueries({ queryKey: logisticsKeys.all });
      queryClient.invalidateQueries({ queryKey: orderKeys.all });
      queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
    },
  });
}
