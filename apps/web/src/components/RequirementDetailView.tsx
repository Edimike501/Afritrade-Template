"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ShieldCheck,
  Repeat,
  Clock,
  MapPin,
  Anchor,
  Gavel,
  Coins,
  Building2,
  Flag,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";
import {
  Role,
  SubscriptionStatus,
  TrustLevel,
  UnlockSource,
  decimalStringToMinor,
  formatMinorMoney,
  bigintToSafeInt,
  type UnlockedContactDto,
} from "@afritrade/shared";
import {
  usePublicRequirement,
  useMySubscription,
  useUnlockedContacts,
  useUnlockContact,
  useSubmitBid,
  useCreateTicket,
  ApiError,
} from "@afritrade/hooks";
import { ProductImage } from "@/components/ProductImage";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Badge,
  Button,
  Input,
  Textarea,
  Dropdown,
  CorridorBadge,
  CategoryBadge,
  ContactUnlockGate,
  FairUseBanner,
  ReportTicketDrawer,
  type ReportTicketSubmitPayload,
  useAuth,
} from "@afritrade/ui";

export interface RequirementDetailViewProps {
  id: string;
  backHref?: string;
  isDashboard?: boolean;
}

const TRUST_BADGE_CONFIG: Record<
  string,
  { label: string; variant: "default" | "primary" | "success" }
> = {
  [TrustLevel.NEW]: { label: "NEW BUYER", variant: "default" },
  [TrustLevel.VERIFIED]: { label: "VERIFIED BUYER", variant: "primary" },
  [TrustLevel.TRUSTED]: { label: "TRUSTED ENTERPRISE", variant: "success" },
};

const CURRENCY_OPTIONS = [
  { value: "USD", label: "USD ($)" },
  { value: "NGN", label: "NGN (₦)" },
  { value: "ZAR", label: "ZAR (R)" },
  { value: "GHS", label: "GHS (GH₵)" },
  { value: "XOF", label: "XOF (CFA)" },
];

export function RequirementDetailView({
  id,
  backHref = "/requirements",
  isDashboard = false,
}: RequirementDetailViewProps) {
  const { user } = useAuth();
  const router = useRouter();
  const { data: req, isLoading, error } = usePublicRequirement(id);
  const { data: subscription } = useMySubscription();
  const { data: unlockedContacts } = useUnlockedContacts();
  const unlockMutation = useUnlockContact();
  const submitBidMutation = useSubmitBid();
  const createTicketMutation = useCreateTicket();

  const [selectedImageIndex, setSelectedImageIndex] = useState(0);
  const [freshUnlockedContact, setFreshUnlockedContact] =
    useState<UnlockedContactDto | null>(null);
  const [unlockError, setUnlockError] = useState<string | null>(null);

  // Bid Drawer / Form State
  const [isBidFormOpen, setIsBidFormOpen] = useState(false);
  const [unitPriceDecimal, setUnitPriceDecimal] = useState("");
  const [bidCurrency, setBidCurrency] = useState<string>("USD");
  const [bidQuantity, setBidQuantity] = useState<string>("");
  const [leadTimeDays, setLeadTimeDays] = useState<string>("14");
  const [bidNote, setBidNote] = useState<string>("");
  const [bidError, setBidError] = useState<string | null>(null);
  const [bidSuccess, setBidSuccess] = useState(false);

  // Report Drawer State
  const [isReportOpen, setIsReportOpen] = useState(false);
  const [reportError, setReportError] = useState<string | null>(null);
  const [reportSuccess, setReportSuccess] = useState(false);

  if (isLoading) {
    return (
      <div
        className={
          isDashboard
            ? "space-y-6"
            : "container max-w-7xl mx-auto px-4 sm:px-6 py-10"
        }
      >
        <div className="flex flex-col items-center justify-center min-h-[400px] gap-3 text-muted-foreground">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          <p className="text-sm">Loading trade requirement specifications…</p>
        </div>
      </div>
    );
  }

  if (error || !req) {
    return (
      <div
        className={
          isDashboard
            ? "space-y-6"
            : "container max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-6"
        }
      >
        <Link
          href={backHref}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground transition-colors"
        >
          <ArrowLeft size={16} />
          <span>Back to Open RFQs</span>
        </Link>
        <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-6 text-destructive text-center">
          <p className="font-semibold">RFQ Not Available</p>
          <p className="text-sm mt-1">
            {error instanceof Error
              ? error.message
              : "The requested RFQ could not be found or has expired."}
          </p>
        </div>
      </div>
    );
  }

  const galleryImages =
    req.images && req.images.length > 0 ? req.images.slice(0, 5) : [];
  const activeImageUrl = galleryImages[selectedImageIndex]?.url ?? null;

  const trustBadge =
    TRUST_BADGE_CONFIG[req.buyerTrustLevel ?? TrustLevel.NEW] ??
    TRUST_BADGE_CONFIG[TrustLevel.NEW];

  const matchedUnlock = unlockedContacts?.find(
    (c) =>
      c.targetUserId === req.buyerId ||
      (c.sourceType === UnlockSource.REQUIREMENT && c.sourceId === req.id),
  );

  const effectiveUnlockedContact: Partial<UnlockedContactDto> | null =
    freshUnlockedContact ??
    (matchedUnlock
      ? {
          targetUserId: matchedUnlock.targetUserId,
          fullName: matchedUnlock.fullName,
          email: matchedUnlock.email,
          phone: matchedUnlock.phone,
          businessName: matchedUnlock.businessName,
          businessEmail: matchedUnlock.businessEmail,
          contactPhone: matchedUnlock.contactPhone,
          businessAddress: matchedUnlock.businessAddress,
          alreadyUnlocked: true,
          dailyUnlocksUsed: subscription?.dailyUnlocksUsed ?? 0,
          dailyUnlockBlockAt: subscription?.dailyUnlockBlockAtSnapshot ?? null,
          remainingQuota: subscription?.remainingQuota ?? null,
        }
      : null);

  const isSubscribed =
    Boolean(user) && subscription?.status === SubscriptionStatus.ACTIVE;

  const isDailyBlocked =
    typeof subscription?.dailyUnlockBlockAtSnapshot === "number" &&
    subscription.dailyUnlockBlockAtSnapshot > 0 &&
    subscription.dailyUnlocksUsed >= subscription.dailyUnlockBlockAtSnapshot;

  const hasQuota =
    subscription?.remainingQuota === null ||
    (typeof subscription?.remainingQuota === "number" &&
      subscription.remainingQuota > 0);

  const canUnlock =
    Boolean(user) && isSubscribed && hasQuota && !isDailyBlocked;

  const fairUseWarning =
    typeof subscription?.dailyUnlockWarnAtSnapshot === "number" &&
    subscription.dailyUnlocksUsed >= subscription.dailyUnlockWarnAtSnapshot
      ? `You have used ${subscription.dailyUnlocksUsed} of ${subscription.dailyUnlockBlockAtSnapshot ?? "your"} daily contact unlocks.`
      : null;

  const handleUnlockBuyer = async () => {
    if (!user) {
      router.push(`/login?next=${encodeURIComponent(`/requirements/${req.id}`)}`);
      return;
    }
    setUnlockError(null);
    try {
      const unlocked = await unlockMutation.mutateAsync({
        targetUserId: req.buyerId,
        sourceType: UnlockSource.REQUIREMENT,
        sourceId: req.id,
      });
      setFreshUnlockedContact(unlocked);
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        setUnlockError(err.message);
      } else if (err instanceof Error) {
        setUnlockError(err.message);
      } else {
        setUnlockError("Unable to unlock buyer contact details.");
      }
    }
  };

  const handleOpenBidForm = () => {
    if (!user) {
      router.push(`/login?next=${encodeURIComponent(`/requirements/${req.id}`)}`);
      return;
    }
    if (!bidQuantity) {
      setBidQuantity(String(req.quantity));
    }
    if (req.targetBudget?.currency) {
      setBidCurrency(req.targetBudget.currency);
    }
    setBidError(null);
    setIsBidFormOpen(true);
  };

  const handleBidSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setBidError(null);

    try {
      const amountMinorBig = decimalStringToMinor(unitPriceDecimal.trim(), 2);
      const amountMinor = bigintToSafeInt(amountMinorBig);
      const parsedQuantity = Number.parseInt(bidQuantity, 10);
      const parsedLeadDays = Number.parseInt(leadTimeDays, 10);

      if (amountMinor <= 0) {
        setBidError("Unit price must be greater than zero.");
        return;
      }

      const result = await submitBidMutation.mutateAsync({
        requirementId: req.id,
        input: {
          unitPrice: {
            amountMinor,
            currency: bidCurrency,
          },
          quantity: parsedQuantity,
          leadTimeDays: parsedLeadDays,
          ...(bidNote.trim() ? { note: bidNote.trim() } : {}),
        },
      });

      if (result.unlockedBuyerContact) {
        setFreshUnlockedContact(result.unlockedBuyerContact);
      }
      setBidSuccess(true);
      setIsBidFormOpen(false);
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        setBidError(err.message);
      } else if (err instanceof Error) {
        setBidError(err.message);
      } else {
        setBidError("Failed to submit competitive bid.");
      }
    }
  };

  const handleReportClick = () => {
    if (!user) {
      router.push(`/login?next=${encodeURIComponent(`/requirements/${req.id}`)}`);
      return;
    }
    setReportError(null);
    setIsReportOpen(true);
  };

  const handleSubmitTicket = async (payload: ReportTicketSubmitPayload) => {
    setReportError(null);
    try {
      await createTicketMutation.mutateAsync({
        requirementId: req.id,
        reason: payload.reason,
        description: payload.description,
        ...(payload.mediaAssetId ? { mediaAssetIds: [payload.mediaAssetId] } : {}),
      });
      setIsReportOpen(false);
      setReportSuccess(true);
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        setReportError(err.message);
      } else if (err instanceof Error) {
        setReportError(err.message);
      } else {
        setReportError("Failed to submit report ticket.");
      }
    }
  };

  return (
    <div
      className={
        isDashboard
          ? "space-y-8"
          : "container max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-8"
      }
    >
      {/* Breadcrumb & Actions */}
      <nav
        aria-label="Breadcrumb"
        className="flex flex-wrap items-center justify-between gap-4"
      >
        <Link
          href={backHref}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground transition-colors group"
        >
          <ArrowLeft
            size={16}
            className="group-hover:-translate-x-0.5 transition-transform"
          />
          <span>Back to Open RFQs</span>
        </Link>

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={handleReportClick}
          leftIcon={<Flag size={14} />}
        >
          Report a problem
        </Button>
      </nav>

      {reportSuccess && (
        <div
          role="status"
          className="rounded-md border border-success/30 bg-success/10 p-3.5 text-xs text-foreground flex items-center gap-2.5"
        >
          <CheckCircle2 size={16} className="text-success shrink-0" />
          <span>
            Your report has been logged with AfriTrade Trade Operations. View status in{" "}
            <Link href="/tickets" className="font-bold text-primary underline">
              Support Tickets
            </Link>
            .
          </span>
        </div>
      )}

      {bidSuccess && (
        <div
          role="status"
          className="rounded-md border border-success/30 bg-success/10 p-4 text-xs text-foreground flex items-center gap-2.5"
        >
          <CheckCircle2 size={18} className="text-success shrink-0" />
          <div>
            <p className="font-bold text-sm">Competitive Bid Submitted</p>
            <p className="text-muted-foreground mt-0.5">
              Your quote has been sent to {req.buyerDisplayName} and the
              buyer&apos;s verified contact details are unlocked below.
            </p>
          </div>
        </div>
      )}

      {/* Requirement Header */}
      <header className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="success" size="sm">
            {req.status}
          </Badge>
          <CategoryBadge
            category={req.category}
            measureUnit={{
              code: req.unit.code,
              name: req.unit.label,
              symbol: req.unit.code,
            }}
            size="md"
          />
          <CorridorBadge country={req.destinationCountry.isoCode} />
          <Badge
            variant={req.isRecurring ? "primary" : "outline"}
            size="sm"
            icon={<Repeat size={12} />}
          >
            {req.isRecurring ? "Recurring Procurement" : "One-off Lot"}
          </Badge>
          {trustBadge && (
            <Badge
              variant={trustBadge.variant}
              size="sm"
              icon={<ShieldCheck size={12} />}
            >
              {trustBadge.label}
            </Badge>
          )}
        </div>

        <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-foreground">
          {req.title}
        </h1>

        <div className="flex flex-wrap items-center gap-4 text-xs sm:text-sm text-muted-foreground">
          <span className="flex items-center gap-1.5">
            <Building2 size={16} className="text-primary" />
            <span>
              Posted by{" "}
              <strong className="text-foreground font-semibold">
                {req.buyerDisplayName}
              </strong>
            </span>
          </span>
          <span>•</span>
          <span className="flex items-center gap-1.5 font-mono tabular-nums">
            <Clock size={15} />
            <span>
              Expires{" "}
              {new Date(req.expiresAt).toLocaleDateString("en-GB", {
                day: "numeric",
                month: "short",
                year: "numeric",
              })}
            </span>
          </span>
          <span>•</span>
          <span className="flex items-center gap-1.5 font-mono tabular-nums">
            <Gavel size={15} className="text-primary" />
            <span>
              {req.bidCount} {req.bidCount === 1 ? "Bid" : "Bids"} received
            </span>
          </span>
        </div>
      </header>

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Left 2 Columns: Full Requirement Specifications, Gallery & Buyer Contact */}
        <div className="lg:col-span-2 space-y-6">
          <Card className="overflow-hidden border border-border shadow-xs">
            {/* Optional 5-Photo Reference Gallery */}
            {galleryImages.length > 0 && (
              <>
                <div className="aspect-[16/9] w-full bg-muted/40 relative overflow-hidden flex items-center justify-center">
                  <ProductImage
                    key={activeImageUrl ?? "req-img"}
                    src={activeImageUrl}
                    alt={req.title}
                    size="lg"
                    className="!mb-0 !h-full !rounded-none"
                    priority
                  />
                </div>
                <div className="px-6 pt-4 pb-2 bg-muted/20 border-b border-border flex items-center gap-2.5 overflow-x-auto">
                  {galleryImages.map((img, idx) => (
                    <button
                      key={img.id || idx}
                      type="button"
                      onClick={() => setSelectedImageIndex(idx)}
                      aria-label={`View reference photo ${idx + 1}`}
                      className={`relative w-16 h-16 rounded-md overflow-hidden border-2 transition-all shrink-0 ${
                        selectedImageIndex === idx
                          ? "border-primary ring-2 ring-primary/20"
                          : "border-border opacity-75 hover:opacity-100"
                      }`}
                    >
                      <ProductImage
                        src={img.url}
                        alt={`${req.title} photo ${idx + 1}`}
                        size="sm"
                        className="!mb-0 !h-full !w-full !rounded-none"
                      />
                    </button>
                  ))}
                </div>
              </>
            )}

            <CardContent className="p-6 sm:p-8 space-y-6">
              {/* Key Procurement Metrics */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 p-4 rounded-lg bg-muted/30 border border-border/60">
                <div>
                  <span className="text-xs text-muted-foreground block">
                    Required Quantity
                  </span>
                  <span className="text-lg font-mono font-bold text-foreground tabular-nums">
                    {req.quantity.toLocaleString()} {req.unit.label} (
                    {req.unit.code})
                  </span>
                </div>

                <div>
                  <span className="text-xs text-muted-foreground block">
                    Target Budget
                  </span>
                  <span className="text-lg font-mono font-bold text-foreground tabular-nums flex items-center gap-1.5">
                    <Coins size={16} className="text-accent shrink-0" />
                    {req.targetBudget
                      ? formatMinorMoney(
                          req.targetBudget.amountMinor,
                          req.targetBudget.currency,
                        )
                      : "Open to Supplier Bids"}
                  </span>
                </div>

                <div>
                  <span className="text-xs text-muted-foreground block">
                    Destination &amp; Port
                  </span>
                  <span className="text-sm font-semibold text-foreground flex items-center gap-1.5 mt-0.5">
                    <MapPin size={15} className="text-primary shrink-0" />
                    <span>
                      {req.destinationCity}, {req.destinationCountry.name}
                    </span>
                  </span>
                  {req.deliveryPort && (
                    <span className="text-xs text-muted-foreground flex items-center gap-1 mt-0.5">
                      <Anchor size={12} />
                      <span>Port: {req.deliveryPort}</span>
                    </span>
                  )}
                </div>
              </div>

              {/* Specification Description */}
              <div className="space-y-3">
                <h2 className="text-xl font-bold tracking-tight text-foreground">
                  Quality &amp; Delivery Specifications
                </h2>
                <p className="text-sm sm:text-base leading-relaxed text-muted-foreground whitespace-pre-line">
                  {req.description}
                </p>
              </div>
            </CardContent>
          </Card>

          {/* Buyer Contact & Bidding Section */}
          <section
            className="space-y-3"
            aria-label="Buyer Contact & Bidding Rules"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-display font-bold text-foreground">
                Buyer Contact &amp; Verification
              </h2>
              {trustBadge && (
                <Badge variant={trustBadge.variant} size="sm">
                  {trustBadge.label}
                </Badge>
              )}
            </div>

            <div className="rounded-md border border-primary/25 bg-primary/5 p-3.5 text-xs text-foreground flex items-start gap-2.5">
              <Gavel size={16} className="text-primary shrink-0 mt-0.5" />
              <p className="leading-relaxed">
                <strong>Automatic Contact Unlock on Bid:</strong> To submit a
                bid, you unlock the buyer&apos;s verified contact details
                automatically upon bidding (counts as 1 contact unlock credit).
              </p>
            </div>

            {user && (fairUseWarning || isDailyBlocked) && (
              <FairUseBanner
                fairUseWarning={fairUseWarning}
                dailyUnlocksUsed={subscription?.dailyUnlocksUsed ?? 0}
                dailyUnlockBlockAt={
                  subscription?.dailyUnlockBlockAtSnapshot ?? null
                }
                remainingQuota={subscription?.remainingQuota ?? null}
                onUpgrade={() => router.push("/subscriptions")}
              />
            )}

            <ContactUnlockGate
              displayName={req.buyerDisplayName}
              subtitle={`Destination: ${req.destinationCity}, ${req.destinationCountry.name}`}
              unlockedContact={effectiveUnlockedContact}
              isUnlocked={Boolean(effectiveUnlockedContact)}
              isSubscribed={isSubscribed}
              canUnlock={canUnlock}
              remainingQuota={subscription?.remainingQuota ?? null}
              dailyUnlocksUsed={subscription?.dailyUnlocksUsed ?? 0}
              dailyUnlockBlockAt={
                subscription?.dailyUnlockBlockAtSnapshot ?? null
              }
              fairUseWarning={fairUseWarning}
              onUnlock={handleUnlockBuyer}
              onUpgrade={() =>
                router.push(
                  user
                    ? "/subscriptions"
                    : `/login?next=${encodeURIComponent(`/requirements/${req.id}`)}`,
                )
              }
              isUnlocking={unlockMutation.isPending}
              error={unlockError}
            />
          </section>

          {/* Report Requirement Notice */}
          <Card className="p-4 bg-muted/20 border-border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-xs text-muted-foreground">
              <Flag size={16} className="text-warning shrink-0" />
              <span>
                See an issue or policy violation with this requirement? Report a
                problem to AfriTrade Trade Operations.
              </span>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleReportClick}
              leftIcon={<Flag size={14} />}
              className="shrink-0"
            >
              Report a problem
            </Button>
          </Card>
        </div>

        {/* Right Column: Competitive Bidding Card */}
        <div className="space-y-6">
          <Card className="border border-border shadow-xs sticky top-24">
            <CardHeader className="pb-4">
              <CardTitle className="text-lg font-bold flex items-center gap-2">
                <Gavel size={18} className="text-primary" />
                <span>Submit Competitive Bid</span>
              </CardTitle>
              <p className="text-xs text-muted-foreground mt-1">
                Verified KYB suppliers with an active subscription can quote
                unit pricing and lead times for this RFQ.
              </p>
            </CardHeader>

            <CardContent className="space-y-4">
              {!user ? (
                <div className="space-y-3">
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    Are you a verified exporter or manufacturer? Sign in with a
                    Supplier account to submit a competitive quote and unlock
                    the buyer&apos;s contact details.
                  </p>
                  <Button
                    asChild
                    variant="primary"
                    size="md"
                    className="w-full"
                    leftIcon={<Gavel size={16} />}
                  >
                    <Link
                      href={`/login?next=${encodeURIComponent(`/requirements/${req.id}`)}`}
                    >
                      Sign in as Supplier to Bid
                    </Link>
                  </Button>
                  <Button
                    asChild
                    variant="outline"
                    size="sm"
                    className="w-full"
                  >
                    <Link href="/register?role=SUPPLIER">
                      Register as a Supplier
                    </Link>
                  </Button>
                </div>
              ) : user.role === Role.BUYER ? (
                user.id === req.buyerId ? (
                  <div className="space-y-3">
                    <div className="p-3 rounded-md bg-primary/5 border border-primary/20 text-xs text-foreground">
                      This is your published RFQ. Review and accept incoming
                      supplier quotes in your buyer dashboard.
                    </div>
                    <Button
                      asChild
                      variant="primary"
                      size="md"
                      className="w-full"
                    >
                      <Link href={`/dashboard/requirements/${req.id}`}>
                        Review Bids in Your Dashboard
                      </Link>
                    </Button>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="p-3 rounded-md bg-muted/40 border border-border text-xs text-muted-foreground space-y-1">
                      <p className="font-semibold text-foreground">
                        Buyer Account — Only verified Suppliers can submit bids
                        on RFQs
                      </p>
                      <p>
                        You are signed in as a Commercial Buyer. Looking to
                        source commodities yourself?
                      </p>
                    </div>
                    <Button
                      asChild
                      variant="outline"
                      size="sm"
                      className="w-full"
                    >
                      <Link href="/dashboard/requirements/new">
                        Post Your Own RFQ
                      </Link>
                    </Button>
                  </div>
                )
              ) : user.role === Role.LOGISTICS ? (
                <div className="space-y-3">
                  <div className="p-3 rounded-md bg-muted/40 border border-border text-xs text-muted-foreground space-y-1">
                    <p className="font-semibold text-foreground">
                      Logistics Account — Only verified Suppliers can submit
                      bids on RFQs
                    </p>
                    <p>
                      Logistics partners handle freight execution once an order
                      is confirmed.
                    </p>
                  </div>
                  <Button
                    asChild
                    variant="outline"
                    size="sm"
                    className="w-full"
                  >
                    <Link href="/shipments">View Assigned Shipments</Link>
                  </Button>
                </div>
              ) : !isBidFormOpen ? (
                <div className="space-y-3">
                  <Button
                    type="button"
                    variant="primary"
                    size="md"
                    className="w-full"
                    onClick={handleOpenBidForm}
                    leftIcon={<Gavel size={16} />}
                  >
                    Submit a Bid
                  </Button>

                  {user.role === Role.SUPPLIER && !isDashboard && (
                    <Button
                      asChild
                      variant="outline"
                      size="sm"
                      className="w-full"
                    >
                      <Link href="/dashboard/requirements">
                        Open in Supplier Portal
                      </Link>
                    </Button>
                  )}
                </div>
              ) : (
                <form onSubmit={handleBidSubmit} className="space-y-3.5">
                  {bidError && (
                    <div
                      role="alert"
                      className="p-2.5 rounded-sm bg-destructive/10 border border-destructive/30 text-xs text-destructive flex items-start gap-2"
                    >
                      <AlertCircle size={14} className="shrink-0 mt-0.5" />
                      <span>{bidError}</span>
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-2.5">
                    <Input
                      id="bid-unit-price"
                      label={`Unit Price (per ${req.unit.code})`}
                      type="text"
                      placeholder="250.00"
                      value={unitPriceDecimal}
                      onChange={(e) => setUnitPriceDecimal(e.target.value)}
                      required
                    />
                    <Dropdown
                      id="bid-currency"
                      label="Currency"
                      value={bidCurrency}
                      onChange={(val) => setBidCurrency(val)}
                      options={CURRENCY_OPTIONS}
                      showSearch={false}
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <Input
                      id="bid-quantity"
                      label={`Quantity (${req.unit.code})`}
                      type="number"
                      min={1}
                      value={bidQuantity}
                      onChange={(e) => setBidQuantity(e.target.value)}
                      required
                    />
                    <Input
                      id="bid-lead-time"
                      label="Lead Time (Days)"
                      type="number"
                      min={1}
                      max={365}
                      value={leadTimeDays}
                      onChange={(e) => setLeadTimeDays(e.target.value)}
                      required
                    />
                  </div>

                  <Textarea
                    id="bid-note"
                    label="Commercial Terms & Notes (Optional)"
                    placeholder="Specify harvest grade, packaging, FOB/CIF terms, and inspection readiness..."
                    value={bidNote}
                    onChange={(e) => setBidNote(e.target.value)}
                  />

                  <div className="flex items-center gap-2 pt-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="flex-1"
                      onClick={() => setIsBidFormOpen(false)}
                    >
                      Cancel
                    </Button>
                    <Button
                      type="submit"
                      variant="primary"
                      size="sm"
                      className="flex-1"
                      isLoading={submitBidMutation.isPending}
                      leftIcon={<Gavel size={14} />}
                    >
                      Send Bid (1 Credit)
                    </Button>
                  </div>
                </form>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      <ReportTicketDrawer
        isOpen={isReportOpen}
        onClose={() => setIsReportOpen(false)}
        targetType="Requirement"
        targetId={req.id}
        targetLabel={req.title}
        onSubmit={handleSubmitTicket}
        isSubmitting={createTicketMutation.isPending}
        error={reportError}
      />
    </div>
  );
}
