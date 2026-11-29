"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  FileText,
  Gavel,
  ArrowRight,
  Undo2,
  Clock,
  Truck,
  Package,
  AlertCircle,
  CheckCircle2,
} from "lucide-react";
import { Role, BidStatus, formatMinorMoney } from "@afritrade/shared";
import { useMyBids, useWithdrawBid, ApiError } from "@afritrade/hooks";
import {
  RequireRole,
  Card,
  Button,
  BidStatusBadge,
  EmptyState,
} from "@afritrade/ui";
import { RequirementsFeed } from "@/components/RequirementsFeed";

type SupplierRequirementsTab = "OPEN_REQUIREMENTS" | "MY_BIDS";

export default function SupplierRequirementsPage() {
  const [activeTab, setActiveTab] =
    useState<SupplierRequirementsTab>("OPEN_REQUIREMENTS");

  const { data: myBids = [], isLoading: bidsLoading } = useMyBids();
  const withdrawBidMutation = useWithdrawBid();

  const [withdrawingId, setWithdrawingId] = useState<string | null>(null);
  const [bidActionError, setBidActionError] = useState<string | null>(null);
  const [bidActionSuccess, setBidActionSuccess] = useState<string | null>(null);

  async function handleWithdrawBid(bidId: string) {
    setWithdrawingId(bidId);
    setBidActionError(null);
    setBidActionSuccess(null);

    try {
      await withdrawBidMutation.mutateAsync(bidId);
      setBidActionSuccess("Bid withdrawn successfully.");
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        setBidActionError(err.message);
      } else if (err instanceof Error) {
        setBidActionError(err.message);
      } else {
        setBidActionError("Failed to withdraw bid.");
      }
    } finally {
      setWithdrawingId(null);
    }
  }

  return (
    <RequireRole roles={[Role.SUPPLIER]}>
      <div className="space-y-6">
        {/* Top Tab Selector */}
        <div
          role="tablist"
          aria-label="Supplier RFQs and Bids"
          className="flex flex-wrap items-center gap-2 border-b border-border pb-4"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "OPEN_REQUIREMENTS"}
            onClick={() => setActiveTab("OPEN_REQUIREMENTS")}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-md text-xs font-bold transition-colors min-h-10 ${
              activeTab === "OPEN_REQUIREMENTS"
                ? "bg-primary text-primary-foreground shadow-xs"
                : "bg-card border border-border text-muted-foreground hover:text-foreground hover:bg-muted/60"
            }`}
          >
            <FileText size={15} />
            <span>Open RFQs</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "MY_BIDS"}
            onClick={() => setActiveTab("MY_BIDS")}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-md text-xs font-bold transition-colors min-h-10 ${
              activeTab === "MY_BIDS"
                ? "bg-primary text-primary-foreground shadow-xs"
                : "bg-card border border-border text-muted-foreground hover:text-foreground hover:bg-muted/60"
            }`}
          >
            <Gavel size={15} />
            <span>My Submitted Bids ({myBids.length})</span>
          </button>
        </div>

        {/* Tab 1: Open RFQs */}
        {activeTab === "OPEN_REQUIREMENTS" && (
          <RequirementsFeed
            baseHref="/dashboard/requirements"
            isDashboard={true}
            onViewMyBids={() => setActiveTab("MY_BIDS")}
          />
        )}

        {/* Tab 2: My Submitted Bids */}
        {activeTab === "MY_BIDS" && (
          <div className="space-y-4">
            <div>
              <h1 className="font-display font-extrabold text-2xl text-foreground">
                My Submitted Competitive Bids
              </h1>
              <p className="text-xs sm:text-sm text-muted-foreground mt-1">
                Track quotes submitted on buyer procurement RFQs. You can
                withdraw any pending bid before buyer acceptance.
              </p>
            </div>

            {bidActionError && (
              <div
                role="alert"
                className="rounded-md border border-destructive/30 bg-destructive/10 p-3.5 text-xs text-destructive flex items-center gap-2"
              >
                <AlertCircle size={15} className="shrink-0" />
                <span>{bidActionError}</span>
              </div>
            )}

            {bidActionSuccess && (
              <div
                role="status"
                className="rounded-md border border-success/30 bg-success/10 p-3.5 text-xs text-foreground flex items-center gap-2"
              >
                <CheckCircle2 size={15} className="text-success shrink-0" />
                <span>{bidActionSuccess}</span>
              </div>
            )}

            {bidsLoading ? (
              <div className="space-y-4">
                {Array.from({ length: 3 }).map((_, idx) => (
                  <Card key={idx} className="h-36 animate-pulse bg-muted/40 p-5" />
                ))}
              </div>
            ) : myBids.length === 0 ? (
              <EmptyState
                title="No bids submitted yet"
                description="Browse open buyer RFQs to submit competitive quotes and automatically unlock buyer contact details."
                action={
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    onClick={() => setActiveTab("OPEN_REQUIREMENTS")}
                  >
                    Browse Open RFQs
                  </Button>
                }
              />
            ) : (
              <div className="space-y-4">
                {myBids.map((bid) => {
                  const isPending = bid.status === BidStatus.SUBMITTED;
                  const isWithdrawing = withdrawingId === bid.id;

                  return (
                    <Card
                      key={bid.id}
                      className="p-5 border border-border bg-card space-y-3"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-xs font-bold text-muted-foreground">
                              Bid #{bid.id.slice(0, 8).toUpperCase()}
                            </span>
                            <BidStatusBadge status={bid.status} />
                          </div>
                          <Link
                            href={`/dashboard/requirements/${bid.requirementId}`}
                            className="inline-flex items-center gap-1.5 font-display font-bold text-base text-foreground hover:text-primary transition-colors"
                          >
                            <span>
                              Requirement #{bid.requirementId.slice(0, 8).toUpperCase()}
                            </span>
                            <ArrowRight size={14} />
                          </Link>
                        </div>

                        <div className="flex items-center gap-2">
                          <Button asChild variant="outline" size="sm">
                            <Link
                              href={`/dashboard/requirements/${bid.requirementId}`}
                            >
                              View Requirement
                            </Link>
                          </Button>

                          {isPending && (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              isLoading={isWithdrawing}
                              leftIcon={<Undo2 size={14} />}
                              onClick={() => handleWithdrawBid(bid.id)}
                              className="text-destructive border-destructive/30 hover:bg-destructive/10"
                            >
                              Withdraw Bid
                            </Button>
                          )}
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 p-3.5 rounded-sm bg-muted/30 border border-border/60 text-xs">
                        <div>
                          <span className="text-muted-foreground block">
                            Unit Price
                          </span>
                          <span className="font-mono font-bold text-foreground tabular-nums mt-0.5 block">
                            {formatMinorMoney(
                              bid.unitPrice.amountMinor,
                              bid.unitPrice.currency,
                            )}
                          </span>
                        </div>

                        <div>
                          <span className="text-muted-foreground block">
                            Offered Quantity
                          </span>
                          <span className="font-mono font-bold text-foreground tabular-nums mt-0.5 inline-flex items-center gap-1">
                            <Package size={13} className="text-primary" />
                            <span>{bid.quantity.toLocaleString()}</span>
                          </span>
                        </div>

                        <div>
                          <span className="text-muted-foreground block">
                            Total Bid Value
                          </span>
                          <span className="font-mono font-extrabold text-primary tabular-nums mt-0.5 block">
                            {formatMinorMoney(
                              bid.total.amountMinor,
                              bid.total.currency,
                            )}
                          </span>
                        </div>

                        <div>
                          <span className="text-muted-foreground block">
                            Lead Time &amp; Validity
                          </span>
                          <span className="font-mono text-foreground tabular-nums mt-0.5 inline-flex items-center gap-1">
                            <Truck size={13} className="text-primary" />
                            <span>{bid.leadTimeDays}d</span>
                            <span>•</span>
                            <Clock size={12} />
                            <span>
                              {new Date(bid.validUntil).toLocaleDateString()}
                            </span>
                          </span>
                        </div>
                      </div>

                      {bid.note && (
                        <p className="text-xs text-muted-foreground">
                          <strong className="text-foreground">Terms:</strong>{" "}
                          {bid.note}
                        </p>
                      )}
                    </Card>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </RequireRole>
  );
}
