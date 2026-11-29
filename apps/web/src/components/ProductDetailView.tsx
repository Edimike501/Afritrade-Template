"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ShieldCheck,
  Truck,
  Coins,
  Store,
  Pencil,
  Flag,
  CheckCircle2,
} from "lucide-react";
import {
  Role,
  SubscriptionStatus,
  UnlockSource,
  type UnlockedContactDto,
} from "@afritrade/shared";
import {
  useProduct,
  useMySubscription,
  useUnlockedContacts,
  useUnlockContact,
  useCreateTicket,
  ApiError,
} from "@afritrade/hooks";
import { OrderForm } from "@/components/OrderForm";
import { PriceDisplay } from "@/components/PriceDisplay";
import { ProductImage } from "@/components/ProductImage";
import { ProductJsonLd } from "@/components/seo/JsonLd";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Badge,
  Button,
  CorridorBadge,
  CategoryBadge,
  ContactUnlockGate,
  FairUseBanner,
  ReportTicketDrawer,
  type ReportTicketSubmitPayload,
  useAuth,
} from "@afritrade/ui";

export interface ProductDetailViewProps {
  id: string;
  backHref?: string;
  isDashboard?: boolean;
}

export function ProductDetailView({
  id,
  backHref = "/marketplace",
  isDashboard = false,
}: ProductDetailViewProps) {
  const { user } = useAuth();
  const router = useRouter();
  const { data: product, isLoading, error } = useProduct(id);
  const { data: subscription } = useMySubscription();
  const { data: unlockedContacts } = useUnlockedContacts();
  const unlockMutation = useUnlockContact();
  const createTicketMutation = useCreateTicket();

  const [selectedImageIndex, setSelectedImageIndex] = useState(0);
  const [freshUnlockedContact, setFreshUnlockedContact] =
    useState<UnlockedContactDto | null>(null);
  const [unlockError, setUnlockError] = useState<string | null>(null);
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
          <p className="text-sm">Loading commodity specifications…</p>
        </div>
      </div>
    );
  }

  if (error || !product) {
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
          <span>Back to Marketplace</span>
        </Link>
        <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-6 text-destructive text-center">
          <p className="font-semibold">Product Not Available</p>
          <p className="text-sm mt-1">
            {error instanceof Error
              ? error.message
              : "The requested listing could not be found or has been deactivated."}
          </p>
        </div>
      </div>
    );
  }

  const currency =
    product.currencyCode ??
    product.currency?.code ??
    "USD";

  const supplierName =
    product.supplier?.businessName ??
    product.businessProfile?.businessName ??
    "Verified Supplier";

  const countryName =
    product.supplier?.countryName ??
    product.businessProfile?.country?.name ??
    product.businessProfile?.country?.isoCode ??
    "";

  const countryCode =
    product.businessProfile?.country?.isoCode ??
    product.supplier?.countryCode ??
    "";

  const categoryName =
    typeof product.category === "object" && product.category
      ? product.category.name
      : (product.category ?? "Commodity");

  const galleryImages =
    product.images && product.images.length > 0
      ? product.images.slice(0, 5)
      : [];

  const activeImageUrl =
    galleryImages[selectedImageIndex]?.url ?? product.imageUrl ?? null;

  const targetUserId =
    product.sellerUserId ?? product.businessProfile?.sellerUserId ?? "";

  const matchedUnlock = unlockedContacts?.find(
    (c) =>
      (targetUserId && c.targetUserId === targetUserId) ||
      (c.sourceType === UnlockSource.LISTING && c.sourceId === product.id),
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
    Boolean(user) &&
    Boolean(targetUserId) &&
    isSubscribed &&
    hasQuota &&
    !isDailyBlocked;

  const fairUseWarning =
    typeof subscription?.dailyUnlockWarnAtSnapshot === "number" &&
    subscription.dailyUnlocksUsed >= subscription.dailyUnlockWarnAtSnapshot
      ? `You have used ${subscription.dailyUnlocksUsed} of ${subscription.dailyUnlockBlockAtSnapshot ?? "your"} daily contact unlocks.`
      : null;

  const handleUnlockSeller = async () => {
    if (!user) {
      router.push(`/login?next=${encodeURIComponent(`/marketplace/${product.id}`)}`);
      return;
    }
    if (!targetUserId) {
      setUnlockError("Supplier account identifier is unavailable for this listing.");
      return;
    }
    setUnlockError(null);
    try {
      const unlocked = await unlockMutation.mutateAsync({
        targetUserId,
        sourceType: UnlockSource.LISTING,
        sourceId: product.id,
      });
      setFreshUnlockedContact(unlocked);
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        setUnlockError(err.message);
      } else if (err instanceof Error) {
        setUnlockError(err.message);
      } else {
        setUnlockError("Unable to unlock supplier contact details.");
      }
    }
  };

  const handleReportClick = () => {
    if (!user) {
      router.push(`/login?next=${encodeURIComponent(`/marketplace/${product.id}`)}`);
      return;
    }
    setReportError(null);
    setIsReportOpen(true);
  };

  const handleSubmitTicket = async (payload: ReportTicketSubmitPayload) => {
    setReportError(null);
    try {
      await createTicketMutation.mutateAsync({
        productId: product.id,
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
      <ProductJsonLd
        product={{
          id: product.id,
          name: product.name,
          description: product.description,
          price: product.price,
          currency,
          supplierName,
          countryName,
          category: categoryName,
        }}
      />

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
          <span>Back to Marketplace Catalog</span>
        </Link>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleReportClick}
            leftIcon={<Flag size={14} />}
          >
            Report listing
          </Button>

          {user?.role === Role.SUPPLIER && (
            <>
              <Button asChild variant="outline" size="sm" className="gap-1.5">
                <Link href={`/products/${product.id}`}>
                  <span>Supplier View</span>
                </Link>
              </Button>
              <Button asChild size="sm" className="gap-1.5">
                <Link href={`/products/${product.id}/edit`}>
                  <Pencil size={14} />
                  <span>Edit Listing</span>
                </Link>
              </Button>
            </>
          )}
        </div>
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

      {/* Header Info */}
      <header className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <CategoryBadge category={categoryName} size="md" />
          {countryCode ? (
            <CorridorBadge country={countryCode} />
          ) : countryName ? (
            <Badge variant="secondary" className="text-xs">
              {countryName}
            </Badge>
          ) : null}
          <Badge variant="success" className="text-xs flex items-center gap-1">
            <ShieldCheck size={14} />
            <span>Verified KYB Exporter</span>
          </Badge>
        </div>

        <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-foreground">
          {product.name}
        </h1>

        <p className="text-sm sm:text-base text-muted-foreground flex items-center gap-2">
          <Store size={18} className="text-primary shrink-0" />
          <span>
            Supplied by{" "}
            <strong className="text-foreground font-semibold">
              {supplierName}
            </strong>
            {countryName ? ` · ${countryName}` : ""}
          </span>
        </p>
      </header>

      {/* Product Detail Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Left Column: Product Specs, Gallery & Supplier Contact */}
        <div className="lg:col-span-2 space-y-6">
          <Card className="overflow-hidden border border-border shadow-xs">
            <div className="aspect-[16/9] w-full bg-muted/40 relative overflow-hidden flex items-center justify-center">
              <ProductImage
                key={activeImageUrl ?? "default"}
                src={activeImageUrl}
                alt={product.name}
                size="lg"
                className="!mb-0 !h-full !rounded-none"
                priority
              />
            </div>

            {/* 5-Photo Thumbnail Strip */}
            {galleryImages.length > 0 && (
              <div className="px-6 pt-4 pb-2 bg-muted/20 border-b border-border flex items-center gap-2.5 overflow-x-auto">
                {galleryImages.map((img, idx) => (
                  <button
                    key={img.id || idx}
                    type="button"
                    onClick={() => setSelectedImageIndex(idx)}
                    aria-label={`View photo ${idx + 1} of ${galleryImages.length}`}
                    className={`relative w-16 h-16 rounded-md overflow-hidden border-2 transition-all shrink-0 ${
                      selectedImageIndex === idx
                        ? "border-primary ring-2 ring-primary/20"
                        : "border-border opacity-75 hover:opacity-100"
                    }`}
                  >
                    <ProductImage
                      src={img.url}
                      alt={`${product.name} photo ${idx + 1}`}
                      size="sm"
                      className="!mb-0 !h-full !w-full !rounded-none"
                    />
                  </button>
                ))}
              </div>
            )}

            <CardContent className="p-6 sm:p-8 space-y-6">
              <div className="space-y-3">
                <h2 className="text-xl font-bold tracking-tight text-foreground">
                  Commodity Specifications
                </h2>
                <p className="text-sm sm:text-base leading-relaxed text-muted-foreground whitespace-pre-line">
                  {product.description}
                </p>
              </div>

              <div className="border-t border-border pt-6 space-y-4">
                <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Settlement & Pricing Terms
                </span>
                <div>
                  <PriceDisplay
                    amount={product.price}
                    currency={currency}
                    size="lg"
                  />
                </div>
                <p className="text-xs text-muted-foreground leading-normal">
                  * In compliance with AfCFTA cross-border regulations, wholesale
                  settlement occurs in the supplier&apos;s authorized currency (
                  {currency}). Multi-currency conversions are indicative and
                  updated automatically.
                </p>
              </div>

              {/* Guarantees Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-border">
                <div className="flex items-start gap-3 p-3.5 rounded-lg bg-muted/30 border border-border/50">
                  <Truck size={22} className="text-primary shrink-0 mt-0.5" />
                  <div>
                    <h3 className="text-xs font-semibold text-foreground">
                      Curated Logistics
                    </h3>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Handled by pre-approved freight operators with end-to-end
                      milestone tracking.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3 p-3.5 rounded-lg bg-muted/30 border border-border/50">
                  <Coins size={22} className="text-accent shrink-0 mt-0.5" />
                  <div>
                    <h3 className="text-xs font-semibold text-foreground">
                      Simulated Settlement
                    </h3>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Zero-risk transaction demonstration with instant simulated payment
                      confirmation.
                    </p>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Supplier Contact & Verification Section */}
          <section className="space-y-3" aria-label="Supplier Contact & Verification">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-display font-bold text-foreground">
                Supplier Contact & Verification
              </h2>
              <Badge variant="outline" size="sm">
                KYB Verified Exporter
              </Badge>
            </div>

            {user && (fairUseWarning || isDailyBlocked) && (
              <FairUseBanner
                fairUseWarning={fairUseWarning}
                dailyUnlocksUsed={subscription?.dailyUnlocksUsed ?? 0}
                dailyUnlockBlockAt={subscription?.dailyUnlockBlockAtSnapshot ?? null}
                remainingQuota={subscription?.remainingQuota ?? null}
                onUpgrade={() => router.push("/subscriptions")}
              />
            )}

            <ContactUnlockGate
              displayName={supplierName}
              subtitle={
                countryName
                  ? `Verified Exporter · ${countryName}`
                  : "Verified AfCFTA Wholesale Exporter"
              }
              unlockedContact={effectiveUnlockedContact}
              isUnlocked={Boolean(effectiveUnlockedContact)}
              isSubscribed={isSubscribed}
              canUnlock={canUnlock}
              remainingQuota={subscription?.remainingQuota ?? null}
              dailyUnlocksUsed={subscription?.dailyUnlocksUsed ?? 0}
              dailyUnlockBlockAt={subscription?.dailyUnlockBlockAtSnapshot ?? null}
              fairUseWarning={fairUseWarning}
              onUnlock={handleUnlockSeller}
              onUpgrade={() =>
                router.push(
                  user
                    ? "/subscriptions"
                    : `/login?next=${encodeURIComponent(`/marketplace/${product.id}`)}`,
                )
              }
              isUnlocking={unlockMutation.isPending}
              error={unlockError}
            />
          </section>
        </div>

        {/* Right Column: Order Placement Card */}
        <div className="space-y-6">
          <Card className="border border-border shadow-xs sticky top-24">
            <CardHeader className="pb-4">
              <CardTitle className="text-lg font-bold">
                Initiate Purchase Order
              </CardTitle>
              <p className="text-xs text-muted-foreground mt-1">
                Single-step wholesale order creation with simulated
                multi-currency payment settlement.
              </p>
            </CardHeader>
            <CardContent>
              <OrderForm
                productId={product.id}
                unitPrice={product.price}
                currency={currency}
              />
            </CardContent>
          </Card>
        </div>
      </div>

      <ReportTicketDrawer
        isOpen={isReportOpen}
        onClose={() => setIsReportOpen(false)}
        targetType="Product"
        targetId={product.id}
        targetLabel={product.name}
        onSubmit={handleSubmitTicket}
        isSubmitting={createTicketMutation.isPending}
        error={reportError}
      />
    </div>
  );
}
