"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowLeft,
  RefreshCw,
  Flag,
  Gavel,
  MapPin,
  Clock,
  Coins,
  Repeat,
  AlertCircle,
  CheckCircle2,
} from "lucide-react";
import { Role, formatMinorMoney } from "@afritrade/shared";
import {
  usePublicRequirement,
  useRequirementBids,
  useAcceptBid,
  useRejectBid,
  useRenewRequirement,
  useCreateTicket,
  useUploadMedia,
  ApiError,
} from "@afritrade/hooks";
import {
  RequireRole,
  Card,
  Badge,
  Button,
  CategoryBadge,
  CorridorBadge,
  BidComparisonCard,
  ReportTicketDrawer,
  EmptyState,
  type ReportTicketSubmitPayload,
} from "@afritrade/ui";
import { buildUploadMediaPayload } from "@/lib/file-to-base64";

export default function BuyerRequirementDetailPage() {
  const params = useParams();
  const router = useRouter();
  const id = (params?.id as string) ?? "";

  const { data: req, isLoading: reqLoading, error: reqError } =
    usePublicRequirement(id);
  const { data: bids = [], isLoading: bidsLoading } = useRequirementBids(id);

  const acceptBidMutation = useAcceptBid();
  const rejectBidMutation = useRejectBid();
  const renewMutation = useRenewRequirement();
  const createTicketMutation = useCreateTicket();
  const uploadMediaMutation = useUploadMedia();

  const [acceptingBidId, setAcceptingBidId] = useState<string | null>(null);
  const [rejectingBidId, setRejectingBidId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  const [isReportOpen, setIsReportOpen] = useState(false);
  const [reportError, setReportError] = useState<string | null>(null);
  const [uploadedEvidenceId, setUploadedEvidenceId] = useState<
    string | undefined
  >(undefined);

  async function handleAcceptBid(bidId?: string) {
    if (!bidId || !req) return;
    setAcceptingBidId(bidId);
    setActionError(null);

    try {
      const result = await acceptBidMutation.mutateAsync({
        requirementId: req.id,
        bidId,
      });
      router.push(`/orders/${result.order.id}`);
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        setActionError(err.message);
      } else if (err instanceof Error) {
        setActionError(err.message);
      } else {
        setActionError("Unable to accept bid.");
      }
      setAcceptingBidId(null);
    }
  }

  async function handleRejectBid(bidId?: string) {
    if (!bidId) return;
    setRejectingBidId(bidId);
    setActionError(null);

    try {
      await rejectBidMutation.mutateAsync({
        bidId,
        input: { reason: "Declined by buyer procurement team" },
      });
      setActionSuccess("Bid rejected.");
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        setActionError(err.message);
      } else if (err instanceof Error) {
        setActionError(err.message);
      } else {
        setActionError("Unable to reject bid.");
      }
    } finally {
      setRejectingBidId(null);
    }
  }

  async function handleRenew() {
    if (!req) return;
    setActionError(null);
    try {
      await renewMutation.mutateAsync(req.id);
      setActionSuccess("Requirement renewed for 14 days.");
    } catch (err: unknown) {
      if (err instanceof Error) {
        setActionError(err.message);
      }
    }
  }

  async function handleUploadEvidence(file: File): Promise<string | void> {
    try {
      const payload = await buildUploadMediaPayload(file);
      const asset = await uploadMediaMutation.mutateAsync(payload);
      setUploadedEvidenceId(asset.id);
      return asset.id;
    } catch (err: unknown) {
      if (err instanceof Error) {
        setReportError(err.message);
      }
    }
  }

  async function handleReportSubmit(payload: ReportTicketSubmitPayload) {
    if (!req) return;
    setReportError(null);
    try {
      await createTicketMutation.mutateAsync({
        requirementId: req.id,
        reason: payload.reason,
        description: payload.description,
        ...(payload.mediaAssetId ? { mediaAssetId: payload.mediaAssetId } : {}),
      });
      setIsReportOpen(false);
      setUploadedEvidenceId(undefined);
      setActionSuccess("Support ticket submitted to Trade Operations.");
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        setReportError(err.message);
      } else if (err instanceof Error) {
        setReportError(err.message);
      } else {
        setReportError("Unable to submit ticket.");
      }
    }
  }

  if (reqLoading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-6 w-44 bg-muted rounded" />
        <div className="h-44 bg-muted rounded-md" />
        <div className="h-64 bg-muted rounded-md" />
      </div>
    );
  }

  if (reqError || !req) {
    return (
      <div className="space-y-4">
        <Link
          href="/dashboard/requirements"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline"
        >
          <ArrowLeft size={15} />
          <span>Back to My RFQs</span>
        </Link>
        <Card className="p-8 text-center border-destructive/30 bg-destructive/10 text-destructive">
          <AlertCircle size={32} className="mx-auto mb-2" />
          <h2 className="font-display font-bold text-base">
            RFQ Not Found
          </h2>
        </Card>
      </div>
    );
  }

  return (
    <RequireRole roles={[Role.BUYER]}>
      <div className="space-y-8">
        {/* Top Navigation & Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/dashboard/requirements"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline group"
          >
            <ArrowLeft
              size={15}
              className="group-hover:-translate-x-0.5 transition-transform"
            />
            <span>Back to My RFQs</span>
          </Link>

          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              type="button"
              variant="outline"
              size="sm"
              isLoading={renewMutation.isPending}
              leftIcon={<RefreshCw size={14} />}
              onClick={handleRenew}
            >
              Republish / Renew (14 Days)
            </Button>

            <Button
              type="button"
              variant="outline"
              size="sm"
              leftIcon={<Flag size={14} />}
              onClick={() => {
                setReportError(null);
                setIsReportOpen(true);
              }}
            >
              Report a problem
            </Button>
          </div>
        </div>

        {actionError && (
          <div
            role="alert"
            className="rounded-md border border-destructive/30 bg-destructive/10 p-4 text-xs font-medium text-destructive flex items-center gap-2.5"
          >
            <AlertCircle size={16} className="shrink-0" />
            <span>{actionError}</span>
          </div>
        )}

        {actionSuccess && (
          <div
            role="status"
            className="rounded-md border border-success/30 bg-success/10 p-4 text-xs font-medium text-foreground flex items-center gap-2.5"
          >
            <CheckCircle2 size={16} className="text-success shrink-0" />
            <span>{actionSuccess}</span>
          </div>
        )}

        {/* Requirement Summary Card */}
        <Card className="p-6 border border-border bg-card space-y-5">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="success" size="sm">
              {req.status}
            </Badge>
            <CategoryBadge
              category={req.category}
              measureUnit={{
                code: req.unit.code,
                name: req.unit.label,
                symbol: req.unit.code,
              }}
              size="sm"
            />
            <CorridorBadge country={req.destinationCountry.isoCode} size="sm" />
            <Badge
              variant={req.isRecurring ? "primary" : "outline"}
              size="sm"
              icon={<Repeat size={11} />}
            >
              {req.isRecurring ? "Recurring" : "One-off"}
            </Badge>
          </div>

          <div>
            <h1 className="font-display font-extrabold text-2xl sm:text-3xl text-foreground">
              {req.title}
            </h1>
            <p className="text-sm text-muted-foreground mt-2 leading-relaxed whitespace-pre-line">
              {req.description}
            </p>
          </div>

          {req.images && req.images.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              {req.images.slice(0, 5).map((img, idx) => (
                <a
                  key={img.id}
                  href={img.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group relative aspect-square overflow-hidden rounded-md border border-border bg-muted/30"
                >
                  <img
                    src={img.url}
                    alt={`${req.title} reference photo ${idx + 1}`}
                    className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                  />
                </a>
              ))}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 p-4 rounded-md bg-muted/30 border border-border/60 text-xs">
            <div>
              <span className="text-muted-foreground block">
                Required Volume
              </span>
              <span className="font-mono font-bold text-sm text-foreground tabular-nums mt-0.5 block">
                {req.quantity.toLocaleString()} {req.unit.label}
              </span>
            </div>

            <div>
              <span className="text-muted-foreground block">Target Budget</span>
              <span className="font-mono font-bold text-sm text-foreground tabular-nums mt-0.5 inline-flex items-center gap-1">
                <Coins size={13} className="text-accent" />
                <span>
                  {req.targetBudget
                    ? formatMinorMoney(
                        req.targetBudget.amountMinor,
                        req.targetBudget.currency,
                      )
                    : "Open to Bids"}
                </span>
              </span>
            </div>

            <div>
              <span className="text-muted-foreground block">Destination</span>
              <span className="font-semibold text-sm text-foreground mt-0.5 inline-flex items-center gap-1">
                <MapPin size={13} className="text-primary" />
                <span>
                  {req.destinationCity}, {req.destinationCountry.name}
                </span>
              </span>
            </div>

            <div>
              <span className="text-muted-foreground block">Expiry Date</span>
              <span className="font-mono font-semibold text-sm text-foreground tabular-nums mt-0.5 inline-flex items-center gap-1">
                <Clock size={13} />
                <span>
                  {new Date(req.expiresAt).toLocaleDateString("en-GB", {
                    day: "numeric",
                    month: "short",
                    year: "numeric",
                  })}
                </span>
              </span>
            </div>
          </div>
        </Card>

        {/* Competitive Bids Comparison Section */}
        <section className="space-y-4" aria-label="Received Supplier Bids">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display font-bold text-xl text-foreground flex items-center gap-2">
                <Gavel size={20} className="text-primary" />
                <span>Received Supplier Bids ({bids.length})</span>
              </h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                Accepting a bid automatically converts it into an authoritative
                B2B order and redirects you to simulated settlement.
              </p>
            </div>
          </div>

          {bidsLoading ? (
            <div className="space-y-4">
              {Array.from({ length: 2 }).map((_, idx) => (
                <Card key={idx} className="h-44 animate-pulse bg-muted/40 p-5" />
              ))}
            </div>
          ) : bids.length === 0 ? (
            <EmptyState
              title="No supplier bids received yet"
              description="Verified suppliers on the corridor can view your requirement and submit competitive quotes. Renew your requirement anytime to extend visibility."
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {bids.map((bid) => (
                <BidComparisonCard
                  key={bid.id}
                  id={bid.id}
                  supplierName={bid.supplierName}
                  unitPrice={bid.unitPrice}
                  quantity={bid.quantity}
                  measureUnitLabel={req.unit.label}
                  total={bid.total}
                  leadTimeDays={bid.leadTimeDays}
                  validUntil={bid.validUntil}
                  status={bid.status}
                  note={bid.note}
                  images={bid.images}
                  onAccept={handleAcceptBid}
                  onReject={handleRejectBid}
                  isAccepting={acceptingBidId === bid.id}
                  isRejecting={rejectingBidId === bid.id}
                />
              ))}
            </div>
          )}
        </section>

        <ReportTicketDrawer
          isOpen={isReportOpen}
          onClose={() => setIsReportOpen(false)}
          targetType="Requirement"
          targetId={req.id}
          targetLabel={req.title}
          onSubmit={handleReportSubmit}
          onUploadEvidence={handleUploadEvidence}
          uploadedMediaAssetId={uploadedEvidenceId}
          isSubmitting={createTicketMutation.isPending}
          isUploadingEvidence={uploadMediaMutation.isPending}
          error={reportError}
        />
      </div>
    </RequireRole>
  );
}
