import React from "react";
import Link from "next/link";
import {
  ShieldCheck,
  CheckCircle2,
  Truck,
  ArrowRight,
  Store,
  MapPin,
  BadgeCheck,
  Package,
  FileText,
  ShoppingBag,
  Gavel,
} from "lucide-react";
import { siteConfig } from "@/config/site";
import { COUNTRY_CONFIG, SUPPORTED_COUNTRY_CODES } from "@afritrade/shared";
import {
  Card,
  Badge,
  CorridorBadge,
  SimulatedBadge,
  Button,
} from "@afritrade/ui";
import { PublicPlansSection } from "@/components/PublicPlansSection";

export default function HomePage() {
  return (
    <div className="flex flex-col min-h-screen bg-background">
      {/* Simulation Notice Banner */}
      <div className="bg-primary/10 border-b border-primary/20 py-2.5 px-4 text-center">
        <div className="max-w-7xl mx-auto flex items-center justify-center gap-2 text-xs sm:text-sm text-foreground">
          <SimulatedBadge />
          <span className="text-muted-foreground hidden sm:inline">•</span>
          <span className="text-muted-foreground">{siteConfig.demoNotice}</span>
        </div>
      </div>

      {/* SECTION 1: HERO (Plain What-Is-This + Split Live Product & Live RFQ Showcase) */}
      <section className="relative overflow-hidden pt-10 pb-16 sm:pt-16 sm:pb-24 border-b border-border bg-gradient-to-b from-card to-background">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            {/* Left Value Proposition */}
            <div className="lg:col-span-7 flex flex-col items-start">
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-secondary text-secondary-foreground border border-border mb-6 shadow-xs">
                <CheckCircle2 size={16} className="text-primary" />
                <span className="text-xs sm:text-sm font-bold text-foreground">
                  Nigeria · South Africa · Ghana · Benin · Togo
                </span>
              </div>

              <h1 className="font-display text-3xl sm:text-4xl lg:text-5xl font-extrabold text-foreground tracking-tight leading-tight mb-5">
                Buy, Sell, and Ship Wholesale Goods Across Africa
              </h1>

              <p className="text-base sm:text-lg text-muted-foreground leading-relaxed max-w-2xl mb-8">
                AfriTrade Connect brings together wholesale <strong>Buyers</strong>, government-verified <strong>Suppliers</strong>, and cross-border <strong>Logistics Partners</strong> across <strong>Nigeria, South Africa, Ghana, Benin, and Togo</strong>. Order directly from supplier catalogs or post an RFQ (Request for Quotation) to receive competitive supplier bids.
              </p>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3.5 w-full sm:w-auto">
                <Button
                  asChild
                  size="lg"
                  className="w-full sm:w-auto shadow-sm"
                >
                  <Link
                    href="/marketplace"
                    className="inline-flex items-center justify-center gap-2 text-primary-foreground"
                  >
                    <Store size={19} className="shrink-0" />
                    <span>Browse Products</span>
                  </Link>
                </Button>
                <Button
                  asChild
                  variant="outline"
                  size="lg"
                  className="w-full sm:w-auto"
                >
                  <Link
                    href="/requirements"
                    className="inline-flex items-center justify-center gap-2 text-foreground"
                  >
                    <FileText size={19} className="shrink-0" />
                    <span>Explore Open RFQs</span>
                  </Link>
                </Button>
              </div>

              <div className="mt-7 flex flex-wrap items-center gap-5 text-xs text-muted-foreground">
                <div className="flex items-center gap-1.5">
                  <BadgeCheck size={16} className="text-primary" />
                  <span>KYB-Verified Suppliers (CAC · CIPC · RGD · RCCM)</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Truck size={16} className="text-primary" />
                  <span>8-Milestone Corridor Freight</span>
                </div>
              </div>
            </div>

            {/* Right Split Showcase: 1 Live Product Lot + 1 Open Buyer RFQ */}
            <div className="lg:col-span-5 w-full">
              <Card className="p-5 sm:p-6 bg-card border-border shadow-md space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-border">
                  <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground font-sans">
                    Two Ways to Trade Live
                  </span>
                  <Badge variant="outline" className="text-[11px] gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-success"></span>
                    <span>5 Active Corridors</span>
                  </Badge>
                </div>

                {/* Mode 1: Live Wholesale Product Lot */}
                <Link href="/marketplace" className="block group">
                  <div className="p-3.5 rounded-lg border border-border/80 bg-background hover:border-primary/60 transition-colors">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-primary/10 text-primary">
                        Mode 1 · Direct Catalog Product
                      </span>
                      <CorridorBadge country="NG" />
                    </div>
                    <div className="flex gap-3.5 items-center">
                      <div className="w-12 h-12 rounded-md bg-muted/60 flex items-center justify-center shrink-0 border border-border">
                        <Package size={24} className="text-primary" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <h3 className="font-display font-bold text-sm text-foreground truncate group-hover:text-primary transition-colors">
                          Yellow Maize (Grade A)
                        </h3>
                        <p className="text-xs text-muted-foreground mb-1 flex items-center gap-1">
                          <MapPin size={12} />
                          <span>Kano, Nigeria · Min: 50 Bags</span>
                        </p>
                        <div className="flex items-baseline justify-between">
                          <span className="font-display font-extrabold text-sm text-foreground tabular-nums">
                            ₦ 25,000 / bag
                          </span>
                          <span className="text-[11px] text-primary font-semibold">
                            Order Direct →
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                </Link>

                {/* Mode 2: Open Buyer RFQ */}
                <Link href="/requirements" className="block group">
                  <div className="p-3.5 rounded-lg border border-border/80 bg-background hover:border-primary/60 transition-colors">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-accent/20 text-accent-foreground">
                        Mode 2 · Open Buyer RFQ
                      </span>
                      <CorridorBadge origin="BJ" destination="NG" />
                    </div>
                    <div className="flex gap-3.5 items-center">
                      <div className="w-12 h-12 rounded-md bg-muted/60 flex items-center justify-center shrink-0 border border-border">
                        <Gavel size={24} className="text-primary" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <h3 className="font-display font-bold text-sm text-foreground truncate group-hover:text-primary transition-colors">
                          Wanted: 40 Tonnes Raw Cashew &amp; Shea Nuts
                        </h3>
                        <p className="text-xs text-muted-foreground mb-1 flex items-center gap-1">
                          <MapPin size={12} />
                          <span>Cotonou (BJ) to Lagos (NG) · 4 Bids Received</span>
                        </p>
                        <div className="flex items-baseline justify-between">
                          <span className="font-display font-extrabold text-xs text-foreground">
                            Target: XOF / USD Quotes
                          </span>
                          <span className="text-[11px] text-primary font-semibold">
                            Submit Bid →
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                </Link>
              </Card>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 2: WHO ARE YOU? CHOOSE YOUR ROLE (id="roles") */}
      <section className="py-16 sm:py-24 bg-card border-b border-border" id="roles">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto mb-12">
            <span className="text-xs font-bold uppercase tracking-wider text-primary mb-2 block">
              Built for Three Sides of Trade
            </span>
            <h2 className="font-display text-2xl sm:text-3xl lg:text-4xl font-extrabold text-foreground mb-3">
              Who Are You? Choose Your Role
            </h2>
            <p className="text-sm sm:text-base text-muted-foreground">
              Every account gets a dedicated workspace tailored to buying, supplying, or moving cargo across Africa.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 lg:gap-8">
            {/* Role 1: Buyer */}
            <Card className="p-6 sm:p-7 bg-background border-border flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-5">
                  <div className="w-12 h-12 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
                    <ShoppingBag size={24} />
                  </div>
                  <Badge variant="success" size="sm">
                    Instant Access · No KYB Needed
                  </Badge>
                </div>
                <h3 className="font-display font-bold text-xl text-foreground mb-2">
                  Wholesale Buyer
                </h3>
                <p className="text-xs sm:text-sm text-muted-foreground mb-5 leading-relaxed">
                  For importers, manufacturers, distributors, and food processors sourcing bulk goods.
                </p>
                <ul className="space-y-2.5 text-xs sm:text-sm text-foreground mb-6">
                  <li className="flex items-start gap-2">
                    <CheckCircle2 size={15} className="text-primary shrink-0 mt-0.5" />
                    <span>Order directly from verified supplier product catalogs</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 size={15} className="text-primary shrink-0 mt-0.5" />
                    <span>Post custom RFQs and compare supplier bids side by side</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 size={15} className="text-primary shrink-0 mt-0.5" />
                    <span>Unlock verified supplier phone &amp; email with 1 credit</span>
                  </li>
                </ul>
              </div>
              <Button asChild className="w-full">
                <Link href="/register?role=BUYER">Register as Buyer</Link>
              </Button>
            </Card>

            {/* Role 2: Supplier */}
            <Card className="p-6 sm:p-7 bg-background border-border flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-5">
                  <div className="w-12 h-12 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
                    <Store size={24} />
                  </div>
                  <Badge variant="primary" size="sm">
                    Quick KYB Verification
                  </Badge>
                </div>
                <h3 className="font-display font-bold text-xl text-foreground mb-2">
                  Verified Supplier
                </h3>
                <p className="text-xs sm:text-sm text-muted-foreground mb-5 leading-relaxed">
                  For agricultural producers, cooperatives, and factories exporting across borders.
                </p>
                <ul className="space-y-2.5 text-xs sm:text-sm text-foreground mb-6">
                  <li className="flex items-start gap-2">
                    <CheckCircle2 size={15} className="text-primary shrink-0 mt-0.5" />
                    <span>List wholesale lots in NGN, ZAR, GHS, XOF, or USD</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 size={15} className="text-primary shrink-0 mt-0.5" />
                    <span>Bid on open Buyer RFQs and unlock Buyer contacts</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 size={15} className="text-primary shrink-0 mt-0.5" />
                    <span>Earn the Verified Exporter badge after registry check</span>
                  </li>
                </ul>
              </div>
              <Button asChild variant="outline" className="w-full">
                <Link href="/register?role=SUPPLIER">Register as Supplier</Link>
              </Button>
            </Card>

            {/* Role 3: Logistics Partner */}
            <Card className="p-6 sm:p-7 bg-background border-border flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-5">
                  <div className="w-12 h-12 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
                    <Truck size={24} />
                  </div>
                  <Badge variant="outline" size="sm">
                    KYB + Fleet &amp; Corridors Setup
                  </Badge>
                </div>
                <h3 className="font-display font-bold text-xl text-foreground mb-2">
                  Logistics Partner
                </h3>
                <p className="text-xs sm:text-sm text-muted-foreground mb-5 leading-relaxed">
                  For cross-border freight operators, haulage fleets, and corridor carriers.
                </p>
                <ul className="space-y-2.5 text-xs sm:text-sm text-foreground mb-6">
                  <li className="flex items-start gap-2">
                    <CheckCircle2 size={15} className="text-primary shrink-0 mt-0.5" />
                    <span>Register vehicle types, tonnage capacity &amp; trade corridors</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 size={15} className="text-primary shrink-0 mt-0.5" />
                    <span>Accept assigned shipments with 0 subscription fees</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 size={15} className="text-primary shrink-0 mt-0.5" />
                    <span>Report pickup, customs clearance, and delivery milestones</span>
                  </li>
                </ul>
              </div>
              <Button asChild variant="outline" className="w-full">
                <Link href="/register?role=LOGISTICS">Register as Logistics</Link>
              </Button>
            </Card>
          </div>
        </div>
      </section>

      {/* SECTION 3: TWO WAYS TO TRADE + TRACKED DELIVERY */}
      <section className="py-16 sm:py-24 bg-background border-b border-border">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto mb-12">
            <span className="text-xs font-bold uppercase tracking-wider text-primary mb-2 block">
              How Trade Works
            </span>
            <h2 className="font-display text-2xl sm:text-3xl lg:text-4xl font-extrabold text-foreground mb-3">
              Two Ways to Source, One Tracked Delivery Pipeline
            </h2>
            <p className="text-sm sm:text-base text-muted-foreground">
              Buyers and Suppliers can trade via ready-to-ship catalog listings or custom RFQ bidding — both converge into the same 8-step order and delivery tracker.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
            <Card className="p-6 sm:p-8 bg-card border-border">
              <Badge variant="primary" size="sm" className="mb-3">
                Way 1 · Direct Catalog Order
              </Badge>
              <h3 className="font-display text-xl font-bold text-foreground mb-2">
                Buy Direct from Verified Supplier Catalogs
              </h3>
              <p className="text-xs sm:text-sm text-muted-foreground mb-5 leading-relaxed">
                Best when you need ready-to-dispatch commodities with published unit prices and minimum order quantities.
              </p>
              <ol className="space-y-3 text-xs sm:text-sm text-foreground">
                <li className="flex items-start gap-3">
                  <span className="w-6 h-6 rounded-full bg-primary/10 text-primary font-bold text-xs flex items-center justify-center shrink-0">
                    1
                  </span>
                  <span>Filter products by country (NG, ZA, GH, BJ, TG) or category.</span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="w-6 h-6 rounded-full bg-primary/10 text-primary font-bold text-xs flex items-center justify-center shrink-0">
                    2
                  </span>
                  <span>Optionally spend 1 credit to unlock the Supplier&apos;s phone &amp; email, or place an order immediately.</span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="w-6 h-6 rounded-full bg-primary/10 text-primary font-bold text-xs flex items-center justify-center shrink-0">
                    3
                  </span>
                  <span>Confirm simulated payment in the Supplier&apos;s native currency.</span>
                </li>
              </ol>
            </Card>

            <Card className="p-6 sm:p-8 bg-card border-border">
              <Badge variant="accent" size="sm" className="mb-3">
                Way 2 · Post an RFQ &amp; Compare Supplier Bids
              </Badge>
              <h3 className="font-display text-xl font-bold text-foreground mb-2">
                Post a Custom RFQ for Competitive Bidding
              </h3>
              <p className="text-xs sm:text-sm text-muted-foreground mb-5 leading-relaxed">
                Best when sourcing custom volumes, specific delivery timelines, or comparing multiple exporters across corridors.
              </p>
              <ol className="space-y-3 text-xs sm:text-sm text-foreground">
                <li className="flex items-start gap-3">
                  <span className="w-6 h-6 rounded-full bg-primary/10 text-primary font-bold text-xs flex items-center justify-center shrink-0">
                    1
                  </span>
                  <span>Buyer posts an RFQ specifying commodity, quantity, unit, and destination country for free.</span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="w-6 h-6 rounded-full bg-primary/10 text-primary font-bold text-xs flex items-center justify-center shrink-0">
                    2
                  </span>
                  <span>KYB-approved Suppliers submit competitive unit-price bids (using 1 credit on first bid to that Buyer).</span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="w-6 h-6 rounded-full bg-primary/10 text-primary font-bold text-xs flex items-center justify-center shrink-0">
                    3
                  </span>
                  <span>Buyer accepts the winning bid, automatically creating a ready-to-pay wholesale order.</span>
                </li>
              </ol>
            </Card>
          </div>

          {/* 8-Step Corridor Delivery Bar */}
          <Card className="p-6 bg-card border-border">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="flex items-start gap-3.5">
                <div className="w-10 h-10 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
                  <Truck size={22} />
                </div>
                <div>
                  <h4 className="font-display font-bold text-base text-foreground">
                    8-Step Corridor Delivery Tracking
                  </h4>
                  <p className="text-xs sm:text-sm text-muted-foreground">
                    Every order moves through a transparent milestone chain: Order Placed → Payment Pending → Payment Confirmed → Logistics Assigned → Picked Up → In Transit → Customs Clearance → Delivered.
                  </p>
                </div>
              </div>
              <Link
                href="/trust"
                className="text-xs font-bold text-primary hover:underline inline-flex items-center gap-1 shrink-0"
              >
                <span>See milestone details</span>
                <ArrowRight size={14} />
              </Link>
            </div>
          </Card>
        </div>
      </section>

      {/* SECTION 4: SIMPLE PLANS & CONTACT UNLOCKS (id="pricing") */}
      <section className="py-16 sm:py-24 bg-card border-b border-border" id="pricing">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto mb-12">
            <span className="text-xs font-bold uppercase tracking-wider text-primary mb-2 block">
              Plans &amp; Credits
            </span>
            <h2 className="font-display text-2xl sm:text-3xl lg:text-4xl font-extrabold text-foreground mb-3">
              Simple Plans &amp; Contact Unlocks
            </h2>
            <p className="text-sm sm:text-base text-muted-foreground">
              Start free. Upgrade only when you need more direct Supplier or Buyer contact unlock credits.
            </p>
          </div>

          <PublicPlansSection compact />
        </div>
      </section>

      {/* SECTION 5: VERIFIED BUSINESSES & 5 ACTIVE TRADE CORRIDORS (id="hubs") */}
      <section className="py-16 sm:py-24 bg-background border-b border-border" id="hubs">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
            <div>
              <div className="inline-flex items-center gap-1.5 text-primary text-xs font-bold uppercase tracking-wider mb-2">
                <ShieldCheck size={16} />
                <span>Statutory Verification &amp; Active Hubs</span>
              </div>
              <h2 className="font-display text-2xl sm:text-3xl lg:text-4xl font-extrabold text-foreground">
                5 Active Countries &amp; Official Corporate Registries
              </h2>
              <p className="text-sm sm:text-base text-muted-foreground mt-2 max-w-2xl">
                Every Supplier and Logistics Partner is manually verified against national corporate registries before listing goods, bidding on RFQs, or carrying freight.
              </p>
            </div>
            <Link
              href="/trust"
              className="text-xs sm:text-sm font-bold text-primary hover:underline inline-flex items-center gap-1.5 shrink-0"
            >
              <span>How KYB Verification Works</span>
              <ArrowRight size={14} />
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            {SUPPORTED_COUNTRY_CODES.map((iso) => {
              const cfg = COUNTRY_CONFIG[iso];
              return (
                <Link
                  key={iso}
                  href={`/marketplace?country=${iso}`}
                  className="p-5 rounded-xl bg-card border border-border hover:border-primary transition-all flex flex-col justify-between group"
                >
                  <div>
                    <div className="flex items-center justify-between mb-3">
                      <span className="text-2xl" aria-hidden="true">
                        {cfg.flag}
                      </span>
                      <Badge variant="outline" size="sm" className="font-mono">
                        {cfg.isoCode} · {cfg.defaultCurrency}
                      </Badge>
                    </div>
                    <h3 className="font-display font-bold text-base text-foreground group-hover:text-primary transition-colors mb-1">
                      {cfg.name}
                    </h3>
                    <p className="text-xs text-muted-foreground mb-3">
                      {cfg.hubSummary}
                    </p>
                  </div>
                  <div className="pt-3 border-t border-border/80 flex items-center justify-between text-[11px] font-semibold text-primary">
                    <span>Registry: {cfg.registryCode}</span>
                    <ArrowRight size={13} />
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      {/* SECTION 6: BOTTOM ROLE-ROUTER CTA BANNER */}
      <section className="py-16 sm:py-20 bg-primary text-primary-foreground" id="signup">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col lg:flex-row items-center justify-between gap-8">
          <div className="max-w-2xl text-center lg:text-left">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-primary-hover text-xs font-semibold mb-3 border border-primary-contrast/20">
              <span className="w-2 h-2 rounded-full bg-accent"></span>
              <span>Start Trading Across 5 African Corridors</span>
            </div>
            <h2 className="font-display text-2xl sm:text-3xl lg:text-4xl font-extrabold mb-3">
              Choose Your Role and Start Today
            </h2>
            <p className="text-sm sm:text-base text-primary-foreground/90 max-w-xl">
              Join wholesale Buyers, verified Suppliers, and Logistics Partners across Nigeria, South Africa, Ghana, Benin, and Togo.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3 w-full lg:w-auto">
            <Button
              asChild
              size="lg"
              className="bg-accent text-accent-foreground hover:bg-accent/90 shadow-md font-semibold"
            >
              <Link href="/register?role=BUYER">Register as Buyer</Link>
            </Button>
            <Button
              asChild
              size="lg"
              className="bg-transparent border border-white/60 text-white hover:bg-white/10 hover:text-white shadow-none"
            >
              <Link href="/register?role=SUPPLIER">Register as Supplier</Link>
            </Button>
            <Button
              asChild
              size="lg"
              className="bg-transparent border border-white/60 text-white hover:bg-white/10 hover:text-white shadow-none"
            >
              <Link href="/register?role=LOGISTICS">Register as Logistics</Link>
            </Button>
          </div>
        </div>
      </section>
    </div>
  );
}
