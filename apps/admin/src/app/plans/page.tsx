"use client";

import React, { useState } from "react";
import {
  CreditCard,
  Plus,
  Edit3,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  ShieldAlert,
  Sparkles,
  Infinity as InfinityIcon,
  Calendar,
} from "lucide-react";
import {
  CreateSubscriptionPlanSchema,
  UpdateSubscriptionPlanSchema,
  Role,
  bigintToSafeInt,
  decimalStringToMinor,
  formatMinorMoney,
  minorToDecimalString,
  type SubscriptionPlanDto,
} from "@afritrade/shared";
import {
  useAdminPlans,
  useCreatePlan,
  useUpdatePlan,
  useCurrencies,
  ApiError,
} from "@afritrade/hooks";
import {
  RequireAdmin,
  Card,
  Button,
  Badge,
  Input,
  Textarea,
  Dropdown,
  Modal,
  EmptyState,
  type DropdownOption,
} from "@afritrade/ui";

type PlanWithCompat = SubscriptionPlanDto & {
  priceMinor?: number | bigint;
  currency?: string;
  unlockQuota?: number | null;
  tier?: string;
};

const TIER_PRESET_OPTIONS: DropdownOption<string>[] = [
  { value: "FREE", label: "FREE — Starter Tier ($0, 0 Contact Unlocks)" },
  {
    value: "BASIC",
    label: "BASIC — Standard Tier ($50/yr, 5 Contact Unlocks)",
  },
  {
    value: "PREMIUM",
    label: "PREMIUM — Unlimited Fair-Use Tier ($100/yr, Unlimited Unlocks)",
  },
  { value: "CUSTOM", label: "CUSTOM — Custom Enterprise / Promotional Tier" },
];

const TARGET_ROLE_OPTIONS: DropdownOption<string>[] = [
  { value: "ALL", label: "All Roles (BUYER, SUPPLIER, LOGISTICS)" },
  { value: Role.BUYER, label: "BUYER Only" },
  { value: Role.SUPPLIER, label: "SUPPLIER Only" },
  { value: Role.LOGISTICS, label: "LOGISTICS Only" },
];

function resolvePlanPrice(plan: PlanWithCompat): {
  amountMinor: number;
  currency: string;
} {
  if (plan.price && typeof plan.price.amountMinor === "number") {
    return {
      amountMinor: plan.price.amountMinor,
      currency: plan.price.currency || "USD",
    };
  }
  const fallbackMinor =
    typeof plan.priceMinor === "bigint"
      ? bigintToSafeInt(plan.priceMinor)
      : typeof plan.priceMinor === "number"
        ? plan.priceMinor
        : 0;
  return {
    amountMinor: fallbackMinor,
    currency: plan.currency || "USD",
  };
}

function resolvePlanQuota(plan: PlanWithCompat): number | null {
  if (plan.contactQuota !== undefined) {
    return plan.contactQuota;
  }
  if (plan.unlockQuota !== undefined) {
    return plan.unlockQuota;
  }
  return null;
}

function getTierBadgeVariant(
  code: string,
): "default" | "primary" | "success" | "warning" | "outline" {
  const upper = code.toUpperCase();
  if (upper.includes("PREMIUM")) return "primary";
  if (upper.includes("BASIC")) return "success";
  if (upper.includes("FREE")) return "outline";
  return "warning";
}

export default function AdminPlansPage() {
  const { data: plans = [], isLoading, error, refetch } = useAdminPlans();
  const { data: currencies = [] } = useCurrencies();
  const createPlanMutation = useCreatePlan();
  const updatePlanMutation = useUpdatePlan();

  const [modalOpen, setModalOpen] = useState(false);
  const [editingPlan, setEditingPlan] = useState<PlanWithCompat | null>(null);

  // Form State
  const [tier, setTier] = useState<string>("BASIC");
  const [code, setCode] = useState<string>("");
  const [name, setName] = useState<string>("");
  const [description, setDescription] = useState<string>("");
  const [priceMajor, setPriceMajor] = useState<string>("50.00");
  const [currencyCode, setCurrencyCode] = useState<string>("USD");
  const [durationDays, setDurationDays] = useState<string>("365");
  const [unlimitedDuration, setUnlimitedDuration] = useState<boolean>(false);
  const [unlockQuota, setUnlockQuota] = useState<string>("5");
  const [unlimitedQuota, setUnlimitedQuota] = useState<boolean>(false);
  const [dailyUnlockWarnAt, setDailyUnlockWarnAt] = useState<string>("");
  const [dailyUnlockMonitorAt, setDailyUnlockMonitorAt] = useState<string>("");
  const [dailyUnlockBlockAt, setDailyUnlockBlockAt] = useState<string>("3");
  const [targetRole, setTargetRole] = useState<string>("ALL");
  const [searchBoost, setSearchBoost] = useState<string>("10");
  const [sortOrder, setSortOrder] = useState<string>("1");
  const [isActive, setIsActive] = useState<boolean>(true);

  const [formError, setFormError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const currencyOptions: DropdownOption<string>[] =
    currencies.length > 0
      ? currencies.map((c) => ({
          value: c.code,
          label: `${c.code}${c.isLive ? " (Live)" : " (Simulated)"}`,
        }))
      : [
          { value: "USD", label: "USD" },
          { value: "NGN", label: "NGN" },
          { value: "ZAR", label: "ZAR" },
          { value: "GHS", label: "GHS" },
          { value: "XOF", label: "XOF" },
        ];

  function openCreateModal() {
    setEditingPlan(null);
    setTier("CUSTOM");
    setCode("");
    setName("");
    setDescription("");
    setPriceMajor("50.00");
    setCurrencyCode("USD");
    setDurationDays("365");
    setUnlimitedDuration(false);
    setUnlockQuota("5");
    setUnlimitedQuota(false);
    setDailyUnlockWarnAt("10");
    setDailyUnlockMonitorAt("15");
    setDailyUnlockBlockAt("20");
    setTargetRole("ALL");
    setSearchBoost("10");
    setSortOrder(String(plans.length + 1));
    setIsActive(true);
    setFormError(null);
    setModalOpen(true);
  }

  function openEditModal(plan: PlanWithCompat) {
    const resolvedPrice = resolvePlanPrice(plan);
    const resolvedQuota = resolvePlanQuota(plan);
    const detectedTier =
      plan.code === "FREE" || plan.code === "BASIC" || plan.code === "PREMIUM"
        ? plan.code
        : "CUSTOM";

    setEditingPlan(plan);
    setTier(detectedTier);
    setCode(plan.code);
    setName(plan.name);
    setDescription(plan.description ?? "");
    setPriceMajor(minorToDecimalString(resolvedPrice.amountMinor, 2));
    setCurrencyCode(resolvedPrice.currency);
    setUnlimitedDuration(plan.durationDays === null);
    setDurationDays(
      plan.durationDays !== null ? String(plan.durationDays) : "",
    );
    setUnlimitedQuota(resolvedQuota === null);
    setUnlockQuota(resolvedQuota !== null ? String(resolvedQuota) : "");
    setDailyUnlockWarnAt(
      plan.dailyUnlockWarnAt !== null && plan.dailyUnlockWarnAt !== undefined
        ? String(plan.dailyUnlockWarnAt)
        : "",
    );
    setDailyUnlockMonitorAt(
      plan.dailyUnlockMonitorAt !== null &&
        plan.dailyUnlockMonitorAt !== undefined
        ? String(plan.dailyUnlockMonitorAt)
        : "",
    );
    setDailyUnlockBlockAt(
      plan.dailyUnlockBlockAt !== null && plan.dailyUnlockBlockAt !== undefined
        ? String(plan.dailyUnlockBlockAt)
        : "0",
    );
    setTargetRole(plan.role ?? "ALL");
    setSearchBoost(String(plan.searchBoost ?? 0));
    setSortOrder(String(plan.sortOrder ?? 0));
    setIsActive(plan.isActive);
    setFormError(null);
    setModalOpen(true);
  }

  function handleTierPresetChange(nextTier: string) {
    setTier(nextTier);
    if (!editingPlan) {
      if (nextTier === "FREE") {
        setCode("FREE");
        setName("Free");
        setPriceMajor("0.00");
        setUnlimitedDuration(true);
        setDurationDays("");
        setUnlimitedQuota(false);
        setUnlockQuota("0");
        setDailyUnlockWarnAt("");
        setDailyUnlockMonitorAt("");
        setDailyUnlockBlockAt("0");
        setSearchBoost("0");
      } else if (nextTier === "BASIC") {
        setCode("BASIC");
        setName("Basic");
        setPriceMajor("50.00");
        setUnlimitedDuration(false);
        setDurationDays("365");
        setUnlimitedQuota(false);
        setUnlockQuota("5");
        setDailyUnlockWarnAt("");
        setDailyUnlockMonitorAt("");
        setDailyUnlockBlockAt("3");
        setSearchBoost("10");
      } else if (nextTier === "PREMIUM") {
        setCode("PREMIUM");
        setName("Premium");
        setPriceMajor("100.00");
        setUnlimitedDuration(false);
        setDurationDays("365");
        setUnlimitedQuota(true);
        setUnlockQuota("");
        setDailyUnlockWarnAt("10");
        setDailyUnlockMonitorAt("15");
        setDailyUnlockBlockAt("20");
        setSearchBoost("25");
      }
    }
  }

  async function handleSavePlan(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    setStatusMessage(null);

    let amountMinor: number;
    try {
      const minorBig = decimalStringToMinor(priceMajor.trim() || "0", 2);
      amountMinor = bigintToSafeInt(minorBig);
    } catch (err: unknown) {
      setFormError(
        err instanceof Error
          ? err.message
          : "Price must be a valid decimal amount (e.g. 50.00).",
      );
      return;
    }

    const parsedDuration = unlimitedDuration
      ? null
      : durationDays.trim() === ""
        ? null
        : Number(durationDays);
    const parsedQuota = unlimitedQuota
      ? null
      : unlockQuota.trim() === ""
        ? 0
        : Number(unlockQuota);
    const parsedWarn =
      dailyUnlockWarnAt.trim() === "" ? null : Number(dailyUnlockWarnAt);
    const parsedMonitor =
      dailyUnlockMonitorAt.trim() === "" ? null : Number(dailyUnlockMonitorAt);
    const parsedBlock =
      dailyUnlockBlockAt.trim() === "" ? null : Number(dailyUnlockBlockAt);

    const candidatePayload = {
      code: code.trim().toUpperCase(),
      name: name.trim(),
      description: description.trim() ? description.trim() : null,
      role: targetRole === "ALL" ? null : (targetRole as Role),
      price: {
        amountMinor,
        currency: currencyCode.trim().toUpperCase(),
      },
      durationDays: parsedDuration,
      contactQuota: parsedQuota,
      dailyUnlockWarnAt: parsedWarn,
      dailyUnlockMonitorAt: parsedMonitor,
      dailyUnlockBlockAt: parsedBlock,
      searchBoost: Number(searchBoost) || 0,
      sortOrder: Number(sortOrder) || 0,
      isActive,
    };

    try {
      if (editingPlan) {
        const parsed = UpdateSubscriptionPlanSchema.safeParse(candidatePayload);
        if (!parsed.success) {
          setFormError(
            parsed.error.issues[0]?.message ||
              "Invalid subscription plan configuration.",
          );
          return;
        }
        await updatePlanMutation.mutateAsync({
          id: editingPlan.id,
          input: parsed.data,
        });
        setStatusMessage(
          `Subscription plan "${candidatePayload.code}" updated and logged to AdminAuditLog.`,
        );
      } else {
        const parsed = CreateSubscriptionPlanSchema.safeParse(candidatePayload);
        if (!parsed.success) {
          setFormError(
            parsed.error.issues[0]?.message ||
              "Invalid subscription plan configuration.",
          );
          return;
        }
        await createPlanMutation.mutateAsync(parsed.data);
        setStatusMessage(
          `Subscription plan "${candidatePayload.code}" created and logged to AdminAuditLog.`,
        );
      }
      setModalOpen(false);
    } catch (err: unknown) {
      setFormError(
        err instanceof ApiError || err instanceof Error
          ? err.message
          : "Failed to save subscription plan.",
      );
    }
  }

  return (
    <RequireAdmin>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-border">
          <div>
            <div className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-secondary text-secondary-foreground border border-border text-xs font-semibold mb-2">
              <CreditCard size={14} className="text-primary" />
              <span>Monetization &amp; Fair-Use Governance</span>
            </div>
            <h1 className="font-display font-extrabold text-2xl sm:text-3xl text-foreground">
              Subscription Plans
            </h1>
            <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
              Manage FREE, BASIC, PREMIUM, and custom tiers, total contact
              unlock quotas, and 3-stage daily fair-use thresholds.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => refetch()}
              leftIcon={<RefreshCw size={14} />}
            >
              Refresh
            </Button>
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={openCreateModal}
              leftIcon={<Plus size={15} />}
            >
              Create Plan
            </Button>
          </div>
        </div>

        {statusMessage && (
          <div
            role="status"
            className="p-3.5 rounded-md border border-success/30 bg-success/10 text-success text-xs font-medium flex items-center gap-2"
          >
            <CheckCircle2 size={16} className="shrink-0" />
            <span>{statusMessage}</span>
          </div>
        )}

        {error && (
          <Card className="p-4 border-destructive/30 bg-destructive/10 text-destructive text-xs flex items-center gap-2">
            <AlertCircle size={16} className="shrink-0" />
            <span>
              Failed to load subscription plans:{" "}
              {error instanceof Error ? error.message : "Network error"}
            </span>
          </Card>
        )}

        {isLoading ? (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 animate-pulse">
            {Array.from({ length: 3 }).map((_, idx) => (
              <div key={idx} className="h-72 rounded-lg bg-muted" />
            ))}
          </div>
        ) : plans.length === 0 ? (
          <EmptyState
            title="No Subscription Plans Found"
            description="Create your first subscription tier to configure contact unlock quotas and fair-use thresholds."
            action={
              <Button size="sm" onClick={openCreateModal}>
                Create First Plan
              </Button>
            }
          />
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {(plans as PlanWithCompat[]).map((plan) => {
              const resolvedPrice = resolvePlanPrice(plan);
              const resolvedQuota = resolvePlanQuota(plan);
              const formattedPrice = formatMinorMoney(
                resolvedPrice.amountMinor,
                resolvedPrice.currency,
              );

              return (
                <Card
                  key={plan.id}
                  className="p-6 bg-card border-border flex flex-col justify-between gap-5"
                >
                  <div className="space-y-4">
                    <div className="flex items-start justify-between gap-2">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge
                            variant={getTierBadgeVariant(plan.code)}
                            size="sm"
                          >
                            {plan.tier || plan.code}
                          </Badge>
                          <code className="text-xs font-mono text-muted-foreground">
                            {plan.code}
                          </code>
                        </div>
                        <h2 className="font-display font-extrabold text-xl text-foreground">
                          {plan.name}
                        </h2>
                      </div>

                      <Badge
                        variant={plan.isActive ? "success" : "outline"}
                        size="sm"
                      >
                        {plan.isActive ? "Active" : "Inactive"}
                      </Badge>
                    </div>

                    <div className="flex items-baseline gap-1.5">
                      <span className="font-display font-extrabold text-2xl text-foreground tabular-nums">
                        {formattedPrice}
                      </span>
                      <span className="text-xs text-muted-foreground font-mono">
                        {plan.durationDays
                          ? `/ ${plan.durationDays} days`
                          : "/ No Expiry (Perpetual)"}
                      </span>
                    </div>

                    {plan.description && (
                      <p className="text-xs text-muted-foreground leading-relaxed">
                        {plan.description}
                      </p>
                    )}

                    {/* Quota & Search Boost */}
                    <div className="p-3.5 rounded-md border border-border bg-muted/30 space-y-2 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="text-muted-foreground font-medium">
                          Total Contact Unlock Quota
                        </span>
                        <span className="font-mono font-bold text-foreground inline-flex items-center gap-1 tabular-nums">
                          {resolvedQuota === null ? (
                            <>
                              <InfinityIcon
                                size={14}
                                className="text-primary"
                              />
                              <span>Unlimited</span>
                            </>
                          ) : (
                            `${resolvedQuota} unlocks`
                          )}
                        </span>
                      </div>

                      <div className="flex items-center justify-between">
                        <span className="text-muted-foreground font-medium">
                          Billing Period
                        </span>
                        <span className="font-mono font-semibold text-foreground inline-flex items-center gap-1 tabular-nums">
                          <Calendar size={12} />
                          <span>
                            {plan.durationDays
                              ? `${plan.durationDays} days`
                              : "Unlimited"}
                          </span>
                        </span>
                      </div>

                      <div className="flex items-center justify-between">
                        <span className="text-muted-foreground font-medium">
                          Search Ranking Boost
                        </span>
                        <span className="font-mono font-semibold text-primary inline-flex items-center gap-1 tabular-nums">
                          <Sparkles size={12} />
                          <span>+{plan.searchBoost} pts</span>
                        </span>
                      </div>

                      <div className="flex items-center justify-between">
                        <span className="text-muted-foreground font-medium">
                          Target Account Role
                        </span>
                        <span className="font-mono font-semibold text-foreground">
                          {plan.role ?? "All Roles"}
                        </span>
                      </div>
                    </div>

                    {/* 3-Stage Daily Fair-Use Thresholds */}
                    <div className="p-3.5 rounded-md border border-border bg-background space-y-2 text-xs">
                      <div className="flex items-center gap-1.5 font-bold text-foreground text-[11px] uppercase tracking-wider">
                        <ShieldAlert size={13} className="text-warning" />
                        <span>3-Stage Daily Fair-Use Thresholds (24h)</span>
                      </div>
                      <div className="grid grid-cols-3 gap-2 pt-1 text-center font-mono tabular-nums">
                        <div className="p-2 rounded bg-warning/10 border border-warning/30">
                          <span className="block text-[10px] text-muted-foreground uppercase">
                            1. Soft Warn
                          </span>
                          <strong className="text-xs text-foreground">
                            {plan.dailyUnlockWarnAt ?? "—"}/day
                          </strong>
                        </div>
                        <div className="p-2 rounded bg-accent/10 border border-accent/30">
                          <span className="block text-[10px] text-muted-foreground uppercase">
                            2. Admin Alert
                          </span>
                          <strong className="text-xs text-foreground">
                            {plan.dailyUnlockMonitorAt ?? "—"}/day
                          </strong>
                        </div>
                        <div className="p-2 rounded bg-destructive/10 border border-destructive/30">
                          <span className="block text-[10px] text-muted-foreground uppercase">
                            3. Hard Block
                          </span>
                          <strong className="text-xs text-foreground">
                            {plan.dailyUnlockBlockAt ?? "—"}/day
                          </strong>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-border/60 flex items-center justify-between">
                    <span className="text-[11px] font-mono text-muted-foreground tabular-nums">
                      Sort Order: #{plan.sortOrder}
                    </span>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      leftIcon={<Edit3 size={13} />}
                      onClick={() => openEditModal(plan)}
                    >
                      Edit Plan
                    </Button>
                  </div>
                </Card>
              );
            })}
          </div>
        )}

        {/* Create / Edit Plan Modal */}
        <Modal
          isOpen={modalOpen}
          onClose={() => setModalOpen(false)}
          title={
            editingPlan
              ? `Edit Subscription Plan (${editingPlan.code})`
              : "Create Subscription Plan"
          }
          description="Configure plan pricing in minor units, total contact unlock quota, and 3-stage daily fair-use thresholds."
        >
          <form onSubmit={handleSavePlan} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Dropdown<string>
                id="plan-tier-preset"
                label="Subscription Tier Preset"
                value={tier}
                onChange={handleTierPresetChange}
                options={TIER_PRESET_OPTIONS}
                showSearch={false}
              />

              <Dropdown<string>
                id="plan-target-role"
                label="Target Role Eligibility"
                value={targetRole}
                onChange={setTargetRole}
                options={TARGET_ROLE_OPTIONS}
                showSearch={false}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                id="plan-code"
                label="Plan Code (UPPERCASE_SNAKE)"
                placeholder="e.g. PREMIUM"
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                required
              />

              <Input
                id="plan-name"
                label="Display Name"
                placeholder="e.g. Premium Annual"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </div>

            <Textarea
              id="plan-description"
              label="Plan Description"
              placeholder="Describe the unlock entitlements and search boost benefits..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={2}
            />

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <Input
                id="plan-price-major"
                label="Price (Major Units, e.g. 50.00)"
                placeholder="50.00"
                value={priceMajor}
                onChange={(e) => setPriceMajor(e.target.value)}
                className="font-mono tabular-nums"
                required
              />

              <Dropdown<string>
                id="plan-currency"
                label="Currency"
                value={currencyCode}
                onChange={setCurrencyCode}
                options={currencyOptions}
                showSearch={false}
              />

              <div className="space-y-1.5">
                <Input
                  id="plan-duration-days"
                  label="Billing Period (Days)"
                  type="number"
                  min={1}
                  placeholder="365"
                  value={durationDays}
                  onChange={(e) => setDurationDays(e.target.value)}
                  disabled={unlimitedDuration}
                  className="font-mono tabular-nums"
                />
                <label className="inline-flex items-center gap-2 text-xs text-muted-foreground cursor-pointer">
                  <input
                    type="checkbox"
                    checked={unlimitedDuration}
                    onChange={(e) => {
                      setUnlimitedDuration(e.target.checked);
                      if (e.target.checked) setDurationDays("");
                    }}
                    className="rounded border-border text-primary"
                  />
                  <span>No Expiry (Null durationDays)</span>
                </label>
              </div>
            </div>

            {/* Total Contact Unlock Quota */}
            <div className="p-4 rounded-md border border-border bg-muted/20 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <span className="text-xs font-bold text-foreground">
                  Total Contact Unlock Quota
                </span>
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-primary cursor-pointer">
                  <input
                    type="checkbox"
                    checked={unlimitedQuota}
                    onChange={(e) => {
                      setUnlimitedQuota(e.target.checked);
                      if (e.target.checked) setUnlockQuota("");
                    }}
                    className="rounded border-border text-primary"
                  />
                  <span>Unlimited Total Quota</span>
                </label>
              </div>

              {!unlimitedQuota && (
                <Input
                  id="plan-unlock-quota"
                  label="Total Contact Unlocks Per Billing Period"
                  type="number"
                  min={0}
                  value={unlockQuota}
                  onChange={(e) => setUnlockQuota(e.target.value)}
                  className="font-mono tabular-nums"
                />
              )}
            </div>

            {/* 3-Stage Daily Fair-Use Thresholds */}
            <div className="p-4 rounded-md border border-border bg-muted/20 space-y-3">
              <div>
                <h4 className="text-xs font-bold text-foreground">
                  3-Stage Daily Fair-Use Thresholds (warn &lt; monitor &lt;
                  block)
                </h4>
                <p className="text-[11px] text-muted-foreground">
                  Leave Soft Warn or Admin Alert blank to disable that stage.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <Input
                  id="plan-daily-warn"
                  label="1. Soft Warn At (/day)"
                  type="number"
                  min={1}
                  placeholder="e.g. 10"
                  value={dailyUnlockWarnAt}
                  onChange={(e) => setDailyUnlockWarnAt(e.target.value)}
                  className="font-mono tabular-nums"
                />
                <Input
                  id="plan-daily-monitor"
                  label="2. Admin Alert At (/day)"
                  type="number"
                  min={1}
                  placeholder="e.g. 15"
                  value={dailyUnlockMonitorAt}
                  onChange={(e) => setDailyUnlockMonitorAt(e.target.value)}
                  className="font-mono tabular-nums"
                />
                <Input
                  id="plan-daily-block"
                  label="3. Hard Block At (/day)"
                  type="number"
                  min={0}
                  placeholder="e.g. 20"
                  value={dailyUnlockBlockAt}
                  onChange={(e) => setDailyUnlockBlockAt(e.target.value)}
                  className="font-mono tabular-nums"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-center">
              <Input
                id="plan-search-boost"
                label="Search Boost Points"
                type="number"
                min={0}
                value={searchBoost}
                onChange={(e) => setSearchBoost(e.target.value)}
                className="font-mono tabular-nums"
              />
              <Input
                id="plan-sort-order"
                label="Display Sort Order"
                type="number"
                min={0}
                value={sortOrder}
                onChange={(e) => setSortOrder(e.target.value)}
                className="font-mono tabular-nums"
              />
              <label className="inline-flex items-center gap-2 text-xs font-bold text-foreground cursor-pointer pt-5">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="h-4 w-4 rounded border-border text-primary"
                />
                <span>Plan is Active (`isActive`)</span>
              </label>
            </div>

            {formError && (
              <div
                role="alert"
                className="p-3 rounded border border-destructive/30 bg-destructive/10 text-destructive text-xs flex items-center gap-2"
              >
                <AlertCircle size={14} className="shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            <div className="flex items-center justify-end gap-3 pt-4 border-t border-border">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setModalOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant="primary"
                size="sm"
                isLoading={
                  createPlanMutation.isPending || updatePlanMutation.isPending
                }
              >
                {editingPlan ? "Save Plan Changes" : "Create Subscription Plan"}
              </Button>
            </div>
          </form>
        </Modal>
      </div>
    </RequireAdmin>
  );
}
