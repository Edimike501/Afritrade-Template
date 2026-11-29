import React from "react";
import Link from "next/link";
import {
  CheckCircle2,
  ChevronDown,
  KeyRound,
  ShoppingBag,
  Store,
  Truck,
} from "lucide-react";
import { Button, Card, SimulatedBadge } from "@afritrade/ui";
import { PublicPlansSection } from "@/components/PublicPlansSection";
import { siteConfig } from "@/config/site";

export const metadata = {
  title: "Plans & Contact Unlock Credits | AfriTrade Connect",
  description:
    "Simple, transparent subscription plans and contact unlock credits for wholesale Buyers, verified Suppliers, and Logistics Partners across Nigeria, South Africa, Ghana, Benin, and Togo.",
};

export default function PricingPage() {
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

      {/* Hero Section */}
      <section className="pt-12 pb-14 sm:pt-16 sm:pb-20 border-b border-border bg-gradient-to-b from-card to-background text-center">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-secondary text-secondary-foreground border border-border text-xs font-bold mb-5 shadow-xs">
            <KeyRound size={15} className="text-primary" />
            <span>Simple Plans &amp; Contact Unlock Credits</span>
          </div>
          <h1 className="font-display text-3xl sm:text-4xl lg:text-5xl font-extrabold text-foreground tracking-tight leading-tight mb-5">
            Free to Browse &amp; Post RFQs. Pay Only to Unlock Direct Contacts.
          </h1>
          <p className="text-base sm:text-lg text-muted-foreground leading-relaxed max-w-2xl mx-auto">
            Whether you are sourcing wholesale commodities, bidding on open Buyer RFQs, or operating freight corridors across Nigeria, South Africa, Ghana, Benin, and Togo — our plans keep costs predictable.
          </p>
        </div>
      </section>

      {/* Main Live Plans Section */}
      <section className="py-14 sm:py-20 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8">
        <PublicPlansSection />
      </section>

      {/* 3-Role Plans Summary Table */}
      <section className="py-14 sm:py-20 bg-card border-y border-border">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl mb-10">
            <span className="text-xs font-bold uppercase tracking-wider text-primary block mb-2">
              Role-by-Role Breakdown
            </span>
            <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-foreground">
              What Every Role Gets for Free vs. With Credits
            </h2>
            <p className="text-xs sm:text-sm text-muted-foreground mt-2">
              Clear rules for Buyers, Suppliers, and Logistics Partners.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <Card className="p-6 bg-background border-border space-y-4">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
                  <ShoppingBag size={20} />
                </div>
                <div>
                  <h3 className="font-display font-bold text-base text-foreground">
                    Wholesale Buyer
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    Instant access · No KYB required
                  </p>
                </div>
              </div>
              <ul className="space-y-2.5 text-xs sm:text-sm text-foreground pt-2 border-t border-border">
                <li className="flex items-start gap-2">
                  <CheckCircle2 size={15} className="text-primary shrink-0 mt-0.5" />
                  <span><strong>Free:</strong> Browse catalog listings &amp; place direct orders</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 size={15} className="text-primary shrink-0 mt-0.5" />
                  <span><strong>Free:</strong> Post Buyer RFQs &amp; receive Supplier bids</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 size={15} className="text-primary shrink-0 mt-0.5" />
                  <span><strong>1 Credit:</strong> Unlock a Supplier&apos;s direct phone, email &amp; address</span>
                </li>
              </ul>
            </Card>

            <Card className="p-6 bg-background border-border space-y-4">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
                  <Store size={20} />
                </div>
                <div>
                  <h3 className="font-display font-bold text-base text-foreground">
                    Verified Supplier
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    Requires statutory KYB approval
                  </p>
                </div>
              </div>
              <ul className="space-y-2.5 text-xs sm:text-sm text-foreground pt-2 border-t border-border">
                <li className="flex items-start gap-2">
                  <CheckCircle2 size={15} className="text-primary shrink-0 mt-0.5" />
                  <span><strong>Free:</strong> Publish wholesale products after KYB approval</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 size={15} className="text-primary shrink-0 mt-0.5" />
                  <span><strong>1 Credit:</strong> Submit a bid on an open Buyer RFQ (unlocks Buyer contact)</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 size={15} className="text-primary shrink-0 mt-0.5" />
                  <span><strong>0 Extra Credits:</strong> Repeat bids to the same Buyer</span>
                </li>
              </ul>
            </Card>

            <Card className="p-6 bg-background border-border space-y-4">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
                  <Truck size={20} />
                </div>
                <div>
                  <h3 className="font-display font-bold text-base text-foreground">
                    Logistics Partner
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    Requires KYB + Fleet &amp; Corridors setup
                  </p>
                </div>
              </div>
              <ul className="space-y-2.5 text-xs sm:text-sm text-foreground pt-2 border-t border-border">
                <li className="flex items-start gap-2">
                  <CheckCircle2 size={15} className="text-primary shrink-0 mt-0.5" />
                  <span><strong>Free:</strong> Register fleet vehicles &amp; active trade corridors</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 size={15} className="text-primary shrink-0 mt-0.5" />
                  <span><strong>Free:</strong> Receive &amp; accept corridor-matched shipments</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 size={15} className="text-primary shrink-0 mt-0.5" />
                  <span><strong>No Subscription Needed:</strong> 0 contact credits required</span>
                </li>
              </ul>
            </Card>
          </div>
        </div>
      </section>

      {/* Pricing FAQ */}
      <section className="py-16 sm:py-20 max-w-4xl w-full mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center mb-10">
          <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-foreground">
            Plans &amp; Credits FAQ
          </h2>
        </div>

        <div className="space-y-4">
          <details
            className="group bg-card rounded-xl border border-border p-5"
            open
          >
            <summary className="flex items-center justify-between cursor-pointer list-none font-display font-bold text-base text-foreground">
              <span>Do I get charged twice if I unlock or bid with the same counterparty again?</span>
              <ChevronDown
                size={16}
                className="group-open:rotate-180 transition-transform"
              />
            </summary>
            <p className="mt-3 pt-3 border-t border-border text-xs sm:text-sm text-muted-foreground leading-relaxed">
              <strong>No.</strong> Once you unlock a counterparty&apos;s contact (either directly on a product listing or by bidding on a Buyer&apos;s RFQ), that business contact stays unlocked in your account. Repeat unlocks or future bids to the same Buyer cost <strong>0 additional credits</strong>.
            </p>
          </details>

          <details className="group bg-card rounded-xl border border-border p-5">
            <summary className="flex items-center justify-between cursor-pointer list-none font-display font-bold text-base text-foreground">
              <span>Do Logistics Partners need a contact unlock plan?</span>
              <ChevronDown
                size={16}
                className="group-open:rotate-180 transition-transform"
              />
            </summary>
            <p className="mt-3 pt-3 border-t border-border text-xs sm:text-sm text-muted-foreground leading-relaxed">
              <strong>No.</strong> Verified Logistics Partners register their fleet and corridor coverage for free and receive shipment assignments without purchasing a contact unlock subscription.
            </p>
          </details>

          <details className="group bg-card rounded-xl border border-border p-5">
            <summary className="flex items-center justify-between cursor-pointer list-none font-display font-bold text-base text-foreground">
              <span>Are plan payments real in this environment?</span>
              <ChevronDown
                size={16}
                className="group-open:rotate-180 transition-transform"
              />
            </summary>
            <p className="mt-3 pt-3 border-t border-border text-xs sm:text-sm text-muted-foreground leading-relaxed">
              <strong>No.</strong> All subscription activations in this MVP prototype run through our simulated payment provider so you can test credit quotas and contact unlocks with zero real money.
            </p>
          </details>
        </div>

        <div className="mt-12 text-center flex flex-wrap items-center justify-center gap-4">
          <Button asChild size="lg">
            <Link href="/register">Create Your Account</Link>
          </Button>
          <Button asChild variant="outline" size="lg">
            <Link href="/marketplace">Browse Products</Link>
          </Button>
        </div>
      </section>
    </div>
  );
}
