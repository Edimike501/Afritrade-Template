"use client";

import React, { useState, useEffect, type FormEvent } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  Send,
  CheckCircle2,
  Clock,
  LifeBuoy,
  AlertCircle,
  AlertTriangle,
  User,
  ShieldCheck,
  ShieldAlert,
} from "lucide-react";
import {
  CreateTicketMessageSchema,
  Role,
  TicketStatus,
  UpdateTicketAdminSchema,
  type AllowedMediaMimeType,
} from "@afritrade/shared";
import {
  useTicket,
  useAddTicketMessage,
  useUpdateAdminTicket,
  useUploadMedia,
  ApiError,
} from "@afritrade/hooks";
import {
  RequireAdmin,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Badge,
  Button,
  Textarea,
  Dropdown,
  ImageUploader,
  TICKET_REASON_LABELS,
  type UploadedImageItem,
  type DropdownOption,
} from "@afritrade/ui";
import {
  AdminTicketStatusBadge,
  SlaStatusBadge,
  TicketEntityDeepLinks,
  getFirstResponseSlaState,
  getResolutionSlaState,
} from "@/lib/ticket-sla";

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        resolve(reader.result);
      } else {
        reject(new Error("Failed to read file as base64 data URL"));
      }
    };
    reader.onerror = () => {
      reject(new Error("FileReader encountered an error reading the file"));
    };
    reader.readAsDataURL(file);
  });
}

const ADMIN_TICKET_STATUS_OPTIONS: DropdownOption<TicketStatus>[] = [
  {
    value: TicketStatus.IN_REVIEW,
    label: "IN_REVIEW — Active Operations Triage",
  },
  {
    value: TicketStatus.RESOLVED,
    label: "RESOLVED — Issue Addressed & Closed",
  },
  {
    value: TicketStatus.DISMISSED,
    label: "DISMISSED — No Violation or Invalid Report",
  },
];

export default function AdminTicketDetailPage() {
  const params = useParams();
  const id = (params?.id as string) ?? "";

  const { data: ticket, isLoading, error } = useTicket(id);
  const addMessageMutation = useAddTicketMessage();
  const updateTicketMutation = useUpdateAdminTicket();
  const uploadMediaMutation = useUploadMedia();

  // Admin Reply State
  const [replyBody, setReplyBody] = useState("");
  const [uploadedEvidence, setUploadedEvidence] = useState<UploadedImageItem[]>(
    [],
  );
  const [replyError, setReplyError] = useState<string | null>(null);
  const [replySuccess, setReplySuccess] = useState<string | null>(null);

  // Admin Status & Resolution State
  const [selectedStatus, setSelectedStatus] = useState<TicketStatus>(
    TicketStatus.IN_REVIEW,
  );
  const [resolutionNote, setResolutionNote] = useState("");
  const [confirmReport, setConfirmReport] = useState(false);
  const [resolutionError, setResolutionError] = useState<string | null>(null);
  const [resolutionSuccess, setResolutionSuccess] = useState<string | null>(
    null,
  );

  useEffect(() => {
    if (!ticket) return;
    if (
      ticket.status === TicketStatus.IN_REVIEW ||
      ticket.status === TicketStatus.RESOLVED ||
      ticket.status === TicketStatus.DISMISSED
    ) {
      setSelectedStatus(ticket.status);
    }
    const existingNote =
      ticket.resolution ??
      (ticket as unknown as { resolutionNote?: string | null }).resolutionNote;
    if (existingNote !== undefined && existingNote !== null) {
      setResolutionNote(existingNote);
    }
  }, [ticket]);

  async function handleUploadEvidenceFile(file: File) {
    setReplyError(null);
    try {
      const fileBase64 = await readFileAsDataUrl(file);
      const asset = await uploadMediaMutation.mutateAsync({
        fileName: file.name || "evidence.jpg",
        mimeType: (file.type || "image/jpeg") as AllowedMediaMimeType,
        fileSizeBytes: Math.max(1, file.size),
        fileBase64,
      });
      setUploadedEvidence([
        {
          id: asset.id,
          url: asset.url,
          objectKey: asset.objectKey,
          mimeType: asset.mimeType,
          fileSizeBytes: asset.fileSizeBytes,
          moderationStatus: asset.moderationStatus,
        },
      ]);
    } catch (err: unknown) {
      if (err instanceof ApiError || err instanceof Error) {
        setReplyError(err.message);
      } else {
        setReplyError("Failed to upload evidence photo.");
      }
    }
  }

  async function handleSendAdminReply(e: FormEvent) {
    e.preventDefault();
    if (!ticket) return;
    setReplyError(null);
    setReplySuccess(null);

    const primaryMediaId = uploadedEvidence[0]?.id;
    const parsed = CreateTicketMessageSchema.safeParse({
      body: replyBody.trim(),
      ...(primaryMediaId ? { mediaAssetId: primaryMediaId } : {}),
    });

    if (!parsed.success) {
      setReplyError(
        parsed.error.issues[0]?.message ??
          "Please enter a reply message before sending.",
      );
      return;
    }

    try {
      await addMessageMutation.mutateAsync({
        ticketId: ticket.id,
        input: parsed.data,
      });
      setReplyBody("");
      setUploadedEvidence([]);
      setReplySuccess("Admin response posted to case thread.");
    } catch (err: unknown) {
      if (err instanceof ApiError || err instanceof Error) {
        setReplyError(err.message);
      } else {
        setReplyError("Failed to post admin response.");
      }
    }
  }

  async function handleApplyResolution(e: FormEvent) {
    e.preventDefault();
    if (!ticket) return;
    setResolutionError(null);
    setResolutionSuccess(null);

    const trimmedResolution = resolutionNote.trim();
    const payload = {
      status: selectedStatus,
      ...(trimmedResolution ? { resolution: trimmedResolution } : {}),
      ...(ticket.reportedUserId ? { confirmReport } : {}),
    };

    const parsed = UpdateTicketAdminSchema.safeParse(payload);
    if (!parsed.success) {
      setResolutionError(
        parsed.error.issues[0]?.message ??
          "Please provide a valid ticket status and resolution note (at least 3 characters).",
      );
      return;
    }

    try {
      await updateTicketMutation.mutateAsync({
        ticketId: ticket.id,
        input: parsed.data,
      });
      setResolutionSuccess(
        `Ticket status updated to ${selectedStatus}${
          confirmReport && ticket.reportedUserId
            ? " with confirmed policy violation recorded against reported user."
            : "."
        }`,
      );
    } catch (err: unknown) {
      if (err instanceof ApiError || err instanceof Error) {
        setResolutionError(err.message);
      } else {
        setResolutionError("Failed to update ticket status.");
      }
    }
  }

  return (
    <RequireAdmin>
      {isLoading ? (
        <div className="space-y-6 animate-pulse">
          <div className="h-6 w-44 bg-muted rounded" />
          <div className="h-40 bg-muted rounded-md" />
          <div className="h-64 bg-muted rounded-md" />
        </div>
      ) : error || !ticket ? (
        <div className="space-y-4">
          <Link
            href="/tickets"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline"
          >
            <ArrowLeft size={15} />
            <span>Back to Support Tickets Queue</span>
          </Link>
          <Card className="p-8 text-center border-destructive/30 bg-destructive/10 text-destructive">
            <AlertCircle size={32} className="mx-auto mb-2" />
            <h2 className="font-display font-bold text-base">
              Ticket Not Found
            </h2>
            <p className="text-xs mt-1">
              The requested support ticket could not be loaded.
            </p>
          </Card>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Breadcrumb */}
          <div>
            <Link
              href="/tickets"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline group"
            >
              <ArrowLeft
                size={15}
                className="group-hover:-translate-x-0.5 transition-transform"
              />
              <span>Back to Support Tickets Queue</span>
            </Link>
          </div>

          {/* Ticket Header & SLA Status Cards */}
          <Card className="p-6 bg-card border-border space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-4 border-b border-border/60">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs font-bold text-muted-foreground">
                    Ticket #{ticket.id.slice(0, 8).toUpperCase()}
                  </span>
                  <AdminTicketStatusBadge status={ticket.status} />
                  <Badge
                    variant="outline"
                    size="sm"
                    icon={<ShieldAlert size={11} />}
                  >
                    {TICKET_REASON_LABELS[ticket.reason] ?? ticket.reason}
                  </Badge>
                </div>
                <h1 className="font-display font-extrabold text-xl sm:text-2xl text-foreground">
                  {TICKET_REASON_LABELS[ticket.reason] ?? ticket.reason}
                </h1>
                <p className="text-xs text-muted-foreground font-mono">
                  Reporter:{" "}
                  {ticket.reporterName || `#${ticket.reporterId.slice(0, 8)}`} •
                  Opened {new Date(ticket.createdAt).toLocaleString("en-GB")}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <SlaStatusBadge
                  label="24h First Response"
                  state={getFirstResponseSlaState(ticket)}
                />
                <SlaStatusBadge
                  label="72h Resolution"
                  state={getResolutionSlaState(ticket)}
                />
              </div>
            </div>

            {/* 24h & 72h SLA Status Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div className="p-3.5 rounded-md border border-border bg-muted/30 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-muted-foreground inline-flex items-center gap-1">
                    <Clock size={13} className="text-primary" />
                    <span>24h First-Response SLA Target</span>
                  </span>
                  <SlaStatusBadge
                    label="Status"
                    state={getFirstResponseSlaState(ticket)}
                  />
                </div>
                <p className="font-mono text-foreground font-bold tabular-nums">
                  Due:{" "}
                  {new Date(ticket.firstResponseDueAt).toLocaleString("en-GB")}
                </p>
              </div>

              <div className="p-3.5 rounded-md border border-border bg-muted/30 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-muted-foreground inline-flex items-center gap-1">
                    <LifeBuoy size={13} className="text-accent" />
                    <span>72h Resolution SLA Target</span>
                  </span>
                  <SlaStatusBadge
                    label="Status"
                    state={getResolutionSlaState(ticket)}
                  />
                </div>
                <p className="font-mono text-foreground font-bold tabular-nums">
                  Due:{" "}
                  {new Date(ticket.resolutionDueAt).toLocaleString("en-GB")}
                  {ticket.resolvedAt
                    ? ` • Resolved: ${new Date(ticket.resolvedAt).toLocaleString("en-GB")}`
                    : ""}
                </p>
              </div>
            </div>

            {/* Linked Entity Deep-Links */}
            <div className="space-y-1.5">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground block">
                Linked Entities &amp; Counterparties
              </span>
              <TicketEntityDeepLinks ticket={ticket} />
            </div>

            {/* Initial Description */}
            <div className="space-y-1.5 pt-2 border-t border-border/60">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground block">
                Initial Incident Description
              </span>
              <p className="text-sm text-foreground leading-relaxed whitespace-pre-line">
                {ticket.description}
              </p>
            </div>

            {ticket.resolution && (
              <div className="rounded-md border border-success/30 bg-success/10 p-4 space-y-1">
                <div className="flex items-center gap-2 text-xs font-bold text-success">
                  <CheckCircle2 size={15} />
                  <span>Recorded Operations Resolution</span>
                </div>
                <p className="text-xs text-foreground leading-relaxed">
                  {ticket.resolution}
                </p>
              </div>
            )}
          </Card>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left Column: Chronological Correspondence & Admin Reply Form */}
            <div className="lg:col-span-7 space-y-6">
              <Card className="border border-border bg-card">
                <CardHeader className="pb-3 border-b border-border/60">
                  <CardTitle className="text-base font-bold">
                    Chronological Case Thread (
                    {(ticket.messages ?? []).length})
                  </CardTitle>
                </CardHeader>

                <CardContent className="p-6 space-y-6">
                  {(ticket.messages ?? []).length === 0 ? (
                    <p className="text-xs text-muted-foreground text-center py-6">
                      No messages posted yet. Post an admin response below to
                      satisfy the 24-hour first-response SLA.
                    </p>
                  ) : (
                    <div className="space-y-4">
                      {(ticket.messages ?? []).map((msg) => {
                        const isAdmin = msg.authorRole === Role.ADMIN;
                        return (
                          <div
                            key={msg.id}
                            className={`p-4 rounded-md border space-y-2 ${
                              isAdmin
                                ? "border-primary/30 bg-primary/5"
                                : "border-border bg-muted/20"
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2">
                                {isAdmin ? (
                                  <ShieldCheck
                                    size={15}
                                    className="text-primary"
                                  />
                                ) : (
                                  <User
                                    size={15}
                                    className="text-muted-foreground"
                                  />
                                )}
                                <span className="text-xs font-bold text-foreground">
                                  {msg.authorName ||
                                    (isAdmin
                                      ? "AfriTrade Operations"
                                      : "Reporter")}
                                </span>
                                {msg.authorRole && (
                                  <Badge
                                    variant={isAdmin ? "primary" : "outline"}
                                    size="sm"
                                  >
                                    {msg.authorRole}
                                  </Badge>
                                )}
                              </div>
                              <span className="text-[11px] font-mono text-muted-foreground tabular-nums">
                                {new Date(msg.createdAt).toLocaleString(
                                  "en-GB",
                                )}
                              </span>
                            </div>

                            <p className="text-xs sm:text-sm text-foreground leading-relaxed whitespace-pre-line">
                              {msg.body}
                            </p>

                            {msg.mediaAsset?.url && (
                              <div className="pt-2">
                                <img
                                  src={msg.mediaAsset.url}
                                  alt="Message attachment"
                                  className="max-h-48 rounded-sm border border-border object-cover"
                                />
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Admin Reply Form */}
                  <form
                    onSubmit={handleSendAdminReply}
                    className="pt-4 border-t border-border space-y-4"
                  >
                    <h3 className="font-display font-bold text-sm text-foreground">
                      Post Official Admin Response
                    </h3>

                    {replyError && (
                      <div
                        role="alert"
                        className="p-3 rounded-sm border border-destructive/30 bg-destructive/10 text-xs text-destructive flex items-center gap-2"
                      >
                        <AlertCircle size={14} className="shrink-0" />
                        <span>{replyError}</span>
                      </div>
                    )}

                    {replySuccess && (
                      <div
                        role="status"
                        className="p-3 rounded-sm border border-success/30 bg-success/10 text-xs text-success flex items-center gap-2"
                      >
                        <CheckCircle2 size={14} className="shrink-0" />
                        <span>{replySuccess}</span>
                      </div>
                    )}

                    <Textarea
                      id="admin-ticket-reply-body"
                      label="Admin Response Message"
                      placeholder="Enter official Trade Operations response, investigation findings, or evidence request..."
                      value={replyBody}
                      onChange={(e) => setReplyBody(e.target.value)}
                      rows={4}
                      required
                    />

                    <ImageUploader
                      label="Supporting Evidence Photo (Optional)"
                      images={uploadedEvidence}
                      maxImages={1}
                      isUploading={uploadMediaMutation.isPending}
                      onUploadFile={handleUploadEvidenceFile}
                      onRemove={() => setUploadedEvidence([])}
                    />

                    <div className="flex justify-end">
                      <Button
                        type="submit"
                        variant="primary"
                        size="sm"
                        isLoading={addMessageMutation.isPending}
                        leftIcon={<Send size={14} />}
                      >
                        Send Admin Response
                      </Button>
                    </div>
                  </form>
                </CardContent>
              </Card>
            </div>

            {/* Right Column: Admin Status & Resolution Panel */}
            <div className="lg:col-span-5">
              <Card className="p-6 bg-card border-border space-y-5">
                <div className="pb-3 border-b border-border space-y-1">
                  <h2 className="font-display font-bold text-base text-foreground">
                    Admin Status &amp; Resolution Panel
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    Update ticket lifecycle state, record official resolution
                    notes, and enforce trust demotion for confirmed violations.
                  </p>
                </div>

                <form onSubmit={handleApplyResolution} className="space-y-4">
                  <Dropdown<TicketStatus>
                    id="admin-ticket-status-select"
                    label="Target Ticket Status"
                    value={selectedStatus}
                    onChange={(val) => setSelectedStatus(val)}
                    options={ADMIN_TICKET_STATUS_OPTIONS}
                    showSearch={false}
                  />

                  <Textarea
                    id="admin-ticket-resolution-note"
                    label="Official Resolution Note"
                    placeholder="Document investigation findings, corrective actions taken, or reason for dismissal (min 3 characters)..."
                    value={resolutionNote}
                    onChange={(e) => setResolutionNote(e.target.value)}
                    rows={4}
                  />

                  {ticket.reportedUserId && (
                    <div className="p-4 rounded-md border border-warning/40 bg-warning/10 space-y-2">
                      <label className="flex items-start gap-2.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={confirmReport}
                          onChange={(e) => setConfirmReport(e.target.checked)}
                          className="mt-0.5 h-4 w-4 rounded border-border text-primary focus:ring-primary"
                        />
                        <span className="text-xs font-bold text-foreground">
                          Confirm Policy Violation against Reported User (
                          <code className="font-mono">confirmReport</code>)
                        </span>
                      </label>
                      <p className="text-[11px] text-muted-foreground leading-relaxed pl-6">
                        <AlertTriangle
                          size={12}
                          className="inline text-warning mr-1"
                        />
                        Checking this increments the reported user&apos;s
                        confirmed violation count and automatically demotes{" "}
                        <code className="font-mono">TRUSTED</code> accounts back
                        to <code className="font-mono">VERIFIED</code> at the
                        configured threshold (5 confirmed reports).
                      </p>
                    </div>
                  )}

                  {resolutionError && (
                    <div
                      role="alert"
                      className="p-3 rounded-sm border border-destructive/30 bg-destructive/10 text-xs text-destructive flex items-center gap-2"
                    >
                      <AlertCircle size={14} className="shrink-0" />
                      <span>{resolutionError}</span>
                    </div>
                  )}

                  {resolutionSuccess && (
                    <div
                      role="status"
                      className="p-3 rounded-sm border border-success/30 bg-success/10 text-xs text-success flex items-center gap-2"
                    >
                      <CheckCircle2 size={14} className="shrink-0" />
                      <span>{resolutionSuccess}</span>
                    </div>
                  )}

                  <Button
                    type="submit"
                    variant="primary"
                    size="sm"
                    className="w-full"
                    isLoading={updateTicketMutation.isPending}
                    leftIcon={<CheckCircle2 size={15} />}
                  >
                    Update Ticket &amp; Apply Resolution
                  </Button>
                </form>
              </Card>
            </div>
          </div>
        </div>
      )}
    </RequireAdmin>
  );
}
