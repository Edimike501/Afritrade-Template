import { z } from "zod";

/**
 * Enums that mirror the Prisma enums (apps/api/prisma/schema.prisma).
 * NOTE: Country and Currency are intentionally NOT enums — they are database
 * reference tables so that adding a market is a data task, not a code change.
 */
export enum Role {
  BUYER = "BUYER",
  SUPPLIER = "SUPPLIER",
  LOGISTICS = "LOGISTICS",
  ADMIN = "ADMIN",
}
export const RoleSchema = z.nativeEnum(Role);

export enum SelfRegistrableRole {
  BUYER = "BUYER",
  SUPPLIER = "SUPPLIER",
  LOGISTICS = "LOGISTICS",
}
export const SelfRegistrableRoleSchema = z.nativeEnum(SelfRegistrableRole);

export enum AccountStatus {
  ACTIVE = "ACTIVE",
  SUSPENDED = "SUSPENDED",
  BLACKLISTED = "BLACKLISTED",
}
export const AccountStatusSchema = z.nativeEnum(AccountStatus);

export enum TrustLevel {
  NEW = "NEW",
  VERIFIED = "VERIFIED",
  TRUSTED = "TRUSTED",
}
export const TrustLevelSchema = z.nativeEnum(TrustLevel);

export enum KybStatus {
  NOT_SUBMITTED = "NOT_SUBMITTED",
  PENDING = "PENDING",
  APPROVED = "APPROVED",
  REJECTED = "REJECTED",
}
export const KybStatusSchema = z.nativeEnum(KybStatus);

export enum KybDocumentType {
  CERTIFICATE_OF_INCORPORATION = "CERTIFICATE_OF_INCORPORATION",
  TAX_CLEARANCE_CERTIFICATE = "TAX_CLEARANCE_CERTIFICATE",
  DIRECTOR_ID = "DIRECTOR_ID",
  PROOF_OF_ADDRESS = "PROOF_OF_ADDRESS",
  OTHER = "OTHER",
}
export const KybDocumentTypeSchema = z.nativeEnum(KybDocumentType);

export enum OrderStatus {
  ORDER_PLACED = "ORDER_PLACED",
  PAYMENT_PENDING = "PAYMENT_PENDING",
  PAYMENT_CONFIRMED = "PAYMENT_CONFIRMED",
  PREPARING = "PREPARING",
  READY_FOR_PICKUP = "READY_FOR_PICKUP",
  LOGISTICS_ASSIGNED = "LOGISTICS_ASSIGNED",
  PICKED_UP = "PICKED_UP",
  IN_TRANSIT = "IN_TRANSIT",
  CUSTOMS = "CUSTOMS",
  DELIVERED = "DELIVERED",
  COMPLETED = "COMPLETED",
  CANCELLED = "CANCELLED",
  DISPUTED = "DISPUTED",
}
export const OrderStatusSchema = z.nativeEnum(OrderStatus);

export enum OrderSource {
  DIRECT = "DIRECT",
  BID = "BID",
}
export const OrderSourceSchema = z.nativeEnum(OrderSource);

export enum PaymentProviderType {
  MOCK = "MOCK",
  PAYSTACK = "PAYSTACK",
  FLUTTERWAVE = "FLUTTERWAVE",
}
export const PaymentProviderTypeSchema = z.nativeEnum(PaymentProviderType);

export enum PaymentStatus {
  PENDING = "PENDING",
  SUCCESS = "SUCCESS",
  FAILED = "FAILED",
}
export const PaymentStatusSchema = z.nativeEnum(PaymentStatus);

export enum PaymentPurpose {
  ORDER = "ORDER",
  SUBSCRIPTION = "SUBSCRIPTION",
}
export const PaymentPurposeSchema = z.nativeEnum(PaymentPurpose);

export enum LedgerEntryType {
  CHARGE_SUCCEEDED = "CHARGE_SUCCEEDED",
  REFUND = "REFUND",
}
export const LedgerEntryTypeSchema = z.nativeEnum(LedgerEntryType);

export enum RequirementStatus {
  PENDING_REVIEW = "PENDING_REVIEW",
  OPEN = "OPEN",
  AWARDED = "AWARDED",
  EXPIRED = "EXPIRED",
  CANCELLED = "CANCELLED",
  REJECTED = "REJECTED",
}
export const RequirementStatusSchema = z.nativeEnum(RequirementStatus);

export enum BidStatus {
  SUBMITTED = "SUBMITTED",
  WITHDRAWN = "WITHDRAWN",
  REJECTED = "REJECTED",
  ACCEPTED = "ACCEPTED",
  NOT_SELECTED = "NOT_SELECTED",
  EXPIRED = "EXPIRED",
}
export const BidStatusSchema = z.nativeEnum(BidStatus);

export enum MediaModerationStatus {
  PENDING = "PENDING",
  APPROVED = "APPROVED",
  REJECTED = "REJECTED",
}
export const MediaModerationStatusSchema = z.nativeEnum(MediaModerationStatus);

export enum SubscriptionStatus {
  PENDING_PAYMENT = "PENDING_PAYMENT",
  ACTIVE = "ACTIVE",
  EXPIRED = "EXPIRED",
  CANCELLED = "CANCELLED",
}
export const SubscriptionStatusSchema = z.nativeEnum(SubscriptionStatus);

export enum UnlockSource {
  LISTING = "LISTING",
  REQUIREMENT = "REQUIREMENT",
  BID = "BID",
  PROFILE = "PROFILE",
}
export const UnlockSourceSchema = z.nativeEnum(UnlockSource);

export enum AssignmentStatus {
  ACTIVE = "ACTIVE",
  ACCEPTED = "ACCEPTED",
  DECLINED = "DECLINED",
  REPLACED = "REPLACED",
}
export const AssignmentStatusSchema = z.nativeEnum(AssignmentStatus);

export enum TicketStatus {
  OPEN = "OPEN",
  IN_REVIEW = "IN_REVIEW",
  RESOLVED = "RESOLVED",
  DISMISSED = "DISMISSED",
}
export const TicketStatusSchema = z.nativeEnum(TicketStatus);

export type OrderTransitionActor = Role | "SYSTEM";

/**
 * Authoritative per-actor order & shipment transition matrix.
 * Payment transitions (ORDER_PLACED -> PAYMENT_PENDING -> PAYMENT_CONFIRMED)
 * are strictly owned by "SYSTEM" (never any human role).
 */
export const ORDER_STATUS_ACTOR_TRANSITIONS: Record<
  OrderStatus,
  Partial<Record<OrderStatus, readonly OrderTransitionActor[]>>
> = {
  [OrderStatus.ORDER_PLACED]: {
    [OrderStatus.PAYMENT_PENDING]: ["SYSTEM"],
    [OrderStatus.CANCELLED]: [Role.BUYER, Role.ADMIN],
  },
  [OrderStatus.PAYMENT_PENDING]: {
    [OrderStatus.PAYMENT_CONFIRMED]: ["SYSTEM"],
    [OrderStatus.CANCELLED]: [Role.BUYER, Role.ADMIN],
  },
  [OrderStatus.PAYMENT_CONFIRMED]: {
    [OrderStatus.PREPARING]: [Role.SUPPLIER],
    [OrderStatus.LOGISTICS_ASSIGNED]: [Role.SUPPLIER, Role.ADMIN],
    [OrderStatus.CANCELLED]: [Role.ADMIN],
    [OrderStatus.DISPUTED]: [Role.BUYER, Role.SUPPLIER, Role.ADMIN],
  },
  [OrderStatus.PREPARING]: {
    [OrderStatus.READY_FOR_PICKUP]: [Role.SUPPLIER],
    [OrderStatus.LOGISTICS_ASSIGNED]: [Role.SUPPLIER, Role.ADMIN],
    [OrderStatus.DISPUTED]: [Role.BUYER, Role.SUPPLIER, Role.ADMIN],
  },
  [OrderStatus.READY_FOR_PICKUP]: {
    [OrderStatus.LOGISTICS_ASSIGNED]: [Role.SUPPLIER, Role.ADMIN],
    [OrderStatus.PICKED_UP]: [Role.LOGISTICS],
    [OrderStatus.DISPUTED]: [Role.BUYER, Role.SUPPLIER, Role.ADMIN],
  },
  [OrderStatus.LOGISTICS_ASSIGNED]: {
    [OrderStatus.PICKED_UP]: [Role.LOGISTICS],
    [OrderStatus.CANCELLED]: [Role.ADMIN],
    [OrderStatus.DISPUTED]: [Role.BUYER, Role.SUPPLIER, Role.LOGISTICS, Role.ADMIN],
  },
  [OrderStatus.PICKED_UP]: {
    [OrderStatus.IN_TRANSIT]: [Role.LOGISTICS],
    [OrderStatus.DISPUTED]: [Role.BUYER, Role.SUPPLIER, Role.LOGISTICS, Role.ADMIN],
  },
  [OrderStatus.IN_TRANSIT]: {
    [OrderStatus.CUSTOMS]: [Role.LOGISTICS],
    [OrderStatus.DELIVERED]: [Role.LOGISTICS],
    [OrderStatus.DISPUTED]: [Role.BUYER, Role.SUPPLIER, Role.LOGISTICS, Role.ADMIN],
  },
  [OrderStatus.CUSTOMS]: {
    [OrderStatus.DELIVERED]: [Role.LOGISTICS],
    [OrderStatus.DISPUTED]: [Role.BUYER, Role.SUPPLIER, Role.LOGISTICS, Role.ADMIN],
  },
  [OrderStatus.DELIVERED]: {
    [OrderStatus.COMPLETED]: [Role.BUYER, "SYSTEM"],
    [OrderStatus.DISPUTED]: [Role.BUYER, Role.SUPPLIER, Role.ADMIN],
  },
  [OrderStatus.COMPLETED]: {},
  [OrderStatus.CANCELLED]: {},
  [OrderStatus.DISPUTED]: {
    [OrderStatus.COMPLETED]: [Role.ADMIN],
    [OrderStatus.CANCELLED]: [Role.ADMIN],
  },
};

/**
 * Derived status-level transition map preserving backward compatibility
 * for callers inspecting legal transitions irrespective of actor role.
 */
export const ORDER_STATUS_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = (
  Object.values(OrderStatus) as OrderStatus[]
).reduce(
  (acc, fromStatus) => {
    acc[fromStatus] = Object.keys(ORDER_STATUS_ACTOR_TRANSITIONS[fromStatus]) as OrderStatus[];
    return acc;
  },
  {} as Record<OrderStatus, OrderStatus[]>,
);

export function canTransition(from: OrderStatus, to: OrderStatus): boolean {
  return ORDER_STATUS_TRANSITIONS[from]?.includes(to) ?? false;
}

export function canActorTransitionOrder(
  from: OrderStatus,
  to: OrderStatus,
  actor: OrderTransitionActor,
): boolean {
  const allowedActors = ORDER_STATUS_ACTOR_TRANSITIONS[from]?.[to];
  return allowedActors ? allowedActors.includes(actor) : false;
}

export function getAllowedNextStatusesForActor(
  from: OrderStatus,
  actor: OrderTransitionActor,
): OrderStatus[] {
  const transitions = ORDER_STATUS_ACTOR_TRANSITIONS[from];
  if (!transitions) return [];
  return (Object.entries(transitions) as [OrderStatus, readonly OrderTransitionActor[]][])
    .filter(([, actors]) => actors.includes(actor))
    .map(([toStatus]) => toStatus);
}

/**
 * Restricted transition table for Admin shipment actions (RULES §12 & §15).
 * Admin routes can NEVER transition into or out of ORDER_PLACED / PAYMENT_PENDING
 * or into PAYMENT_CONFIRMED without actual payment processing.
 */
export const ADMIN_SHIPMENT_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  [OrderStatus.ORDER_PLACED]: [],
  [OrderStatus.PAYMENT_PENDING]: [],
  [OrderStatus.PAYMENT_CONFIRMED]: [OrderStatus.LOGISTICS_ASSIGNED, OrderStatus.CANCELLED],
  [OrderStatus.PREPARING]: [OrderStatus.LOGISTICS_ASSIGNED],
  [OrderStatus.READY_FOR_PICKUP]: [OrderStatus.LOGISTICS_ASSIGNED, OrderStatus.PICKED_UP],
  [OrderStatus.LOGISTICS_ASSIGNED]: [OrderStatus.PICKED_UP, OrderStatus.CANCELLED],
  [OrderStatus.PICKED_UP]: [OrderStatus.IN_TRANSIT],
  [OrderStatus.IN_TRANSIT]: [OrderStatus.CUSTOMS, OrderStatus.DELIVERED],
  [OrderStatus.CUSTOMS]: [OrderStatus.DELIVERED],
  [OrderStatus.DELIVERED]: [],
  [OrderStatus.COMPLETED]: [],
  [OrderStatus.CANCELLED]: [],
  [OrderStatus.DISPUTED]: [OrderStatus.COMPLETED, OrderStatus.CANCELLED],
};

export function canAdminTransition(from: OrderStatus, to: OrderStatus): boolean {
  return ADMIN_SHIPMENT_TRANSITIONS[from]?.includes(to) ?? false;
}

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  [OrderStatus.ORDER_PLACED]: "Order placed",
  [OrderStatus.PAYMENT_PENDING]: "Payment pending",
  [OrderStatus.PAYMENT_CONFIRMED]: "Payment confirmed",
  [OrderStatus.PREPARING]: "Preparing",
  [OrderStatus.READY_FOR_PICKUP]: "Ready for pickup",
  [OrderStatus.LOGISTICS_ASSIGNED]: "Logistics assigned",
  [OrderStatus.PICKED_UP]: "Picked up",
  [OrderStatus.IN_TRANSIT]: "In transit",
  [OrderStatus.CUSTOMS]: "At customs",
  [OrderStatus.DELIVERED]: "Delivered",
  [OrderStatus.COMPLETED]: "Completed",
  [OrderStatus.CANCELLED]: "Cancelled",
  [OrderStatus.DISPUTED]: "Disputed",
};
