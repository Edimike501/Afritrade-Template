"use client";

import React, { useState } from "react";
import {
  ShieldAlert,
  CheckCircle2,
  XCircle,
  Image as ImageIcon,
  MapPin,
  Search,
  RefreshCw,
  AlertCircle,
  Clock,
  ShieldCheck,
  Repeat,
} from "lucide-react";
import {
  MediaModerationStatus,
  ModerateMediaSchema,
  ModerateRequirementSchema,
  TrustLevel,
  formatMinorMoney,
  type MediaAssetDto,
  type RequirementDto,
} from "@afritrade/shared";
import {
  useAdminPendingRequirements,
  useModerateRequirement,
  useMediaAsset,
  useModerateMedia,
  ApiError,
} from "@afritrade/hooks";
import {
  RequireAdmin,
  Card,
  Button,
  Input,
  Textarea,
  Badge,
  CategoryBadge,
  EmptyState,
} from "@afritrade/ui";

function TrustLevelBadge({ level }: { level?: TrustLevel }) {
  switch (level) {
    case TrustLevel.TRUSTED:
      return (
        <Badge variant="success" size="sm" icon={<ShieldCheck size={12} />}>
          TRUSTED
        </Badge>
      );
    case TrustLevel.VERIFIED:
      return (
        <Badge variant="primary" size="sm" icon={<CheckCircle2 size={12} />}>
          VERIFIED
        </Badge>
      );
    case TrustLevel.NEW:
    default:
      return (
        <Badge variant="warning" size="sm" icon={<Clock size={12} />}>
          {level ?? TrustLevel.NEW}
        </Badge>
      );
  }
}

function MediaModerationBadge({ status }: { status: MediaModerationStatus }) {
  switch (status) {
    case MediaModerationStatus.APPROVED:
      return (
        <Badge variant="success" size="sm" icon={<CheckCircle2 size={11} />}>
          APPROVED
        </Badge>
      );
    case MediaModerationStatus.REJECTED:
      return (
        <Badge variant="destructive" size="sm" icon={<XCircle size={11} />}>
          REJECTED
        </Badge>
      );
    case MediaModerationStatus.PENDING:
    default:
      return (
        <Badge variant="warning" size="sm" icon={<Clock size={11} />}>
          PENDING
        </Badge>
      );
  }
}

export default function AdminModerationPage() {
  const [activeTab, setActiveTab] = useState<"requirements" | "media">(
    "requirements",
  );
  const [page, setPage] = useState(1);

  const {
    data: pendingData,
    isLoading: isLoadingRequirements,
    refetch: refetchRequirements,
  } = useAdminPendingRequirements({ page, limit: 20 });

  const moderateRequirementMutation = useModerateRequirement();
  const moderateMediaMutation = useModerateMedia();

  // Per-requirement rejection inline form state
  const [rejectingRequirementId, setRejectingRequirementId] = useState<
    string | null
  >(null);
  const [requirementRejectReason, setRequirementRejectReason] = useState("");
  const [requirementError, setRequirementError] = useState<string | null>(null);
  const [actionFeedback, setActionFeedback] = useState<string | null>(null);

  // Per-attached-image rejection state
  const [rejectingImageId, setRejectingImageId] = useState<string | null>(null);
  const [attachedImageRejectReason, setAttachedImageRejectReason] =
    useState("");
  const [attachedImageError, setAttachedImageError] = useState<string | null>(
    null,
  );

  // Tab 2: Direct Media Asset Lookup state
  const [lookupAssetId, setLookupAssetId] = useState("");
  const [directMediaRejectReason, setDirectMediaRejectReason] = useState("");
  const [directMediaError, setDirectMediaError] = useState<string | null>(null);
  const [directMediaSuccess, setDirectMediaSuccess] = useState<string | null>(
    null,
  );

  const {
    data: lookedUpAsset,
    isLoading: isLookingUpAsset,
    error: lookupError,
  } = useMediaAsset(lookupAssetId.trim());

  const requirements: RequirementDto[] = pendingData?.items ?? [];
  const totalRequirements = pendingData?.total ?? requirements.length;
  const totalPages = pendingData?.totalPages ?? 1;

  async function handleApproveRequirement(reqId: string) {
    setRequirementError(null);
    setActionFeedback(null);

    const parsed = ModerateRequirementSchema.safeParse({
      decision: "APPROVED",
    });
    if (!parsed.success) {
      setRequirementError(
        parsed.error.issues[0]?.message ?? "Invalid approval payload.",
      );
      return;
    }

    try {
      await moderateRequirementMutation.mutateAsync({
        id: reqId,
        input: parsed.data,
      });
      setActionFeedback(
        "Requirement approved and published to the open trade feed.",
      );
    } catch (err: unknown) {
      if (err instanceof ApiError || err instanceof Error) {
        setRequirementError(err.message);
      } else {
        setRequirementError("Failed to approve trade requirement.");
      }
    }
  }

  async function handleRejectRequirement(reqId: string) {
    setRequirementError(null);
    setActionFeedback(null);

    const parsed = ModerateRequirementSchema.safeParse({
      decision: "REJECTED",
      rejectReason: requirementRejectReason.trim(),
    });

    if (!parsed.success) {
      setRequirementError(
        parsed.error.issues[0]?.message ??
          "A rejection reason of at least 3 characters is required.",
      );
      return;
    }

    try {
      await moderateRequirementMutation.mutateAsync({
        id: reqId,
        input: parsed.data,
      });
      setRejectingRequirementId(null);
      setRequirementRejectReason("");
      setActionFeedback("Requirement rejected and buyer notified.");
    } catch (err: unknown) {
      if (err instanceof ApiError || err instanceof Error) {
        setRequirementError(err.message);
      } else {
        setRequirementError("Failed to reject trade requirement.");
      }
    }
  }

  async function handleModerateAttachedImage(
    imageId: string,
    status: MediaModerationStatus.APPROVED | MediaModerationStatus.REJECTED,
    reason?: string,
  ) {
    setAttachedImageError(null);
    setActionFeedback(null);

    const parsed = ModerateMediaSchema.safeParse({
      status,
      ...(reason ? { rejectReason: reason.trim() } : {}),
    });

    if (!parsed.success) {
      setAttachedImageError(
        parsed.error.issues[0]?.message ??
          "A rejection reason of at least 3 characters is required when rejecting media.",
      );
      return;
    }

    try {
      await moderateMediaMutation.mutateAsync({
        id: imageId,
        input: parsed.data,
      });
      setRejectingImageId(null);
      setAttachedImageRejectReason("");
      setActionFeedback(`Media asset #${imageId.slice(0, 8)} ${status}.`);
    } catch (err: unknown) {
      if (err instanceof ApiError || err instanceof Error) {
        setAttachedImageError(err.message);
      } else {
        setAttachedImageError("Failed to moderate media asset.");
      }
    }
  }

  async function handleDirectModerateMedia(
    status: MediaModerationStatus.APPROVED | MediaModerationStatus.REJECTED,
  ) {
    setDirectMediaError(null);
    setDirectMediaSuccess(null);

    const trimmedId = lookupAssetId.trim();
    if (!trimmedId) {
      setDirectMediaError("Please enter a valid MediaAsset ID.");
      return;
    }

    const parsed = ModerateMediaSchema.safeParse({
      status,
      ...(status === MediaModerationStatus.REJECTED
        ? { rejectReason: directMediaRejectReason.trim() }
        : {}),
    });

    if (!parsed.success) {
      setDirectMediaError(
        parsed.error.issues[0]?.message ??
          "A rejection reason of at least 3 characters is required when rejecting a media asset.",
      );
      return;
    }

    try {
      await moderateMediaMutation.mutateAsync({
        id: trimmedId,
        input: parsed.data,
      });
      setDirectMediaSuccess(
        `MediaAsset ${trimmedId.slice(0, 8)} updated to ${status}.`,
      );
      if (status === MediaModerationStatus.APPROVED) {
        setDirectMediaRejectReason("");
      }
    } catch (err: unknown) {
      if (err instanceof ApiError || err instanceof Error) {
        setDirectMediaError(err.message);
      } else {
        setDirectMediaError("Failed to moderate media asset.");
      }
    }
  }

  return (
    <RequireAdmin>
      <div className="space-y-6">
        {/* Page Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-border">
          <div>
            <div className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-secondary text-secondary-foreground border border-border text-xs font-semibold mb-2">
              <ShieldAlert size={14} className="text-primary" />
              <span>
                Trust &amp; Safety Governance · Auto-Trust Promotion at 5
                Approved Posts
              </span>
            </div>
            <h1 className="font-display font-extrabold text-2xl sm:text-3xl text-foreground">
              Content &amp; Media Moderation Console
            </h1>
            <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
              Review pending buyer trade requirements and audit uploaded
              commodity media assets before publication.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 bg-muted/50 p-1 rounded-lg border border-border">
              <button
                type="button"
                onClick={() => setActiveTab("requirements")}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                  activeTab === "requirements"
                    ? "bg-primary text-primary-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                Pending Requirements ({totalRequirements})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("media")}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                  activeTab === "media"
                    ? "bg-primary text-primary-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                Direct Media Asset Lookup
              </button>
            </div>

            <Button
              type="button"
              variant="outline"
              size="sm"
              leftIcon={<RefreshCw size={14} />}
              onClick={() => refetchRequirements()}
            >
              Refresh Queue
            </Button>
          </div>
        </div>

        {actionFeedback && (
          <div
            role="status"
            className="flex items-center gap-2 rounded-md border border-success/30 bg-success/10 px-4 py-3 text-xs font-semibold text-success"
          >
            <CheckCircle2 size={15} className="shrink-0" />
            <span>{actionFeedback}</span>
          </div>
        )}

        {requirementError && (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-md border border-destructive/30 bg-destructive/10 px-4 py-3 text-xs font-semibold text-destructive"
          >
            <AlertCircle size={15} className="shrink-0" />
            <span>{requirementError}</span>
          </div>
        )}

        {/* TAB 1: Pending Trade Requirements Moderation Queue */}
        {activeTab === "requirements" ? (
          isLoadingRequirements ? (
            <div className="space-y-4">
              {Array.from({ length: 3 }).map((_, idx) => (
                <Card
                  key={idx}
                  className="h-52 animate-pulse bg-muted/40 p-6"
                />
              ))}
            </div>
          ) : requirements.length === 0 ? (
            <EmptyState
              title="No Pending Trade Requirements"
              description="All buyer trade requirements have been moderated. Accounts promoted to TRUSTED publish directly while remaining auditable via Support Tickets."
            />
          ) : (
            <div className="space-y-5">
              {requirements.map((req) => {
                const isRejecting = rejectingRequirementId === req.id;

                return (
                  <Card
                    key={req.id}
                    className="p-6 bg-card border-border space-y-5"
                  >
                    {/* Header Row */}
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-4 border-b border-border/60">
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-bold text-muted-foreground">
                            #{req.id.slice(0, 8).toUpperCase()}
                          </span>
                          <span className="text-xs font-semibold text-foreground">
                            {req.buyerDisplayName}
                          </span>
                          <TrustLevelBadge level={req.buyerTrustLevel} />
                          <CategoryBadge
                            category={req.category}
                            measureUnit={{
                              code: req.unit.code,
                              name: req.unit.label,
                            }}
                          />
                          {req.isRecurring && (
                            <Badge
                              variant="outline"
                              size="sm"
                              icon={<Repeat size={11} />}
                            >
                              Recurring Demand
                            </Badge>
                          )}
                        </div>
                        <h2 className="font-display font-bold text-lg text-foreground">
                          {req.title}
                        </h2>
                      </div>

                      {/* Approve / Reject Controls */}
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <Button
                          type="button"
                          variant="primary"
                          size="sm"
                          leftIcon={<CheckCircle2 size={15} />}
                          isLoading={moderateRequirementMutation.isPending}
                          onClick={() => handleApproveRequirement(req.id)}
                        >
                          Approve Requirement
                        </Button>
                        <Button
                          type="button"
                          variant="destructive"
                          size="sm"
                          leftIcon={<XCircle size={15} />}
                          onClick={() => {
                            setRequirementError(null);
                            setRejectingRequirementId(
                              isRejecting ? null : req.id,
                            );
                            setRequirementRejectReason("");
                          }}
                        >
                          Reject Requirement
                        </Button>
                      </div>
                    </div>

                    {/* Description & Key Metrics */}
                    <p className="text-xs sm:text-sm text-foreground/90 leading-relaxed whitespace-pre-line">
                      {req.description}
                    </p>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                      <div className="p-3 rounded-md bg-muted/30 border border-border">
                        <span className="text-muted-foreground font-semibold block">
                          Requested Quantity
                        </span>
                        <span className="font-mono font-bold text-sm text-foreground tabular-nums mt-0.5 block">
                          {req.quantity.toLocaleString()} {req.unit.label} (
                          {req.unit.code})
                        </span>
                      </div>

                      <div className="p-3 rounded-md bg-muted/30 border border-border">
                        <span className="text-muted-foreground font-semibold block">
                          Destination &amp; Port
                        </span>
                        <span className="font-semibold text-sm text-foreground mt-0.5 inline-flex items-center gap-1">
                          <MapPin size={13} className="text-primary" />
                          <span>
                            {req.destinationCity},{" "}
                            {req.destinationCountry.name} (
                            {req.destinationCountry.isoCode})
                            {req.deliveryPort ? ` · ${req.deliveryPort}` : ""}
                          </span>
                        </span>
                      </div>

                      <div className="p-3 rounded-md bg-muted/30 border border-border">
                        <span className="text-muted-foreground font-semibold block">
                          Target Budget
                        </span>
                        <span className="font-mono font-bold text-sm text-foreground tabular-nums mt-0.5 block">
                          {req.targetBudget
                            ? formatMinorMoney(
                                req.targetBudget.amountMinor,
                                req.targetBudget.currency,
                              )
                            : "Open to Supplier Bids"}
                        </span>
                      </div>
                    </div>

                    {/* Reject Requirement Inline Panel */}
                    {isRejecting && (
                      <div className="p-4 rounded-md border border-destructive/30 bg-destructive/5 space-y-3">
                        <Textarea
                          id={`reject-reason-${req.id}`}
                          label="Requirement Rejection Reason (sent to buyer)"
                          placeholder="Specify why this requirement cannot be published (minimum 3 characters)..."
                          value={requirementRejectReason}
                          onChange={(e) =>
                            setRequirementRejectReason(e.target.value)
                          }
                          rows={3}
                          required
                        />
                        <div className="flex items-center justify-end gap-2">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setRejectingRequirementId(null);
                              setRequirementRejectReason("");
                            }}
                          >
                            Cancel
                          </Button>
                          <Button
                            type="button"
                            variant="destructive"
                            size="sm"
                            isLoading={moderateRequirementMutation.isPending}
                            onClick={() => handleRejectRequirement(req.id)}
                          >
                            Confirm Rejection
                          </Button>
                        </div>
                      </div>
                    )}

                    {/* Attached Reference Photos & Per-Image Moderation */}
                    {req.images && req.images.length > 0 && (
                      <div className="pt-3 border-t border-border/60 space-y-3">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                            <ImageIcon size={14} className="text-primary" />
                            <span>
                              Attached Reference Photos ({req.images.length})
                            </span>
                          </span>
                        </div>

                        {attachedImageError && (
                          <div
                            role="alert"
                            className="p-2.5 rounded border border-destructive/30 bg-destructive/10 text-xs text-destructive"
                          >
                            {attachedImageError}
                          </div>
                        )}

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                          {req.images.map((img: MediaAssetDto, idx: number) => (
                            <div
                              key={img.id}
                              className="p-3 rounded-md border border-border bg-muted/20 space-y-2.5"
                            >
                              <div className="aspect-video w-full rounded-sm overflow-hidden bg-muted flex items-center justify-center border border-border/60">
                                {img.url ? (
                                  <img
                                    src={img.url}
                                    alt={`Reference photo ${idx + 1}`}
                                    className="h-full w-full object-cover"
                                  />
                                ) : (
                                  <span className="text-xs font-mono text-muted-foreground">
                                    {img.objectKey}
                                  </span>
                                )}
                              </div>

                              <div className="flex items-center justify-between gap-2">
                                <span className="font-mono text-[11px] text-muted-foreground truncate">
                                  #{img.id.slice(0, 8)}
                                </span>
                                <MediaModerationBadge
                                  status={img.moderationStatus}
                                />
                              </div>

                              <div className="flex items-center gap-2 pt-1">
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  className="flex-1 text-xs"
                                  isLoading={moderateMediaMutation.isPending}
                                  onClick={() =>
                                    handleModerateAttachedImage(
                                      img.id,
                                      MediaModerationStatus.APPROVED,
                                    )
                                  }
                                >
                                  Approve Image
                                </Button>
                                <Button
                                  type="button"
                                  variant="destructive"
                                  size="sm"
                                  className="flex-1 text-xs"
                                  onClick={() => {
                                    setRejectingImageId(
                                      rejectingImageId === img.id
                                        ? null
                                        : img.id,
                                    );
                                    setAttachedImageRejectReason("");
                                  }}
                                >
                                  Reject Image
                                </Button>
                              </div>

                              {rejectingImageId === img.id && (
                                <div className="space-y-2 pt-2 border-t border-border">
                                  <Input
                                    id={`reject-img-${img.id}`}
                                    placeholder="Image rejection reason..."
                                    value={attachedImageRejectReason}
                                    onChange={(e) =>
                                      setAttachedImageRejectReason(
                                        e.target.value,
                                      )
                                    }
                                  />
                                  <Button
                                    type="button"
                                    variant="destructive"
                                    size="sm"
                                    className="w-full text-xs"
                                    isLoading={moderateMediaMutation.isPending}
                                    onClick={() =>
                                      handleModerateAttachedImage(
                                        img.id,
                                        MediaModerationStatus.REJECTED,
                                        attachedImageRejectReason,
                                      )
                                    }
                                  >
                                    Confirm Image Rejection
                                  </Button>
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </Card>
                );
              })}

              {/* Pagination Controls */}
              {totalPages > 1 && (
                <div className="flex items-center justify-between pt-2">
                  <span className="text-xs text-muted-foreground font-mono tabular-nums">
                    Page {page} of {totalPages}
                  </span>
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={page <= 1}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                    >
                      Previous
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={page >= totalPages}
                      onClick={() => setPage((p) => p + 1)}
                    >
                      Next
                    </Button>
                  </div>
                </div>
              )}
            </div>
          )
        ) : (
          /* TAB 2: Direct Media Asset Moderation Lookup & Action */
          <Card className="p-6 bg-card border-border space-y-6 max-w-3xl">
            <div className="space-y-1 border-b border-border pb-4">
              <h2 className="font-display font-bold text-lg text-foreground">
                Direct MediaAsset Inspection &amp; Moderation
              </h2>
              <p className="text-xs text-muted-foreground">
                Inspect any uploaded product, requirement, bid, or ticket{" "}
                <code className="font-mono">MediaAsset</code> by UUID and update
                its moderation state.
              </p>
            </div>

            <div className="space-y-4">
              <Input
                id="media-asset-lookup-id"
                label="MediaAsset ID"
                placeholder="Enter MediaAsset UUID..."
                value={lookupAssetId}
                onChange={(e) => {
                  setLookupAssetId(e.target.value);
                  setDirectMediaError(null);
                  setDirectMediaSuccess(null);
                }}
                leftIcon={<Search size={16} />}
              />

              {isLookingUpAsset && (
                <div className="p-4 rounded-md bg-muted/40 animate-pulse text-xs text-muted-foreground">
                  Loading media asset metadata…
                </div>
              )}

              {lookupError && (
                <div className="p-3 rounded-md border border-destructive/30 bg-destructive/10 text-xs text-destructive">
                  Could not load MediaAsset metadata for the specified ID.
                </div>
              )}

              {lookedUpAsset && (
                <div className="p-4 rounded-md border border-border bg-muted/20 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-mono text-xs font-bold text-foreground block">
                        {lookedUpAsset.id}
                      </span>
                      <span className="font-mono text-[11px] text-muted-foreground">
                        {lookedUpAsset.objectKey} • {lookedUpAsset.mimeType} •{" "}
                        {(lookedUpAsset.fileSizeBytes / 1024).toFixed(1)} KB
                      </span>
                    </div>
                    <MediaModerationBadge
                      status={lookedUpAsset.moderationStatus}
                    />
                  </div>

                  {lookedUpAsset.url && (
                    <div className="max-w-sm rounded-sm overflow-hidden border border-border bg-card">
                      <img
                        src={lookedUpAsset.url}
                        alt="Inspected MediaAsset"
                        className="w-full h-48 object-cover"
                      />
                    </div>
                  )}
                </div>
              )}

              <Textarea
                id="direct-media-reject-reason"
                label="Rejection Reason (Required for Rejections)"
                placeholder="Required if rejecting media asset (min 3 characters)..."
                value={directMediaRejectReason}
                onChange={(e) => setDirectMediaRejectReason(e.target.value)}
                rows={3}
              />

              {directMediaError && (
                <div
                  role="alert"
                  className="p-3 rounded-md border border-destructive/30 bg-destructive/10 text-xs text-destructive flex items-center gap-2"
                >
                  <AlertCircle size={15} className="shrink-0" />
                  <span>{directMediaError}</span>
                </div>
              )}

              {directMediaSuccess && (
                <div
                  role="status"
                  className="p-3 rounded-md border border-success/30 bg-success/10 text-xs text-success flex items-center gap-2"
                >
                  <CheckCircle2 size={15} className="shrink-0" />
                  <span>{directMediaSuccess}</span>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  leftIcon={<CheckCircle2 size={15} />}
                  isLoading={moderateMediaMutation.isPending}
                  onClick={() =>
                    handleDirectModerateMedia(MediaModerationStatus.APPROVED)
                  }
                >
                  Approve Media Asset
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  leftIcon={<XCircle size={15} />}
                  isLoading={moderateMediaMutation.isPending}
                  onClick={() =>
                    handleDirectModerateMedia(MediaModerationStatus.REJECTED)
                  }
                >
                  Reject Media Asset
                </Button>
              </div>
            </div>
          </Card>
        )}
      </div>
    </RequireAdmin>
  );
}
