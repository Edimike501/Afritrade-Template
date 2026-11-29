"use client";

import React from "react";
import {
  CheckCircle2,
  XCircle,
  Clock,
  Building2,
  CalendarClock,
  Truck,
  Undo2,
  Package,
} from "lucide-react";
import {
  BidStatus,
  formatMinorMoney,
  type Money,
  type MediaAssetDto,
  type UnlockedContactDto,
} from "@afritrade/shared";
import { cn } from "../lib/utils";
import { Card } from "./Card";
import { Badge } from "./Badge";
import { Button } from "./Button";

export interface BidComparisonCardProps {
  id?: string;
  supplierName: string;
  /** Formatted string from formatMinorMoney or Money object (RULES §1) */
  unitPrice: string | Money;
  quantity: number;
  measureUnitLabel?: string;
  /** Formatted string from formatMinorMoney or Money object (RULES §1) */
  total: string | Money;
  leadTimeDays: number;
  validUntil: string;
  status: BidStatus;
  note?: string | null;
  images?: MediaAssetDto[];
  unlockedBuyerContact?: UnlockedContactDto | null;
  onAccept?: (bidId?: string) => void;
  onReject?: (bidId?: string) => void;
  onWithdraw?: (bidId?: string) => void;
  isAccepting?: boolean;
  isRejecting?: boolean;
  isWithdrawing?: boolean;
  disabled?: boolean;
  className?: string;
}

function formatMoneyProp(value: string | Money): string {
  if (typeof value === "string") return value;
  return formatMinorMoney(value.amountMinor, value.currency);
}

function formatValidUntilCountdown(validUntil: string): {
  label: string;
  isExpired: boolean;
} {
  const targetMs = new Date(validUntil).getTime();
  if (Number.isNaN(targetMs)) {
    return { label: validUntil, isExpired: false };
  }
  const diffMs = targetMs - Date.now();
  if (diffMs <= 0) {
    return { label: "Expired", isExpired: true };
  }
  const totalHours = Math.ceil(diffMs / (1000 * 60 * 60));
  if (totalHours >= 24) {
    const days = Math.ceil(totalHours / 24);
    return { label: `${days}d remaining`, isExpired: false };
  }
  return { label: `${totalHours}h remaining`, isExpired: false };
}

export function BidStatusBadge({ status }: { status: BidStatus }) {
  switch (status) {
    case BidStatus.ACCEPTED:
      return (
        <Badge
          variant="success"
          size="sm"
          icon={<CheckCircle2 size={12} />}
        >
          Accepted
        </Badge>
      );
    case BidStatus.REJECTED:
      return (
        <Badge
          variant="destructive"
          size="sm"
          icon={<XCircle size={12} />}
        >
          Rejected
        </Badge>
      );
    case BidStatus.WITHDRAWN:
      return (
        <Badge variant="outline" size="sm" icon={<Undo2 size={12} />}>
          Withdrawn
        </Badge>
      );
    case BidStatus.NOT_SELECTED:
      return (
        <Badge variant="secondary" size="sm" icon={<XCircle size={12} />}>
          Not Selected
        </Badge>
      );
    case BidStatus.EXPIRED:
      return (
        <Badge variant="warning" size="sm" icon={<Clock size={12} />}>
          Expired
        </Badge>
      );
    case BidStatus.SUBMITTED:
    default:
      return (
        <Badge variant="primary" size="sm" icon={<Clock size={12} />}>
          Submitted
        </Badge>
      );
  }
}

export function BidComparisonCard({
  id,
  supplierName,
  unitPrice,
  quantity,
  measureUnitLabel,
  total,
  leadTimeDays,
  validUntil,
  status,
  note,
  images = [],
  onAccept,
  onReject,
  onWithdraw,
  isAccepting = false,
  isRejecting = false,
  isWithdrawing = false,
  disabled = false,
  className,
}: BidComparisonCardProps) {
  const formattedUnitPrice = formatMoneyProp(unitPrice);
  const formattedTotal = formatMoneyProp(total);
  const countdown = formatValidUntilCountdown(validUntil);
  const isActionable = status === BidStatus.SUBMITTED && !countdown.isExpired;

  return (
    <Card
      variant={status === BidStatus.ACCEPTED ? "selected" : "default"}
      className={cn("p-5 space-y-4", className)}
    >
      {/* Supplier Header & Status */}
      <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-border/60">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="p-2 rounded-sm bg-primary/10 text-primary shrink-0">
            <Building2 size={18} />
          </div>
          <div className="min-w-0">
            <h4
              className="font-display font-bold text-base text-foreground truncate"
              title={supplierName}
            >
              {supplierName}
            </h4>
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground mt-0.5">
              <span className="inline-flex items-center gap-1">
                <Truck size={12} className="text-primary shrink-0" />
                <span>{leadTimeDays} days lead time</span>
              </span>
              <span>•</span>
              <span
                className={cn(
                  "inline-flex items-center gap-1 font-mono tabular-nums",
                  countdown.isExpired ? "text-destructive" : "text-muted-foreground",
                )}
              >
                <CalendarClock size={12} className="shrink-0" />
                <span>Valid: {countdown.label}</span>
              </span>
            </div>
          </div>
        </div>

        <BidStatusBadge status={status} />
      </div>

      {/* Pricing & Volume Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-sm bg-muted/30 border border-border/60 p-3.5">
        <div className="min-w-0">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground block">
            Unit Price
          </span>
          <span className="font-mono font-bold text-sm text-foreground tabular-nums mt-0.5 block break-words">
            {formattedUnitPrice}
          </span>
        </div>

        <div className="min-w-0">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground block">
            Offered Quantity
          </span>
          <span className="font-mono font-bold text-sm text-foreground tabular-nums mt-0.5 inline-flex items-center gap-1">
            <Package size={14} className="text-primary shrink-0" />
            <span className="break-words">
              {quantity}
              {measureUnitLabel ? ` ${measureUnitLabel}` : ""}
            </span>
          </span>
        </div>

        <div className="min-w-0">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground block">
            Total Bid Value
          </span>
          <span className="font-display font-extrabold text-base text-primary tabular-nums mt-0.5 block break-words">
            {formattedTotal}
          </span>
        </div>
      </div>

      {/* Optional Bid Note */}
      {note && (
        <div className="text-xs text-foreground bg-card rounded-sm border border-border/60 p-3 leading-relaxed min-w-0">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground block mb-1">
            Supplier Terms & Notes
          </span>
          <p className="break-words">{note}</p>
        </div>
      )}

      {/* Optional Photos Strip */}
      {images.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          {images.map((img, index) => (
            <div
              key={img.id}
              className="h-14 w-20 overflow-hidden rounded-xs border border-border bg-muted/40"
            >
              {img.url ? (
                <img
                  src={img.url}
                  alt={`Bid attachment ${index + 1}`}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-[10px] font-mono text-muted-foreground">
                  Photo #{index + 1}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Buyer / Seller Actions */}
      {isActionable && (onAccept || onReject || onWithdraw) && (
        <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-border/60">
          {onWithdraw && (
            <Button
              variant="outline"
              size="sm"
              disabled={disabled || isWithdrawing}
              isLoading={isWithdrawing}
              leftIcon={<Undo2 size={14} />}
              aria-label={`Withdraw Bid from ${supplierName}`}
              className="min-h-11"
              onClick={() => onWithdraw(id)}
            >
              Withdraw Bid
            </Button>
          )}

          {onReject && (
            <Button
              variant="destructive"
              size="sm"
              disabled={disabled || isRejecting || isAccepting}
              isLoading={isRejecting}
              leftIcon={<XCircle size={14} />}
              aria-label={`Reject Bid from ${supplierName}`}
              className="min-h-11"
              onClick={() => onReject(id)}
            >
              Reject Bid
            </Button>
          )}

          {onAccept && (
            <Button
              variant="primary"
              size="sm"
              disabled={disabled || isAccepting || isRejecting}
              isLoading={isAccepting}
              leftIcon={<CheckCircle2 size={14} />}
              aria-label={`Accept Bid from ${supplierName}`}
              className="min-h-11"
              onClick={() => onAccept(id)}
            >
              Accept Bid
            </Button>
          )}
        </div>
      )}
    </Card>
  );
}
