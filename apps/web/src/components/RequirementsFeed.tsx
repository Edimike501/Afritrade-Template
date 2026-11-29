"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Search,
  ArrowLeft,
  ArrowRight,
  X,
  Plus,
  Repeat,
  Clock,
  MapPin,
  Gavel,
  Coins,
  Building2,
} from "lucide-react";
import {
  Role,
  COUNTRY_CONFIG,
  SUPPORTED_COUNTRY_CODES,
  formatMinorMoney,
} from "@afritrade/shared";
import {
  usePublicRequirements,
  useCategories,
  useCountries,
  type RequirementDto,
} from "@afritrade/hooks";
import {
  Button,
  Input,
  EmptyState,
  Badge,
  Card,
  Dropdown,
  CategoryBadge,
  CorridorBadge,
  useAuth,
} from "@afritrade/ui";

const PAGE_SIZE = 12;

export interface RequirementsFeedProps {
  baseHref?: string;
  isDashboard?: boolean;
  onViewMyBids?: () => void;
}

function formatExpiryBadge(expiresAt: string): string {
  const expiryDate = new Date(expiresAt);
  if (Number.isNaN(expiryDate.getTime())) {
    return "Active";
  }
  const diffMs = expiryDate.getTime() - Date.now();
  const diffDays = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
  if (diffDays <= 0) {
    return "Expiring today";
  }
  if (diffDays <= 30) {
    return `${diffDays}d remaining`;
  }
  return `Expires ${expiryDate.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  })}`;
}

export function RequirementsFeed({
  baseHref = "/requirements",
  isDashboard = false,
  onViewMyBids,
}: RequirementsFeedProps) {
  const { user } = useAuth();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [categoryId, setCategoryId] = useState<string>("");
  const [country, setCountry] = useState<string>("");

  const { data: countries } = useCountries();
  const { data: categories } = useCategories();
  const { data, isLoading } = usePublicRequirements({
    page,
    limit: PAGE_SIZE,
    q: search.trim() || undefined,
    categoryId: categoryId || undefined,
    country: country || undefined,
  });

  const requirements: RequirementDto[] =
    data?.items ?? (Array.isArray(data) ? data : []);
  const total = data?.total ?? requirements.length;
  const totalPages =
    data?.totalPages ?? Math.max(1, Math.ceil(total / PAGE_SIZE));

  const handleReset = () => {
    setSearch("");
    setCategoryId("");
    setCountry("");
    setPage(1);
  };

  const fallbackCountries = SUPPORTED_COUNTRY_CODES.map((code) => ({
    isoCode: code,
    name: COUNTRY_CONFIG[code].name,
  }));

  const countryFilterOptions = [
    { value: "", label: "All Destination Countries" },
    ...(countries && countries.length > 0 ? countries : fallbackCountries).map(
      (c) => ({
        value: c.isoCode,
        label: `${c.name} (${c.isoCode})`,
      }),
    ),
  ];

  const categoryFilterOptions = [
    { value: "", label: "All Categories" },
    ...(categories || []).map((cat) => ({
      value: cat.id,
      label: cat.name,
    })),
  ];

  const selectedCategoryName =
    categories?.find((c) => c.id === categoryId)?.name ?? categoryId;

  function renderHeaderCta() {
    if (!user) {
      return (
        <Button asChild variant="primary" size="md" leftIcon={<Plus size={16} />}>
          <Link href="/register?role=BUYER">Post an RFQ</Link>
        </Button>
      );
    }

    if (user.role === Role.BUYER) {
      return (
        <Button asChild variant="primary" size="md" leftIcon={<Plus size={16} />}>
          <Link href="/dashboard/requirements/new">Post an RFQ</Link>
        </Button>
      );
    }

    if (user.role === Role.SUPPLIER) {
      if (onViewMyBids) {
        return (
          <Button
            type="button"
            variant="outline"
            size="md"
            leftIcon={<Gavel size={16} />}
            onClick={onViewMyBids}
          >
            View My Bids
          </Button>
        );
      }
      return (
        <Button asChild variant="outline" size="md" leftIcon={<Gavel size={16} />}>
          <Link href="/dashboard/requirements">Open in Supplier Portal</Link>
        </Button>
      );
    }

    if (user.role === Role.LOGISTICS) {
      return (
        <Button asChild variant="outline" size="md">
          <Link href="/shipments">View Assigned Shipments</Link>
        </Button>
      );
    }

    return null;
  }

  return (
    <div
      className={
        isDashboard
          ? "space-y-6"
          : "max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-6"
      }
    >
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-4 border-b border-border">
        <div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-secondary text-secondary-foreground border border-border text-xs font-semibold mb-2.5">
            <span className="w-2 h-2 rounded-full bg-primary animate-pulse" />
            <span>Open Cross-Border Procurement RFQs</span>
          </div>
          <h1 className="font-display font-extrabold text-2xl sm:text-3xl text-foreground tracking-tight">
            Open Buyer RFQs
          </h1>
          <p className="text-muted-foreground text-sm mt-1 max-w-2xl leading-relaxed">
            Requests for Quotation (RFQs) posted by buyers across Nigeria, South
            Africa, Ghana, Benin, and Togo. Verified suppliers can submit
            competitive bids and unlock buyer contacts.
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          {renderHeaderCta()}
        </div>
      </div>

      {/* Filter & Search Bar */}
      <Card className="p-4 sm:p-5 bg-card border-border shadow-xs">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5">
          <div className="md:col-span-6">
            <Input
              id="req-search-input"
              type="text"
              placeholder="Search requirements (e.g. Yellow Maize, Raw Cashew, Shea Butter)..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              leftIcon={<Search size={18} />}
            />
          </div>

          <div className="md:col-span-3">
            <Dropdown
              id="req-country-filter"
              value={country}
              onChange={(val) => {
                setCountry(val);
                setPage(1);
              }}
              options={countryFilterOptions}
              fullWidth={true}
              placeholder="Destination Country"
            />
          </div>

          <div className="md:col-span-3">
            <Dropdown
              id="req-category-filter"
              value={categoryId}
              onChange={(val) => {
                setCategoryId(val);
                setPage(1);
              }}
              options={categoryFilterOptions}
              fullWidth={true}
              placeholder="Filter by Category"
            />
          </div>
        </div>

        {/* Active Filter Chips */}
        {(search || categoryId || country) && (
          <div className="mt-4 pt-3.5 border-t border-border flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2 flex-wrap text-xs">
              <span className="text-muted-foreground font-semibold">
                Active Filters:
              </span>
              {search && (
                <Badge variant="outline" className="gap-1.5 py-1">
                  <span>Keyword: &quot;{search}&quot;</span>
                  <button
                    type="button"
                    onClick={() => setSearch("")}
                    className="hover:text-destructive"
                  >
                    <X size={12} />
                  </button>
                </Badge>
              )}
              {country && (
                <Badge variant="outline" className="gap-1.5 py-1">
                  <span>Destination: {country}</span>
                  <button
                    type="button"
                    onClick={() => setCountry("")}
                    className="hover:text-destructive"
                  >
                    <X size={12} />
                  </button>
                </Badge>
              )}
              {categoryId && (
                <Badge variant="outline" className="gap-1.5 py-1">
                  <span>Category: {selectedCategoryName}</span>
                  <button
                    type="button"
                    onClick={() => setCategoryId("")}
                    className="hover:text-destructive"
                  >
                    <X size={12} />
                  </button>
                </Badge>
              )}
            </div>
            <button
              type="button"
              onClick={handleReset}
              className="text-xs text-primary font-bold hover:underline"
            >
              Clear All Filters
            </button>
          </div>
        )}
      </Card>

      {/* Results Header */}
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span className="font-semibold text-foreground">
          Showing {requirements.length} of {total} open trade requirements
        </span>
        <span>
          Page {page} of {totalPages}
        </span>
      </div>

      {/* Requirement Cards Grid */}
      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {Array.from({ length: 6 }).map((_, i) => (
            <Card key={i} className="h-64 animate-pulse bg-muted/40 p-5" />
          ))}
        </div>
      ) : requirements.length === 0 ? (
        <EmptyState
          title="No open requirements found"
          description="No active trade requirements match your current destination and category filters. Try clearing filters or post a new procurement requirement."
          action={
            <Button variant="outline" size="sm" onClick={handleReset}>
              Clear Active Filters
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {requirements.map((req) => {
            const detailHref = `${baseHref}/${req.id}`;
            return (
              <Card
                key={req.id}
                className="flex flex-col justify-between p-5 bg-card border-border hover:border-primary/60 transition-all shadow-xs group"
              >
                <div className="space-y-3">
                  {/* Top Meta Row */}
                  <div className="flex items-start justify-between gap-2 flex-wrap">
                    <CategoryBadge
                      category={req.category}
                      measureUnit={{
                        code: req.unit.code,
                        name: req.unit.label,
                        symbol: req.unit.code,
                      }}
                      size="sm"
                    />
                    <div className="flex items-center gap-1.5">
                      <Badge
                        variant={req.isRecurring ? "primary" : "outline"}
                        size="sm"
                        icon={<Repeat size={11} />}
                      >
                        {req.isRecurring ? "Recurring" : "One-off"}
                      </Badge>
                    </div>
                  </div>

                  {/* Title & Snippet */}
                  <div>
                    <Link href={detailHref} className="block">
                      <h3 className="font-display font-bold text-base text-foreground group-hover:text-primary transition-colors line-clamp-1 mb-1">
                        {req.title}
                      </h3>
                    </Link>
                    <p className="text-xs text-muted-foreground line-clamp-2 leading-relaxed">
                      {req.description}
                    </p>
                  </div>

                  {/* Quantity & Target Budget Box */}
                  <div className="grid grid-cols-2 gap-2.5 p-3 rounded-md bg-muted/30 border border-border/60 text-xs">
                    <div>
                      <span className="text-[11px] text-muted-foreground block">
                        Required Volume
                      </span>
                      <span className="font-mono font-bold text-foreground tabular-nums">
                        {req.quantity.toLocaleString()} {req.unit.label}
                      </span>
                    </div>
                    <div>
                      <span className="text-[11px] text-muted-foreground block">
                        Target Budget
                      </span>
                      <span className="font-mono font-bold text-foreground tabular-nums flex items-center gap-1">
                        <Coins size={12} className="text-accent shrink-0" />
                        {req.targetBudget
                          ? formatMinorMoney(
                              req.targetBudget.amountMinor,
                              req.targetBudget.currency,
                            )
                          : "Open to Bids"}
                      </span>
                    </div>
                  </div>

                  {/* Destination, Buyer & Expiry */}
                  <div className="space-y-1.5 text-xs text-muted-foreground pt-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5 truncate">
                        <MapPin size={13} className="shrink-0 text-primary" />
                        <span className="truncate font-medium text-foreground">
                          {req.destinationCity}, {req.destinationCountry.name}
                        </span>
                      </span>
                      <CorridorBadge
                        country={req.destinationCountry.isoCode}
                        size="sm"
                      />
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5 truncate">
                        <Building2 size={13} className="shrink-0" />
                        <span className="truncate">{req.buyerDisplayName}</span>
                      </span>
                      <span className="inline-flex items-center gap-1 text-[11px] font-mono tabular-nums text-muted-foreground">
                        <Clock size={12} />
                        {formatExpiryBadge(req.expiresAt)}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Card Footer */}
                <div className="mt-4 pt-3.5 border-t border-border flex items-center justify-between gap-2">
                  <Badge
                    variant="secondary"
                    size="sm"
                    icon={<Gavel size={12} className="text-primary" />}
                  >
                    <span className="font-mono tabular-nums">
                      {req.bidCount} {req.bidCount === 1 ? "Bid" : "Bids"}
                    </span>
                  </Badge>

                  <Link
                    href={detailHref}
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-primary hover:underline min-h-[36px]"
                  >
                    <span>View &amp; Bid</span>
                    <ArrowRight size={14} />
                  </Link>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Pagination Controls */}
      {totalPages > 1 && (
        <div className="mt-8 flex items-center justify-center gap-3">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page <= 1}
            className="gap-1"
          >
            <ArrowLeft size={16} />
            <span>Previous</span>
          </Button>

          <span className="text-xs font-semibold text-muted-foreground px-2">
            Page {page} of {totalPages}
          </span>

          <Button
            variant="outline"
            size="sm"
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            disabled={page >= totalPages}
            className="gap-1"
          >
            <span>Next</span>
            <ArrowRight size={16} />
          </Button>
        </div>
      )}
    </div>
  );
}
