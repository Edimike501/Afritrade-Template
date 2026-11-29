"use client";

import React, { useState, useRef } from "react";
import { Flag, UploadCloud, CheckCircle2, AlertCircle } from "lucide-react";
import {
  TICKET_REASONS,
  ALLOWED_MEDIA_MIME_TYPES,
  type TicketReason,
} from "@afritrade/shared";
import { Sheet } from "./Sheet";
import { Dropdown, type DropdownOption } from "./Dropdown";
import { Textarea } from "./Textarea";
import { Button } from "./Button";
import { Badge } from "./Badge";

export type ReportTargetType =
  | "Product"
  | "Requirement"
  | "Bid"
  | "Order"
  | "Shipment"
  | "User";

export interface ReportTicketSubmitPayload {
  reason: TicketReason;
  description: string;
  mediaAssetId?: string;
}

export interface ReportTicketDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  targetType: ReportTargetType;
  targetId?: string;
  targetLabel?: string;
  onSubmit: (payload: ReportTicketSubmitPayload) => void | Promise<void>;
  onUploadEvidence?: (file: File) => Promise<string | void> | string | void;
  uploadedMediaAssetId?: string;
  isSubmitting?: boolean;
  isUploadingEvidence?: boolean;
  error?: string | null;
}

export const TICKET_REASON_LABELS: Record<TicketReason, string> = {
  [TICKET_REASONS.FAKE_OR_MISLEADING]: "Fake or Misleading Listing",
  [TICKET_REASONS.INAPPROPRIATE_CONTENT]: "Inappropriate Content",
  [TICKET_REASONS.PROHIBITED_GOODS]: "Prohibited or Restricted Goods",
  [TICKET_REASONS.SUSPECTED_FRAUD]: "Suspected Fraud",
  [TICKET_REASONS.CONTACT_MISUSE]: "Contact Detail Misuse / Spam",
  [TICKET_REASONS.SELLER_UNRESPONSIVE]: "Seller Unresponsive",
  [TICKET_REASONS.BUYER_UNRESPONSIVE]: "Buyer Unresponsive",
  [TICKET_REASONS.DELIVERY_DELAY]: "Delivery or Transit Delay",
  [TICKET_REASONS.DAMAGED_OR_WRONG_GOODS]: "Damaged or Incorrect Goods",
  [TICKET_REASONS.PAYMENT_DISPUTE]: "Payment or Settlement Dispute",
  [TICKET_REASONS.ORDER_PROBLEM]: "Order Fulfilment Problem",
  [TICKET_REASONS.OTHER]: "Other Issue",
};

const REASON_OPTIONS: DropdownOption<TicketReason>[] = (
  Object.values(TICKET_REASONS) as TicketReason[]
).map((reason) => ({
  value: reason,
  label: TICKET_REASON_LABELS[reason] ?? reason,
}));

export function ReportTicketDrawer({
  isOpen,
  onClose,
  targetType,
  targetId,
  targetLabel,
  onSubmit,
  onUploadEvidence,
  uploadedMediaAssetId,
  isSubmitting = false,
  isUploadingEvidence = false,
  error,
}: ReportTicketDrawerProps) {
  const [reason, setReason] = useState<TicketReason>(
    TICKET_REASONS.FAKE_OR_MISLEADING,
  );
  const [description, setDescription] = useState("");
  const [localMediaAssetId, setLocalMediaAssetId] = useState<string | undefined>(
    undefined,
  );
  const [evidenceFileName, setEvidenceFileName] = useState<string | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const effectiveMediaAssetId = uploadedMediaAssetId ?? localMediaAssetId;

  const handleEvidenceChange = async (
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    if (!file || !onUploadEvidence) return;
    setEvidenceFileName(file.name);
    const result = await onUploadEvidence(file);
    if (typeof result === "string" && result.trim().length > 0) {
      setLocalMediaAssetId(result);
    }
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = description.trim();
    if (trimmed.length < 10) {
      setValidationError(
        "Please provide a detailed description of at least 10 characters.",
      );
      return;
    }

    setValidationError(null);
    void onSubmit({
      reason,
      description: trimmed,
      ...(effectiveMediaAssetId ? { mediaAssetId: effectiveMediaAssetId } : {}),
    });
  };

  return (
    <Sheet
      isOpen={isOpen}
      onClose={onClose}
      side="right"
      title={`Report ${targetType}`}
      description="Submit an incident or dispute ticket to AfriTrade Trade Operations. SLA: 24h first response / 72h resolution."
    >
      <form onSubmit={handleFormSubmit} className="space-y-5">
        {/* Target Context Pill */}
        <div className="rounded-md border border-border bg-muted/30 p-3.5 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground block">
              Reported {targetType}
            </span>
            <p className="font-semibold text-xs text-foreground truncate mt-0.5">
              {targetLabel || (targetId ? `#${targetId.slice(0, 12)}` : targetType)}
            </p>
          </div>
          <Badge variant="warning" size="sm" icon={<Flag size={12} />}>
            {targetType}
          </Badge>
        </div>

        {/* Reason Dropdown */}
        <Dropdown<TicketReason>
          id="ticket-reason"
          label="Report Reason"
          required
          options={REASON_OPTIONS}
          value={reason}
          onChange={(val) => setReason(val)}
          showSearch={false}
        />

        {/* Description Textarea */}
        <Textarea
          id="ticket-description"
          label="Description of Issue"
          required
          placeholder="Describe what happened, including relevant dates, lot quantities, or communication details (minimum 10 characters)…"
          value={description}
          onChange={(e) => {
            setDescription(e.target.value);
            if (validationError && e.target.value.trim().length >= 10) {
              setValidationError(null);
            }
          }}
          error={validationError ?? undefined}
          helperText={`${description.trim().length} / 3000 characters (min 10)`}
        />

        {/* Optional Evidence Upload */}
        {onUploadEvidence && (
          <div className="space-y-2">
            <label
              htmlFor="ticket-evidence-file"
              className="text-xs font-semibold uppercase tracking-wider text-muted-foreground block"
            >
              Supporting Photo Evidence (Optional)
            </label>
            <div className="rounded-sm border border-dashed border-border bg-muted/20 p-3.5 flex items-center justify-between gap-3">
              <input
                ref={fileInputRef}
                id="ticket-evidence-file"
                type="file"
                accept={ALLOWED_MEDIA_MIME_TYPES.join(",")}
                onChange={handleEvidenceChange}
                className="sr-only"
              />
              <div className="flex items-center gap-2 text-xs text-muted-foreground min-w-0">
                {effectiveMediaAssetId || evidenceFileName ? (
                  <>
                    <CheckCircle2 size={16} className="text-success shrink-0" />
                    <span className="truncate font-medium text-foreground">
                      {evidenceFileName || "Evidence image attached"}
                    </span>
                  </>
                ) : (
                  <>
                    <UploadCloud size={16} className="text-primary shrink-0" />
                    <span>Attach screenshot or cargo photo (JPEG, PNG, WEBP)</span>
                  </>
                )}
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                isLoading={isUploadingEvidence}
                onClick={() => fileInputRef.current?.click()}
              >
                {effectiveMediaAssetId || evidenceFileName ? "Replace" : "Upload"}
              </Button>
            </div>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-sm border border-destructive/30 bg-destructive/10 p-3 text-xs font-medium text-destructive min-w-0"
          >
            <AlertCircle size={15} className="shrink-0" />
            <span className="min-w-0 break-words">{error}</span>
          </div>
        )}

        <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-border/60">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onClose}
            disabled={isSubmitting}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            variant="primary"
            size="sm"
            isLoading={isSubmitting}
            leftIcon={<Flag size={14} />}
          >
            Submit Report
          </Button>
        </div>
      </form>
    </Sheet>
  );
}
