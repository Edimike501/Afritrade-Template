"use client";

import React, { useState } from "react";
import {
  Lock,
  Unlock,
  Mail,
  Phone,
  MapPin,
  Building2,
  User,
  Copy,
  Check,
  Sparkles,
} from "lucide-react";
import type { UnlockedContactDto } from "@afritrade/shared";
import { cn } from "../lib/utils";
import { Card } from "./Card";
import { Badge } from "./Badge";
import { Button } from "./Button";
import { FairUseBanner } from "./FairUseBanner";

export interface ContactUnlockGateProps {
  displayName: string;
  subtitle?: string;
  unlockedContact?: Partial<UnlockedContactDto> | null;
  isUnlocked?: boolean;
  isSubscribed?: boolean;
  canUnlock?: boolean;
  remainingQuota?: number | null;
  dailyUnlocksUsed?: number;
  dailyUnlockBlockAt?: number | null;
  fairUseWarning?: string | null;
  onUnlock?: () => void;
  onUpgrade?: () => void;
  isUnlocking?: boolean;
  error?: string | null;
  className?: string;
}

function CopyableContactRow({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
}) {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(value);
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="flex items-center justify-between gap-3 rounded-sm border border-border/70 bg-muted/20 p-2.5 text-xs">
      <div className="flex items-start gap-2.5 min-w-0">
        <span className="text-primary shrink-0 mt-0.5">{icon}</span>
        <div className="min-w-0">
          <span className="text-[11px] font-medium text-muted-foreground block">
            {label}
          </span>
          <span className="font-mono font-semibold text-foreground break-all break-words">
            {value}
          </span>
        </div>
      </div>

      <button
        type="button"
        onClick={handleCopy}
        aria-label={`Copy ${label}`}
        className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xs border border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
      >
        {copied ? (
          <Check size={13} className="text-success" />
        ) : (
          <Copy size={13} />
        )}
      </button>
    </div>
  );
}

export function ContactUnlockGate({
  displayName,
  subtitle,
  unlockedContact,
  isUnlocked,
  isSubscribed = false,
  canUnlock = false,
  remainingQuota,
  dailyUnlocksUsed,
  dailyUnlockBlockAt,
  fairUseWarning,
  onUnlock,
  onUpgrade,
  isUnlocking = false,
  error,
  className,
}: ContactUnlockGateProps) {
  const unlocked = Boolean(isUnlocked || unlockedContact);
  const effectiveWarning =
    fairUseWarning ?? unlockedContact?.fairUseWarning ?? null;
  const effectiveDailyUsed =
    dailyUnlocksUsed ?? unlockedContact?.dailyUnlocksUsed ?? 0;
  const effectiveDailyBlock =
    dailyUnlockBlockAt ?? unlockedContact?.dailyUnlockBlockAt ?? null;
  const effectiveRemainingQuota =
    remainingQuota ?? unlockedContact?.remainingQuota ?? null;

  if (unlocked && unlockedContact) {
    return (
      <Card className={cn("p-5 space-y-4 border-border bg-card", className)}>
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-border/60">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="p-2 rounded-sm bg-success/15 text-success shrink-0">
              <Unlock size={18} />
            </div>
            <div className="min-w-0">
              <h4
                className="font-display font-bold text-sm text-foreground truncate"
                title={unlockedContact.businessName || displayName}
              >
                {unlockedContact.businessName || displayName}
              </h4>
              {subtitle && (
                <p
                  className="text-xs text-muted-foreground truncate"
                  title={subtitle}
                >
                  {subtitle}
                </p>
              )}
            </div>
          </div>

          <Badge variant="success" size="sm" icon={<Unlock size={12} />}>
            Contact Unlocked
          </Badge>
        </div>

        {(effectiveWarning ||
          (typeof effectiveDailyBlock === "number" &&
            effectiveDailyUsed >= effectiveDailyBlock)) && (
          <FairUseBanner
            fairUseWarning={effectiveWarning}
            dailyUnlocksUsed={effectiveDailyUsed}
            dailyUnlockBlockAt={effectiveDailyBlock}
            remainingQuota={effectiveRemainingQuota}
            onUpgrade={onUpgrade}
          />
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {unlockedContact.fullName && (
            <CopyableContactRow
              icon={<User size={14} />}
              label="Contact Representative"
              value={unlockedContact.fullName}
            />
          )}
          {unlockedContact.businessName && (
            <CopyableContactRow
              icon={<Building2 size={14} />}
              label="Business Entity"
              value={unlockedContact.businessName}
            />
          )}
          {unlockedContact.email && (
            <CopyableContactRow
              icon={<Mail size={14} />}
              label="Direct Email"
              value={unlockedContact.email}
            />
          )}
          {unlockedContact.businessEmail && (
            <CopyableContactRow
              icon={<Mail size={14} />}
              label="Trade Desk Email"
              value={unlockedContact.businessEmail}
            />
          )}
          {unlockedContact.phone && (
            <CopyableContactRow
              icon={<Phone size={14} />}
              label="Primary Phone"
              value={unlockedContact.phone}
            />
          )}
          {unlockedContact.contactPhone && (
            <CopyableContactRow
              icon={<Phone size={14} />}
              label="Corporate Phone"
              value={unlockedContact.contactPhone}
            />
          )}
          {unlockedContact.businessAddress && (
            <div className="sm:col-span-2">
              <CopyableContactRow
                icon={<MapPin size={14} />}
                label="Operating Address"
                value={unlockedContact.businessAddress}
              />
            </div>
          )}
        </div>
      </Card>
    );
  }

  const showUnlockButton = isSubscribed && canUnlock;

  return (
    <Card className={cn("p-5 space-y-4 border-border bg-card", className)}>
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-border/60">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="p-2 rounded-sm bg-primary/10 text-primary shrink-0">
            <Building2 size={18} />
          </div>
          <div className="min-w-0">
            <h4
              className="font-display font-bold text-sm text-foreground truncate"
              title={displayName}
            >
              {displayName}
            </h4>
            {subtitle && (
              <p
                className="text-xs text-muted-foreground truncate"
                title={subtitle}
              >
                {subtitle}
              </p>
            )}
          </div>
        </div>

        <Badge variant="warning" size="sm" icon={<Lock size={12} />}>
          Contact Locked
        </Badge>
      </div>

      {/* Masked Contact Preview */}
      <div
        data-testid="masked-contact-preview"
        aria-hidden="true"
        className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 select-none"
      >
        <div className="rounded-sm border border-border/60 bg-muted/30 p-2.5 text-xs">
          <span className="text-[11px] text-muted-foreground flex items-center gap-1">
            <Mail size={12} /> Email
          </span>
          <span className="font-mono text-muted-foreground/70 blur-[3px] block mt-0.5">
            trade-desk@hidden.africa
          </span>
        </div>
        <div className="rounded-sm border border-border/60 bg-muted/30 p-2.5 text-xs">
          <span className="text-[11px] text-muted-foreground flex items-center gap-1">
            <Phone size={12} /> Phone
          </span>
          <span className="font-mono text-muted-foreground/70 blur-[3px] block mt-0.5">
            +234 800 000 0000
          </span>
        </div>
        <div className="rounded-sm border border-border/60 bg-muted/30 p-2.5 text-xs">
          <span className="text-[11px] text-muted-foreground flex items-center gap-1">
            <MapPin size={12} /> Address
          </span>
          <span className="font-mono text-muted-foreground/70 blur-[3px] block mt-0.5">
            Industrial Export Zone
          </span>
        </div>
      </div>

      {(effectiveWarning ||
        (typeof effectiveDailyBlock === "number" &&
          effectiveDailyUsed >= effectiveDailyBlock)) && (
        <FairUseBanner
          fairUseWarning={effectiveWarning}
          dailyUnlocksUsed={effectiveDailyUsed}
          dailyUnlockBlockAt={effectiveDailyBlock}
          remainingQuota={effectiveRemainingQuota}
          onUpgrade={onUpgrade}
        />
      )}

      {error && (
        <div
          role="alert"
          className="rounded-sm border border-destructive/30 bg-destructive/10 p-2.5 text-xs font-medium text-destructive"
        >
          {error}
        </div>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
        <div className="text-xs text-muted-foreground">
          {showUnlockButton ? (
            <span>
              Reveal direct phone, email, and corporate address.
              {typeof effectiveRemainingQuota === "number" && (
                <strong className="ml-1 font-mono text-foreground tabular-nums">
                  ({effectiveRemainingQuota} credits remaining)
                </strong>
              )}
            </span>
          ) : (
            <span>
              An active Basic or Premium subscription with available contact
              credits is required to unlock verified counterparty details.
            </span>
          )}
        </div>

        {showUnlockButton ? (
          <Button
            variant="primary"
            size="sm"
            onClick={onUnlock}
            isLoading={isUnlocking}
            leftIcon={<Unlock size={15} />}
            className="shrink-0"
          >
            Unlock Contact (1 Credit)
          </Button>
        ) : (
          <Button
            variant="accent"
            size="sm"
            onClick={onUpgrade}
            leftIcon={<Sparkles size={15} />}
            className="shrink-0"
          >
            Upgrade Plan
          </Button>
        )}
      </div>
    </Card>
  );
}
