import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  addTicketMessage,
  createTicket,
  getAdminTickets,
  getMyTickets,
  getTicketById,
  updateAdminTicket,
  type CreateTicketInput,
  type CreateTicketMessageInput,
  type TicketQueryParams,
  type UpdateTicketAdminInput,
} from "../api/tickets.api";
import { dashboardKeys } from "./dashboard.hooks";

export const ticketKeys = {
  all: ["tickets"] as const,
  mine: (params?: TicketQueryParams) => [...ticketKeys.all, "mine", params ?? {}] as const,
  adminList: (params?: TicketQueryParams) =>
    [...ticketKeys.all, "admin", params ?? {}] as const,
  detail: (id: string) => [...ticketKeys.all, "detail", id] as const,
};

export function useMyTickets(params?: TicketQueryParams) {
  return useQuery({
    queryKey: ticketKeys.mine(params),
    queryFn: () => getMyTickets(params),
  });
}

export function useAdminTickets(params?: TicketQueryParams) {
  return useQuery({
    queryKey: ticketKeys.adminList(params),
    queryFn: () => getAdminTickets(params),
  });
}

export function useTicket(id: string) {
  return useQuery({
    queryKey: ticketKeys.detail(id),
    queryFn: () => getTicketById(id),
    enabled: Boolean(id),
  });
}

export function useCreateTicket() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: CreateTicketInput) => createTicket(input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ticketKeys.all });
      queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
    },
  });
}

export function useAddTicketMessage() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ ticketId, input }: { ticketId: string; input: CreateTicketMessageInput }) =>
      addTicketMessage(ticketId, input),
    onSuccess: (_, { ticketId }) => {
      queryClient.invalidateQueries({ queryKey: ticketKeys.detail(ticketId) });
      queryClient.invalidateQueries({ queryKey: ticketKeys.all });
    },
  });
}

export function useUpdateAdminTicket() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ ticketId, input }: { ticketId: string; input: UpdateTicketAdminInput }) =>
      updateAdminTicket(ticketId, input),
    onSuccess: (_, { ticketId }) => {
      queryClient.invalidateQueries({ queryKey: ticketKeys.detail(ticketId) });
      queryClient.invalidateQueries({ queryKey: ticketKeys.all });
      queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
    },
  });
}
