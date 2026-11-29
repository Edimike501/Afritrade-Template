import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import {
  AccountStatus,
  AssignmentStatus,
  canActorTransitionOrder,
  canAdminTransition,
  canTransition,
  ErrorCode,
  KybStatus,
  NOTIFICATION_TYPES,
  OrderStatus,
  Role,
  TicketStatus,
  type AssignLogisticsProviderInput,
  type LogisticsShipmentStatusUpdateInput,
  type RespondLogisticsAssignmentInput,
  type UpdateShipmentInput,
  type UpsertCorridorsInput,
  type UpsertFleetInput,
  type UpsertLogisticsPartnerInput,
  type UpsertLogisticsProfileInput,
} from "@afritrade/shared";
import { PrismaService } from "../../prisma/prisma.service";
import { GeoService } from "../geo/geo.service";
import { SettingsService } from "../settings/settings.service";
import { rankLogisticsProviders, type RankableLogisticsProvider } from "./provider-ranking";

const MS_PER_HOUR = 3_600_000;

const PARTNER_INCLUDE = {
  corridors: { include: { origin: true, destination: true } },
  fleet: { include: { vehicleType: true } },
} as const;

const PROVIDER_SELF_INCLUDE = {
  businessProfile: {
    select: {
      id: true,
      userId: true,
      businessName: true,
      kybStatus: true,
      countryId: true,
    },
  },
  corridors: { include: { origin: true, destination: true } },
  fleet: { include: { vehicleType: true } },
} as const;

const ORDER_LOGISTICS_INCLUDE = {
  buyer: {
    select: {
      id: true,
      countryId: true,
      country: { select: { name: true, isoCode: true } },
    },
  },
  seller: {
    select: {
      id: true,
      userId: true,
      businessName: true,
      countryId: true,
      country: { select: { name: true, isoCode: true } },
    },
  },
  requirement: {
    select: {
      id: true,
      title: true,
      destinationCountryId: true,
      destinationCity: true,
      destinationCountry: { select: { name: true, isoCode: true } },
      quantity: true,
      unit: { select: { code: true } },
    },
  },
  items: {
    include: {
      product: {
        include: {
          businessProfile: {
            select: {
              id: true,
              userId: true,
              businessName: true,
              countryId: true,
              country: { select: { name: true, isoCode: true } },
            },
          },
        },
      },
    },
  },
  shipment: {
    include: {
      assignments: {
        where: { status: "ACTIVE" },
        orderBy: { createdAt: "desc" as const },
      },
    },
  },
} as const satisfies Prisma.OrderInclude;

export function formatShipmentNotificationContext(order: any, shipmentId?: string) {
  const shortOrderId = typeof order?.id === "string" ? order.id.slice(0, 8).toUpperCase() : "ORDER";
  const shortShipmentId =
    typeof shipmentId === "string"
      ? shipmentId.slice(0, 8).toUpperCase()
      : typeof order?.shipment?.id === "string"
        ? order.shipment.id.slice(0, 8).toUpperCase()
        : shortOrderId;

  let cargoSummary = `Shipment #${shortShipmentId}`;
  if (order?.requirement?.title) {
    const qty = order.requirement.quantity;
    const unitCode = order.requirement.unit?.code;
    cargoSummary =
      qty != null
        ? `${order.requirement.title} (${qty} ${unitCode || "units"})`
        : order.requirement.title;
  } else if (Array.isArray(order?.items) && order.items.length > 0) {
    const first = order.items[0];
    const name = first?.product?.name;
    if (name) {
      const unitCode = first?.product?.unit?.code;
      const qtyPart = first.quantity != null ? ` (${first.quantity} ${unitCode || "units"})` : "";
      const extraPart = order.items.length > 1 ? ` + ${order.items.length - 1} more` : "";
      cargoSummary = `${name}${qtyPart}${extraPart}`;
    }
  }

  const origin =
    order?.seller?.country?.name ??
    order?.seller?.country?.isoCode ??
    order?.items?.[0]?.product?.businessProfile?.country?.name ??
    order?.items?.[0]?.product?.businessProfile?.country?.isoCode ??
    null;
  const destCountry =
    order?.requirement?.destinationCountry?.name ??
    order?.requirement?.destinationCountry?.isoCode ??
    order?.buyer?.country?.name ??
    order?.buyer?.country?.isoCode ??
    null;
  const destCity = order?.requirement?.destinationCity ?? null;
  const destination =
    destCity && destCountry ? `${destCity}, ${destCountry}` : destCity || destCountry;

  const routeSummary = origin && destination ? `${origin} → ${destination}` : null;
  const shipperName: string | null =
    order?.seller?.businessName ??
    order?.items?.[0]?.product?.businessProfile?.businessName ??
    null;

  return {
    shortOrderId,
    shortShipmentId,
    cargoSummary,
    routeSummary,
    shipperName,
  };
}

@Injectable()
export class LogisticsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly geo: GeoService,
    private readonly settings: SettingsService,
  ) {}

  private shapePartner(partner: any) {
    if (!partner) return partner;
    const corridors = Array.isArray(partner.corridors) ? partner.corridors : [];
    const coverageSet = new Set<string>();
    for (const corridor of corridors) {
      if (corridor.isActive === false) continue;
      if (corridor.origin?.isoCode) coverageSet.add(corridor.origin.isoCode);
      if (corridor.destination?.isoCode) coverageSet.add(corridor.destination.isoCode);
    }

    return {
      ...partner,
      countryCoverage: Array.from(coverageSet).sort(),
    };
  }

  private async resolveCorridorPairsFromCoverage(countryCoverage: string[]) {
    const uniqueCodes = Array.from(new Set(countryCoverage.map((c) => c.trim().toUpperCase())));
    const countries = await Promise.all(uniqueCodes.map((code) => this.geo.requireCountry(code)));

    const pairs: Array<{ originCountryId: string; destinationCountryId: string }> = [];
    for (const origin of countries) {
      for (const destination of countries) {
        if (origin.id === destination.id) continue;
        pairs.push({
          originCountryId: origin.id,
          destinationCountryId: destination.id,
        });
      }
    }
    return { uniqueCodes, pairs };
  }

  private async resolveProviderByUserId(userId: string) {
    const provider = await this.prisma.logisticsProviderProfile.findFirst({
      where: { businessProfile: { userId } },
      include: PROVIDER_SELF_INCLUDE,
    });
    if (!provider) {
      throw new NotFoundException({
        code: ErrorCode.LOGISTICS_PROFILE_NOT_FOUND,
        message: "Logistics provider profile not found",
      });
    }
    return provider;
  }

  private async assertSupplierOwnsOrder(userId: string, order: any) {
    const profile = await this.prisma.businessProfile.findUnique({
      where: { userId },
      select: { id: true },
    });

    const ownsOrder =
      Boolean(profile) &&
      (order.sellerId === profile!.id ||
        (!order.sellerId &&
          (order.items ?? []).some((i: any) => i.product?.businessProfileId === profile!.id)));

    if (!ownsOrder) {
      throw new ForbiddenException({
        code: ErrorCode.AUTH_FORBIDDEN,
        message: "You do not have permission to manage logistics for this order",
      });
    }
  }

  private resolveOrderRouteContext(order: any, explicitPayloadKg?: number) {
    const originCountryId: string =
      order.seller?.countryId ?? order.items?.[0]?.product?.businessProfile?.countryId ?? "";
    const destinationCountryId: string =
      order.requirement?.destinationCountryId ?? order.buyer?.countryId ?? "";

    let requiredPayloadKg = explicitPayloadKg;
    if (requiredPayloadKg === undefined && order.requirement?.quantity) {
      const unitCode = order.requirement.unit?.code;
      if (unitCode === "TONNE") {
        requiredPayloadKg = order.requirement.quantity * 1000;
      } else if (unitCode === "KG") {
        requiredPayloadKg = order.requirement.quantity;
      }
    }

    return { originCountryId, destinationCountryId, requiredPayloadKg };
  }

  private resolveSellerUserId(order: any): string | null {
    return (
      order?.seller?.userId ??
      (order?.items ?? []).find((i: any) => i.product?.businessProfile?.userId)?.product
        ?.businessProfile?.userId ??
      null
    );
  }

  private async resolveAssignmentDueAt(order: any, shipment: any): Promise<Date | null> {
    if (shipment?.assignmentDueAt) {
      return new Date(shipment.assignmentDueAt);
    }
    const windowHours = await this.settings.get("logistics.assignment_window_hours");
    const baseDateRaw =
      shipment?.updatedAt ?? order?.updatedAt ?? shipment?.createdAt ?? order?.createdAt;
    if (!baseDateRaw) {
      return null;
    }
    return new Date(new Date(baseDateRaw).getTime() + windowHours * MS_PER_HOUR);
  }

  private async attachProviderTrackRecords<T extends RankableLogisticsProvider>(
    providers: readonly T[],
    originCountryId: string,
    destinationCountryId: string,
  ): Promise<Array<T & { completedShipmentsOnCorridor: number; confirmedComplaintCount: number }>> {
    if (providers.length === 0) {
      return [];
    }

    const providerIds = providers.map((p) => p.id);
    const userIdToProviderId = new Map<string, string>();
    for (const p of providers) {
      const uid = p.businessProfile?.userId;
      if (uid) {
        userIdToProviderId.set(uid, p.id);
      }
    }

    const completedCounts = new Map<string, number>();
    if (originCountryId && destinationCountryId) {
      const deliveredShipments = await this.prisma.shipment.findMany({
        where: {
          providerId: { in: providerIds },
          status: { in: [OrderStatus.DELIVERED, OrderStatus.COMPLETED] },
        },
        select: {
          providerId: true,
          order: {
            select: {
              seller: { select: { countryId: true } },
              buyer: { select: { countryId: true } },
              requirement: { select: { destinationCountryId: true } },
            },
          },
        },
      });

      for (const s of deliveredShipments) {
        if (!s.providerId || !s.order) continue;
        const orig = s.order.seller?.countryId;
        const dest = s.order.requirement?.destinationCountryId ?? s.order.buyer?.countryId;
        if (orig === originCountryId && dest === destinationCountryId) {
          completedCounts.set(s.providerId, (completedCounts.get(s.providerId) ?? 0) + 1);
        }
      }
    }

    const complaintTicketsByProvider = new Map<string, Set<string>>();
    const providerUserIds = Array.from(userIdToProviderId.keys());
    const tickets = await this.prisma.supportTicket.findMany({
      where: {
        status: TicketStatus.RESOLVED,
        OR: [
          { shipment: { providerId: { in: providerIds } } },
          ...(providerUserIds.length > 0 ? [{ reportedUserId: { in: providerUserIds } }] : []),
        ],
      },
      select: {
        id: true,
        reportedUserId: true,
        shipment: { select: { providerId: true } },
      },
    });

    for (const ticket of tickets) {
      const pid = ticket.reportedUserId
        ? userIdToProviderId.get(ticket.reportedUserId)
        : (ticket.shipment?.providerId ?? undefined);
      if (!pid) continue;
      if (!complaintTicketsByProvider.has(pid)) {
        complaintTicketsByProvider.set(pid, new Set<string>());
      }
      complaintTicketsByProvider.get(pid)!.add(ticket.id);
    }

    return providers.map((p) => ({
      ...p,
      completedShipmentsOnCorridor: completedCounts.get(p.id) ?? 0,
      confirmedComplaintCount: complaintTicketsByProvider.get(p.id)?.size ?? 0,
    }));
  }

  // ---------------------------------------------------------------------------
  // Admin Curated Partners CRUD (LogisticsProviderProfile + LogisticsCorridor)
  // ---------------------------------------------------------------------------

  async listPartners() {
    const partners = await this.prisma.logisticsProviderProfile.findMany({
      where: { isAdminCurated: true },
      include: PARTNER_INCLUDE,
      orderBy: { name: "asc" },
    });
    return partners.map((p: any) => this.shapePartner(p));
  }

  async createPartner(adminId: string, input: UpsertLogisticsPartnerInput) {
    const { uniqueCodes, pairs } = await this.resolveCorridorPairsFromCoverage(input.countryCoverage);

    return this.prisma.$transaction(async (tx) => {
      const created = await tx.logisticsProviderProfile.create({
        data: {
          name: input.name,
          contactEmail: input.contactEmail ?? null,
          contactPhone: input.contactPhone ?? null,
          notes: input.notes ?? null,
          isAdminCurated: true,
          isActive: input.isActive ?? true,
        },
      });

      if (pairs.length > 0) {
        await tx.logisticsCorridor.createMany({
          data: pairs.map((pair) => ({
            providerId: created.id,
            originCountryId: pair.originCountryId,
            destinationCountryId: pair.destinationCountryId,
            isActive: true,
          })),
        });
      }

      await tx.adminAuditLog.create({
        data: {
          adminId,
          action: "CREATE_LOGISTICS_PARTNER",
          targetType: "LogisticsProviderProfile",
          targetId: created.id,
          metadata: {
            name: created.name,
            countryCoverage: uniqueCodes,
            isActive: created.isActive,
          },
        },
      });

      const hydrated = await tx.logisticsProviderProfile.findUnique({
        where: { id: created.id },
        include: PARTNER_INCLUDE,
      });

      return this.shapePartner(hydrated ?? created);
    });
  }

  async updatePartner(
    id: string,
    adminId: string,
    input: Partial<UpsertLogisticsPartnerInput>,
  ) {
    const partner = await this.prisma.logisticsProviderProfile.findUnique({
      where: { id },
      include: PARTNER_INCLUDE,
    });
    if (!partner || partner.isAdminCurated === false) {
      throw new NotFoundException({
        code: ErrorCode.LOGISTICS_PARTNER_NOT_FOUND,
        message: "Logistics partner not found",
      });
    }

    const resolvedCoverage =
      input.countryCoverage !== undefined
        ? await this.resolveCorridorPairsFromCoverage(input.countryCoverage)
        : null;

    return this.prisma.$transaction(async (tx) => {
      await tx.logisticsProviderProfile.update({
        where: { id },
        data: {
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.contactEmail !== undefined
            ? { contactEmail: input.contactEmail ?? null }
            : {}),
          ...(input.contactPhone !== undefined
            ? { contactPhone: input.contactPhone ?? null }
            : {}),
          ...(input.notes !== undefined ? { notes: input.notes ?? null } : {}),
          ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        },
      });

      if (resolvedCoverage !== null) {
        await tx.logisticsCorridor.deleteMany({ where: { providerId: id } });
        if (resolvedCoverage.pairs.length > 0) {
          await tx.logisticsCorridor.createMany({
            data: resolvedCoverage.pairs.map((pair) => ({
              providerId: id,
              originCountryId: pair.originCountryId,
              destinationCountryId: pair.destinationCountryId,
              isActive: true,
            })),
          });
        }
      }

      await tx.adminAuditLog.create({
        data: {
          adminId,
          action: "UPDATE_LOGISTICS_PARTNER",
          targetType: "LogisticsProviderProfile",
          targetId: id,
          metadata: {
            changes: input as unknown as Prisma.InputJsonValue,
          },
        },
      });

      const hydrated = await tx.logisticsProviderProfile.findUnique({
        where: { id },
        include: PARTNER_INCLUDE,
      });

      return this.shapePartner(hydrated);
    });
  }

  // ---------------------------------------------------------------------------
  // Logistics Provider Self-Onboarding & Fleet (@Roles(Role.LOGISTICS))
  // ---------------------------------------------------------------------------

  async getMyProfile(userId: string) {
    return this.resolveProviderByUserId(userId);
  }

  async upsertMyProfile(userId: string, input: UpsertLogisticsProfileInput) {
    const businessProfile = await this.prisma.businessProfile.findUnique({
      where: { userId },
      select: { id: true, kybStatus: true },
    });
    if (!businessProfile) {
      throw new NotFoundException({
        code: ErrorCode.LOGISTICS_PROFILE_NOT_FOUND,
        message: "Business profile not found for logistics provider",
      });
    }

    return this.prisma.logisticsProviderProfile.upsert({
      where: { businessProfileId: businessProfile.id },
      create: {
        businessProfileId: businessProfile.id,
        name: input.name,
        contactEmail: input.contactEmail ?? null,
        contactPhone: input.contactPhone ?? null,
        notes: input.notes ?? null,
        isAdminCurated: false,
        isActive: true,
      },
      update: {
        name: input.name,
        ...(input.contactEmail !== undefined
          ? { contactEmail: input.contactEmail ?? null }
          : {}),
        ...(input.contactPhone !== undefined
          ? { contactPhone: input.contactPhone ?? null }
          : {}),
        ...(input.notes !== undefined ? { notes: input.notes ?? null } : {}),
      },
      include: PROVIDER_SELF_INCLUDE,
    });
  }

  async upsertMyCorridors(userId: string, input: UpsertCorridorsInput) {
    const provider = await this.resolveProviderByUserId(userId);

    const uniqueCorridors = new Map<
      string,
      { originCountryCode: string; destinationCountryCode: string }
    >();
    for (const c of input.corridors) {
      const originCountryCode = c.originCountryCode.trim().toUpperCase();
      const destinationCountryCode = c.destinationCountryCode.trim().toUpperCase();
      uniqueCorridors.set(`${originCountryCode}->${destinationCountryCode}`, {
        originCountryCode,
        destinationCountryCode,
      });
    }

    const uniqueCountryCodes = Array.from(
      new Set(
        Array.from(uniqueCorridors.values()).flatMap((c) => [
          c.originCountryCode,
          c.destinationCountryCode,
        ]),
      ),
    );
    const countries = await Promise.all(uniqueCountryCodes.map((code) => this.geo.requireCountry(code)));
    const countryByIso = new Map(countries.map((c) => [c.isoCode.toUpperCase(), c]));

    const resolvedCorridors = Array.from(uniqueCorridors.values()).map((c) => ({
      providerId: provider.id,
      originCountryId: countryByIso.get(c.originCountryCode)!.id,
      destinationCountryId: countryByIso.get(c.destinationCountryCode)!.id,
      isActive: true,
    }));

    return this.prisma.$transaction(async (tx) => {
      await tx.logisticsCorridor.deleteMany({ where: { providerId: provider.id } });
      await tx.logisticsCorridor.createMany({ data: resolvedCorridors });

      const hydrated = await tx.logisticsProviderProfile.findUnique({
        where: { id: provider.id },
        include: PROVIDER_SELF_INCLUDE,
      });
      return hydrated ?? provider;
    });
  }

  async upsertMyFleet(userId: string, input: UpsertFleetInput) {
    const provider = await this.resolveProviderByUserId(userId);

    const uniqueVehicleIds = new Set(input.entries.map((e) => e.vehicleTypeId));
    if (uniqueVehicleIds.size !== input.entries.length) {
      throw new BadRequestException({
        code: ErrorCode.VALIDATION_FAILED,
        message: "Duplicate vehicleTypeId entries are not allowed in fleet configuration",
      });
    }

    await Promise.all(input.entries.map((entry) => this.geo.requireVehicleType(entry.vehicleTypeId)));

    return this.prisma.$transaction(async (tx) => {
      await tx.fleetEntry.deleteMany({ where: { providerId: provider.id } });
      await tx.fleetEntry.createMany({
        data: input.entries.map((entry) => ({
          providerId: provider.id,
          vehicleTypeId: entry.vehicleTypeId,
          quantity: entry.quantity,
          maxPayloadKg: entry.maxPayloadKg,
        })),
      });

      const hydrated = await tx.logisticsProviderProfile.findUnique({
        where: { id: provider.id },
        include: PROVIDER_SELF_INCLUDE,
      });
      return hydrated ?? provider;
    });
  }

  // ---------------------------------------------------------------------------
  // Suggestions & Seller-then-Admin Provider Assignment (48h configurable window)
  // ---------------------------------------------------------------------------

  async getSuggestions(
    orderId: string,
    actorId: string,
    actorRole: Role | string,
    explicitPayloadKg?: number,
  ) {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: ORDER_LOGISTICS_INCLUDE,
    });
    if (!order || !order.shipment) {
      throw new NotFoundException({
        code: ErrorCode.ORDER_NOT_FOUND,
        message: "Order or shipment not found",
      });
    }

    if (actorRole === Role.SUPPLIER) {
      await this.assertSupplierOwnsOrder(actorId, order);
    }

    const { originCountryId, destinationCountryId, requiredPayloadKg } =
      this.resolveOrderRouteContext(order, explicitPayloadKg);

    const activeProviders = await this.prisma.logisticsProviderProfile.findMany({
      where: { isActive: true },
      include: {
        businessProfile: {
          select: { id: true, userId: true, businessName: true, kybStatus: true },
        },
        corridors: {
          where: { isActive: true },
          include: { origin: true, destination: true },
        },
        fleet: { include: { vehicleType: true } },
      },
    });

    const providersWithMetrics = await this.attachProviderTrackRecords(
      activeProviders,
      originCountryId,
      destinationCountryId,
    );

    const ranked = rankLogisticsProviders(providersWithMetrics, {
      originCountryId,
      destinationCountryId,
      requiredPayloadKg,
    });

    const assignmentDueAt = await this.resolveAssignmentDueAt(order, order.shipment);

    return {
      suggested: ranked.filter((r) => r.corridorMatched),
      others: ranked.filter((r) => !r.corridorMatched),
      assignmentDueAt: assignmentDueAt ? assignmentDueAt.toISOString() : null,
    };
  }

  async assignProvider(
    orderId: string,
    actorId: string,
    actorRole: Role,
    input: AssignLogisticsProviderInput,
  ) {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: ORDER_LOGISTICS_INCLUDE,
    });
    if (!order || !order.shipment) {
      throw new NotFoundException({
        code: ErrorCode.ORDER_NOT_FOUND,
        message: "Order or shipment not found",
      });
    }

    if (actorRole === Role.SUPPLIER) {
      await this.assertSupplierOwnsOrder(actorId, order);
    }

    const currentStatus = order.status as unknown as OrderStatus;
    const canAssignTransition =
      canActorTransitionOrder(currentStatus, OrderStatus.LOGISTICS_ASSIGNED, actorRole) ||
      currentStatus === OrderStatus.LOGISTICS_ASSIGNED;

    if (!canAssignTransition) {
      throw new BadRequestException({
        code: ErrorCode.SHIPMENT_INVALID_TRANSITION,
        message: `Cannot assign logistics provider when order is in status ${currentStatus}`,
      });
    }

    const assignmentDueAt = await this.resolveAssignmentDueAt(order, order.shipment);
    if (actorRole === Role.ADMIN) {
      if (!assignmentDueAt || assignmentDueAt.getTime() > Date.now()) {
        throw new BadRequestException({
          code: ErrorCode.LOGISTICS_ASSIGNMENT_WINDOW_ACTIVE,
          message:
            "Seller logistics assignment window is still active; admin cannot override before assignmentDueAt",
        });
      }
    }

    const provider = await this.prisma.logisticsProviderProfile.findUnique({
      where: { id: input.providerId },
      include: PROVIDER_SELF_INCLUDE,
    });
    if (!provider) {
      throw new NotFoundException({
        code: ErrorCode.LOGISTICS_PROFILE_NOT_FOUND,
        message: "Logistics provider profile not found",
      });
    }
    if (!provider.isActive) {
      throw new BadRequestException({
        code: ErrorCode.SHIPMENT_CARRIER_INACTIVE,
        message: "Selected logistics provider is inactive",
      });
    }
    if (!provider.isAdminCurated && provider.businessProfile?.kybStatus !== KybStatus.APPROVED) {
      throw new BadRequestException({
        code: ErrorCode.LOGISTICS_PROVIDER_NOT_APPROVED,
        message: "Selected logistics provider has not completed KYB approval",
      });
    }

    const { originCountryId, destinationCountryId, requiredPayloadKg } =
      this.resolveOrderRouteContext(order);
    const [providerWithMetrics] = await this.attachProviderTrackRecords(
      [provider],
      originCountryId,
      destinationCountryId,
    );
    const [ranked] = rankLogisticsProviders([providerWithMetrics!], {
      originCountryId,
      destinationCountryId,
      requiredPayloadKg,
    });

    const corridorMatched = ranked?.corridorMatched ?? false;
    const matchScore = ranked?.matchScore ?? 0;
    const matchDetails = ranked?.matchDetails ?? null;
    const wasSuggested = input.wasSuggested ?? corridorMatched;

    const shipmentCurrentStatus = (order.shipment.status ?? currentStatus) as unknown as OrderStatus;

    return this.prisma.$transaction(async (tx) => {
      const shipmentUpdate = await tx.shipment.updateMany({
        where: { id: order.shipment!.id, status: shipmentCurrentStatus },
        data: {
          providerId: provider.id,
          status: OrderStatus.LOGISTICS_ASSIGNED,
          lastUpdatedBy: actorId,
          ...(order.shipment!.assignmentDueAt === null && assignmentDueAt
            ? { assignmentDueAt }
            : {}),
        },
      });
      if (shipmentUpdate.count !== 1) {
        throw new BadRequestException({
          code: ErrorCode.SHIPMENT_INVALID_TRANSITION,
          message: "Shipment status changed concurrently",
        });
      }

      const orderUpdate = await tx.order.updateMany({
        where: { id: orderId, status: currentStatus },
        data: { status: OrderStatus.LOGISTICS_ASSIGNED },
      });
      if (orderUpdate.count !== 1) {
        throw new BadRequestException({
          code: ErrorCode.SHIPMENT_INVALID_TRANSITION,
          message: "Order status changed concurrently",
        });
      }

      await tx.shipmentAssignment.updateMany({
        where: {
          shipmentId: order.shipment!.id,
          status: AssignmentStatus.ACTIVE,
        },
        data: { status: AssignmentStatus.REPLACED },
      });

      const assignment = await tx.shipmentAssignment.create({
        data: {
          shipmentId: order.shipment!.id,
          providerId: provider.id,
          assignedById: actorId,
          assignedByRole: actorRole,
          wasSuggested,
          corridorMatched,
          matchScore,
          matchDetails: matchDetails as unknown as Prisma.InputJsonValue,
          status: AssignmentStatus.ACTIVE,
        },
      });

      await tx.shipmentEvent.create({
        data: {
          shipmentId: order.shipment!.id,
          status: OrderStatus.LOGISTICS_ASSIGNED,
          note: `Assigned logistics provider: ${provider.name}${corridorMatched ? "" : " (off-corridor)"}`,
          actorId,
          actorRole,
        },
      });

      const notificationCtx = formatShipmentNotificationContext(order, order.shipment!.id);
      const routeClause = notificationCtx.routeSummary
        ? ` (${notificationCtx.routeSummary})`
        : "";
      const shipperClause = notificationCtx.shipperName
        ? ` from ${notificationCtx.shipperName}`
        : "";

      await tx.notification.create({
        data: {
          userId: order.buyerId,
          type: NOTIFICATION_TYPES.LOGISTICS_ASSIGNED,
          title: "Logistics provider assigned",
          body: `${provider.name} has been assigned to deliver "${notificationCtx.cargoSummary}"${routeClause} — Order #${notificationCtx.shortOrderId}.`,
          payload: {
            orderId: order.id,
            shipmentId: order.shipment!.id,
            assignmentId: assignment.id,
            providerId: provider.id,
            providerName: provider.name,
            cargoSummary: notificationCtx.cargoSummary,
            ...(notificationCtx.routeSummary
              ? { routeSummary: notificationCtx.routeSummary }
              : {}),
            ...(notificationCtx.shipperName
              ? { shipperName: notificationCtx.shipperName }
              : {}),
          },
        },
      });

      const providerUserId = provider.businessProfile?.userId;
      if (providerUserId && providerUserId !== order.buyerId) {
        await tx.notification.create({
          data: {
            userId: providerUserId,
            type: NOTIFICATION_TYPES.LOGISTICS_ASSIGNED,
            title: "New shipment assignment",
            body: `You have been assigned "${notificationCtx.cargoSummary}"${routeClause}${shipperClause} — Order #${notificationCtx.shortOrderId}.`,
            payload: {
              orderId: order.id,
              shipmentId: order.shipment!.id,
              assignmentId: assignment.id,
              providerId: provider.id,
              providerName: provider.name,
              cargoSummary: notificationCtx.cargoSummary,
              ...(notificationCtx.routeSummary
                ? { routeSummary: notificationCtx.routeSummary }
                : {}),
              ...(notificationCtx.shipperName
                ? { shipperName: notificationCtx.shipperName }
                : {}),
            },
          },
        });
      }

      if (actorRole === Role.ADMIN) {
        await tx.adminAuditLog.create({
          data: {
            adminId: actorId,
            action: "ASSIGN_LOGISTICS_PROVIDER",
            targetType: "Shipment",
            targetId: order.shipment!.id,
            reason: `Admin assigned logistics provider ${provider.name} after seller window`,
            metadata: {
              orderId: order.id,
              providerId: provider.id,
              assignmentId: assignment.id,
              corridorMatched,
              matchScore,
            },
          },
        });
      }

      const updatedShipment = await tx.shipment.findUnique({
        where: { id: order.shipment!.id },
        include: {
          provider: true,
          assignments: { orderBy: { createdAt: "desc" } },
          events: { orderBy: { createdAt: "asc" } },
        },
      });

      return {
        ...(updatedShipment ?? {
          ...order.shipment!,
          providerId: provider.id,
          status: OrderStatus.LOGISTICS_ASSIGNED,
        }),
        assignment,
      };
    });
  }

  // ---------------------------------------------------------------------------
  // Logistics Provider Shipment Console (@Roles(Role.LOGISTICS))
  // ---------------------------------------------------------------------------

  async listMyShipments(userId: string) {
    const provider = await this.prisma.logisticsProviderProfile.findFirst({
      where: { businessProfile: { userId } },
      select: { id: true },
    });
    if (!provider) {
      return [];
    }

    return this.prisma.shipment.findMany({
      where: { providerId: provider.id },
      include: {
        order: {
          include: {
            buyer: { select: { id: true, fullName: true, country: true } },
            seller: { select: { id: true, userId: true, businessName: true, country: true } },
            requirement: {
              select: {
                id: true,
                title: true,
                quantity: true,
                destinationCity: true,
                destinationCountry: true,
                unit: true,
              },
            },
            currency: true,
            items: { include: { product: true } },
          },
        },
        events: { orderBy: { createdAt: "asc" } },
        assignments: {
          where: { providerId: provider.id },
          orderBy: { createdAt: "desc" },
        },
      },
      orderBy: { updatedAt: "desc" },
    });
  }

  async respondToAssignment(
    shipmentId: string,
    userId: string,
    input: RespondLogisticsAssignmentInput,
  ) {
    const provider = await this.resolveProviderByUserId(userId);

    const shipment = await this.prisma.shipment.findUnique({
      where: { id: shipmentId },
      include: {
        order: {
          include: {
            seller: { select: { id: true, userId: true } },
            items: {
              include: {
                product: { include: { businessProfile: { select: { userId: true } } } },
              },
            },
          },
        },
        assignments: {
          where: { status: AssignmentStatus.ACTIVE },
          orderBy: { createdAt: "desc" },
        },
      },
    });
    if (!shipment) {
      throw new NotFoundException({
        code: ErrorCode.SHIPMENT_NOT_FOUND,
        message: "Shipment not found",
      });
    }

    if (shipment.providerId !== provider.id) {
      throw new ForbiddenException({
        code: ErrorCode.AUTH_FORBIDDEN,
        message: "You are not assigned to this shipment",
      });
    }

    if ((shipment.status as unknown as OrderStatus) !== OrderStatus.LOGISTICS_ASSIGNED) {
      throw new BadRequestException({
        code: ErrorCode.SHIPMENT_INVALID_TRANSITION,
        message: `Cannot respond to assignment when shipment is in status ${shipment.status}`,
      });
    }

    const activeAssignment = (shipment.assignments ?? []).find(
      (a: any) => a.providerId === provider.id && a.status === AssignmentStatus.ACTIVE,
    );
    if (!activeAssignment) {
      throw new NotFoundException({
        code: ErrorCode.LOGISTICS_ASSIGNMENT_NOT_FOUND,
        message: "No active logistics assignment found for this shipment",
      });
    }

    const nextAssignmentStatus =
      input.decision === "ACCEPTED" ? AssignmentStatus.ACCEPTED : AssignmentStatus.DECLINED;
    const sellerUserId = this.resolveSellerUserId(shipment.order);
    const trimmedNote = input.note?.trim();
    const respondedAt = new Date();

    return this.prisma.$transaction(async (tx) => {
      const assignmentUpdate = await tx.shipmentAssignment.updateMany({
        where: { id: activeAssignment.id, status: AssignmentStatus.ACTIVE },
        data: {
          status: nextAssignmentStatus,
          respondedAt,
        },
      });
      if (assignmentUpdate.count !== 1) {
        throw new NotFoundException({
          code: ErrorCode.LOGISTICS_ASSIGNMENT_NOT_FOUND,
          message: "Active logistics assignment was already responded to or replaced",
        });
      }

      if (input.decision === "DECLINED") {
        const shipmentUpdate = await tx.shipment.updateMany({
          where: {
            id: shipment.id,
            status: OrderStatus.LOGISTICS_ASSIGNED,
            providerId: provider.id,
          },
          data: {
            providerId: null,
            lastUpdatedBy: userId,
          },
        });
        if (shipmentUpdate.count !== 1) {
          throw new BadRequestException({
            code: ErrorCode.SHIPMENT_INVALID_TRANSITION,
            message: "Shipment status or assignment changed concurrently",
          });
        }
      }

      await tx.shipmentEvent.create({
        data: {
          shipmentId: shipment.id,
          status: shipment.status,
          note:
            trimmedNote ||
            `Logistics provider ${provider.name} ${input.decision.toLowerCase()} assignment`,
          actorId: userId,
          actorRole: Role.LOGISTICS,
        },
      });

      const shortOrderRef = shipment.orderId.slice(0, 8).toUpperCase();
      if (input.decision === "DECLINED") {
        const recipientIds = new Set<string>();
        if (sellerUserId) recipientIds.add(sellerUserId);
        if (activeAssignment.assignedByRole === Role.ADMIN) {
          recipientIds.add(activeAssignment.assignedById);
        }
        const admins = await tx.user.findMany({
          where: { role: Role.ADMIN, status: AccountStatus.ACTIVE },
          select: { id: true },
        });
        for (const admin of admins) {
          recipientIds.add(admin.id);
        }

        for (const recipientId of recipientIds) {
          await tx.notification.create({
            data: {
              userId: recipientId,
              type: NOTIFICATION_TYPES.LOGISTICS_ASSIGNMENT_RESPONSE,
              title: "Logistics assignment declined",
              body: `${provider.name} declined shipment for Order #${shortOrderRef}.`,
              payload: {
                orderId: shipment.orderId,
                shipmentId: shipment.id,
                assignmentId: activeAssignment.id,
                providerId: provider.id,
                decision: input.decision,
                ...(trimmedNote ? { note: trimmedNote } : {}),
              },
            },
          });
        }
      } else if (sellerUserId) {
        await tx.notification.create({
          data: {
            userId: sellerUserId,
            type: NOTIFICATION_TYPES.LOGISTICS_ASSIGNMENT_RESPONSE,
            title: "Logistics assignment accepted",
            body: `${provider.name} accepted shipment for Order #${shortOrderRef}.`,
            payload: {
              orderId: shipment.orderId,
              shipmentId: shipment.id,
              assignmentId: activeAssignment.id,
              providerId: provider.id,
              decision: input.decision,
              ...(trimmedNote ? { note: trimmedNote } : {}),
            },
          },
        });
      }

      const updatedAssignment = await tx.shipmentAssignment.findUnique({
        where: { id: activeAssignment.id },
      });

      return {
        assignment: updatedAssignment ?? {
          ...activeAssignment,
          status: nextAssignmentStatus,
          respondedAt,
        },
        shipmentId: shipment.id,
        providerId: input.decision === "DECLINED" ? null : provider.id,
      };
    });
  }

  async updateProviderShipmentStatus(
    shipmentId: string,
    userId: string,
    input: LogisticsShipmentStatusUpdateInput,
  ) {
    const provider = await this.prisma.logisticsProviderProfile.findFirst({
      where: { businessProfile: { userId } },
      select: { id: true, name: true },
    });
    if (!provider) {
      throw new ForbiddenException({
        code: ErrorCode.AUTH_FORBIDDEN,
        message: "Logistics provider profile required",
      });
    }

    const shipment = await this.prisma.shipment.findUnique({
      where: { id: shipmentId },
      include: {
        order: {
          include: {
            seller: { select: { id: true, userId: true } },
            items: {
              include: {
                product: { include: { businessProfile: { select: { userId: true } } } },
              },
            },
          },
        },
      },
    });
    if (!shipment) {
      throw new NotFoundException({
        code: ErrorCode.SHIPMENT_NOT_FOUND,
        message: "Shipment not found",
      });
    }

    if (shipment.providerId !== provider.id) {
      throw new ForbiddenException({
        code: ErrorCode.AUTH_FORBIDDEN,
        message: "You are not assigned to this shipment",
      });
    }

    const currentStatus = shipment.status as unknown as OrderStatus;
    const targetStatus = input.status as unknown as OrderStatus;

    if (!canActorTransitionOrder(currentStatus, targetStatus, Role.LOGISTICS)) {
      if (canTransition(currentStatus, targetStatus)) {
        throw new ForbiddenException({
          code: ErrorCode.ORDER_ACTOR_FORBIDDEN,
          message: `Logistics providers are not permitted to transition shipment from ${currentStatus} to ${targetStatus}`,
        });
      }
      throw new BadRequestException({
        code: ErrorCode.SHIPMENT_INVALID_TRANSITION,
        message: `Invalid shipment transition from ${currentStatus} to ${targetStatus}`,
      });
    }

    const note = input.note?.trim() || `Logistics updated shipment status to ${targetStatus}`;
    const sellerUserId = this.resolveSellerUserId(shipment.order);
    const orderStatusGuard = (shipment.order?.status ?? currentStatus) as unknown as OrderStatus;

    return this.prisma.$transaction(async (tx) => {
      const shipmentUpdate = await tx.shipment.updateMany({
        where: {
          id: shipment.id,
          status: currentStatus,
          providerId: provider.id,
        },
        data: {
          status: targetStatus,
          lastUpdatedBy: userId,
        },
      });
      if (shipmentUpdate.count !== 1) {
        throw new BadRequestException({
          code: ErrorCode.SHIPMENT_INVALID_TRANSITION,
          message: "Shipment status or assignment changed concurrently",
        });
      }

      const orderUpdate = await tx.order.updateMany({
        where: { id: shipment.orderId, status: orderStatusGuard },
        data: { status: targetStatus },
      });
      if (orderUpdate.count !== 1) {
        throw new BadRequestException({
          code: ErrorCode.SHIPMENT_INVALID_TRANSITION,
          message: "Order status changed concurrently",
        });
      }

      if (targetStatus === OrderStatus.PICKED_UP) {
        await tx.shipmentAssignment.updateMany({
          where: {
            shipmentId: shipment.id,
            providerId: provider.id,
            status: AssignmentStatus.ACTIVE,
          },
          data: {
            status: AssignmentStatus.ACCEPTED,
            respondedAt: new Date(),
          },
        });
      }

      await tx.shipmentEvent.create({
        data: {
          shipmentId: shipment.id,
          status: targetStatus,
          note,
          actorId: userId,
          actorRole: Role.LOGISTICS,
        },
      });

      const recipientIds = new Set<string>();
      if (shipment.order?.buyerId) recipientIds.add(shipment.order.buyerId);
      if (sellerUserId) recipientIds.add(sellerUserId);

      const shortOrderRef = shipment.orderId.slice(0, 8).toUpperCase();
      for (const recipientId of recipientIds) {
        await tx.notification.create({
          data: {
            userId: recipientId,
            type: NOTIFICATION_TYPES.ORDER_STATUS_UPDATED,
            title: "Shipment status updated",
            body: `Order #${shortOrderRef} is now ${targetStatus.replace(/_/g, " ").toLowerCase()}.`,
            payload: {
              orderId: shipment.orderId,
              shipmentId: shipment.id,
              previousStatus: currentStatus,
              status: targetStatus,
              ...(input.note?.trim() ? { note: input.note.trim() } : {}),
            },
          },
        });
      }

      const updatedShipment = await tx.shipment.findUnique({
        where: { id: shipment.id },
        include: {
          provider: true,
          events: { orderBy: { createdAt: "asc" } },
        },
      });

      return (
        updatedShipment ?? {
          ...shipment,
          status: targetStatus,
          lastUpdatedBy: userId,
        }
      );
    });
  }

  // ---------------------------------------------------------------------------
  // Admin Audited Override (PATCH /admin/orders/:orderId/shipment)
  // ---------------------------------------------------------------------------

  async updateShipment(orderId: string, adminId: string, input: UpdateShipmentInput) {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: { shipment: true },
    });

    if (!order || !order.shipment) {
      throw new NotFoundException({
        code: ErrorCode.ORDER_NOT_FOUND,
        message: "Order or shipment not found",
      });
    }

    const currentStatus = order.shipment.status as unknown as OrderStatus;
    if (!canAdminTransition(currentStatus, input.status)) {
      throw new BadRequestException({
        code: ErrorCode.SHIPMENT_INVALID_TRANSITION,
        message: `Invalid shipment transition from ${currentStatus} to ${input.status}`,
      });
    }

    const selectedProviderId = input.providerId ?? input.logisticsPartnerId;
    if (input.status === OrderStatus.LOGISTICS_ASSIGNED) {
      if (!selectedProviderId) {
        throw new BadRequestException({
          code: ErrorCode.SHIPMENT_CARRIER_REQUIRED,
          message: "Logistics provider must be selected when assigning logistics",
        });
      }

      const carrier = await this.prisma.logisticsProviderProfile.findUnique({
        where: { id: selectedProviderId },
        include: {
          businessProfile: { select: { userId: true, kybStatus: true } },
        },
      });
      if (!carrier || !carrier.isActive) {
        throw new BadRequestException({
          code: ErrorCode.SHIPMENT_CARRIER_NOT_FOUND,
          message: "Selected logistics provider does not exist or is inactive",
        });
      }
      if (!carrier.isAdminCurated && carrier.businessProfile?.kybStatus !== KybStatus.APPROVED) {
        throw new BadRequestException({
          code: ErrorCode.LOGISTICS_PROVIDER_NOT_APPROVED,
          message: "Selected logistics provider has not completed KYB approval",
        });
      }
    }

    const trimmedNotes = input.notes?.trim();
    if (!trimmedNotes) {
      throw new BadRequestException({
        code: ErrorCode.VALIDATION_FAILED,
        message: "Written notes/reason is required for admin shipment override",
      });
    }

    const orderCurrentStatus = (order.status ?? currentStatus) as unknown as OrderStatus;

    return this.prisma.$transaction(async (tx) => {
      const shipmentUpdate = await tx.shipment.updateMany({
        where: { id: order.shipment!.id, status: currentStatus },
        data: {
          status: input.status,
          providerId: selectedProviderId ?? undefined,
          lastUpdatedBy: adminId,
        },
      });
      if (shipmentUpdate.count !== 1) {
        throw new BadRequestException({
          code: ErrorCode.SHIPMENT_INVALID_TRANSITION,
          message: "Shipment status changed concurrently",
        });
      }

      const orderUpdate = await tx.order.updateMany({
        where: { id: orderId, status: orderCurrentStatus },
        data: { status: input.status },
      });
      if (orderUpdate.count !== 1) {
        throw new BadRequestException({
          code: ErrorCode.SHIPMENT_INVALID_TRANSITION,
          message: "Order status changed concurrently",
        });
      }

      if (input.status === OrderStatus.LOGISTICS_ASSIGNED && selectedProviderId) {
        await tx.shipmentAssignment.updateMany({
          where: { shipmentId: order.shipment!.id, status: AssignmentStatus.ACTIVE },
          data: { status: AssignmentStatus.REPLACED },
        });
        await tx.shipmentAssignment.create({
          data: {
            shipmentId: order.shipment!.id,
            providerId: selectedProviderId,
            assignedById: adminId,
            assignedByRole: Role.ADMIN,
            wasSuggested: false,
            corridorMatched: false,
            status: AssignmentStatus.ACTIVE,
          },
        });
      }

      await tx.shipmentEvent.create({
        data: {
          shipmentId: order.shipment!.id,
          status: input.status,
          note: trimmedNotes,
          actorId: adminId,
          actorRole: Role.ADMIN,
        },
      });

      await tx.adminAuditLog.create({
        data: {
          adminId,
          action: "UPDATE_SHIPMENT_STATUS",
          targetType: "Shipment",
          targetId: order.shipment!.id,
          reason: trimmedNotes,
          metadata: {
            previousStatus: currentStatus,
            newStatus: input.status,
            providerId: selectedProviderId,
          },
        },
      });

      const updatedShipment = await tx.shipment.findUnique({
        where: { id: order.shipment!.id },
        include: { provider: true },
      });

      return (
        updatedShipment ?? {
          ...order.shipment!,
          status: input.status,
          ...(selectedProviderId ? { providerId: selectedProviderId } : {}),
          lastUpdatedBy: adminId,
        }
      );
    });
  }
}
