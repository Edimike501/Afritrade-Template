import {
  AssignLogisticsProviderSchema,
  AssignmentStatus,
  LogisticsShipmentStatusUpdateSchema,
  OrderStatus,
  RespondLogisticsAssignmentSchema,
  UpdateShipmentSchema,
  UpsertCorridorsSchema,
  UpsertFleetSchema,
  UpsertLogisticsPartnerSchema,
  UpsertLogisticsProfileSchema,
  type AssignLogisticsProviderInput,
  type CountryDto,
  type LogisticsShipmentStatusUpdateInput,
  type MeasureUnitDto,
  type RespondLogisticsAssignmentInput,
  type ShipmentEventDto,
  type UpdateShipmentInput,
  type UpsertCorridorsInput,
  type UpsertFleetInput,
  type UpsertLogisticsPartnerInput,
  type UpsertLogisticsProfileInput,
  type VehicleTypeDto,
} from "@afritrade/shared";
import { defaultApiClient, type ApiClient } from "../client";
import { buildQueryString } from "../utils/pagination";

export interface LogisticsPartnerDto {
  id: string;
  name: string;
  countryCoverage: string[];
  contactEmail: string | null;
  contactPhone: string | null;
  notes: string | null;
  isActive: boolean;
}

export interface LogisticsCorridorDto {
  id: string;
  providerId: string;
  originCountryId: string;
  destinationCountryId: string;
  isActive: boolean;
  origin?: CountryDto;
  destination?: CountryDto;
}

export interface FleetEntryDto {
  id: string;
  providerId: string;
  vehicleTypeId: string;
  quantity: number;
  maxPayloadKg: number;
  vehicleType?: VehicleTypeDto;
}

export interface LogisticsProviderProfileDto {
  id: string;
  businessProfileId?: string | null;
  name: string;
  contactEmail: string | null;
  contactPhone: string | null;
  notes: string | null;
  isAdminCurated: boolean;
  isActive: boolean;
  businessProfile?: {
    id: string;
    userId: string;
    businessName: string;
    kybStatus: string;
    countryId?: string;
  } | null;
  corridors?: LogisticsCorridorDto[];
  fleet?: FleetEntryDto[];
}

export interface LogisticsMatchDetailsDto {
  corridorMatched: boolean;
  corridorPoints: number;
  vehicleFit: boolean;
  vehicleFitPoints: number;
  requiredPayloadKg: number;
  completedShipmentsOnCorridor: number;
  confirmedComplaintCount: number;
  completedPoints: number;
  complaintPenalty: number;
  trackRecordPoints: number;
}

export interface RankedLogisticsSuggestionDto {
  provider: LogisticsProviderProfileDto;
  corridorMatched: boolean;
  matchScore: number;
  matchDetails: LogisticsMatchDetailsDto;
}

export interface LogisticsSuggestionsDto {
  suggested: RankedLogisticsSuggestionDto[];
  others: RankedLogisticsSuggestionDto[];
  assignmentDueAt: string | null;
}

export interface LogisticsAssignmentDto {
  id: string;
  shipmentId: string;
  providerId: string;
  assignedById: string;
  assignedByRole: string;
  wasSuggested: boolean;
  corridorMatched: boolean;
  matchScore?: number | null;
  status: AssignmentStatus | string;
  respondedAt?: string | null;
  createdAt: string;
}

export interface LogisticsShipmentDto {
  id: string;
  orderId: string;
  providerId: string | null;
  status: OrderStatus;
  assignmentDueAt?: string | null;
  lastUpdatedBy?: string | null;
  createdAt?: string;
  updatedAt?: string;
  provider?: LogisticsProviderProfileDto | null;
  events?: ShipmentEventDto[];
  assignments?: LogisticsAssignmentDto[];
  order?: {
    id: string;
    buyerId: string;
    sellerId?: string | null;
    status: OrderStatus;
    totalAmount: string;
    buyer?: { id: string; fullName: string; country?: CountryDto };
    seller?: { id: string; userId: string; businessName: string; country?: CountryDto } | null;
    requirement?: {
      id: string;
      title?: string;
      quantity?: number;
      destinationCity?: string;
      destinationCountry?: CountryDto;
      unit?: MeasureUnitDto;
    } | null;
    currency?: { id: string; code: string };
    items?: Array<{
      id: string;
      productId: string;
      quantity: number;
      unitPrice: string;
      product?: { id: string; name: string };
    }>;
  };
}

export interface LogisticsAssignmentResponseDto {
  assignment: LogisticsAssignmentDto;
  shipmentId: string;
  providerId: string | null;
}

export type {
  AssignLogisticsProviderInput,
  LogisticsShipmentStatusUpdateInput,
  RespondLogisticsAssignmentInput,
  UpdateShipmentInput,
  UpsertCorridorsInput,
  UpsertFleetInput,
  UpsertLogisticsPartnerInput,
  UpsertLogisticsProfileInput,
};

export async function getLogisticsPartners(
  client: ApiClient = defaultApiClient,
): Promise<LogisticsPartnerDto[]> {
  const res = await client.get<LogisticsPartnerDto[]>("/admin/logistics-partners");
  return res.data;
}

export async function updateOrderShipment(
  orderId: string,
  input: UpdateShipmentInput,
  client: ApiClient = defaultApiClient,
): Promise<void> {
  const validated = UpdateShipmentSchema.parse(input);
  await client.patch(`/admin/orders/${orderId}/shipment`, validated);
}

export async function createLogisticsPartner(
  input: UpsertLogisticsPartnerInput,
  client: ApiClient = defaultApiClient,
): Promise<LogisticsPartnerDto> {
  const validated = UpsertLogisticsPartnerSchema.parse(input);
  const res = await client.post<LogisticsPartnerDto>("/admin/logistics-partners", validated);
  return res.data;
}

export async function updateLogisticsPartner(
  id: string,
  input: Partial<UpsertLogisticsPartnerInput>,
  client: ApiClient = defaultApiClient,
): Promise<LogisticsPartnerDto> {
  const validated = UpsertLogisticsPartnerSchema.partial().parse(input);
  const res = await client.patch<LogisticsPartnerDto>(`/admin/logistics-partners/${id}`, validated);
  return res.data;
}

export async function getMyLogisticsProfile(
  client: ApiClient = defaultApiClient,
): Promise<LogisticsProviderProfileDto> {
  const res = await client.get<LogisticsProviderProfileDto>("/logistics/profile/me");
  return res.data;
}

export async function upsertMyLogisticsProfile(
  input: UpsertLogisticsProfileInput,
  client: ApiClient = defaultApiClient,
): Promise<LogisticsProviderProfileDto> {
  const validated = UpsertLogisticsProfileSchema.parse(input);
  const res = await client.put<LogisticsProviderProfileDto>("/logistics/profile/me", validated);
  return res.data;
}

export async function upsertMyCorridors(
  input: UpsertCorridorsInput,
  client: ApiClient = defaultApiClient,
): Promise<LogisticsProviderProfileDto> {
  const validated = UpsertCorridorsSchema.parse(input);
  const res = await client.put<LogisticsProviderProfileDto>(
    "/logistics/profile/me/corridors",
    validated,
  );
  return res.data;
}

export async function upsertMyFleet(
  input: UpsertFleetInput,
  client: ApiClient = defaultApiClient,
): Promise<LogisticsProviderProfileDto> {
  const validated = UpsertFleetSchema.parse(input);
  const res = await client.put<LogisticsProviderProfileDto>(
    "/logistics/profile/me/fleet",
    validated,
  );
  return res.data;
}

export async function getOrderLogisticsSuggestions(
  orderId: string,
  requiredPayloadKg?: number,
  client: ApiClient = defaultApiClient,
): Promise<LogisticsSuggestionsDto> {
  const qs = buildQueryString(
    requiredPayloadKg !== undefined ? { requiredPayloadKg } : undefined,
  );
  const res = await client.get<LogisticsSuggestionsDto>(
    `/orders/${orderId}/logistics-suggestions${qs}`,
  );
  return res.data;
}

export async function assignOrderLogistics(
  orderId: string,
  input: AssignLogisticsProviderInput,
  client: ApiClient = defaultApiClient,
): Promise<LogisticsShipmentDto & { assignment: LogisticsAssignmentDto }> {
  const validated = AssignLogisticsProviderSchema.parse(input);
  const res = await client.post<LogisticsShipmentDto & { assignment: LogisticsAssignmentDto }>(
    `/orders/${orderId}/logistics-assignment`,
    validated,
  );
  return res.data;
}

export async function adminAssignOrderLogistics(
  orderId: string,
  input: AssignLogisticsProviderInput,
  client: ApiClient = defaultApiClient,
): Promise<LogisticsShipmentDto & { assignment: LogisticsAssignmentDto }> {
  const validated = AssignLogisticsProviderSchema.parse(input);
  const res = await client.post<LogisticsShipmentDto & { assignment: LogisticsAssignmentDto }>(
    `/admin/orders/${orderId}/logistics-assignment`,
    validated,
  );
  return res.data;
}

export async function getMyLogisticsShipments(
  client: ApiClient = defaultApiClient,
): Promise<LogisticsShipmentDto[]> {
  const res = await client.get<LogisticsShipmentDto[]>("/logistics/shipments");
  return res.data;
}

export async function respondLogisticsAssignment(
  shipmentId: string,
  input: RespondLogisticsAssignmentInput,
  client: ApiClient = defaultApiClient,
): Promise<LogisticsAssignmentResponseDto> {
  const validated = RespondLogisticsAssignmentSchema.parse(input);
  const res = await client.patch<LogisticsAssignmentResponseDto>(
    `/logistics/shipments/${shipmentId}/assignment`,
    validated,
  );
  return res.data;
}

export async function updateLogisticsShipmentStatus(
  shipmentId: string,
  input: LogisticsShipmentStatusUpdateInput,
  client: ApiClient = defaultApiClient,
): Promise<LogisticsShipmentDto> {
  const validated = LogisticsShipmentStatusUpdateSchema.parse(input);
  const res = await client.patch<LogisticsShipmentDto>(
    `/logistics/shipments/${shipmentId}/status`,
    validated,
  );
  return res.data;
}
