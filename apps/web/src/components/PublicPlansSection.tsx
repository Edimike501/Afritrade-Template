"use client";

import React from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Sparkles,
  KeyRound,
  ShoppingBag,
  Store,
  Truck,
  ArrowRight,
} from "lucide-react";
import { useActivePlans } from "@afritrade/hooks";
import {
  formatMinorMoney,
  Role,
  type SubscriptionPlanDto,
} from "@afritrade/shared";
import { useAuth, Card, Badge, Button, cn } from "@afritrade/ui";

export interface PublicPlansSectionProps {
  compact?: boolean;
}

const FALLBACK_PLANS: SubscriptionPlanDto[] = [
  {
    id: "00000000-0000-0000-0000-000000000001",
    code: "FREE_STARTER",
    name: "Free Starter",
    description:
      "Browse products, post Buyer RFQs, and try your first contact unlocks.",
    role: null,
    price: { amountMinor: 0, currency: "USD" },
    durationDays: 30,
    contactQuota: 3,
    dailyUnlockWarnAt: 2,
    dailyUnlockMonitorAt: 3,
    dailyUnlockBlockAt: 5,
    searchBoost: 0,
    isActive: true,
    sortOrder: 0,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  },
  {
    id: "00000000-0000-0000-0000-000000000002",
    code: "PRO_TRADER",
    name: "Growth Trader",
    description:
      "Monthly contact unlock quota for active Buyers and bidding Suppliers.",
    role: null,
    price: { amountMinor: 2900, currency: "USD" },
    durationDays: 30,
    contactQuota: 20,
    dailyUnlockWarnAt: 8,
    dailyUnlockMonitorAt: 12,
    dailyUnlockBlockAt: 15,
    searchBoost: 5,
    isActive: true,
    sortOrder: 1,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  },
  {
    id: "00000000-0000-0000-0000-000000000003",
    code: "ENTERPRISE_CORRIDOR",
    name: "Enterprise Corridor",
    description:
      "High-volume contact unlocks and priority catalog search placement.",
    role: null,
    price: { amountMinor: 7900, currency: "USD" },
    durationDays: 30,
    contactQuota: 75,
    dailyUnlockWarnAt: 20,
    dailyUnlockMonitorAt: 30,
    dailyUnlockBlockAt: 40,
    searchBoost: 15,
    isActive: true,
    sortOrder: 2,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  },
];

export function PublicPlansSection({ compact = false }: PublicPlansSectionProps) {
  const { user } = useAuth();
  const { data: livePlans, isLoading } = useActivePlans();

  const plans =
    livePlans && livePlans.length > 0 ? livePlans : FALLBACK_PLANS;

  const ctaHref = user ? "/subscriptions" : "/register";
  const ctaLabel = user ? "Manage Your Plan" : "Get Started";

  return (
    <div className="space-y-10">
      {/* Plain Explanation of How Contact Unlocks Work by Role */}
      <div className="rounded-xl bg-card border border-border p-6 sm:p-8 shadow-xs">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-border mb-6">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-primary mb-1.5">
              <KeyRound size={15} />
              <span>How Plans &amp; Contact Unlock Credits Work</span>
            </div>
            <h3 className="font-display text-lg sm:text-xl font-bold text-foreground">
              Browsing products and posting Buyer RFQs is free.
            </h3>
          </div>
          <Badge variant="outline" className="self-start md:self-center text-xs">
            1 Credit = 1 Verified Business Contact
          </Badge>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="p-4 rounded-lg bg-background border border-border/80 space-y-2">
            <div className="flex items-center gap-2 text-sm font-bold text-foreground">
              <ShoppingBag size={18} className="text-primary shrink-0" />
              <span>For Buyers</span>
            </div>
            <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
              <strong>Buyers</strong> use 1 credit to unlock a verified Supplier&apos;s direct phone, email, and address on any product listing. Ordering directly or posting RFQs costs 0 credits.
            </p>
          </div>

          <div className="p-4 rounded-lg bg-background border border-border/80 space-y-2">
            <div className="flex items-center gap-2 text-sm font-bold text-foreground">
              <Store size={18} className="text-primary shrink-0" />
              <span>For Suppliers</span>
            </div>
            <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
              <strong>Suppliers</strong> use 1 credit when submitting a competitive bid on a Buyer RFQ (which automatically unlocks the Buyer&apos;s contact; repeat bids to the same Buyer cost 0 extra credits).
            </p>
          </div>

          <div className="p-4 rounded-lg bg-background border border-border/80 space-y-2">
            <div className="flex items-center gap-2 text-sm font-bold text-foreground">
              <Truck size={18} className="text-primary shrink-0" />
              <span>For Logistics Partners</span>
            </div>
            <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
              <strong>Logistics Partners</strong> register their fleet &amp; corridors for free — no contact unlock subscription needed to receive shipment assignments.
            </p>
          </div>
        </div>
      </div>

      {/* Live Subscription Plan Cards */}
      <div
        className={cn(
          "grid grid-cols-1 gap-6",
          plans.length === 2
            ? "md:grid-cols-2 max-w-4xl mx-auto"
            : "md:grid-cols-3",
        )}
      >
        {plans.map((plan, idx) => {
          const isFeatured =
            idx === 1 ||
            plan.searchBoost > 0 ||
            plan.code.includes("PRO") ||
            plan.code.includes("GROWTH");
          const formattedPrice = formatMinorMoney(
            plan.price.amountMinor,
            plan.price.currency,
          );
          const roleLabel =
            plan.role === Role.BUYER
              ? "Buyer Plan"
              : plan.role === Role.SUPPLIER
                ? "Supplier Plan"
                : "Buyers & Suppliers";

          return (
            <Card
              key={plan.id}
              className={cn(
                "p-6 sm:p-7 flex flex-col justify-between bg-card transition-all",
                isFeatured
                  ? "border-2 border-primary shadow-md relative"
                  : "border border-border",
              )}
            >
              <div>
                <div className="flex items-center justify-between gap-2 mb-4">
                  <Badge
                    variant={isFeatured ? "primary" : "outline"}
                    className="text-[11px]"
                  >
                    {roleLabel}
                  </Badge>
                  {plan.searchBoost > 0 && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary">
                      <Sparkles size={13} />
                      <span>+{plan.searchBoost} Search Boost</span>
                    </span>
                  )}
                </div>

                <h4 className="font-display text-xl font-bold text-foreground mb-1">
                  {plan.name}
                </h4>
                <p className="text-xs sm:text-sm text-muted-foreground min-h-[38px] mb-5">
                  {plan.description ||
                    "Direct contact unlocks and cross-border B2B trade access."}
                </p>

                <div className="flex items-baseline gap-1.5 mb-6 pb-5 border-b border-border">
                  <span className="font-display text-3xl font-extrabold text-foreground tabular-nums">
                    {formattedPrice}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    / {plan.durationDays ? `${plan.durationDays} days` : "cycle"}
                  </span>
                </div>

                <ul className="space-y-3 text-xs sm:text-sm text-foreground mb-6">
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2
                      size={16}
                      className="text-primary shrink-0 mt-0.5"
                    />
                    <span>
                      <strong>
                        {plan.contactQuota === null
                          ? "Unlimited"
                          : `${plan.contactQuota} Contact Unlock Credits`}
                      </strong>{" "}
                      per period
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2
                      size={16}
                      className="text-primary shrink-0 mt-0.5"
                    />
                    <span>
                      Browse all verified catalogs &amp; post Buyer RFQs
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2
                      size={16}
                      className="text-primary shrink-0 mt-0.5"
                    />
                    <span>
                      0 extra credits for repeat bids to the same Buyer
                    </span>
                  </li>
                  {plan.dailyUnlockBlockAt !== null && (
                    <li className="flex items-start gap-2.5 text-muted-foreground">
                      <CheckCircle2
                        size={16}
                        className="text-primary shrink-0 mt-0.5"
                      />
                      <span>
                        Fair-use safeguard: up to {plan.dailyUnlockBlockAt}{" "}
                        unlocks/day
                      </span>
                    </li>
                  )}
                </ul>
              </div>

              <Button
                asChild
                variant={isFeatured ? "default" : "outline"}
                className="w-full"
                disabled={isLoading}
              >
                <Link
                  href={ctaHref}
                  className="inline-flex items-center justify-center gap-2"
                >
                  <span>{ctaLabel}</span>
                  <ArrowRight size={15} />
                </Link>
              </Button>
            </Card>
          );
        })}
      </div>

      {compact && (
        <div className="text-center pt-2">
          <Link
            href="/pricing"
            className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold text-primary hover:underline"
          >
            <span>Compare full role breakdown &amp; pricing FAQ</span>
            <ArrowRight size={14} />
          </Link>
        </div>
      )}
    </div>
  );
}
