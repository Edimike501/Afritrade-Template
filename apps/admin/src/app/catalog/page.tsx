"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  Package,
  FileText,
  Search,
  RefreshCw,
  MapPin,
  Building2,
  CheckCircle2,
  XCircle,
  Clock,
  ShieldAlert,
  ChevronLeft,
  ChevronRight,
  Repeat,
} from "lucide-react";
import {
  RequirementStatus,
  formatMinorMoney,
  type RequirementDto,
} from "@afritrade/shared";
import {
  useAdminProducts,
  useAdminRequirements,
  useCategories,
  useCountries,
  type ProductDto,
} from "@afritrade/hooks";
import {
  RequireAdmin,
  Card,
  Button,
  Input,
  Badge,
  CategoryBadge,
  EmptyState,
} from "@afritrade/ui";

type CatalogTab = "products" | "requirements";
type ProductStatusFilter = "ALL" | "ACTIVE" | "INACTIVE";
type RequirementStatusFilter = "ALL" | RequirementStatus;

function ProductStatusBadge({ isActive }: { isActive: boolean }) {
  return isActive ? (
    <Badge variant="success" size="sm" icon={<CheckCircle2 size={11} />}>
      ACTIVE
    </Badge>
  ) : (
    <Badge variant="secondary" size="sm" icon={<XCircle size={11} />}>
      INACTIVE
    </Badge>
  );
}

function RequirementStatusBadge({ status }: { status: RequirementStatus }) {
  switch (status) {
    case RequirementStatus.OPEN:
      return (
        <Badge variant="success" size="sm" icon={<CheckCircle2 size={11} />}>
          OPEN
        </Badge>
      );
    case RequirementStatus.PENDING_REVIEW:
      return (
        <Badge variant="warning" size="sm" icon={<Clock size={11} />}>
          PENDING REVIEW
        </Badge>
      );
    case RequirementStatus.AWARDED:
      return (
        <Badge variant="primary" size="sm" icon={<CheckCircle2 size={11} />}>
          AWARDED
        </Badge>
      );
    case RequirementStatus.REJECTED:
      return (
        <Badge variant="destructive" size="sm" icon={<XCircle size={11} />}>
          REJECTED
        </Badge>
      );
    case RequirementStatus.EXPIRED:
      return (
        <Badge variant="secondary" size="sm" icon={<Clock size={11} />}>
          EXPIRED
        </Badge>
      );
    case RequirementStatus.CANCELLED:
    default:
      return (
        <Badge variant="secondary" size="sm">
          {status}
        </Badge>
      );
  }
}

export default function AdminCatalogAndRequirementsPage() {
  const [activeTab, setActiveTab] = useState<CatalogTab>("products");

  // Products filters
  const [productSearch, setProductSearch] = useState("");
  const [productCountry, setProductCountry] = useState("ALL");
  const [productCategoryId, setProductCategoryId] = useState("ALL");
  const [productStatus, setProductStatus] = useState<ProductStatusFilter>("ALL");
  const [productPage, setProductPage] = useState(1);

  // Requirements filters
  const [reqSearch, setReqSearch] = useState("");
  const [reqCountry, setReqCountry] = useState("ALL");
  const [reqCategoryId, setReqCategoryId] = useState("ALL");
  const [reqStatus, setReqStatus] = useState<RequirementStatusFilter>("ALL");
  const [reqPage, setReqPage] = useState(1);

  const { data: countries = [] } = useCountries();
  const { data: categories = [] } = useCategories();

  const {
    data: productsData,
    isLoading: isLoadingProducts,
    refetch: refetchProducts,
  } = useAdminProducts({
    page: productPage,
    limit: 20,
    ...(productSearch.trim() ? { q: productSearch.trim() } : {}),
    ...(productCountry !== "ALL" ? { country: productCountry } : {}),
    ...(productCategoryId !== "ALL" ? { categoryId: productCategoryId } : {}),
    ...(productStatus === "ACTIVE"
      ? { isActive: true }
      : productStatus === "INACTIVE"
        ? { isActive: false }
        : {}),
  });

  const {
    data: requirementsData,
    isLoading: isLoadingRequirements,
    refetch: refetchRequirements,
  } = useAdminRequirements({
    page: reqPage,
    limit: 20,
    ...(reqSearch.trim() ? { q: reqSearch.trim() } : {}),
    ...(reqCountry !== "ALL" ? { country: reqCountry } : {}),
    ...(reqCategoryId !== "ALL" ? { categoryId: reqCategoryId } : {}),
    ...(reqStatus !== "ALL" ? { status: reqStatus } : {}),
  });

  const products: ProductDto[] = productsData?.items ?? [];
  const totalProducts = productsData?.total ?? products.length;
  const productTotalPages = productsData?.totalPages ?? 1;

  const requirements: RequirementDto[] = requirementsData?.items ?? [];
  const totalRequirements = requirementsData?.total ?? requirements.length;
  const reqTotalPages = requirementsData?.totalPages ?? 1;

  const handleRefresh = () => {
    if (activeTab === "products") {
      void refetchProducts();
    } else {
      void refetchRequirements();
    }
  };

  return (
    <RequireAdmin>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-border">
          <div>
            <div className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-secondary text-secondary-foreground border border-border text-xs font-semibold mb-2">
              <Package size={14} className="text-primary" />
              <span>Marketplace Oversight · Catalog &amp; Requirements</span>
            </div>
            <h1 className="font-display font-extrabold text-2xl sm:text-3xl text-foreground">
              Catalog &amp; Requirements
            </h1>
            <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
              Inspect all supplier catalog products and buyer trade requirements across every status and corridor.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Link href="/moderation">
              <Button variant="outline" size="sm" className="text-xs">
                <ShieldAlert size={14} className="mr-1.5" />
                Moderation Queue
              </Button>
            </Link>
            <Button
              variant="outline"
              size="sm"
              onClick={handleRefresh}
              className="text-xs"
            >
              <RefreshCw size={14} className="mr-1.5" />
              Refresh
            </Button>
          </div>
        </div>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <Card className="p-4 bg-card border-border">
            <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              Catalog Products
            </div>
            <div className="mt-1.5 flex items-baseline justify-between">
              <span className="text-2xl font-display font-extrabold text-foreground">
                {totalProducts}
              </span>
              <span className="text-xs text-muted-foreground">Total listings</span>
            </div>
          </Card>

          <Card className="p-4 bg-card border-border">
            <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              Active on Page
            </div>
            <div className="mt-1.5 flex items-baseline justify-between">
              <span className="text-2xl font-display font-extrabold text-primary">
                {products.filter((p) => p.isActive).length}
              </span>
              <span className="text-xs text-muted-foreground">
                of {products.length} shown
              </span>
            </div>
          </Card>

          <Card className="p-4 bg-card border-border">
            <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              Trade Requirements
            </div>
            <div className="mt-1.5 flex items-baseline justify-between">
              <span className="text-2xl font-display font-extrabold text-foreground">
                {totalRequirements}
              </span>
              <span className="text-xs text-muted-foreground">All statuses</span>
            </div>
          </Card>

          <Card className="p-4 bg-card border-border">
            <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              Open RFQs on Page
            </div>
            <div className="mt-1.5 flex items-baseline justify-between">
              <span className="text-2xl font-display font-extrabold text-primary">
                {
                  requirements.filter(
                    (r) => r.status === RequirementStatus.OPEN,
                  ).length
                }
              </span>
              <span className="text-xs text-muted-foreground">
                of {requirements.length} shown
              </span>
            </div>
          </Card>
        </div>

        {/* Tab Switcher */}
        <div
          role="tablist"
          aria-label="Catalog and Requirements views"
          className="flex items-center gap-2 border-b border-border pb-3"
        >
          <button
            type="button"
            role="tab"
            id="tab-products"
            aria-selected={activeTab === "products"}
            aria-controls="panel-products"
            onClick={() => setActiveTab("products")}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition-colors ${
              activeTab === "products"
                ? "bg-primary text-primary-foreground shadow-xs"
                : "bg-card text-muted-foreground hover:text-foreground border border-border"
            }`}
          >
            <Package size={15} />
            <span>Products</span>
            <Badge
              variant={activeTab === "products" ? "secondary" : "primary"}
              size="sm"
            >
              {totalProducts}
            </Badge>
          </button>

          <button
            type="button"
            role="tab"
            id="tab-requirements"
            aria-selected={activeTab === "requirements"}
            aria-controls="panel-requirements"
            onClick={() => setActiveTab("requirements")}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition-colors ${
              activeTab === "requirements"
                ? "bg-primary text-primary-foreground shadow-xs"
                : "bg-card text-muted-foreground hover:text-foreground border border-border"
            }`}
          >
            <FileText size={15} />
            <span>Requirements</span>
            <Badge
              variant={activeTab === "requirements" ? "secondary" : "primary"}
              size="sm"
            >
              {totalRequirements}
            </Badge>
          </button>
        </div>

        {/* Tab 1: Products (Catalog) */}
        {activeTab === "products" && (
          <section
            id="panel-products"
            role="tabpanel"
            aria-labelledby="tab-products"
            className="space-y-4"
          >
            <Card className="p-4 bg-card border-border space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                <div className="md:col-span-2">
                  <Input
                    id="admin-product-search"
                    placeholder="Search products by name or description..."
                    value={productSearch}
                    onChange={(e) => {
                      setProductSearch(e.target.value);
                      setProductPage(1);
                    }}
                    leftIcon={<Search size={16} />}
                  />
                </div>

                <div>
                  <label htmlFor="admin-product-country" className="sr-only">
                    Filter by country
                  </label>
                  <select
                    id="admin-product-country"
                    value={productCountry}
                    onChange={(e) => {
                      setProductCountry(e.target.value);
                      setProductPage(1);
                    }}
                    className="w-full h-10 px-3 rounded-lg border border-border bg-background text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                  >
                    <option value="ALL">All Countries</option>
                    {countries.map((c) => (
                      <option key={c.id} value={c.isoCode}>
                        {c.name} ({c.isoCode})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="admin-product-category" className="sr-only">
                    Filter by category
                  </label>
                  <select
                    id="admin-product-category"
                    value={productCategoryId}
                    onChange={(e) => {
                      setProductCategoryId(e.target.value);
                      setProductPage(1);
                    }}
                    className="w-full h-10 px-3 rounded-lg border border-border bg-background text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                  >
                    <option value="ALL">All Categories</option>
                    {categories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                {(["ALL", "ACTIVE", "INACTIVE"] as const).map((status) => (
                  <button
                    key={status}
                    type="button"
                    onClick={() => {
                      setProductStatus(status);
                      setProductPage(1);
                    }}
                    className={`px-3 py-1 rounded-full text-xs font-semibold transition-colors ${
                      productStatus === status
                        ? "bg-primary text-primary-foreground font-bold shadow-xs"
                        : "bg-muted text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {status === "ALL"
                      ? "All Statuses"
                      : status === "ACTIVE"
                        ? "Active"
                        : "Inactive"}
                  </button>
                ))}
              </div>
            </Card>

            {isLoadingProducts ? (
              <Card className="p-8 text-center text-sm text-muted-foreground bg-card border-border">
                Loading supplier catalog products...
              </Card>
            ) : products.length === 0 ? (
              <Card className="p-8 bg-card border-border">
                <EmptyState
                  icon={<Package size={24} className="text-muted-foreground" />}
                  title="No products found"
                  description="No supplier catalog products match the current search or filter criteria."
                />
              </Card>
            ) : (
              <Card className="overflow-hidden bg-card border-border">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-border bg-muted/40 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                        <th className="py-3 px-4">Product</th>
                        <th className="py-3 px-4">Category</th>
                        <th className="py-3 px-4">Supplier</th>
                        <th className="py-3 px-4">Unit Price</th>
                        <th className="py-3 px-4">Status</th>
                        <th className="py-3 px-4">Created</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border text-sm">
                      {products.map((product) => (
                        <tr
                          key={product.id}
                          className="hover:bg-muted/20 transition-colors"
                        >
                          <td className="py-3.5 px-4 max-w-xs">
                            <div className="flex items-start gap-3">
                              {product.imageUrl ? (
                                <img
                                  src={product.imageUrl}
                                  alt={product.name}
                                  className="w-10 h-10 rounded-md object-cover border border-border shrink-0"
                                />
                              ) : (
                                <div className="w-10 h-10 rounded-md bg-muted border border-border flex items-center justify-center shrink-0">
                                  <Package
                                    size={16}
                                    className="text-muted-foreground"
                                  />
                                </div>
                              )}
                              <div className="min-w-0">
                                <div className="font-semibold text-foreground truncate">
                                  {product.name}
                                </div>
                                <div className="text-xs text-muted-foreground line-clamp-1">
                                  {product.description}
                                </div>
                              </div>
                            </div>
                          </td>

                          <td className="py-3.5 px-4 whitespace-nowrap">
                            {product.category ? (
                              <CategoryBadge category={product.category} />
                            ) : (
                              <span className="text-xs text-muted-foreground">
                                Uncategorized
                              </span>
                            )}
                          </td>

                          <td className="py-3.5 px-4">
                            <div className="flex items-center gap-1.5 font-medium text-foreground">
                              <Building2
                                size={13}
                                className="text-muted-foreground shrink-0"
                              />
                              <span className="truncate max-w-[180px]">
                                {product.supplier?.businessName ??
                                  product.businessProfile?.businessName ??
                                  "Supplier"}
                              </span>
                            </div>
                            {(product.supplier?.countryName ||
                              product.supplier?.countryCode) && (
                              <div className="flex items-center gap-1 text-xs text-muted-foreground mt-0.5">
                                <MapPin size={11} />
                                <span>
                                  {product.supplier?.countryName ||
                                    product.supplier?.countryCode}
                                </span>
                              </div>
                            )}
                          </td>

                          <td className="py-3.5 px-4 whitespace-nowrap font-semibold text-foreground">
                            {product.currencyCode ?? "USD"} {product.price}
                          </td>

                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <ProductStatusBadge isActive={product.isActive} />
                          </td>

                          <td className="py-3.5 px-4 whitespace-nowrap text-xs text-muted-foreground">
                            {product.createdAt
                              ? new Date(product.createdAt).toLocaleDateString()
                              : "—"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {productTotalPages > 1 && (
                  <div className="flex items-center justify-between px-4 py-3 border-t border-border bg-muted/20 text-xs">
                    <span className="text-muted-foreground">
                      Page {productPage} of {productTotalPages} ({totalProducts}{" "}
                      products)
                    </span>
                    <div className="flex items-center gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={productPage <= 1}
                        onClick={() =>
                          setProductPage((prev) => Math.max(1, prev - 1))
                        }
                      >
                        <ChevronLeft size={14} className="mr-1" />
                        Previous
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={productPage >= productTotalPages}
                        onClick={() =>
                          setProductPage((prev) =>
                            Math.min(productTotalPages, prev + 1),
                          )
                        }
                      >
                        Next
                        <ChevronRight size={14} className="ml-1" />
                      </Button>
                    </div>
                  </div>
                )}
              </Card>
            )}
          </section>
        )}

        {/* Tab 2: Requirements */}
        {activeTab === "requirements" && (
          <section
            id="panel-requirements"
            role="tabpanel"
            aria-labelledby="tab-requirements"
            className="space-y-4"
          >
            <Card className="p-4 bg-card border-border space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                <div className="md:col-span-2">
                  <Input
                    id="admin-requirement-search"
                    placeholder="Search requirements by title or description..."
                    value={reqSearch}
                    onChange={(e) => {
                      setReqSearch(e.target.value);
                      setReqPage(1);
                    }}
                    leftIcon={<Search size={16} />}
                  />
                </div>

                <div>
                  <label
                    htmlFor="admin-requirement-country"
                    className="sr-only"
                  >
                    Filter by destination country
                  </label>
                  <select
                    id="admin-requirement-country"
                    value={reqCountry}
                    onChange={(e) => {
                      setReqCountry(e.target.value);
                      setReqPage(1);
                    }}
                    className="w-full h-10 px-3 rounded-lg border border-border bg-background text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                  >
                    <option value="ALL">All Destinations</option>
                    {countries.map((c) => (
                      <option key={c.id} value={c.isoCode}>
                        {c.name} ({c.isoCode})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="admin-requirement-category"
                    className="sr-only"
                  >
                    Filter by category
                  </label>
                  <select
                    id="admin-requirement-category"
                    value={reqCategoryId}
                    onChange={(e) => {
                      setReqCategoryId(e.target.value);
                      setReqPage(1);
                    }}
                    className="w-full h-10 px-3 rounded-lg border border-border bg-background text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                  >
                    <option value="ALL">All Categories</option>
                    {categories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                {(
                  [
                    "ALL",
                    RequirementStatus.OPEN,
                    RequirementStatus.PENDING_REVIEW,
                    RequirementStatus.AWARDED,
                    RequirementStatus.EXPIRED,
                    RequirementStatus.CANCELLED,
                    RequirementStatus.REJECTED,
                  ] as const
                ).map((status) => (
                  <button
                    key={status}
                    type="button"
                    onClick={() => {
                      setReqStatus(status);
                      setReqPage(1);
                    }}
                    className={`px-3 py-1 rounded-full text-xs font-semibold transition-colors ${
                      reqStatus === status
                        ? "bg-primary text-primary-foreground font-bold shadow-xs"
                        : "bg-muted text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {status === "ALL"
                      ? "All Statuses"
                      : status.replace("_", " ")}
                  </button>
                ))}
              </div>
            </Card>

            {isLoadingRequirements ? (
              <Card className="p-8 text-center text-sm text-muted-foreground bg-card border-border">
                Loading buyer trade requirements...
              </Card>
            ) : requirements.length === 0 ? (
              <Card className="p-8 bg-card border-border">
                <EmptyState
                  icon={<FileText size={24} className="text-muted-foreground" />}
                  title="No requirements found"
                  description="No buyer trade requirements match the current search or filter criteria."
                />
              </Card>
            ) : (
              <Card className="overflow-hidden bg-card border-border">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-border bg-muted/40 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                        <th className="py-3 px-4">Requirement</th>
                        <th className="py-3 px-4">Category</th>
                        <th className="py-3 px-4">Buyer</th>
                        <th className="py-3 px-4">Quantity &amp; Destination</th>
                        <th className="py-3 px-4">Target Budget</th>
                        <th className="py-3 px-4">Bids</th>
                        <th className="py-3 px-4">Status</th>
                        <th className="py-3 px-4">Expires</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border text-sm">
                      {requirements.map((req) => (
                        <tr
                          key={req.id}
                          className="hover:bg-muted/20 transition-colors"
                        >
                          <td className="py-3.5 px-4 max-w-xs">
                            <div className="font-semibold text-foreground line-clamp-1">
                              {req.title}
                            </div>
                            <div className="text-xs text-muted-foreground line-clamp-1 mt-0.5">
                              {req.description}
                            </div>
                            {req.isRecurring && (
                              <span className="inline-flex items-center gap-1 text-[11px] text-primary font-medium mt-1">
                                <Repeat size={11} />
                                Recurring
                              </span>
                            )}
                          </td>

                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <CategoryBadge category={req.category} />
                          </td>

                          <td className="py-3.5 px-4">
                            <div className="font-medium text-foreground truncate max-w-[160px]">
                              {req.buyerDisplayName}
                            </div>
                            {req.buyerTrustLevel && (
                              <div className="text-[11px] text-muted-foreground">
                                Trust: {req.buyerTrustLevel}
                              </div>
                            )}
                          </td>

                          <td className="py-3.5 px-4">
                            <div className="font-medium text-foreground whitespace-nowrap">
                              {req.quantity.toLocaleString()} {req.unit.label}
                            </div>
                            <div className="flex items-center gap-1 text-xs text-muted-foreground mt-0.5">
                              <MapPin size={11} className="shrink-0" />
                              <span className="truncate max-w-[160px]">
                                {req.destinationCity},{" "}
                                {req.destinationCountry.name}
                              </span>
                            </div>
                          </td>

                          <td className="py-3.5 px-4 whitespace-nowrap font-semibold text-foreground">
                            {req.targetBudget
                              ? formatMinorMoney(
                                  req.targetBudget.amountMinor,
                                  req.targetBudget.currency,
                                )
                              : "Negotiable"}
                          </td>

                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <Badge variant="secondary" size="sm">
                              {req.bidCount}
                            </Badge>
                          </td>

                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <RequirementStatusBadge status={req.status} />
                          </td>

                          <td className="py-3.5 px-4 whitespace-nowrap text-xs text-muted-foreground">
                            {new Date(req.expiresAt).toLocaleDateString()}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {reqTotalPages > 1 && (
                  <div className="flex items-center justify-between px-4 py-3 border-t border-border bg-muted/20 text-xs">
                    <span className="text-muted-foreground">
                      Page {reqPage} of {reqTotalPages} ({totalRequirements}{" "}
                      requirements)
                    </span>
                    <div className="flex items-center gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={reqPage <= 1}
                        onClick={() =>
                          setReqPage((prev) => Math.max(1, prev - 1))
                        }
                      >
                        <ChevronLeft size={14} className="mr-1" />
                        Previous
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={reqPage >= reqTotalPages}
                        onClick={() =>
                          setReqPage((prev) =>
                            Math.min(reqTotalPages, prev + 1),
                          )
                        }
                      >
                        Next
                        <ChevronRight size={14} className="ml-1" />
                      </Button>
                    </div>
                  </div>
                )}
              </Card>
            )}
          </section>
        )}
      </div>
    </RequireAdmin>
  );
}
