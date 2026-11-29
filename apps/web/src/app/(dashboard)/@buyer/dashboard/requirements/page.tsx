"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  Plus,
  Repeat,
  Clock,
  MapPin,
  Gavel,
  Coins,
  AlertTriangle,
  RefreshCw,
  ArrowRight,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";
import {
  Role,
  RequirementStatus,
  formatMinorMoney,
} from "@afritrade/shared";
import {
  useMyRequirements,
  useRenewRequirement,
  type RequirementDto,
} from "@afritrade/hooks";
import {
  RequireRole,
  Card,
  Badge,
  Button,
  CategoryBadge,
  CorridorBadge,
  EmptyState,
} from "@afritrade/ui";

const FOUR_DAYS_MS = 4 * 24 * 60 * 60 * 1000;

function getExpiryWarning(req: RequirementDto): {
  needsRenewal: boolean;
  isExpired: boolean;
  daysLeft: number;
  message: string;
} {
  const expiresMs = new Date(req.expiresAt).getTime();
  if (Number.isNaN(expiresMs)) {
    return {
      needsRenewal: false,
      isExpired: false,
      daysLeft: 14,
      message: "Active",
    };
  }
  const diffMs = expiresMs - Date.now();
  const daysLeft = Math.max(0, Math.ceil(diffMs / (24 * 60 * 60 * 1000)));
  const isExpired =
    req.status === RequirementStatus.EXPIRED || diffMs <= 0;
  const needsRenewal = isExpired || diffMs <= FOUR_DAYS_MS;

  if (isExpired) {
    return {
      needsRenewal: true,
      isExpired: true,
      daysLeft: 0,
      message: "Expired — renew to republish for 14 days",
    };
  }
  if (needsRenewal) {
    return {
      needsRenewal: true,
      isExpired: false,
      daysLeft,
      message: `Expiring in ${daysLeft} day${daysLeft === 1 ? "" : "s"} — renew to keep receiving bids`,
    };
  }
  return {
    needsRenewal: false,
    isExpired: false,
    daysLeft,
    message: `${daysLeft}d remaining`,
  };
}

export default function BuyerRequirementsPage() {
  const { data: myRequirementsData, isLoading } = useMyRequirements();
  const renewRequirementMutation = useRenewRequirement();

  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [renewingId, setRenewingId] = useState<string | null>(null);

  const requirements: RequirementDto[] =
    myRequirementsData?.items ??
    (Array.isArray(myRequirementsData) ? myRequirementsData : []);

  async function handleRenew(id: string) {
    setRenewingId(id);
    setActionError(null);
    setActionSuccess(null);
    try {
      await renewRequirementMutation.mutateAsync(id);
      setActionSuccess("Requirement renewed for an additional 14 days.");
    } catch (err: unknown) {
      if (err instanceof Error) {
        setActionError(err.message);
      }
    } finally {
      setRenewingId(null);
    }
  }

  return (
    <RequireRole roles={[Role.BUYER]}>
      <div className="space-y-6">
        {/* Page Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-border">
          <div>
            <h1 className="font-display font-extrabold text-2xl sm:text-3xl text-foreground tracking-tight">
              My RFQs
            </h1>
            <p className="text-sm text-muted-foreground mt-1">
              Publish Requests for Quotation (RFQs), compare incoming supplier
              bids, and renew active RFQs before their 14-day expiry.
            </p>
          </div>

          <Button asChild variant="primary" size="sm">
            <Link
              href="/dashboard/requirements/new"
              className="inline-flex items-center gap-1.5"
            >
              <Plus size={16} />
              <span>Post an RFQ</span>
            </Link>
          </Button>
        </div>

        {actionSuccess && (
          <div
            role="status"
            className="rounded-md border border-success/30 bg-success/10 p-4 text-xs font-medium text-foreground flex items-center gap-2.5"
          >
            <CheckCircle2 size={16} className="text-success shrink-0" />
            <span>{actionSuccess}</span>
          </div>
        )}

        {actionError && (
          <div
            role="alert"
            className="rounded-md border border-destructive/30 bg-destructive/10 p-4 text-xs font-medium text-destructive flex items-center gap-2.5"
          >
            <AlertCircle size={16} className="shrink-0" />
            <span>{actionError}</span>
          </div>
        )}

        {/* Requirements List */}
        {isLoading ? (
          <div className="space-y-4">
            {Array.from({ length: 3 }).map((_, idx) => (
              <Card key={idx} className="h-40 animate-pulse bg-muted/40 p-6" />
            ))}
          </div>
        ) : requirements.length === 0 ? (
          <EmptyState
            title="No RFQs posted yet"
            description="Post your first cross-border Request for Quotation (RFQ) to receive competitive quotes from verified African suppliers."
            action={
              <Button asChild variant="primary" size="sm">
                <Link
                  href="/dashboard/requirements/new"
                  className="inline-flex items-center gap-1.5"
                >
                  <Plus size={15} />
                  <span>Post an RFQ</span>
                </Link>
              </Button>
            }
          />
        ) : (
          <div className="space-y-4">
            {requirements.map((req) => {
              const expiry = getExpiryWarning(req);
              const isRenewing = renewingId === req.id;

              return (
                <Card
                  key={req.id}
                  className="p-5 border border-border bg-card space-y-4"
                >
                  {/* 4-Day Expiry Countdown Alert */}
                  {expiry.needsRenewal && (
                    <div
                      role="alert"
                      className={`rounded-md border p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs ${
                        expiry.isExpired
                          ? "border-destructive/40 bg-destructive/10 text-destructive"
                          : "border-warning/40 bg-warning/10 text-foreground"
                      }`}
                    >
                      <div className="flex items-center gap-2.5 font-semibold">
                        <AlertTriangle
                          size={16}
                          className={
                            expiry.isExpired
                              ? "text-destructive shrink-0"
                              : "text-warning shrink-0"
                          }
                        />
                        <span>{expiry.message}</span>
                      </div>

                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        isLoading={isRenewing}
                        leftIcon={<RefreshCw size={13} />}
                        onClick={() => handleRenew(req.id)}
                        className="shrink-0"
                      >
                        Republish / Renew (14 Days)
                      </Button>
                    </div>
                  )}

                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div className="space-y-2 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge
                          variant={
                            req.status === RequirementStatus.OPEN ||
                            req.status === RequirementStatus.AWARDED
                              ? "success"
                              : req.status === RequirementStatus.REJECTED ||
                                  req.status === RequirementStatus.EXPIRED
                                ? "destructive"
                                : "warning"
                          }
                          size="sm"
                        >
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
                        <CorridorBadge
                          country={req.destinationCountry.isoCode}
                          size="sm"
                        />
                        <Badge
                          variant={req.isRecurring ? "primary" : "outline"}
                          size="sm"
                          icon={<Repeat size={11} />}
                        >
                          {req.isRecurring ? "Recurring" : "One-off"}
                        </Badge>
                      </div>

                      <Link
                        href={`/dashboard/requirements/${req.id}`}
                        className="block group"
                      >
                        <h3 className="font-display font-bold text-lg text-foreground group-hover:text-primary transition-colors">
                          {req.title}
                        </h3>
                      </Link>

                      <p className="text-xs text-muted-foreground line-clamp-2">
                        {req.description}
                      </p>

                      <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground pt-1">
                        <span className="font-mono font-semibold text-foreground tabular-nums">
                          Qty: {req.quantity.toLocaleString()} {req.unit.label}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <MapPin size={13} className="text-primary" />
                          <span>
                            {req.destinationCity}, {req.destinationCountry.name}
                          </span>
                        </span>
                        <span className="inline-flex items-center gap-1 font-mono tabular-nums">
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
                        <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                          <Clock size={13} />
                          <span>{expiry.message}</span>
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                      <Badge
                        variant="secondary"
                        size="md"
                        icon={<Gavel size={13} className="text-primary" />}
                      >
                        <span className="font-mono font-bold tabular-nums">
                          {req.bidCount} {req.bidCount === 1 ? "Bid" : "Bids"}
                        </span>
                      </Badge>

                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        isLoading={isRenewing}
                        leftIcon={<RefreshCw size={14} />}
                        onClick={() => handleRenew(req.id)}
                      >
                        Renew (14d)
                      </Button>

                      <Button asChild variant="primary" size="sm">
                        <Link
                          href={`/dashboard/requirements/${req.id}`}
                          className="inline-flex items-center gap-1.5"
                        >
                          <span>Review Bids</span>
                          <ArrowRight size={14} />
                        </Link>
                      </Button>
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </div>
    </RequireRole>
  );
}
