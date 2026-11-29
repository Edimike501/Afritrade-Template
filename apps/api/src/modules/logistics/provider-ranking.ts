import { KybStatus } from "@afritrade/shared";

export interface RankableCorridor {
  originCountryId: string;
  destinationCountryId: string;
  isActive?: boolean;
}

export interface RankableFleetEntry {
  vehicleTypeId?: string;
  quantity: number;
  maxPayloadKg: number;
}

export interface RankableLogisticsProvider {
  id: string;
  name: string;
  isActive: boolean;
  isAdminCurated: boolean;
  businessProfile?: {
    kybStatus?: KybStatus | string | null;
    userId?: string | null;
  } | null;
  corridors?: ReadonlyArray<RankableCorridor>;
  fleet?: ReadonlyArray<RankableFleetEntry>;
  completedShipmentsOnCorridor?: number;
  confirmedComplaintCount?: number;
}

export interface LogisticsRankingCriteria {
  originCountryId: string;
  destinationCountryId: string;
  requiredPayloadKg?: number;
}

export interface LogisticsMatchDetails {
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

export interface RankedLogisticsProvider<
  T extends RankableLogisticsProvider = RankableLogisticsProvider,
> {
  provider: T;
  corridorMatched: boolean;
  matchScore: number;
  matchDetails: LogisticsMatchDetails;
}

const CORRIDOR_MATCH_POINTS = 50;
const VEHICLE_FIT_POINTS = 25;
const MAX_TRACK_RECORD_BONUS = 25;
const SHIPMENT_BONUS_STEP = 5;
const MAX_COMPLAINT_PENALTY = 25;
const COMPLAINT_PENALTY_STEP = 10;

export function isProviderEligibleForSuggestion(provider: RankableLogisticsProvider): boolean {
  if (!provider.isActive) {
    return false;
  }
  return provider.isAdminCurated || provider.businessProfile?.kybStatus === KybStatus.APPROVED;
}

/**
 * Pure, mock-free ranking function for logistics providers (RULES §12).
 *
 * Score breakdown:
 * - Eligibility: active AND (admin-curated OR KYB APPROVED)
 * - Corridor match (`originCountryId -> destinationCountryId`): +50
 * - Vehicle fit (`FleetEntry.quantity > 0 && maxPayloadKg >= requiredPayloadKg`): +25
 * - Track record: min(25, completedShipmentsOnCorridor * 5) - min(25, confirmedComplaintCount * 10)
 */
export function rankLogisticsProviders<T extends RankableLogisticsProvider>(
  providers: readonly T[],
  criteria: LogisticsRankingCriteria,
): RankedLogisticsProvider<T>[] {
  const requiredPayloadKg = Math.max(0, criteria.requiredPayloadKg ?? 0);

  return providers
    .filter((provider) => isProviderEligibleForSuggestion(provider))
    .map((provider) => {
      const corridorMatched =
        Boolean(criteria.originCountryId && criteria.destinationCountryId) &&
        (provider.corridors ?? []).some(
          (c) =>
            c.isActive !== false &&
            c.originCountryId === criteria.originCountryId &&
            c.destinationCountryId === criteria.destinationCountryId,
        );

      const vehicleFit = (provider.fleet ?? []).some(
        (entry) => entry.quantity > 0 && entry.maxPayloadKg >= requiredPayloadKg,
      );

      const completedShipmentsOnCorridor = Math.max(0, provider.completedShipmentsOnCorridor ?? 0);
      const confirmedComplaintCount = Math.max(0, provider.confirmedComplaintCount ?? 0);

      const corridorPoints = corridorMatched ? CORRIDOR_MATCH_POINTS : 0;
      const vehicleFitPoints = vehicleFit ? VEHICLE_FIT_POINTS : 0;
      const completedPoints = Math.min(
        MAX_TRACK_RECORD_BONUS,
        completedShipmentsOnCorridor * SHIPMENT_BONUS_STEP,
      );
      const complaintPenalty = Math.min(
        MAX_COMPLAINT_PENALTY,
        confirmedComplaintCount * COMPLAINT_PENALTY_STEP,
      );
      const trackRecordPoints = completedPoints - complaintPenalty;

      const matchScore = corridorPoints + vehicleFitPoints + trackRecordPoints;

      return {
        provider,
        corridorMatched,
        matchScore,
        matchDetails: {
          corridorMatched,
          corridorPoints,
          vehicleFit,
          vehicleFitPoints,
          requiredPayloadKg,
          completedShipmentsOnCorridor,
          confirmedComplaintCount,
          completedPoints,
          complaintPenalty,
          trackRecordPoints,
        },
      };
    })
    .sort((a, b) => {
      if (b.matchScore !== a.matchScore) {
        return b.matchScore - a.matchScore;
      }
      if (b.corridorMatched !== a.corridorMatched) {
        return b.corridorMatched ? 1 : -1;
      }
      return a.provider.name.localeCompare(b.provider.name);
    });
}
