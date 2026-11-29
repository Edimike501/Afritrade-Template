"use client";

import React, { useState } from "react";
import {
  CreditCard,
  ShieldCheck,
  Sparkles,
  CheckCircle2,
  Building2,
  Mail,
  Phone,
  MapPin,
  Clock,
  AlertCircle,
  Zap,
  Unlock,
} from "lucide-react";
import {
  SubscriptionStatus,
  formatMinorMoney,
  type SubscriptionPlanDto,
} from "@afritrade/shared";
import {
  useActivePlans,
  useMySubscription,
  useUnlockedContacts,
  useCreateSubscription,
  usePaySubscription,
  ApiError,
} from "@afritrade/hooks";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Badge,
  Button,
  Dropdown,
  FairUseBanner,
  EmptyState,
  SimulatedBadge,
} from "@afritrade/ui";

const CURRENCY_OPTIONS = [
  { value: "USD", label: "USD ($)" },
  { value: "NGN", label: "NGN (₦)" },
  { value: "ZAR", label: "ZAR (R)" },
  { value: "GHS", label: "GHS (GH₵)" },
  { value: "XOF", label: "XOF (CFA) — West African CFA Franc" },
];

export function SubscriptionsConsole() {
  const { data: plans = [], isLoading: plansLoading } = useActivePlans();
  const { data: subscription, isLoading: subLoading } = useMySubscription();
  const { data: unlockedContacts = [], isLoading: contactsLoading } =
    useUnlockedContacts();

  const createSubscriptionMutation = useCreateSubscription();
  const paySubscriptionMutation = usePaySubscription();

  const [selectedCurrency, setSelectedCurrency] = useState<string>("USD");
  const [processingPlanId, setProcessingPlanId] = useState<string | null>(null);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [checkoutSuccess, setCheckoutSuccess] = useState<string | null>(null);

  const currentPlanCode = subscription?.plan?.code ?? "FREE";
  const currentPlanName = subscription?.plan?.name ?? "Free Explorer";
  const currentStatus = subscription?.status ?? SubscriptionStatus.ACTIVE;

  const quotaTotal = subscription?.contactQuotaSnapshot ?? null;
  const remainingQuota = subscription?.remainingQuota ?? null;
  const unlocksUsed =
    typeof quotaTotal === "number" && typeof remainingQuota === "number"
      ? Math.max(0, quotaTotal - remainingQuota)
      : unlockedContacts.length;

  const dailyUsed = subscription?.dailyUnlocksUsed ?? 0;
  const dailyWarnAt = subscription?.dailyUnlockWarnAtSnapshot ?? 10;
  const dailyMonitorAt = subscription?.dailyUnlockMonitorAtSnapshot ?? 12;
  const dailyBlockAt = subscription?.dailyUnlockBlockAtSnapshot ?? 15;

  const quotaPercent =
    typeof quotaTotal === "number" && quotaTotal > 0
      ? Math.min(100, Math.round((unlocksUsed / quotaTotal) * 100))
      : 0;

  const dailyPercent =
    typeof dailyBlockAt === "number" && dailyBlockAt > 0
      ? Math.min(100, Math.round((dailyUsed / dailyBlockAt) * 100))
      : 0;

  const fairUseWarning =
    typeof dailyWarnAt === "number" && dailyUsed >= dailyWarnAt
      ? `You have used ${dailyUsed} of ${dailyBlockAt ?? "your"} daily contact unlocks. High-velocity activity is monitored under our Fair-Use Policy.`
      : null;

  async function handleSubscribePlan(plan: SubscriptionPlanDto) {
    setProcessingPlanId(plan.id);
    setCheckoutError(null);
    setCheckoutSuccess(null);

    try {
      const created = await createSubscriptionMutation.mutateAsync({
        planId: plan.id,
      });

      if (created.status === SubscriptionStatus.PENDING_PAYMENT) {
        await paySubscriptionMutation.mutateAsync(created.id);
      }

      setCheckoutSuccess(
        `Successfully activated ${plan.name} via simulated settlement (${selectedCurrency}).`,
      );
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        setCheckoutError(err.message);
      } else if (err instanceof Error) {
        setCheckoutError(err.message);
      } else {
        setCheckoutError("Unable to complete subscription upgrade.");
      }
    } finally {
      setProcessingPlanId(null);
    }
  }

  return (
    <div className="space-y-8">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-border">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-display font-extrabold text-2xl sm:text-3xl text-foreground tracking-tight">
              Subscriptions &amp; Contact Quotas
            </h1>
            <SimulatedBadge />
          </div>
          <p className="text-sm text-muted-foreground mt-1">
            Manage your annual trade tier, contact unlock credits, daily fair-use
            velocity thresholds, and unlocked B2B directory.
          </p>
        </div>

        <div className="w-44">
          <Dropdown
            id="subscription-currency-picker"
            label="Checkout Currency"
            value={selectedCurrency}
            onChange={(val) => setSelectedCurrency(val)}
            options={CURRENCY_OPTIONS}
            showSearch={false}
            size="sm"
          />
        </div>
      </div>

      {checkoutError && (
        <div
          role="alert"
          className="rounded-md border border-destructive/30 bg-destructive/10 p-4 text-xs font-medium text-destructive flex items-center gap-2.5"
        >
          <AlertCircle size={16} className="shrink-0" />
          <span>{checkoutError}</span>
        </div>
      )}

      {checkoutSuccess && (
        <div
          role="status"
          className="rounded-md border border-success/30 bg-success/10 p-4 text-xs font-medium text-foreground flex items-center gap-2.5"
        >
          <CheckCircle2 size={16} className="text-success shrink-0" />
          <span>{checkoutSuccess}</span>
        </div>
      )}

      {/* Fair-Use Banner */}
      <FairUseBanner
        fairUseWarning={fairUseWarning}
        dailyUnlocksUsed={dailyUsed}
        dailyUnlockBlockAt={dailyBlockAt}
        remainingQuota={remainingQuota}
      />

      {/* Current Subscription & Quota Meters Card */}
      <Card className="border border-border shadow-xs">
        <CardHeader className="pb-4 border-b border-border/60">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-md bg-primary/10 text-primary">
                <CreditCard size={20} />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <CardTitle className="text-lg font-bold">
                    {currentPlanName}
                  </CardTitle>
                  <Badge variant="primary" size="sm">
                    {currentPlanCode}
                  </Badge>
                  <Badge
                    variant={
                      currentStatus === SubscriptionStatus.ACTIVE
                        ? "success"
                        : "warning"
                    }
                    size="sm"
                  >
                    {currentStatus}
                  </Badge>
                </div>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {subscription?.endsAt
                    ? `Current billing period ends ${new Date(
                        subscription.endsAt,
                      ).toLocaleDateString("en-GB", {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                      })}`
                    : "Standard Free Tier — Upgrade to unlock verified counterparty contacts"}
                </p>
              </div>
            </div>

            {subscription?.priceSnapshot && (
              <div className="text-right">
                <span className="text-[11px] uppercase font-semibold tracking-wider text-muted-foreground block">
                  Active Plan Rate
                </span>
                <span className="font-mono font-bold text-base text-foreground tabular-nums">
                  {formatMinorMoney(
                    subscription.priceSnapshot.amountMinor,
                    subscription.priceSnapshot.currency,
                  )}
                </span>
              </div>
            )}
          </div>
        </CardHeader>

        <CardContent className="pt-6">
          {subLoading ? (
            <div className="h-24 animate-pulse bg-muted/40 rounded-md" />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Total Contact Unlock Quota Meter */}
              <div className="p-4 rounded-md border border-border bg-muted/20 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                    <Unlock size={14} className="text-primary" />
                    <span>Total Contact Unlock Quota</span>
                  </span>
                  <span className="font-mono font-bold text-sm text-foreground tabular-nums">
                    {quotaTotal === null
                      ? `${unlocksUsed} / Unlimited`
                      : `${unlocksUsed} / ${quotaTotal}`}
                  </span>
                </div>

                <div className="h-2.5 w-full rounded-full bg-muted overflow-hidden">
                  <div
                    className="h-full bg-primary transition-all"
                    style={{
                      width: quotaTotal === null ? "20%" : `${quotaPercent}%`,
                    }}
                  />
                </div>

                <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                  <span>
                    {quotaTotal === null
                      ? "Unlimited annual contact unlocks active"
                      : `${remainingQuota ?? 0} credits remaining in period`}
                  </span>
                  <span>1 bid = 1 auto-unlock credit</span>
                </div>
              </div>

              {/* 3-Stage Daily Fair-Use Meter */}
              <div className="p-4 rounded-md border border-border bg-muted/20 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                    <Zap size={14} className="text-accent" />
                    <span>3-Stage Daily Fair-Use Meter</span>
                  </span>
                  <span className="font-mono font-bold text-sm text-foreground tabular-nums">
                    {dailyBlockAt !== null
                      ? `${dailyUsed} / ${dailyBlockAt}`
                      : `${dailyUsed} today`}
                  </span>
                </div>

                <div className="h-2.5 w-full rounded-full bg-muted overflow-hidden">
                  <div
                    className={`h-full transition-all ${
                      dailyBlockAt && dailyUsed >= dailyBlockAt
                        ? "bg-destructive"
                        : dailyWarnAt && dailyUsed >= dailyWarnAt
                          ? "bg-warning"
                          : "bg-success"
                    }`}
                    style={{ width: `${dailyPercent}%` }}
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-muted-foreground tabular-nums">
                  <span>Warn: {dailyWarnAt ?? "—"}</span>
                  <span>Monitor: {dailyMonitorAt ?? "—"}</span>
                  <span>Block: {dailyBlockAt ?? "—"}</span>
                </div>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Available Plans Grid */}
      <section className="space-y-4" aria-label="Available Subscription Plans">
        <div>
          <h2 className="font-display font-bold text-lg text-foreground">
            Available Annual Trade Plans
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Select a plan to activate immediately via one-click simulated
            settlement.
          </p>
        </div>

        {plansLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {Array.from({ length: 3 }).map((_, idx) => (
              <Card key={idx} className="h-72 animate-pulse bg-muted/40 p-6" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {plans.map((plan) => {
              const isCurrentPlan =
                subscription?.planId === plan.id &&
                subscription?.status === SubscriptionStatus.ACTIVE;
              const isProcessing = processingPlanId === plan.id;

              return (
                <Card
                  key={plan.id}
                  variant={isCurrentPlan ? "selected" : "default"}
                  className="p-6 flex flex-col justify-between space-y-6"
                >
                  <div className="space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <Badge
                        variant={
                          plan.code === "PREMIUM"
                            ? "primary"
                            : plan.code === "BASIC"
                              ? "success"
                              : "outline"
                        }
                        size="sm"
                        icon={<Sparkles size={12} />}
                      >
                        {plan.code}
                      </Badge>
                      {plan.searchBoost > 0 && (
                        <span className="text-[11px] font-mono font-semibold text-primary">
                          +{plan.searchBoost}% Search Boost
                        </span>
                      )}
                    </div>

                    <div>
                      <h3 className="font-display font-bold text-xl text-foreground">
                        {plan.name}
                      </h3>
                      {plan.description && (
                        <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
                          {plan.description}
                        </p>
                      )}
                    </div>

                    <div className="pt-2 border-t border-border/60">
                      <span className="font-display font-extrabold text-2xl text-foreground tabular-nums">
                        {formatMinorMoney(
                          plan.price.amountMinor,
                          plan.price.currency,
                        )}
                      </span>
                      <span className="text-xs text-muted-foreground ml-1">
                        {plan.durationDays
                          ? `/ ${plan.durationDays} days`
                          : "/ forever"}
                      </span>
                    </div>

                    <ul className="space-y-2 text-xs text-muted-foreground pt-2">
                      <li className="flex items-center gap-2">
                        <CheckCircle2 size={14} className="text-success shrink-0" />
                        <span>
                          Contact Unlock Quota:{" "}
                          <strong className="text-foreground">
                            {plan.contactQuota === null
                              ? "Unlimited"
                              : `${plan.contactQuota} contacts`}
                          </strong>
                        </span>
                      </li>
                      <li className="flex items-center gap-2">
                        <CheckCircle2 size={14} className="text-success shrink-0" />
                        <span>
                          Daily Fair-Use Cap:{" "}
                          <strong className="text-foreground">
                            {plan.dailyUnlockBlockAt ?? 0} / day
                          </strong>
                        </span>
                      </li>
                      <li className="flex items-center gap-2">
                        <CheckCircle2 size={14} className="text-success shrink-0" />
                        <span>
                          Directory Search Boost:{" "}
                          <strong className="text-foreground">
                            +{plan.searchBoost} pts
                          </strong>
                        </span>
                      </li>
                    </ul>
                  </div>

                  <Button
                    type="button"
                    variant={isCurrentPlan ? "outline" : "primary"}
                    size="sm"
                    disabled={isCurrentPlan || isProcessing}
                    isLoading={isProcessing}
                    onClick={() => handleSubscribePlan(plan)}
                    className="w-full"
                  >
                    {isCurrentPlan
                      ? "Current Active Plan"
                      : `Subscribe / Upgrade to ${plan.name}`}
                  </Button>
                </Card>
              );
            })}
          </div>
        )}
      </section>

      {/* Unlocked Contacts Directory */}
      <section className="space-y-4" aria-label="Unlocked Contacts Directory">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-display font-bold text-lg text-foreground">
              Unlocked Counterparty Contacts ({unlockedContacts.length})
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Verified suppliers and buyers unlocked via direct credits or
              submitted competitive bids.
            </p>
          </div>
        </div>

        {contactsLoading ? (
          <Card className="p-8 animate-pulse bg-muted/40 h-40" />
        ) : unlockedContacts.length === 0 ? (
          <EmptyState
            title="No unlocked contacts yet"
            description="When you unlock a supplier on a product listing or submit a bid on a buyer's requirement, their verified contact details will appear here."
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {unlockedContacts.map((contact) => (
              <Card
                key={contact.id}
                className="p-5 border border-border bg-card space-y-3"
              >
                <div className="flex items-start justify-between gap-2 pb-2.5 border-b border-border/60">
                  <div className="flex items-center gap-2.5">
                    <div className="p-2 rounded-sm bg-primary/10 text-primary">
                      <Building2 size={16} />
                    </div>
                    <div>
                      <h3 className="font-display font-bold text-sm text-foreground">
                        {contact.businessName || contact.fullName}
                      </h3>
                      <p className="text-xs text-muted-foreground">
                        {contact.fullName}
                      </p>
                    </div>
                  </div>

                  <Badge variant="outline" size="sm">
                    {contact.sourceType}
                  </Badge>
                </div>

                <div className="space-y-1.5 text-xs">
                  <div className="flex items-center gap-2 text-foreground">
                    <Mail size={13} className="text-primary shrink-0" />
                    <span className="font-mono">
                      {contact.businessEmail || contact.email}
                    </span>
                  </div>

                  {(contact.contactPhone || contact.phone) && (
                    <div className="flex items-center gap-2 text-foreground">
                      <Phone size={13} className="text-primary shrink-0" />
                      <span className="font-mono">
                        {contact.contactPhone || contact.phone}
                      </span>
                    </div>
                  )}

                  {contact.businessAddress && (
                    <div className="flex items-center gap-2 text-muted-foreground">
                      <MapPin size={13} className="text-primary shrink-0" />
                      <span>{contact.businessAddress}</span>
                    </div>
                  )}
                </div>

                <div className="pt-2 border-t border-border/50 flex items-center justify-between text-[11px] text-muted-foreground">
                  <span className="inline-flex items-center gap-1">
                    <ShieldCheck size={12} className="text-success" />
                    <span>Verified Counterparty</span>
                  </span>
                  <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                    <Clock size={11} />
                    <span>
                      Unlocked{" "}
                      {new Date(contact.unlockedAt).toLocaleDateString()}
                    </span>
                  </span>
                </div>
              </Card>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
