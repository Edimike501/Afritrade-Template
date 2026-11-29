import React from "react";
import Link from "next/link";
import { BrandLogo } from "@afritrade/ui";
import { COUNTRY_CONFIG, SUPPORTED_COUNTRY_CODES } from "@afritrade/shared";
import { siteConfig } from "@/config/site";

export function Footer() {
  return (
    <footer className="bg-card border-t border-border mt-auto select-none">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-16">
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between pb-8 border-b border-border mb-8 gap-6">
          <Link
            href="/"
            className="flex items-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-md"
          >
            <BrandLogo size={32} showText={true} />
          </Link>
          <p className="text-xs sm:text-sm text-muted-foreground max-w-md">
            Cross-border B2B wholesale commerce connecting Buyers, verified Suppliers, and Logistics Partners across Nigeria, South Africa, Ghana, Benin, and Togo under AfCFTA.
          </p>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-8 mb-12">
          <div>
            <h4 className="font-display font-bold text-sm text-foreground mb-3">
              For Buyers
            </h4>
            <ul className="space-y-2.5 text-xs text-muted-foreground">
              <li>
                <Link
                  href="/marketplace"
                  className="hover:text-primary transition-colors"
                >
                  Browse Products
                </Link>
              </li>
              <li>
                <Link
                  href="/requirements"
                  className="hover:text-primary transition-colors"
                >
                  Post or Browse RFQs
                </Link>
              </li>
              <li>
                <Link
                  href="/register?role=BUYER"
                  className="hover:text-primary transition-colors"
                >
                  Register as Buyer
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h4 className="font-display font-bold text-sm text-foreground mb-3">
              For Suppliers
            </h4>
            <ul className="space-y-2.5 text-xs text-muted-foreground">
              <li>
                <Link
                  href="/requirements"
                  className="hover:text-primary transition-colors"
                >
                  Bid on Open RFQs
                </Link>
              </li>
              <li>
                <Link
                  href="/register?role=SUPPLIER"
                  className="hover:text-primary transition-colors"
                >
                  Register as Supplier
                </Link>
              </li>
              <li>
                <Link
                  href="/kyb"
                  className="hover:text-primary transition-colors"
                >
                  Company &amp; KYB Verification
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h4 className="font-display font-bold text-sm text-foreground mb-3">
              For Logistics
            </h4>
            <ul className="space-y-2.5 text-xs text-muted-foreground">
              <li>
                <Link
                  href="/register?role=LOGISTICS"
                  className="hover:text-primary transition-colors"
                >
                  Register as Logistics Partner
                </Link>
              </li>
              <li>
                <Link
                  href="/fleet"
                  className="hover:text-primary transition-colors"
                >
                  Fleet &amp; Corridors
                </Link>
              </li>
              <li>
                <Link
                  href="/shipments"
                  className="hover:text-primary transition-colors"
                >
                  Shipment Milestones
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h4 className="font-display font-bold text-sm text-foreground mb-3">
              Platform &amp; Corridors
            </h4>
            <ul className="space-y-2.5 text-xs text-muted-foreground">
              <li>
                <Link
                  href="/pricing"
                  className="hover:text-primary transition-colors"
                >
                  Plans &amp; Contact Unlocks
                </Link>
              </li>
              <li>
                <Link
                  href="/trust"
                  className="hover:text-primary transition-colors"
                >
                  Verification &amp; Trust Center
                </Link>
              </li>
              {SUPPORTED_COUNTRY_CODES.map((iso) => {
                const cfg = COUNTRY_CONFIG[iso];
                return (
                  <li key={iso}>
                    <Link
                      href={`/marketplace?country=${iso}`}
                      className="hover:text-primary transition-colors"
                    >
                      {cfg.flag} {cfg.name} Hub ({cfg.defaultCurrency})
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>

        <div className="pt-6 border-t border-border flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-muted-foreground">
          <p>{siteConfig.footer}</p>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-muted/60 text-muted-foreground border border-border text-[11px]">
            <span className="w-2 h-2 rounded-full bg-accent inline-block"></span>
            <span>{siteConfig.demoNotice}</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
