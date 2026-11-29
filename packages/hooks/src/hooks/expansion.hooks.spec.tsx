/**
 * @jest-environment jsdom
 */
import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, act, waitFor } from "@testing-library/react";
import { MediaModerationStatus, OrderStatus, TICKET_REASONS, TicketStatus, UnlockSource } from "@afritrade/shared";
import { defaultApiClient } from "../client";
import {
  settingsKeys,
  useAdminSettings,
  useUpdateAdminSetting,
} from "./settings.hooks";
import {
  mediaKeys,
  useDeleteMediaAsset,
  useMediaAsset,
  useModerateMedia,
  useUploadMedia,
} from "./media.hooks";
import {
  subscriptionKeys,
  useActivePlans,
  useAdminPlans,
  useCreatePlan,
  useCreateSubscription,
  useMySubscription,
  useUnlockContact,
  useUnlockedContacts,
  useUpdatePlan,
} from "./subscriptions.hooks";
import {
  requirementKeys,
  useAdminPendingRequirements,
  useCreateRequirement,
  useModerateRequirement,
  useMyRequirements,
  usePublicRequirement,
  usePublicRequirements,
  useRenewRequirement,
  useUpdateRequirement,
} from "./requirements.hooks";
import {
  bidKeys,
  useAcceptBid,
  useMyBids,
  useRejectBid,
  useRequirementBids,
  useSubmitBid,
  useWithdrawBid,
} from "./bids.hooks";
import {
  ticketKeys,
  useAddTicketMessage,
  useAdminTickets,
  useCreateTicket,
  useMyTickets,
  useTicket,
  useUpdateAdminTicket,
} from "./tickets.hooks";
import {
  notificationKeys,
  useMarkAllNotificationsRead,
  useMarkNotificationRead,
  useNotifications,
  useUnreadNotificationCount,
} from "./notifications.hooks";
import {
  geoKeys,
  useAdminCategories,
  useAdminMeasureUnits,
  useAdminVehicleTypes,
  useCategories,
  useCreateCategory,
  useCreateMeasureUnit,
  useCreateVehicleType,
  useMeasureUnits,
  useUpdateCategory,
  useUpdateMeasureUnit,
  useUpdateVehicleType,
  useVehicleTypes,
} from "./geo.hooks";
import { catalogKeys } from "./catalog.hooks";
import {
  orderKeys,
  useConfirmOrderReceipt,
  useUpdateSupplierOrderStatus,
} from "./orders.hooks";
import { usePaySubscription } from "./payments.hooks";
import {
  logisticsKeys,
  useAdminAssignOrderLogistics,
  useAssignOrderLogistics,
  useMyLogisticsProfile,
  useMyLogisticsShipments,
  useOrderLogisticsSuggestions,
  useRespondLogisticsAssignment,
  useUpdateLogisticsShipmentStatus,
  useUpsertMyCorridors,
  useUpsertMyFleet,
  useUpsertMyLogisticsProfile,
} from "./logistics.hooks";
import { kybKeys, useUpdateBusinessCategories } from "./kyb.hooks";
import { userKeys } from "./user.hooks";
import { dashboardKeys } from "./dashboard.hooks";

const UUID_1 = "123e4567-e89b-12d3-a456-426614174001";
const UUID_2 = "123e4567-e89b-12d3-a456-426614174002";

function createWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
  const invalidateSpy = jest.spyOn(queryClient, "invalidateQueries");

  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );

  return { queryClient, invalidateSpy, wrapper };
}

describe("Phase 2-3 Expansion React Query Hooks & Cache Invalidations", () => {
  beforeEach(() => {
    jest.restoreAllMocks();
    jest.spyOn(defaultApiClient, "get").mockResolvedValue({ data: [] as any });
    jest.spyOn(defaultApiClient, "post").mockResolvedValue({ data: {} as any });
    jest.spyOn(defaultApiClient, "put").mockResolvedValue({ data: {} as any });
    jest.spyOn(defaultApiClient, "patch").mockResolvedValue({ data: {} as any });
    jest.spyOn(defaultApiClient, "delete").mockResolvedValue({ data: { deleted: true, id: UUID_1 } as any });
  });

  it("queries and updates admin settings and invalidates settingsKeys", async () => {
    const { wrapper, invalidateSpy } = createWrapper();
    const { result: queryResult } = renderHook(() => useAdminSettings(), { wrapper });
    await waitFor(() => expect(queryResult.current.isSuccess).toBe(true));
    expect(defaultApiClient.get).toHaveBeenCalledWith("/admin/settings");

    const { result: mutResult } = renderHook(() => useUpdateAdminSetting(), { wrapper });
    await act(async () => {
      await mutResult.current.mutateAsync({ key: "bids.validity_days", valueJson: 7 });
    });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: settingsKeys.all });
  });

  it("handles media upload, fetch, delete, and moderation invalidations", async () => {
    const { wrapper, invalidateSpy } = createWrapper();
    const { result: assetQuery } = renderHook(() => useMediaAsset(UUID_1), { wrapper });
    await waitFor(() => expect(assetQuery.current.isSuccess).toBe(true));
    expect(defaultApiClient.get).toHaveBeenCalledWith(`/media/${UUID_1}`);

    const { result: uploadMut } = renderHook(() => useUploadMedia(), { wrapper });
    await act(async () => {
      await uploadMut.current.mutateAsync({
        fileName: "a.jpg",
        mimeType: "image/jpeg",
        fileSizeBytes: 100,
        fileBase64: "AAAA",
      });
    });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: mediaKeys.all });

    const { result: modMut } = renderHook(() => useModerateMedia(), { wrapper });
    await act(async () => {
      await modMut.current.mutateAsync({
        id: UUID_1,
        input: { status: MediaModerationStatus.APPROVED },
      });
    });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: mediaKeys.detail(UUID_1) });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: catalogKeys.all });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: requirementKeys.all });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: bidKeys.all });

    const { result: delMut } = renderHook(() => useDeleteMediaAsset(), { wrapper });
    await act(async () => {
      await delMut.current.mutateAsync(UUID_1);
    });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: mediaKeys.all });
  });

  it("handles subscriptions, plans, unlockContact, and paySubscription invalidations", async () => {
    const { wrapper, invalidateSpy } = createWrapper();
    await waitFor(async () => {
      const { result } = renderHook(() => useActivePlans(), { wrapper });
      await waitFor(() => expect(result.current.isSuccess).toBe(true));
    });
    expect(defaultApiClient.get).toHaveBeenCalledWith("/subscription-plans");

    const { result: adminPlans } = renderHook(() => useAdminPlans(), { wrapper });
    await waitFor(() => expect(adminPlans.current.isSuccess).toBe(true));
    expect(defaultApiClient.get).toHaveBeenCalledWith("/admin/subscription-plans");

    const { result: mySub } = renderHook(() => useMySubscription(), { wrapper });
    await waitFor(() => expect(mySub.current.isSuccess).toBe(true));
    expect(defaultApiClient.get).toHaveBeenCalledWith("/subscriptions/me");

    const { result: unlocks } = renderHook(() => useUnlockedContacts(), { wrapper });
    await waitFor(() => expect(unlocks.current.isSuccess).toBe(true));
    expect(defaultApiClient.get).toHaveBeenCalledWith("/contacts/unlocked");

    const { result: createPlanMut } = renderHook(() => useCreatePlan(), { wrapper });
    await act(async () => {
      await createPlanMut.current.mutateAsync({
        code: "FREE_BUYER",
        name: "Free Buyer",
        price: { amountMinor: 0, currency: "USD" },
        durationDays: null,
        contactQuota: 0,
        searchBoost: 0,
        isActive: true,
        sortOrder: 0,
      });
    });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: subscriptionKeys.all });

    const { result: updatePlanMut } = renderHook(() => useUpdatePlan(), { wrapper });
    await act(async () => {
      await updatePlanMut.current.mutateAsync({ id: UUID_1, input: { isActive: false } });
    });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: subscriptionKeys.all });

    const { result: subMut } = renderHook(() => useCreateSubscription(), { wrapper });
    await act(async () => {
      await subMut.current.mutateAsync({ planId: UUID_1 });
    });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: subscriptionKeys.me() });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: dashboardKeys.all });

    const { result: unlockMut } = renderHook(() => useUnlockContact(), { wrapper });
    await act(async () => {
      await unlockMut.current.mutateAsync({
        targetUserId: UUID_1,
        sourceType: UnlockSource.REQUIREMENT,
        sourceId: UUID_2,
      });
    });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: subscriptionKeys.unlockedContacts() });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: subscriptionKeys.me() });

    invalidateSpy.mockClear();
    const { result: paySubMut } = renderHook(() => usePaySubscription(), { wrapper });
    await act(async () => {
      await paySubMut.current.mutateAsync(UUID_1);
    });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: subscriptionKeys.all });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: dashboardKeys.all });
  });

  it("handles requirements queries and mutations", async () => {
    const { wrapper, invalidateSpy } = createWrapper();
    const { result: pubList } = renderHook(
      () => usePublicRequirements({ country: "NG", q: "maize" }),
      { wrapper },
    );
    await waitFor(() => expect(pubList.current.isSuccess).toBe(true));
    expect(defaultApiClient.get).toHaveBeenCalledWith("/requirements?country=NG&q=maize");

    const { result: pubOne } = renderHook(() => usePublicRequirement(UUID_1), { wrapper });
    await waitFor(() => expect(pubOne.current.isSuccess).toBe(true));
    expect(defaultApiClient.get).toHaveBeenCalledWith(`/requirements/${UUID_1}`);

    const { result: mine } = renderHook(() => useMyRequirements(), { wrapper });
    await waitFor(() => expect(mine.current.isSuccess).toBe(true));
    expect(defaultApiClient.get).toHaveBeenCalledWith("/buyer/requirements");

    const { result: pending } = renderHook(() => useAdminPendingRequirements(), { wrapper });
    await waitFor(() => expect(pending.current.isSuccess).toBe(true));
    expect(defaultApiClient.get).toHaveBeenCalledWith("/admin/moderation/requirements");

    const { result: createMut } = renderHook(() => useCreateRequirement(), { wrapper });
    await act(async () => {
      await createMut.current.mutateAsync({
        title: "Need 10MT Sesame",
        description: "Clean white sesame seeds for export",
        categoryId: UUID_1,
        quantity: 10,
        unitId: UUID_2,
        isRecurring: false,
        destinationCountryCode: "NG",
        destinationCity: "Lagos",
      });
    });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: requirementKeys.all });

    const { result: updateMut } = renderHook(() => useUpdateRequirement(), { wrapper });
    await act(async () => {
      await updateMut.current.mutateAsync({ id: UUID_1, input: { quantity: 15 } });
    });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: requirementKeys.publicDetail(UUID_1) });

    const { result: renewMut } = renderHook(() => useRenewRequirement(), { wrapper });
    await act(async () => {
      await renewMut.current.mutateAsync(UUID_1);
    });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: requirementKeys.all });

    const { result: modMut } = renderHook(() => useModerateRequirement(), { wrapper });
    await act(async () => {
      await modMut.current.mutateAsync({ id: UUID_1, input: { decision: "APPROVED" } });
    });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: requirementKeys.all });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: dashboardKeys.all });
  });

  it("handles submitBid and acceptBid cross-domain invalidations", async () => {
    const { wrapper, invalidateSpy } = createWrapper();
    const { result: reqBids } = renderHook(() => useRequirementBids(UUID_1), { wrapper });
    await waitFor(() => expect(reqBids.current.isSuccess).toBe(true));
    expect(defaultApiClient.get).toHaveBeenCalledWith(`/requirements/${UUID_1}/bids`);

    const { result: myBids } = renderHook(() => useMyBids(), { wrapper });
    await waitFor(() => expect(myBids.current.isSuccess).toBe(true));
    expect(defaultApiClient.get).toHaveBeenCalledWith("/supplier/bids");

    const { result: submitMut } = renderHook(() => useSubmitBid(), { wrapper });
    await act(async () => {
      await submitMut.current.mutateAsync({
        requirementId: UUID_1,
        input: {
          unitPrice: { amountMinor: 20000, currency: "USD" },
          quantity: 10,
          leadTimeDays: 7,
        },
      });
    });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: bidKeys.all });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: requirementKeys.all });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: subscriptionKeys.all });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: subscriptionKeys.unlockedContacts(),
    });

    invalidateSpy.mockClear();
    const { result: acceptMut } = renderHook(() => useAcceptBid(), { wrapper });
    await act(async () => {
      await acceptMut.current.mutateAsync({ requirementId: UUID_1, bidId: UUID_2 });
    });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: bidKeys.all });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: requirementKeys.all });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: orderKeys.all });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: dashboardKeys.all });

    const { result: withdrawMut } = renderHook(() => useWithdrawBid(), { wrapper });
    await act(async () => {
      await withdrawMut.current.mutateAsync(UUID_2);
    });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: bidKeys.all });

    const { result: rejectMut } = renderHook(() => useRejectBid(), { wrapper });
    await act(async () => {
      await rejectMut.current.mutateAsync({ bidId: UUID_2, input: { reason: "Too late" } });
    });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: bidKeys.all });
  });

  it("handles tickets and notifications queries and mutations", async () => {
    const { wrapper, invalidateSpy } = createWrapper();
    const { result: myTickets } = renderHook(() => useMyTickets(), { wrapper });
    await waitFor(() => expect(myTickets.current.isSuccess).toBe(true));
    expect(defaultApiClient.get).toHaveBeenCalledWith("/tickets");

    const { result: adminTickets } = renderHook(() => useAdminTickets(), { wrapper });
    await waitFor(() => expect(adminTickets.current.isSuccess).toBe(true));
    expect(defaultApiClient.get).toHaveBeenCalledWith("/admin/tickets");

    const { result: oneTicket } = renderHook(() => useTicket(UUID_1), { wrapper });
    await waitFor(() => expect(oneTicket.current.isSuccess).toBe(true));
    expect(defaultApiClient.get).toHaveBeenCalledWith(`/tickets/${UUID_1}`);

    const { result: createTicketMut } = renderHook(() => useCreateTicket(), { wrapper });
    await act(async () => {
      await createTicketMut.current.mutateAsync({
        reason: TICKET_REASONS.ORDER_PROBLEM,
        description: "Missing consignment seal on delivery",
        orderId: UUID_1,
      });
    });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ticketKeys.all });

    const { result: msgMut } = renderHook(() => useAddTicketMessage(), { wrapper });
    await act(async () => {
      await msgMut.current.mutateAsync({ ticketId: UUID_1, input: { body: "See photo" } });
    });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ticketKeys.detail(UUID_1) });

    const { result: adminTicketMut } = renderHook(() => useUpdateAdminTicket(), { wrapper });
    await act(async () => {
      await adminTicketMut.current.mutateAsync({
        ticketId: UUID_1,
        input: { status: TicketStatus.IN_REVIEW },
      });
    });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ticketKeys.all });

    const { result: notifList } = renderHook(
      () => useNotifications({ unreadOnly: true }),
      { wrapper },
    );
    await waitFor(() => expect(notifList.current.isSuccess).toBe(true));
    expect(defaultApiClient.get).toHaveBeenCalledWith("/notifications?unreadOnly=true");

    const { result: unreadCount } = renderHook(() => useUnreadNotificationCount(), { wrapper });
    await waitFor(() => expect(unreadCount.current.isSuccess).toBe(true));
    expect(defaultApiClient.get).toHaveBeenCalledWith("/notifications/unread-count");

    const { result: markOneMut } = renderHook(() => useMarkNotificationRead(), { wrapper });
    await act(async () => {
      await markOneMut.current.mutateAsync(UUID_1);
    });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: notificationKeys.all });

    const { result: markAllMut } = renderHook(() => useMarkAllNotificationsRead(), { wrapper });
    await act(async () => {
      await markAllMut.current.mutateAsync();
    });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: notificationKeys.all });

    (defaultApiClient.get as jest.Mock).mockClear();
    renderHook(() => useNotifications({ limit: 20 }, { enabled: false }), { wrapper });
    renderHook(() => useUnreadNotificationCount({ enabled: false }), { wrapper });
    expect(defaultApiClient.get).not.toHaveBeenCalled();
  });

  it("handles geo reference CRUD, orders status/receipt, logistics console, and kyb categories", async () => {
    const { wrapper, invalidateSpy } = createWrapper();

    for (const [hook, url] of [
      [useCategories, "/categories"],
      [useAdminCategories, "/admin/categories"],
      [useMeasureUnits, "/measure-units"],
      [useAdminMeasureUnits, "/admin/measure-units"],
      [useVehicleTypes, "/vehicle-types"],
      [useAdminVehicleTypes, "/admin/vehicle-types"],
      [useMyLogisticsProfile, "/logistics/profile/me"],
      [useMyLogisticsShipments, "/logistics/shipments"],
    ] as const) {
      const { result } = renderHook(() => hook(), { wrapper });
      await waitFor(() => expect(result.current.isSuccess).toBe(true));
      expect(defaultApiClient.get).toHaveBeenCalledWith(url);
    }

    const { result: suggestionsQuery } = renderHook(
      () => useOrderLogisticsSuggestions(UUID_1, 5000),
      { wrapper },
    );
    await waitFor(() => expect(suggestionsQuery.current.isSuccess).toBe(true));
    expect(defaultApiClient.get).toHaveBeenCalledWith(
      `/orders/${UUID_1}/logistics-suggestions?requiredPayloadKg=5000`,
    );

    const { result: catCreate } = renderHook(() => useCreateCategory(), { wrapper });
    await act(async () => {
      await catCreate.current.mutateAsync({
        slug: "spices",
        name: "Spices",
        isActive: true,
        sortOrder: 1,
      });
    });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: geoKeys.categories() });

    const { result: catUpdate } = renderHook(() => useUpdateCategory(), { wrapper });
    await act(async () => {
      await catUpdate.current.mutateAsync({ id: UUID_1, input: { name: "Spices & Herbs" } });
    });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: geoKeys.adminCategories() });

    const { result: unitCreate } = renderHook(() => useCreateMeasureUnit(), { wrapper });
    await act(async () => {
      await unitCreate.current.mutateAsync({
        code: "BAG",
        label: "50kg Bag",
        isActive: true,
        sortOrder: 1,
      });
    });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: geoKeys.measureUnits() });

    const { result: unitUpdate } = renderHook(() => useUpdateMeasureUnit(), { wrapper });
    await act(async () => {
      await unitUpdate.current.mutateAsync({ id: UUID_1, input: { label: "25kg Bag" } });
    });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: geoKeys.adminMeasureUnits() });

    const { result: vtCreate } = renderHook(() => useCreateVehicleType(), { wrapper });
    await act(async () => {
      await vtCreate.current.mutateAsync({
        code: "TRUCK",
        label: "Heavy Truck",
        isActive: true,
        sortOrder: 1,
      });
    });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: geoKeys.vehicleTypes() });

    const { result: vtUpdate } = renderHook(() => useUpdateVehicleType(), { wrapper });
    await act(async () => {
      await vtUpdate.current.mutateAsync({ id: UUID_1, input: { isActive: false } });
    });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: geoKeys.adminVehicleTypes() });

    const { result: supOrderStatus } = renderHook(() => useUpdateSupplierOrderStatus(), { wrapper });
    await act(async () => {
      await supOrderStatus.current.mutateAsync({
        orderId: UUID_1,
        input: { status: OrderStatus.PREPARING },
      });
    });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: orderKeys.detail(UUID_1) });

    const { result: confirmReceipt } = renderHook(() => useConfirmOrderReceipt(), { wrapper });
    await act(async () => {
      await confirmReceipt.current.mutateAsync(UUID_1);
    });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: orderKeys.detail(UUID_1) });

    const { result: upsertProfile } = renderHook(() => useUpsertMyLogisticsProfile(), { wrapper });
    await act(async () => {
      await upsertProfile.current.mutateAsync({ name: "Sahel Freight" });
    });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: logisticsKeys.myProfile() });

    const { result: upsertCorridors } = renderHook(() => useUpsertMyCorridors(), { wrapper });
    await act(async () => {
      await upsertCorridors.current.mutateAsync({
        corridors: [{ originCountryCode: "NG", destinationCountryCode: "GH" }],
      });
    });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: logisticsKeys.myProfile() });

    const { result: upsertFleet } = renderHook(() => useUpsertMyFleet(), { wrapper });
    await act(async () => {
      await upsertFleet.current.mutateAsync({
        entries: [{ vehicleTypeId: UUID_1, quantity: 2, maxPayloadKg: 10000 }],
      });
    });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: logisticsKeys.myProfile() });

    const { result: assignLog } = renderHook(() => useAssignOrderLogistics(), { wrapper });
    await act(async () => {
      await assignLog.current.mutateAsync({
        orderId: UUID_1,
        input: { providerId: UUID_2, wasSuggested: true },
      });
    });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: orderKeys.detail(UUID_1) });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: logisticsKeys.all });

    const { result: adminAssignLog } = renderHook(() => useAdminAssignOrderLogistics(), {
      wrapper,
    });
    await act(async () => {
      await adminAssignLog.current.mutateAsync({
        orderId: UUID_1,
        input: { providerId: UUID_2, wasSuggested: false },
      });
    });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: orderKeys.detail(UUID_1) });

    const { result: respondAssign } = renderHook(() => useRespondLogisticsAssignment(), {
      wrapper,
    });
    await act(async () => {
      await respondAssign.current.mutateAsync({
        shipmentId: UUID_1,
        input: { decision: "ACCEPTED" },
      });
    });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: logisticsKeys.myShipments() });

    const { result: updateShipStatus } = renderHook(() => useUpdateLogisticsShipmentStatus(), {
      wrapper,
    });
    await act(async () => {
      await updateShipStatus.current.mutateAsync({
        shipmentId: UUID_1,
        input: { status: OrderStatus.PICKED_UP },
      });
    });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: logisticsKeys.myShipments() });

    const { result: updateCats } = renderHook(() => useUpdateBusinessCategories(), { wrapper });
    await act(async () => {
      await updateCats.current.mutateAsync({ categoryIds: [UUID_1] });
    });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: kybKeys.mine() });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: userKeys.all });
  });
});
