"use client";

import React, { useState, useEffect } from "react";
import {
  Sliders,
  Save,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Clock,
  ShieldCheck,
} from "lucide-react";
import {
  PLATFORM_SETTING_DEFAULTS,
  PLATFORM_SETTING_SCHEMAS,
  UpdatePlatformSettingSchema,
  type PlatformSettingDto,
  type PlatformSettingKey,
} from "@afritrade/shared";
import {
  useAdminSettings,
  useUpdateAdminSetting,
  ApiError,
} from "@afritrade/hooks";
import {
  RequireAdmin,
  Card,
  Button,
  Badge,
  Input,
  EmptyState,
} from "@afritrade/ui";

const SETTING_METADATA: Record<
  string,
  {
    label: string;
    unit: string;
    category: string;
    defaultDesc: string;
    min: number;
    max: number;
  }
> = {
  "bids.validity_days": {
    label: "Bid Validity Duration",
    unit: "days",
    category: "Bidding & RFQs",
    defaultDesc:
      "Number of days a submitted supplier bid remains valid before expiring.",
    min: 1,
    max: 90,
  },
  "bids.expiry_days": {
    label: "Bid Expiry Days",
    unit: "days",
    category: "Bidding & RFQs",
    defaultDesc:
      "Number of days a submitted supplier bid remains valid before expiring.",
    min: 1,
    max: 90,
  },
  "logistics.assignment_window_hours": {
    label: "Seller Carrier Selection Window",
    unit: "hours",
    category: "Logistics & Fulfilment",
    defaultDesc:
      "Hours allowed for a seller to assign a logistics provider before admin intervention.",
    min: 1,
    max: 720,
  },
  "logistics.seller_selection_window_hours": {
    label: "Seller Carrier Selection Window",
    unit: "hours",
    category: "Logistics & Fulfilment",
    defaultDesc:
      "Hours allowed for a seller to assign a logistics provider before admin intervention.",
    min: 1,
    max: 720,
  },
  "trust.trusted_min_approved_posts": {
    label: "Trusted Tier Auto-Graduation Threshold",
    unit: "approved posts",
    category: "Trust & Verification",
    defaultDesc:
      "Minimum approved posts required before a verified user auto-graduates to TRUSTED.",
    min: 1,
    max: 100,
  },
  "trust.demote_on_confirmed_reports": {
    label: "Trust Demotion Violation Threshold",
    unit: "confirmed reports",
    category: "Trust & Verification",
    defaultDesc:
      "Confirmed abuse or moderation reports threshold that demotes a TRUSTED user.",
    min: 1,
    max: 100,
  },
  "requirements.default_expiry_days": {
    label: "Requirement Default Expiry",
    unit: "days",
    category: "Bidding & RFQs",
    defaultDesc:
      "Default number of days a published buyer requirement stays open before expiring.",
    min: 1,
    max: 180,
  },
  "requirements.expiry_days": {
    label: "Requirement Expiry Days",
    unit: "days",
    category: "Bidding & RFQs",
    defaultDesc:
      "Default number of days a published buyer requirement stays open before expiring.",
    min: 1,
    max: 180,
  },
  "requirements.expiry_warning_days_before": {
    label: "Requirement Expiry Reminder Window",
    unit: "days before expiry",
    category: "Bidding & RFQs",
    defaultDesc:
      "Days before requirement expiry when daily renewal reminder notifications begin.",
    min: 1,
    max: 30,
  },
  "requirements.expiry_warn_days": {
    label: "Requirement Expiry Warning Window",
    unit: "days before expiry",
    category: "Bidding & RFQs",
    defaultDesc:
      "Days before requirement expiry when daily renewal reminder notifications begin.",
    min: 1,
    max: 30,
  },
  "media.max_images_per_post": {
    label: "Max Images Per Listing / Post",
    unit: "images",
    category: "Media & Storage",
    defaultDesc:
      "Maximum number of images permitted per product listing, requirement, or bid.",
    min: 1,
    max: 20,
  },
  "media.max_file_mb": {
    label: "Max Image Upload Size",
    unit: "MB",
    category: "Media & Storage",
    defaultDesc:
      "Maximum upload file size in megabytes (MB) for media assets.",
    min: 1,
    max: 25,
  },
  "media.max_file_size_mb": {
    label: "Max Image Upload Size",
    unit: "MB",
    category: "Media & Storage",
    defaultDesc:
      "Maximum upload file size in megabytes (MB) for media assets.",
    min: 1,
    max: 25,
  },
  "tickets.first_response_hours": {
    label: "Support Ticket First-Response SLA",
    unit: "hours",
    category: "Support & SLA",
    defaultDesc:
      "Target SLA hours for an admin first response on an open support ticket.",
    min: 1,
    max: 168,
  },
  "tickets.first_response_sla_hours": {
    label: "Support Ticket First-Response SLA",
    unit: "hours",
    category: "Support & SLA",
    defaultDesc:
      "Target SLA hours for an admin first response on an open support ticket.",
    min: 1,
    max: 168,
  },
  "tickets.resolution_hours": {
    label: "Support Ticket Resolution SLA",
    unit: "hours",
    category: "Support & SLA",
    defaultDesc:
      "Target SLA hours for resolving an open support ticket.",
    min: 1,
    max: 720,
  },
  "tickets.resolution_sla_hours": {
    label: "Support Ticket Resolution SLA",
    unit: "hours",
    category: "Support & SLA",
    defaultDesc:
      "Target SLA hours for resolving an open support ticket.",
    min: 1,
    max: 720,
  },
};

function getSettingDisplayValue(setting: PlatformSettingDto): string {
  const raw =
    setting.valueJson !== undefined
      ? setting.valueJson
      : (setting as unknown as { value?: unknown }).value;
  if (typeof raw === "number" || typeof raw === "string") {
    return String(raw);
  }
  return JSON.stringify(raw ?? "");
}

export default function AdminSettingsPage() {
  const { data: settings = [], isLoading, error, refetch } = useAdminSettings();
  const updateSettingMutation = useUpdateAdminSetting();

  const [draftValues, setDraftValues] = useState<Record<string, string>>({});
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [fieldSuccess, setFieldSuccess] = useState<Record<string, string>>({});

  useEffect(() => {
    if (settings && settings.length > 0) {
      setDraftValues((prev) => {
        const next = { ...prev };
        for (const item of settings) {
          if (next[item.key] === undefined) {
            next[item.key] = getSettingDisplayValue(item);
          }
        }
        return next;
      });
    }
  }, [settings]);

  function handleDraftChange(key: string, value: string) {
    setDraftValues((prev) => ({ ...prev, [key]: value }));
    setFieldErrors((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
    setFieldSuccess((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
  }

  async function handleSaveSetting(setting: PlatformSettingDto) {
    const key = setting.key as PlatformSettingKey;
    const rawStr = (draftValues[key] ?? getSettingDisplayValue(setting)).trim();

    setFieldErrors((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
    setFieldSuccess((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });

    const parsedNum = Number(rawStr);
    const candidateValue =
      rawStr !== "" && !Number.isNaN(parsedNum) ? parsedNum : rawStr;

    const validation = UpdatePlatformSettingSchema.safeParse({
      key,
      valueJson: candidateValue,
    });

    if (!validation.success) {
      const firstIssue = validation.error.issues[0];
      setFieldErrors((prev) => ({
        ...prev,
        [key]:
          firstIssue?.message ||
          `Invalid value for ${key}. Please enter a valid integer within range.`,
      }));
      return;
    }

    // Secondary schema check against PLATFORM_SETTING_SCHEMAS if registered
    const specificSchema = PLATFORM_SETTING_SCHEMAS[key];
    if (specificSchema) {
      const specificCheck = specificSchema.safeParse(candidateValue);
      if (!specificCheck.success) {
        setFieldErrors((prev) => ({
          ...prev,
          [key]:
            specificCheck.error.issues[0]?.message ||
            `Value out of range for ${key}.`,
        }));
        return;
      }
    }

    setSavingKey(key);
    try {
      await updateSettingMutation.mutateAsync(validation.data);
      setFieldSuccess((prev) => ({
        ...prev,
        [key]: `Saved (${String(validation.data.valueJson)}) and logged to AdminAuditLog.`,
      }));
    } catch (err: unknown) {
      const message =
        err instanceof ApiError || err instanceof Error
          ? err.message
          : "Failed to update platform setting.";
      setFieldErrors((prev) => ({ ...prev, [key]: message }));
    } finally {
      setSavingKey(null);
    }
  }

  return (
    <RequireAdmin>
      <div className="space-y-6">
        {/* Page Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-border">
          <div>
            <div className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-secondary text-secondary-foreground border border-border text-xs font-semibold mb-2">
              <Sliders size={14} className="text-primary" />
              <span>Operations Governance · Dynamic Configuration</span>
            </div>
            <h1 className="font-display font-extrabold text-2xl sm:text-3xl text-foreground">
              Platform Settings
            </h1>
            <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
              Configure database-backed operational SLAs, expiry windows, trust
              graduation thresholds, and media limits without code redeploys.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Badge
              variant="outline"
              size="sm"
              icon={<ShieldCheck size={12} />}
            >
              Audited Changes
            </Badge>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => refetch()}
              leftIcon={<RefreshCw size={14} />}
            >
              Refresh
            </Button>
          </div>
        </div>

        {error && (
          <Card className="p-4 border-destructive/30 bg-destructive/10 text-destructive text-xs flex items-center gap-2">
            <AlertCircle size={16} className="shrink-0" />
            <span>
              Failed to load platform settings:{" "}
              {error instanceof Error ? error.message : "Network error"}
            </span>
          </Card>
        )}

        {isLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 animate-pulse">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div key={idx} className="h-44 rounded-lg bg-muted" />
            ))}
          </div>
        ) : settings.length === 0 ? (
          <EmptyState
            title="No Platform Settings Configured"
            description="No dynamic settings rows were returned from the database."
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {settings.map((setting) => {
              const meta = SETTING_METADATA[setting.key];
              const currentDraft =
                draftValues[setting.key] ?? getSettingDisplayValue(setting);
              const defaultVal =
                PLATFORM_SETTING_DEFAULTS[setting.key as PlatformSettingKey];
              const errorMsg = fieldErrors[setting.key];
              const successMsg = fieldSuccess[setting.key];
              const updatedBy =
                setting.updatedById ??
                (setting as unknown as { updatedBy?: string | null }).updatedBy;

              return (
                <Card
                  key={setting.id || setting.key}
                  className="p-5 bg-card border-border flex flex-col justify-between gap-4"
                >
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <code className="text-xs font-mono font-bold px-2 py-0.5 rounded bg-primary/10 text-primary border border-primary/20">
                        {setting.key}
                      </code>
                      {meta?.category && (
                        <Badge variant="outline" size="sm">
                          {meta.category}
                        </Badge>
                      )}
                    </div>

                    {meta?.label && (
                      <h2 className="font-display font-bold text-base text-foreground">
                        {meta.label}
                      </h2>
                    )}

                    <p className="text-xs text-muted-foreground leading-relaxed">
                      {setting.description || meta?.defaultDesc || "Platform operational parameter."}
                    </p>
                  </div>

                  <div className="space-y-3 pt-2 border-t border-border/60">
                    <div className="flex flex-col sm:flex-row sm:items-end gap-3">
                      <div className="flex-1">
                        <Input
                          id={`setting-input-${setting.key}`}
                          aria-label={`Value for ${setting.key}`}
                          label={
                            meta
                              ? `Configured Value (${meta.unit}, range ${meta.min}–${meta.max})`
                              : "Configured Value"
                          }
                          type="number"
                          min={meta?.min ?? 1}
                          max={meta?.max ?? 1000}
                          step={1}
                          value={currentDraft}
                          onChange={(e) =>
                            handleDraftChange(setting.key, e.target.value)
                          }
                          className="font-mono tabular-nums"
                        />
                      </div>

                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        aria-label={`Save Setting ${setting.key}`}
                        isLoading={
                          savingKey === setting.key &&
                          updateSettingMutation.isPending
                        }
                        leftIcon={<Save size={14} />}
                        onClick={() => handleSaveSetting(setting)}
                        className="shrink-0"
                      >
                        Save Setting
                      </Button>
                    </div>

                    {errorMsg && (
                      <div
                        role="alert"
                        className="p-2.5 rounded border border-destructive/30 bg-destructive/10 text-destructive text-xs flex items-center gap-1.5"
                      >
                        <AlertCircle size={14} className="shrink-0" />
                        <span>{errorMsg}</span>
                      </div>
                    )}

                    {successMsg && (
                      <div
                        role="status"
                        className="p-2.5 rounded border border-success/30 bg-success/10 text-success text-xs flex items-center gap-1.5"
                      >
                        <CheckCircle2 size={14} className="shrink-0" />
                        <span>{successMsg}</span>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground font-mono">
                      <span className="inline-flex items-center gap-1">
                        <Clock size={11} />
                        <span>
                          Updated{" "}
                          {setting.updatedAt
                            ? new Date(setting.updatedAt).toLocaleString(
                                "en-GB",
                              )
                            : "Seed default"}
                        </span>
                      </span>
                      <span>
                        {updatedBy
                          ? `By Admin #${String(updatedBy).slice(0, 8)}`
                          : defaultVal !== undefined
                            ? `Seed default: ${defaultVal}`
                            : "System Seed"}
                      </span>
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </div>
    </RequireAdmin>
  );
}
