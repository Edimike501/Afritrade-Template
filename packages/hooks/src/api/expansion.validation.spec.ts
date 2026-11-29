import {
  MediaModerationStatus,
  OrderStatus,
  TICKET_REASONS,
  TicketStatus,
  UnlockSource,
  ZodError,
} from "@afritrade/shared";
import type { ApiClient } from "../client";
import { updateAdminSetting } from "./settings.api";
import { deleteMediaAsset, moderateMedia, uploadMedia } from "./media.api";
import {
  createPlan,
  createSubscription,
  unlockContact,
  updatePlan,
} from "./subscriptions.api";
import {
  createRequirement,
  getAdminPendingRequirements,
  getPublicRequirements,
  moderateRequirement,
  renewRequirement,
  updateRequirement,
} from "./requirements.api";
import { acceptBid, rejectBid, submitBid, withdrawBid } from "./bids.api";
import {
  addTicketMessage,
  createTicket,
  getAdminTickets,
  getMyTickets,
  updateAdminTicket,
} from "./tickets.api";
import {
  getNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from "./notifications.api";
import {
  createCategory,
  createMeasureUnit,
  createVehicleType,
  updateCategory,
  updateMeasureUnit,
  updateVehicleType,
} from "./geo.api";
import { createProduct, getProducts, updateProduct } from "./catalog.api";
import { confirmOrderReceipt, updateSupplierOrderStatus } from "./orders.api";
import { paySubscription } from "./payments.api";
import {
  adminAssignOrderLogistics,
  assignOrderLogistics,
  respondLogisticsAssignment,
  updateLogisticsShipmentStatus,
  upsertMyCorridors,
  upsertMyFleet,
  upsertMyLogisticsProfile,
} from "./logistics.api";
import { updateBusinessCategories } from "./kyb.api";

const UUID_1 = "123e4567-e89b-12d3-a456-426614174001";
const UUID_2 = "123e4567-e89b-12d3-a456-426614174002";
const UUID_3 = "123e4567-e89b-12d3-a456-426614174003";
const UUID_4 = "123e4567-e89b-12d3-a456-426614174004";
const UUID_5 = "123e4567-e89b-12d3-a456-426614174005";
const UUID_6 = "123e4567-e89b-12d3-a456-426614174006";

function createMockClient() {
  const client: ApiClient = {
    getToken: jest.fn(() => null),
    setToken: jest.fn(),
    refreshSession: jest.fn(async () => null),
    request: jest.fn(async () => ({ data: {} as any })),
    get: jest.fn(async () => ({ data: {} as any })),
    post: jest.fn(async () => ({ data: {} as any })),
    put: jest.fn(async () => ({ data: {} as any })),
    patch: jest.fn(async () => ({ data: {} as any })),
    delete: jest.fn(async () => ({ data: {} as any })),
  };
  return client;
}

describe("Phase 2-3 Expansion API Client Zod Validation & Routing", () => {
  describe("settings.api", () => {
    it("rejects out-of-range platform setting value before PATCH", async () => {
      const client = createMockClient();
      await expect(
        updateAdminSetting(
          { key: "bids.validity_days", valueJson: 0 },
          client,
        ),
      ).rejects.toThrow(ZodError);
      expect(client.patch).not.toHaveBeenCalled();
    });

    it("rejects unknown platform setting key before PATCH", async () => {
      const client = createMockClient();
      await expect(
        updateAdminSetting(
          { key: "unknown.key" as any, valueJson: 10 },
          client,
        ),
      ).rejects.toThrow(ZodError);
      expect(client.patch).not.toHaveBeenCalled();
    });

    it("sends valid platform setting update to /admin/settings", async () => {
      const client = createMockClient();
      await updateAdminSetting({ key: "bids.validity_days", valueJson: 7 }, client);
      expect(client.patch).toHaveBeenCalledWith("/admin/settings", {
        key: "bids.validity_days",
        valueJson: 7,
      });
    });
  });

  describe("media.api", () => {
    it("rejects invalid media upload payload before POST", async () => {
      const client = createMockClient();
      await expect(
        uploadMedia(
          {
            fileName: "",
            mimeType: "application/pdf" as any,
            fileSizeBytes: -5,
            fileBase64: "",
          },
          client,
        ),
      ).rejects.toThrow(ZodError);
      expect(client.post).not.toHaveBeenCalled();
    });

    it("sends valid media upload payload to /media/upload", async () => {
      const client = createMockClient();
      const payload = {
        fileName: "maize.webp",
        mimeType: "image/webp" as const,
        fileSizeBytes: 2048,
        fileBase64: "UklGRg==",
        width: 800,
        height: 600,
      };
      await uploadMedia(payload, client);
      expect(client.post).toHaveBeenCalledWith("/media/upload", payload);
    });

    it("rejects media rejection without rejectReason before PATCH", async () => {
      const client = createMockClient();
      await expect(
        moderateMedia(
          UUID_1,
          { status: MediaModerationStatus.REJECTED },
          client,
        ),
      ).rejects.toThrow(ZodError);
      expect(client.patch).not.toHaveBeenCalled();
    });

    it("sends valid media moderation decision to /admin/media/:id/moderation", async () => {
      const client = createMockClient();
      const payload = {
        status: MediaModerationStatus.REJECTED as const,
        rejectReason: "Blurry product image",
      };
      await moderateMedia(UUID_1, payload, client);
      expect(client.patch).toHaveBeenCalledWith(
        `/admin/media/${UUID_1}/moderation`,
        payload,
      );
    });

    it("sends DELETE /media/:id", async () => {
      const client = createMockClient();
      await deleteMediaAsset(UUID_1, client);
      expect(client.delete).toHaveBeenCalledWith(`/media/${UUID_1}`);
    });
  });

  describe("subscriptions.api", () => {
    it("rejects invalid subscription plan threshold ordering before POST", async () => {
      const client = createMockClient();
      await expect(
        createPlan(
          {
            code: "SUPPLIER_PRO",
            name: "Supplier Pro",
            price: { amountMinor: 500000, currency: "NGN" },
            durationDays: 30,
            contactQuota: 50,
            dailyUnlockWarnAt: 15,
            dailyUnlockMonitorAt: 10,
            dailyUnlockBlockAt: 20,
            searchBoost: 0,
            isActive: true,
            sortOrder: 0,
          },
          client,
        ),
      ).rejects.toThrow(ZodError);
      expect(client.post).not.toHaveBeenCalled();
    });

    it("sends valid subscription plan creation to /admin/subscription-plans", async () => {
      const client = createMockClient();
      const payload = {
        code: "SUPPLIER_PRO",
        name: "Supplier Pro",
        price: { amountMinor: 500000, currency: "NGN" },
        durationDays: 30,
        contactQuota: 50,
        dailyUnlockWarnAt: 10,
        dailyUnlockMonitorAt: 15,
        dailyUnlockBlockAt: 20,
        searchBoost: 5,
        isActive: true,
        sortOrder: 1,
      };
      await createPlan(payload, client);
      expect(client.post).toHaveBeenCalledWith("/admin/subscription-plans", payload);
    });

    it("rejects invalid subscription plan update before PATCH", async () => {
      const client = createMockClient();
      await expect(
        updatePlan(
          UUID_1,
          { dailyUnlockMonitorAt: 25, dailyUnlockBlockAt: 20 },
          client,
        ),
      ).rejects.toThrow(ZodError);
      expect(client.patch).not.toHaveBeenCalled();
    });

    it("sends valid subscription plan update to /admin/subscription-plans/:id", async () => {
      const client = createMockClient();
      const payload = { name: "Supplier Pro V2", isActive: false };
      await updatePlan(UUID_1, payload, client);
      expect(client.patch).toHaveBeenCalledWith(
        `/admin/subscription-plans/${UUID_1}`,
        payload,
      );
    });

    it("rejects non-UUID planId in createSubscription before POST", async () => {
      const client = createMockClient();
      await expect(
        createSubscription({ planId: "bad-id" }, client),
      ).rejects.toThrow(ZodError);
      expect(client.post).not.toHaveBeenCalled();
    });

    it("sends valid createSubscription to /subscriptions", async () => {
      const client = createMockClient();
      await createSubscription({ planId: UUID_1 }, client);
      expect(client.post).toHaveBeenCalledWith("/subscriptions", { planId: UUID_1 });
    });

    it("rejects invalid unlockContact payload before POST", async () => {
      const client = createMockClient();
      await expect(
        unlockContact(
          {
            targetUserId: "bad",
            sourceType: "INVALID" as any,
            sourceId: "bad",
          },
          client,
        ),
      ).rejects.toThrow(ZodError);
      expect(client.post).not.toHaveBeenCalled();
    });

    it("sends valid unlockContact payload to /contacts/unlock", async () => {
      const client = createMockClient();
      const payload = {
        targetUserId: UUID_1,
        sourceType: UnlockSource.REQUIREMENT,
        sourceId: UUID_2,
      };
      await unlockContact(payload, client);
      expect(client.post).toHaveBeenCalledWith("/contacts/unlock", payload);
    });
  });

  describe("requirements.api", () => {
    it("rejects invalid createRequirement payload before POST", async () => {
      const client = createMockClient();
      await expect(
        createRequirement(
          {
            title: "abc",
            description: "short",
            categoryId: "not-uuid",
            quantity: 0,
            unitId: "not-uuid",
            isRecurring: false,
            destinationCountryCode: "NIGERIA",
            destinationCity: "A",
          },
          client,
        ),
      ).rejects.toThrow(ZodError);
      expect(client.post).not.toHaveBeenCalled();
    });

    it("sends valid createRequirement payload to /requirements", async () => {
      const client = createMockClient();
      await createRequirement(
        {
          title: "White Maize Export Lot",
          description: "20 metric tonnes of clean dry white maize",
          categoryId: UUID_1,
          quantity: 20,
          unitId: UUID_2,
          isRecurring: false,
          destinationCountryCode: "gh",
          destinationCity: "Accra",
          targetBudget: { amountMinor: 2500000, currency: "USD" },
          mediaAssetIds: [UUID_3],
        },
        client,
      );
      expect(client.post).toHaveBeenCalledWith(
        "/requirements",
        expect.objectContaining({ destinationCountryCode: "GH" }),
      );
    });

    it("rejects invalid updateRequirement payload before PATCH", async () => {
      const client = createMockClient();
      await expect(
        updateRequirement(UUID_1, { quantity: -2 }, client),
      ).rejects.toThrow(ZodError);
      expect(client.patch).not.toHaveBeenCalled();
    });

    it("sends valid updateRequirement payload to /requirements/:id", async () => {
      const client = createMockClient();
      await updateRequirement(UUID_1, { quantity: 30, destinationCity: "Tema" }, client);
      expect(client.patch).toHaveBeenCalledWith(`/requirements/${UUID_1}`, {
        quantity: 30,
        destinationCity: "Tema",
      });
    });

    it("rejects moderateRequirement REJECTED without rejectReason before POST", async () => {
      const client = createMockClient();
      await expect(
        moderateRequirement(UUID_1, { decision: "REJECTED" }, client),
      ).rejects.toThrow(ZodError);
      expect(client.post).not.toHaveBeenCalled();
    });

    it("sends valid moderateRequirement decision to /admin/moderation/requirements/:id/decision", async () => {
      const client = createMockClient();
      await moderateRequirement(UUID_1, { decision: "APPROVED" }, client);
      expect(client.post).toHaveBeenCalledWith(
        `/admin/moderation/requirements/${UUID_1}/decision`,
        { decision: "APPROVED" },
      );
    });

    it("sends renewRequirement to /requirements/:id/renew", async () => {
      const client = createMockClient();
      await renewRequirement(UUID_1, client);
      expect(client.post).toHaveBeenCalledWith(`/requirements/${UUID_1}/renew`);
    });
  });

  describe("bids.api", () => {
    it("rejects invalid submitBid payload before POST", async () => {
      const client = createMockClient();
      await expect(
        submitBid(
          UUID_1,
          {
            unitPrice: { amountMinor: -10, currency: "USD" },
            quantity: 0,
            leadTimeDays: 0,
          },
          client,
        ),
      ).rejects.toThrow(ZodError);
      expect(client.post).not.toHaveBeenCalled();
    });

    it("sends valid submitBid payload to /requirements/:id/bids", async () => {
      const client = createMockClient();
      const payload = {
        unitPrice: { amountMinor: 45000, currency: "USD" },
        quantity: 20,
        leadTimeDays: 10,
        note: "Ready in warehouse",
        mediaAssetIds: [UUID_2],
      };
      await submitBid(UUID_1, payload, client);
      expect(client.post).toHaveBeenCalledWith(`/requirements/${UUID_1}/bids`, payload);
    });

    it("rejects invalid rejectBid reason before PATCH", async () => {
      const client = createMockClient();
      await expect(rejectBid(UUID_1, { reason: "no" }, client)).rejects.toThrow(
        ZodError,
      );
      expect(client.patch).not.toHaveBeenCalled();
    });

    it("sends valid rejectBid payload to /bids/:id/reject", async () => {
      const client = createMockClient();
      await rejectBid(UUID_1, { reason: "Lead time too long" }, client);
      expect(client.patch).toHaveBeenCalledWith(`/bids/${UUID_1}/reject`, {
        reason: "Lead time too long",
      });
    });

    it("sends withdrawBid and acceptBid to expected paths", async () => {
      const client = createMockClient();
      await withdrawBid(UUID_2, client);
      expect(client.patch).toHaveBeenCalledWith(`/bids/${UUID_2}/withdraw`);

      await acceptBid(UUID_1, UUID_2, client);
      expect(client.post).toHaveBeenCalledWith(
        `/requirements/${UUID_1}/bids/${UUID_2}/accept`,
      );
    });
  });

  describe("tickets.api", () => {
    it("rejects createTicket without any target entity before POST", async () => {
      const client = createMockClient();
      await expect(
        createTicket(
          {
            reason: TICKET_REASONS.SUSPECTED_FRAUD,
            description: "Attempted off-platform payment demand",
          },
          client,
        ),
      ).rejects.toThrow(ZodError);
      expect(client.post).not.toHaveBeenCalled();
    });

    it("sends valid createTicket payload to /tickets", async () => {
      const client = createMockClient();
      const payload = {
        reason: TICKET_REASONS.SUSPECTED_FRAUD,
        description: "Attempted off-platform payment demand",
        orderId: UUID_1,
      };
      await createTicket(payload, client);
      expect(client.post).toHaveBeenCalledWith("/tickets", payload);
    });

    it("rejects blank ticket message before POST", async () => {
      const client = createMockClient();
      await expect(
        addTicketMessage(UUID_1, { body: "   " }, client),
      ).rejects.toThrow(ZodError);
      expect(client.post).not.toHaveBeenCalled();
    });

    it("sends valid addTicketMessage payload to /tickets/:id/messages", async () => {
      const client = createMockClient();
      const payload = { body: "Uploaded receipt", mediaAssetId: UUID_2 };
      await addTicketMessage(UUID_1, payload, client);
      expect(client.post).toHaveBeenCalledWith(`/tickets/${UUID_1}/messages`, payload);
    });

    it("rejects invalid updateAdminTicket payload before PATCH", async () => {
      const client = createMockClient();
      await expect(
        updateAdminTicket(
          UUID_1,
          { assignedAdminId: "bad-uuid", resolution: "x" },
          client,
        ),
      ).rejects.toThrow(ZodError);
      expect(client.patch).not.toHaveBeenCalled();
    });

    it("sends valid updateAdminTicket payload to /admin/tickets/:id", async () => {
      const client = createMockClient();
      const payload = {
        status: TicketStatus.RESOLVED,
        resolution: "Verified and resolved",
        confirmReport: true,
      };
      await updateAdminTicket(UUID_1, payload, client);
      expect(client.patch).toHaveBeenCalledWith(`/admin/tickets/${UUID_1}`, payload);
    });
  });

  describe("notifications.api", () => {
    it("dispatches markNotificationRead and markAllNotificationsRead to expected paths", async () => {
      const client = createMockClient();
      await markNotificationRead(UUID_1, client);
      expect(client.patch).toHaveBeenCalledWith(`/notifications/${UUID_1}/read`);

      await markAllNotificationsRead(client);
      expect(client.post).toHaveBeenCalledWith("/notifications/read-all");
    });
  });

  describe("geo.api reference CRUD", () => {
    it("rejects invalid category create and update before POST/PATCH", async () => {
      const client = createMockClient();
      await expect(
        createCategory(
          { slug: "Bad Slug", name: "X", isActive: true, sortOrder: 0 },
          client,
        ),
      ).rejects.toThrow(ZodError);
      expect(client.post).not.toHaveBeenCalled();

      await expect(
        updateCategory(UUID_1, { slug: "UPPER_CASE" }, client),
      ).rejects.toThrow(ZodError);
      expect(client.patch).not.toHaveBeenCalled();
    });

    it("sends valid category create and update to /admin/categories", async () => {
      const client = createMockClient();
      await createCategory(
        { slug: "agro-grains", name: "Agro Grains", isActive: true, sortOrder: 1 },
        client,
      );
      expect(client.post).toHaveBeenCalledWith("/admin/categories", {
        slug: "agro-grains",
        name: "Agro Grains",
        isActive: true,
        sortOrder: 1,
      });

      await updateCategory(UUID_1, { name: "Grains & Cereals" }, client);
      expect(client.patch).toHaveBeenCalledWith(`/admin/categories/${UUID_1}`, {
        name: "Grains & Cereals",
      });
    });

    it("rejects invalid measure unit create and update before POST/PATCH", async () => {
      const client = createMockClient();
      await expect(
        createMeasureUnit(
          { code: "lowercase", label: "Kg", isActive: true, sortOrder: 0 },
          client,
        ),
      ).rejects.toThrow(ZodError);
      expect(client.post).not.toHaveBeenCalled();

      await expect(
        updateMeasureUnit(UUID_1, { code: "bad-code" }, client),
      ).rejects.toThrow(ZodError);
      expect(client.patch).not.toHaveBeenCalled();
    });

    it("sends valid measure unit create and update to /admin/measure-units", async () => {
      const client = createMockClient();
      await createMeasureUnit(
        { code: "TONNE", label: "Metric Tonne", isActive: true, sortOrder: 1 },
        client,
      );
      expect(client.post).toHaveBeenCalledWith("/admin/measure-units", {
        code: "TONNE",
        label: "Metric Tonne",
        isActive: true,
        sortOrder: 1,
      });

      await updateMeasureUnit(UUID_1, { label: "Metric Tonnes" }, client);
      expect(client.patch).toHaveBeenCalledWith(`/admin/measure-units/${UUID_1}`, {
        label: "Metric Tonnes",
      });
    });

    it("rejects invalid vehicle type create and update before POST/PATCH", async () => {
      const client = createMockClient();
      await expect(
        createVehicleType(
          { code: "bad!", label: "", isActive: true, sortOrder: 0 },
          client,
        ),
      ).rejects.toThrow(ZodError);
      expect(client.post).not.toHaveBeenCalled();

      await expect(
        updateVehicleType(UUID_1, { sortOrder: -1 }, client),
      ).rejects.toThrow(ZodError);
      expect(client.patch).not.toHaveBeenCalled();
    });

    it("sends valid vehicle type create and update to /admin/vehicle-types", async () => {
      const client = createMockClient();
      await createVehicleType(
        { code: "FLATBED_TRUCK", label: "Flatbed Truck", isActive: true, sortOrder: 1 },
        client,
      );
      expect(client.post).toHaveBeenCalledWith("/admin/vehicle-types", {
        code: "FLATBED_TRUCK",
        label: "Flatbed Truck",
        isActive: true,
        sortOrder: 1,
      });

      await updateVehicleType(UUID_1, { isActive: false }, client);
      expect(client.patch).toHaveBeenCalledWith(`/admin/vehicle-types/${UUID_1}`, {
        isActive: false,
      });
    });
  });

  describe("catalog.api", () => {
    it("rejects invalid createProduct / updateProduct with categoryId & mediaAssetIds before POST/PATCH", async () => {
      const client = createMockClient();
      await expect(
        createProduct(
          {
            name: "X",
            description: "Y",
            categoryId: "not-a-uuid",
            price: "invalid",
            currencyCode: "NG",
            mediaAssetIds: ["not-a-uuid"],
          },
          client,
        ),
      ).rejects.toThrow(ZodError);
      expect(client.post).not.toHaveBeenCalled();

      await expect(
        updateProduct(
          UUID_1,
          {
            mediaAssetIds: [UUID_1, UUID_2, UUID_3, UUID_4, UUID_5, UUID_6],
          },
          client,
        ),
      ).rejects.toThrow(ZodError);
      expect(client.patch).not.toHaveBeenCalled();
    });

    it("sends valid createProduct and updateProduct to /supplier/products", async () => {
      const client = createMockClient();
      await createProduct(
        {
          name: "Yellow Maize 50kg",
          description: "Export-grade yellow maize",
          categoryId: UUID_1,
          price: "420.50",
          currencyCode: "usd",
          mediaAssetIds: [UUID_2],
        },
        client,
      );
      expect(client.post).toHaveBeenCalledWith(
        "/supplier/products",
        expect.objectContaining({
          categoryId: UUID_1,
          currencyCode: "USD",
          mediaAssetIds: [UUID_2],
        }),
      );

      await updateProduct(
        UUID_3,
        { isActive: false, mediaAssetIds: [UUID_2] },
        client,
      );
      expect(client.patch).toHaveBeenCalledWith(`/supplier/products/${UUID_3}`, {
        isActive: false,
        mediaAssetIds: [UUID_2],
      });
    });
  });

  describe("orders.api & payments.api", () => {
    it("rejects invalid updateSupplierOrderStatus before PATCH", async () => {
      const client = createMockClient();
      await expect(
        updateSupplierOrderStatus(
          UUID_1,
          { status: OrderStatus.DELIVERED as any },
          client,
        ),
      ).rejects.toThrow(ZodError);
      expect(client.patch).not.toHaveBeenCalled();
    });

    it("sends valid updateSupplierOrderStatus and confirmOrderReceipt", async () => {
      const client = createMockClient();
      await updateSupplierOrderStatus(
        UUID_1,
        { status: OrderStatus.PREPARING, note: "Palletized" },
        client,
      );
      expect(client.patch).toHaveBeenCalledWith(`/supplier/orders/${UUID_1}/status`, {
        status: OrderStatus.PREPARING,
        note: "Palletized",
      });

      await confirmOrderReceipt(UUID_1, client);
      expect(client.post).toHaveBeenCalledWith(`/orders/${UUID_1}/confirm-receipt`);
    });

    it("rejects non-UUID subscriptionId in paySubscription before POST", async () => {
      const client = createMockClient();
      await expect(paySubscription("bad-id", client)).rejects.toThrow(ZodError);
      expect(client.post).not.toHaveBeenCalled();
    });

    it("sends valid paySubscription to /subscriptions/:id/pay", async () => {
      const client = createMockClient();
      await paySubscription(UUID_1, client);
      expect(client.post).toHaveBeenCalledWith(`/subscriptions/${UUID_1}/pay`);
    });
  });

  describe("logistics.api", () => {
    it("rejects invalid logistics onboarding/assignment/status payloads before HTTP calls", async () => {
      const client = createMockClient();

      await expect(
        upsertMyLogisticsProfile({ name: "A", contactEmail: "bad" }, client),
      ).rejects.toThrow(ZodError);
      expect(client.put).not.toHaveBeenCalled();

      await expect(
        upsertMyCorridors(
          {
            corridors: [
              { originCountryCode: "NG", destinationCountryCode: "NG" },
            ],
          },
          client,
        ),
      ).rejects.toThrow(ZodError);
      expect(client.put).not.toHaveBeenCalled();

      await expect(
        upsertMyFleet(
          {
            entries: [{ vehicleTypeId: "bad", quantity: 0, maxPayloadKg: 0 }],
          },
          client,
        ),
      ).rejects.toThrow(ZodError);
      expect(client.put).not.toHaveBeenCalled();

      await expect(
        assignOrderLogistics(UUID_1, { providerId: "bad" }, client),
      ).rejects.toThrow(ZodError);
      expect(client.post).not.toHaveBeenCalled();

      await expect(
        adminAssignOrderLogistics(UUID_1, { providerId: "bad" }, client),
      ).rejects.toThrow(ZodError);
      expect(client.post).not.toHaveBeenCalled();

      await expect(
        respondLogisticsAssignment(
          UUID_1,
          { decision: "MAYBE" as any },
          client,
        ),
      ).rejects.toThrow(ZodError);
      expect(client.patch).not.toHaveBeenCalled();

      await expect(
        updateLogisticsShipmentStatus(
          UUID_1,
          { status: OrderStatus.COMPLETED as any },
          client,
        ),
      ).rejects.toThrow(ZodError);
      expect(client.patch).not.toHaveBeenCalled();
    });

    it("sends valid logistics onboarding/assignment/status payloads to expected endpoints", async () => {
      const client = createMockClient();

      await upsertMyLogisticsProfile(
        { name: "Sahel Logistics", contactEmail: "ops@sahel.test" },
        client,
      );
      expect(client.put).toHaveBeenCalledWith("/logistics/profile/me", {
        name: "Sahel Logistics",
        contactEmail: "ops@sahel.test",
      });

      await upsertMyCorridors(
        {
          corridors: [{ originCountryCode: "ng", destinationCountryCode: "gh" }],
        },
        client,
      );
      expect(client.put).toHaveBeenCalledWith("/logistics/profile/me/corridors", {
        corridors: [{ originCountryCode: "NG", destinationCountryCode: "GH" }],
      });

      await upsertMyFleet(
        {
          entries: [{ vehicleTypeId: UUID_2, quantity: 4, maxPayloadKg: 12000 }],
        },
        client,
      );
      expect(client.put).toHaveBeenCalledWith("/logistics/profile/me/fleet", {
        entries: [{ vehicleTypeId: UUID_2, quantity: 4, maxPayloadKg: 12000 }],
      });

      await assignOrderLogistics(
        UUID_1,
        { providerId: UUID_2, wasSuggested: true },
        client,
      );
      expect(client.post).toHaveBeenCalledWith(
        `/orders/${UUID_1}/logistics-assignment`,
        { providerId: UUID_2, wasSuggested: true },
      );

      await adminAssignOrderLogistics(
        UUID_1,
        { providerId: UUID_2, wasSuggested: false },
        client,
      );
      expect(client.post).toHaveBeenCalledWith(
        `/admin/orders/${UUID_1}/logistics-assignment`,
        { providerId: UUID_2, wasSuggested: false },
      );

      await respondLogisticsAssignment(
        UUID_3,
        { decision: "ACCEPTED", note: "Driver assigned" },
        client,
      );
      expect(client.patch).toHaveBeenCalledWith(
        `/logistics/shipments/${UUID_3}/assignment`,
        { decision: "ACCEPTED", note: "Driver assigned" },
      );

      await updateLogisticsShipmentStatus(
        UUID_3,
        { status: OrderStatus.IN_TRANSIT, note: "Departed Lagos" },
        client,
      );
      expect(client.patch).toHaveBeenCalledWith(
        `/logistics/shipments/${UUID_3}/status`,
        { status: OrderStatus.IN_TRANSIT, note: "Departed Lagos" },
      );
    });
  });

  describe("kyb.api", () => {
    it("rejects empty or non-UUID categoryIds in updateBusinessCategories before PUT", async () => {
      const client = createMockClient();
      await expect(
        updateBusinessCategories({ categoryIds: [] }, client),
      ).rejects.toThrow(ZodError);
      expect(client.put).not.toHaveBeenCalled();

      await expect(
        updateBusinessCategories({ categoryIds: ["not-a-uuid"] }, client),
      ).rejects.toThrow(ZodError);
      expect(client.put).not.toHaveBeenCalled();
    });

    it("sends valid updateBusinessCategories payload to /business-profile/me/categories", async () => {
      const client = createMockClient();
      await updateBusinessCategories({ categoryIds: [UUID_1, UUID_2] }, client);
      expect(client.put).toHaveBeenCalledWith("/business-profile/me/categories", {
        categoryIds: [UUID_1, UUID_2],
      });
    });
  });

  describe("query serialization and paginated normalization", () => {
    it("serializes categoryId and normalizes product images & category ref in getProducts", async () => {
      const client = createMockClient();
      (client.get as jest.Mock).mockResolvedValueOnce({
        data: [
          {
            id: UUID_1,
            name: "Cashews",
            description: "Raw cashews",
            price: "1500.00",
            currency: { code: "NGN" },
            category: { id: UUID_2, slug: "agriculture", name: "Agriculture" },
            imageUrl: null,
            images: [{ id: UUID_3, url: "https://cdn.example/cashew.jpg" }],
            isActive: true,
          },
        ],
        meta: { page: 2, limit: 10, total: 25 },
      });

      const result = await getProducts(
        { categoryId: UUID_2, country: "NG", q: "cashew", page: 2, limit: 10 },
        client,
      );

      expect(client.get).toHaveBeenCalledWith(
        `/products?country=NG&categoryId=${UUID_2}&q=cashew&page=2&limit=10`,
      );
      expect(result.items).toHaveLength(1);
      expect(result.items[0].categoryId).toBe(UUID_2);
      expect(result.items[0].imageUrl).toBe("https://cdn.example/cashew.jpg");
      expect(result.totalPages).toBe(3);
    });

    it("serializes filters and preserves pagination meta for requirements, tickets, and notifications", async () => {
      const client = createMockClient();
      (client.get as jest.Mock)
        .mockResolvedValueOnce({ data: [], meta: { page: 1, limit: 20, total: 0 } })
        .mockResolvedValueOnce({ data: [], meta: { page: 1, limit: 20, total: 0 } })
        .mockResolvedValueOnce({ data: [], meta: { page: 1, limit: 20, total: 0 } })
        .mockResolvedValueOnce({ data: [], meta: { page: 1, limit: 20, total: 0 } })
        .mockResolvedValueOnce({
          data: [{ id: UUID_1, readAt: null }],
          meta: { page: 1, limit: 10, total: 1, unreadCount: 4 },
        });

      await getPublicRequirements({ categoryId: UUID_1, country: "GH" }, client);
      expect(client.get).toHaveBeenCalledWith(
        `/requirements?categoryId=${UUID_1}&country=GH`,
      );

      await getAdminPendingRequirements({ q: "maize" }, client);
      expect(client.get).toHaveBeenCalledWith("/admin/moderation/requirements?q=maize");

      await getMyTickets({ status: TicketStatus.OPEN }, client);
      expect(client.get).toHaveBeenCalledWith("/tickets?status=OPEN");

      await getAdminTickets({ reason: TICKET_REASONS.DELIVERY_DELAY }, client);
      expect(client.get).toHaveBeenCalledWith("/admin/tickets?reason=DELIVERY_DELAY");

      const notifResult = await getNotifications({ unreadOnly: false, limit: 10 }, client);
      expect(client.get).toHaveBeenCalledWith("/notifications?unreadOnly=false&limit=10");
      expect(notifResult.unreadCount).toBe(4);
      expect(notifResult.items).toHaveLength(1);
    });
  });
});
