"use client";

import { useState } from "react";
import { Search, ArrowLeft, ArrowRight, X } from "lucide-react";
import {
  COUNTRY_CONFIG,
  SUPPORTED_COUNTRY_CODES,
  getCountryConfig,
} from "@afritrade/shared";
import { useProducts, useCountries, useCategories, type ProductDto } from "@afritrade/hooks";
import { ProductCard } from "@/components/ProductCard";
import {
  Button,
  Input,
  ViewModeToggle,
  EmptyState,
  Badge,
  Card,
  Dropdown,
  GlobalLoader,
} from "@afritrade/ui";

const PAGE_SIZE = 12;

export interface MarketplaceCatalogProps {
  baseHref?: string;
  isDashboard?: boolean;
}

export function MarketplaceCatalog({
  baseHref = "/marketplace",
  isDashboard = false,
}: MarketplaceCatalogProps) {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [categoryId, setCategoryId] = useState<string>("");
  const [country, setCountry] = useState<string>("");
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");

  const { data: countries } = useCountries();
  const { data: categories } = useCategories();
  const { data, isLoading } = useProducts({
    page,
    limit: PAGE_SIZE,
    q: search.trim() || undefined,
    categoryId: categoryId || undefined,
    country: country || undefined,
  });

  const products: ProductDto[] = data?.items ?? (Array.isArray(data) ? data : []);
  const total = data?.total ?? products.length;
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
    { value: "", label: "All Countries" },
    ...(countries && countries.length > 0 ? countries : fallbackCountries).map((c) => ({
      value: c.isoCode,
      label: `${c.name} (${c.isoCode})`,
    })),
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

  return (
    <div className={isDashboard ? "space-y-6" : "max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12"}>
      {/* Catalog Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-4 border-b border-border">
        <div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-secondary text-secondary-foreground border border-border text-xs font-semibold mb-2.5">
            <span className="w-2 h-2 rounded-full bg-primary animate-pulse"></span>
            <span>Nigeria · South Africa · Ghana · Benin · Togo Wholesale Network</span>
          </div>
          <h1 className="font-display font-extrabold text-2xl sm:text-3xl text-foreground tracking-tight">
            Wholesale Marketplace
          </h1>
          <p className="text-muted-foreground text-sm mt-1 max-w-2xl leading-relaxed">
            Discover verified agricultural commodities and commercial goods priced in direct supplier currencies with indicative local estimates.
          </p>
        </div>

        {/* View Mode Toggle */}
        <div className="flex items-center gap-3">
          <ViewModeToggle mode={viewMode} onChange={setViewMode} />
        </div>
      </div>

      {/* Filter & Search Bar */}
      <Card className="p-4 sm:p-5 bg-card border-border shadow-xs">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5">
          <div className="md:col-span-6">
            <Input
              id="search-input"
              type="text"
              placeholder="Search commodities (e.g. Yellow Maize, Cashew, Sesame)..."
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
              id="country-filter"
              value={country}
              onChange={(val) => {
                setCountry(val);
                setPage(1);
              }}
              options={countryFilterOptions}
              fullWidth={true}
              placeholder="Filter by Country"
            />
          </div>

          <div className="md:col-span-3">
            <Dropdown
              id="category-filter"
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

        {/* Quick Country Filter Chips */}
        <div className="mt-4 pt-3.5 border-t border-border flex items-center gap-2 overflow-x-auto pb-1 text-xs">
          <span className="font-bold uppercase tracking-wider text-muted-foreground whitespace-nowrap mr-1">
            Country:
          </span>
          <button
            type="button"
            onClick={() => {
              setCountry("");
              setPage(1);
            }}
            className={`px-3 py-1.5 rounded-full font-semibold transition-all shrink-0 border ${
              !country
                ? "bg-primary text-primary-foreground border-primary"
                : "bg-background text-muted-foreground border-border hover:border-primary hover:text-foreground"
            }`}
          >
            All Countries
          </button>
          {SUPPORTED_COUNTRY_CODES.map((code) => {
            const cfg = getCountryConfig(code) ?? COUNTRY_CONFIG[code];
            return (
              <button
                key={code}
                type="button"
                onClick={() => {
                  setCountry(code);
                  setPage(1);
                }}
                className={`px-3 py-1.5 rounded-full font-semibold transition-all shrink-0 border ${
                  country === code
                    ? "bg-primary text-primary-foreground border-primary"
                    : "bg-background text-muted-foreground border-border hover:border-primary hover:text-foreground"
                }`}
              >
                {cfg.flag} {cfg.name} ({cfg.isoCode})
              </button>
            );
          })}
        </div>

        {/* Active Filter Chips & Reset */}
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
                  <span>Country: {country}</span>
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
      <div className="flex flex-wrap items-center justify-between gap-3 border-y border-border/50 py-3">
        <div className="flex items-center gap-2.5">
          {isLoading ? (
            <span className="inline-flex items-center gap-2 text-xs font-medium text-muted-foreground">
              <span className="h-2 w-2 rounded-full bg-primary animate-pulse" />
              Fetching verified wholesale lots...
            </span>
          ) : (
            <>
              <span className="inline-flex items-center gap-1.5 rounded-md bg-primary/10 px-2 py-0.5 text-[11px] font-semibold text-primary">
                <span className="h-1.5 w-1.5 rounded-full bg-primary" />
                Verified Lots
              </span>
              <p className="text-xs text-muted-foreground">
                Showing{" "}
                <span className="font-semibold text-foreground tabular-nums">
                  {products.length}
                </span>{" "}
                of{" "}
                <span className="font-semibold text-foreground tabular-nums">
                  {total}
                </span>
              </p>
            </>
          )}
        </div>

        {!isLoading && (
          <div className="flex items-center gap-2">
            <span className="text-xs text-muted-foreground tabular-nums">
              Page <span className="font-semibold text-foreground">{page}</span> of{" "}
              <span className="font-semibold text-foreground">{totalPages}</span>
            </span>
            {totalPages > 1 && (
              <div className="inline-flex items-center rounded-lg border border-border/60 bg-background p-0.5">
                <button
                  type="button"
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={page <= 1}
                  aria-label="Previous page"
                  className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-40 disabled:pointer-events-none"
                >
                  <ArrowLeft size={13} />
                </button>
                <button
                  type="button"
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  disabled={page >= totalPages}
                  aria-label="Next page"
                  className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-40 disabled:pointer-events-none"
                >
                  <ArrowRight size={13} />
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Products Presentation */}
      {isLoading ? (
        <GlobalLoader
          label="Loading verified wholesale lots..."
          className="min-h-[320px]"
        />
      ) : products.length === 0 ? (
        <EmptyState
          title="No commodities found"
          description="No commodities found matching the selected corridor and category filters. Try expanding your search or clearing active filters."
          action={
            <Button variant="outline" size="sm" onClick={handleReset}>
              Clear Active Filters
            </Button>
          }
        />
      ) : viewMode === "grid" ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
          {products.map((product) => (
            <ProductCard
              key={product.id}
              product={product}
              viewMode="grid"
              baseHref={baseHref}
            />
          ))}
        </div>
      ) : (
        <div className="space-y-3.5">
          {products.map((product) => (
            <ProductCard
              key={product.id}
              product={product}
              viewMode="list"
              baseHref={baseHref}
            />
          ))}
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
