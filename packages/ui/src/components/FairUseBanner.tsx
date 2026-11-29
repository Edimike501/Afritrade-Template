"use client";

import React from "react";
import { AlertTriangle, ShieldAlert } from "lucide-react";
import { cn } from "../lib/utils";
import { Button } from "./Button";

export interface FairUseBannerProps {
  variant?: "warning" | "blocked";
  fairUseWarning?: string | null;
  dailyUnlocksUsed: number;
  dailyUnlockBlockAt?: number | null;
  remainingQuota?: number | null;
  onUpgrade?: () => void;
  className?: string;
}

export function FairUseBanner({
  variant,
  fairUseWarning,
  dailyUnlocksUsed,
  dailyUnlockBlockAt,
  remainingQuota,
  onUpgrade,
  className,
}: FairUseBannerProps) {
  const isBlockedByThreshold =
    typeof dailyUnlockBlockAt === "number" &&
    dailyUnlockBlockAt > 0 &&
    dailyUnlocksUsed >= dailyUnlockBlockAt;

  const effectiveVariant: "warning" | "blocked" | null =
    variant ??
    (isBlockedByThreshold
      ? "blocked"
      : fairUseWarning
        ? "warning"
        : null);

  if (!effectiveVariant) return null;

  const isBlocked = effectiveVariant === "blocked";

  return (
    <div
      role={isBlocked ? "alert" : "status"}
      aria-live="polite"
      className={cn(
        "rounded-md border p-4 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3.5",
        isBlocked
          ? "border-destructive/40 bg-destructive/10 text-foreground"
          : "border-warning/40 bg-warning/10 text-foreground",
        className,
      )}
    >
      <div className="flex items-start gap-3 min-w-0">
        <div
          className={cn(
            "p-2 rounded-sm shrink-0 mt-0.5",
            isBlocked
              ? "bg-destructive/20 text-destructive"
              : "bg-warning/20 text-warning",
          )}
        >
          {isBlocked ? <ShieldAlert size={18} /> : <AlertTriangle size={18} />}
        </div>

        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <p
              className={cn(
                "font-display font-bold text-sm",
                isBlocked ? "text-destructive" : "text-foreground",
              )}
            >
              {isBlocked
                ? "Daily Unlock Limit Reached"
                : "Fair-Use Policy Notice"}
            </p>
            {typeof dailyUnlockBlockAt === "number" && (
              <span
                className={cn(
                  "inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-mono font-bold tabular-nums border",
                  isBlocked
                    ? "bg-destructive/15 text-destructive border-destructive/30"
                    : "bg-warning/15 text-warning border-warning/30",
                )}
              >
                {dailyUnlocksUsed} / {dailyUnlockBlockAt} today
              </span>
            )}
          </div>

          <p className="text-muted-foreground leading-relaxed break-words">
            {isBlocked
              ? `You have reached your daily contact unlock cap (${dailyUnlocksUsed}/${dailyUnlockBlockAt ?? dailyUnlocksUsed} unlocks used today). Your daily counter resets at 00:00 UTC.`
              : fairUseWarning ||
                `You have used ${dailyUnlocksUsed} of ${dailyUnlockBlockAt ?? "your"} daily contact unlocks. High-velocity activity is monitored under our Fair-Use Policy.`}
          </p>

          {typeof remainingQuota === "number" && (
            <p className="text-[11px] font-mono text-muted-foreground tabular-nums">
              Plan credits remaining: {remainingQuota}
            </p>
          )}
        </div>
      </div>

      {isBlocked && onUpgrade && (
        <Button
          variant="primary"
          size="sm"
          onClick={onUpgrade}
          className="shrink-0"
        >
          Upgrade Plan
        </Button>
      )}
    </div>
  );
}
