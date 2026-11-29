"use client";

import React, { useState, useRef, type FormEvent } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Send,
  UploadCloud,
  CheckCircle2,
  Clock,
  Flag,
  LifeBuoy,
  AlertCircle,
  User,
  ShieldCheck,
} from "lucide-react";
import {
  ALLOWED_MEDIA_MIME_TYPES,
  Role,
  TicketStatus,
} from "@afritrade/shared";
import {
  useTicket,
  useAddTicketMessage,
  useUploadMedia,
  ApiError,
} from "@afritrade/hooks";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Badge,
  Button,
  Textarea,
  TICKET_REASON_LABELS,
} from "@afritrade/ui";
import { buildUploadMediaPayload } from "@/lib/file-to-base64";
import {
  TicketStatusBadge,
  getTicketLinkedEntityLabel,
} from "./TicketsConsole";

export interface TicketThreadViewProps {
  id: string;
}

export function TicketThreadView({ id }: TicketThreadViewProps) {
  const { data: ticket, isLoading, error } = useTicket(id);
  const addMessageMutation = useAddTicketMessage();
  const uploadMediaMutation = useUploadMedia();

  const [replyBody, setReplyBody] = useState("");
  const [mediaAssetId, setMediaAssetId] = useState<string | undefined>(
    undefined,
  );
  const [fileName, setFileName] = useState<string | null>(null);
  const [replyError, setReplyError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setReplyError(null);
    setFileName(file.name);

    try {
      const payload = await buildUploadMediaPayload(file);
      const asset = await uploadMediaMutation.mutateAsync(payload);
      setMediaAssetId(asset.id);
    } catch (err: unknown) {
      setFileName(null);
      if (err instanceof Error) {
        setReplyError(err.message);
      } else {
        setReplyError("Failed to upload photo evidence.");
      }
    }
  }

  async function handleSendReply(e: FormEvent) {
    e.preventDefault();
    if (!ticket) return;
    const trimmed = replyBody.trim();
    if (!trimmed) {
      setReplyError("Please enter a message before sending.");
      return;
    }

    setReplyError(null);
    try {
      await addMessageMutation.mutateAsync({
        ticketId: ticket.id,
        input: {
          body: trimmed,
          ...(mediaAssetId ? { mediaAssetId } : {}),
        },
      });
      setReplyBody("");
      setMediaAssetId(undefined);
      setFileName(null);
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        setReplyError(err.message);
      } else if (err instanceof Error) {
        setReplyError(err.message);
      } else {
        setReplyError("Failed to post message to ticket thread.");
      }
    }
  }

  if (isLoading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-6 w-40 bg-muted rounded" />
        <div className="h-40 bg-muted rounded-md" />
        <div className="h-64 bg-muted rounded-md" />
      </div>
    );
  }

  if (error || !ticket) {
    return (
      <div className="space-y-4">
        <Link
          href="/tickets"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline"
        >
          <ArrowLeft size={15} />
          <span>Back to Support Tickets</span>
        </Link>
        <Card className="p-8 text-center border-destructive/30 bg-destructive/10 text-destructive">
          <AlertCircle size={32} className="mx-auto mb-2" />
          <h2 className="font-display font-bold text-base">Ticket Not Found</h2>
          <p className="text-xs mt-1">
            The requested support ticket could not be loaded.
          </p>
        </Card>
      </div>
    );
  }

  const linked = getTicketLinkedEntityLabel(ticket);
  const reasonLabel = TICKET_REASON_LABELS[ticket.reason] ?? ticket.reason;
  const messages = ticket.messages ?? [];
  const isClosed =
    ticket.status === TicketStatus.RESOLVED ||
    ticket.status === TicketStatus.DISMISSED;

  return (
    <div className="max-w-4xl mx-auto space-y-6">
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
          <span>Back to Support Tickets</span>
        </Link>
      </div>

      {/* Ticket Header Card */}
      <Card className="p-6 border border-border bg-card space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-border/60">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs font-bold text-muted-foreground">
                Ticket #{ticket.id.slice(0, 8).toUpperCase()}
              </span>
              <TicketStatusBadge status={ticket.status} />
              <Badge variant="outline" size="sm" icon={<Flag size={11} />}>
                {linked.type} #{linked.id.slice(0, 8).toUpperCase()}
              </Badge>
            </div>
            <h1 className="font-display font-extrabold text-xl sm:text-2xl text-foreground">
              {reasonLabel}
            </h1>
          </div>

          {linked.href && (
            <Button asChild variant="outline" size="sm">
              <Link href={linked.href}>View Linked {linked.type}</Link>
            </Button>
          )}
        </div>

        <div className="space-y-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground block">
            Initial Incident Report
          </span>
          <p className="text-sm text-foreground leading-relaxed whitespace-pre-line">
            {ticket.description}
          </p>
        </div>

        {ticket.resolution && (
          <div className="rounded-md border border-success/30 bg-success/10 p-4 space-y-1">
            <div className="flex items-center gap-2 text-xs font-bold text-success">
              <CheckCircle2 size={15} />
              <span>Official Trade Operations Resolution</span>
            </div>
            <p className="text-xs text-foreground leading-relaxed">
              {ticket.resolution}
            </p>
          </div>
        )}

        <div className="pt-3 border-t border-border/60 flex flex-wrap items-center justify-between gap-3 text-xs text-muted-foreground font-mono tabular-nums">
          <div className="flex flex-wrap items-center gap-4">
            <span className="inline-flex items-center gap-1">
              <Clock size={13} className="text-primary" />
              <span>
                First Response SLA:{" "}
                {new Date(ticket.firstResponseDueAt).toLocaleString("en-GB")}
              </span>
            </span>
            <span className="inline-flex items-center gap-1">
              <LifeBuoy size={13} className="text-accent" />
              <span>
                Resolution SLA:{" "}
                {new Date(ticket.resolutionDueAt).toLocaleString("en-GB")}
              </span>
            </span>
          </div>
          <span>Opened {new Date(ticket.createdAt).toLocaleString("en-GB")}</span>
        </div>
      </Card>

      {/* Message Thread */}
      <Card className="border border-border bg-card">
        <CardHeader className="pb-3 border-b border-border/60">
          <CardTitle className="text-base font-bold">
            Case Correspondence ({messages.length})
          </CardTitle>
        </CardHeader>

        <CardContent className="p-6 space-y-6">
          {messages.length === 0 ? (
            <p className="text-xs text-muted-foreground text-center py-6">
              No additional messages yet. Trade Operations will respond here
              within the 24-hour first-response SLA.
            </p>
          ) : (
            <div className="space-y-4">
              {messages.map((msg) => {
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
                          <ShieldCheck size={15} className="text-primary" />
                        ) : (
                          <User size={15} className="text-muted-foreground" />
                        )}
                        <span className="text-xs font-bold text-foreground">
                          {msg.authorName ||
                            (isAdmin ? "AfriTrade Operations" : "Reporter")}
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
                        {new Date(msg.createdAt).toLocaleString("en-GB")}
                      </span>
                    </div>

                    <p className="text-xs sm:text-sm text-foreground leading-relaxed whitespace-pre-line">
                      {msg.body}
                    </p>

                    {msg.mediaAsset?.url && (
                      <div className="pt-2">
                        <img
                          src={msg.mediaAsset.url}
                          alt="Ticket attachment"
                          className="max-h-48 rounded-sm border border-border object-cover"
                        />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Reply Box */}
          {!isClosed && (
            <form
              onSubmit={handleSendReply}
              className="pt-4 border-t border-border space-y-4"
            >
              {replyError && (
                <div
                  role="alert"
                  className="p-3 rounded-sm border border-destructive/30 bg-destructive/10 text-xs text-destructive flex items-center gap-2"
                >
                  <AlertCircle size={14} className="shrink-0" />
                  <span>{replyError}</span>
                </div>
              )}

              <Textarea
                id="ticket-reply-body"
                label="Add Reply or Evidence"
                placeholder="Provide additional context, tracking numbers, or clarifications for Trade Operations…"
                value={replyBody}
                onChange={(e) => setReplyBody(e.target.value)}
                required
              />

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <input
                    ref={fileInputRef}
                    id="ticket-reply-evidence"
                    type="file"
                    accept={ALLOWED_MEDIA_MIME_TYPES.join(",")}
                    onChange={handleFileSelect}
                    className="sr-only"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    isLoading={uploadMediaMutation.isPending}
                    leftIcon={<UploadCloud size={14} />}
                    onClick={() => fileInputRef.current?.click()}
                  >
                    {fileName ? `Attached: ${fileName}` : "Attach Photo Evidence"}
                  </Button>
                </div>

                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  isLoading={addMessageMutation.isPending}
                  leftIcon={<Send size={14} />}
                >
                  Post Reply
                </Button>
              </div>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
