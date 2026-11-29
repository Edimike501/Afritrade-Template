/**
 * SINGLE SOURCE for editable copy & navigation (TRD §6).
 * Content/design handoff: edit THIS file (and the tokens in
 * packages/ui/src/styles/tokens.css) — no component changes needed.
 */
import { Role } from "@afritrade/shared";

export interface NavItem {
  label: string;
  href: string;
}

export const siteConfig = {
  name: "AfriTrade Connect",
  shortName: "AfriTrade",
  tagline: "Buy, sell, and ship wholesale goods across Nigeria, South Africa, Ghana, Benin, and Togo.",
  description:
    "A three-sided B2B trade platform connecting wholesale Buyers, verified Suppliers, and Logistics Partners across Nigeria, South Africa, Ghana, Benin, and Togo — uniting direct catalog orders, Buyer RFQs with competitive Supplier bidding, contact unlock subscription plans, and tracked corridor delivery.",
  url: process.env.NEXT_PUBLIC_APP_URL || "https://afritrade-connect.vercel.app",
  ogImage: "/opengraph-image.png",
  keywords: [
    "African B2B marketplace",
    "AfCFTA trade platform",
    "Intra-African commerce",
    "Nigeria South Africa Ghana Benin Togo wholesale",
    "Nigerian manufacturers wholesale",
    "South African exporters",
    "Ghana agricultural trade",
    "Benin Togo trade corridor",
    "Cross-border African logistics",
    "African commodities export",
    "Verified African suppliers",
    "B2B RFQs and supplier bidding",
    "African fleet corridors",
    "AfCFTA procurement",
  ],
  authors: [{ name: "AfriTrade Connect", url: "https://afritrade-connect.vercel.app" }],
  creator: "AfriTrade Connect",
  publisher: "AfriTrade Connect",
  themeColor: "#0f6b4f",
  twitterHandle: "@afritrade",
  hero: {
    title: "Buy, Sell, and Ship Wholesale Goods Across Africa",
    subtitle:
      "Connect wholesale Buyers, verified Suppliers, and Logistics Partners across Nigeria, South Africa, Ghana, Benin, and Togo. Buy direct from supplier catalogs or post an RFQ to compare competitive supplier bids.",
    primaryCta: { label: "Browse Products", href: "/marketplace" },
    secondaryCta: { label: "Explore Open RFQs", href: "/requirements" },
  },
  howItWorks: [
    {
      title: "Choose Your Role & Verify",
      body: "Buyers get instant access with no KYB required. Suppliers and Logistics Partners complete statutory KYB verification (CAC, CIPC, RGD, APIEx / RCCM, or CFE / RCCM) before listing products, bidding, or carrying cargo.",
    },
    {
      title: "Buy Direct or Post an RFQ",
      body: "Buyers order directly from verified wholesale catalogs or post an RFQ (Request for Quotation) so verified Suppliers can submit competitive unit-price bids.",
    },
    {
      title: "Unlock Contacts & Close Orders",
      body: "Buyers use 1 subscription credit to unlock a Supplier's direct phone and email, while Suppliers use 1 credit when bidding on a Buyer RFQ (repeat bids to the same Buyer cost 0 extra credits).",
    },
    {
      title: "Ship Across 5 Active Corridors",
      body: "Logistics Partners register their fleet and trade corridors for free, accept assigned shipments, and update 8-step delivery milestones from pickup through customs to final receipt.",
    },
  ],
  footer: "AfriTrade Connect — academic capstone prototype. No real payments are processed.",
  demoNotice: "Prototype: payments are simulated and no real money moves.",
  nav: {
    public: [
      { label: "Products", href: "/marketplace" },
      { label: "RFQs", href: "/requirements" },
      { label: "Plans", href: "/pricing" },
      { label: "Verification", href: "/trust" },
    ],
    [Role.BUYER]: [
      { label: "Overview", href: "/dashboard" },
      { label: "Browse Products", href: "/dashboard/marketplace" },
      { label: "My RFQs", href: "/dashboard/requirements" },
      { label: "My Orders", href: "/orders" },
      { label: "Plans & Credits", href: "/subscriptions" },
      { label: "Support", href: "/tickets" },
    ],
    [Role.SUPPLIER]: [
      { label: "Overview", href: "/dashboard" },
      { label: "My Products", href: "/products" },
      { label: "Open RFQs & Bids", href: "/dashboard/requirements" },
      { label: "Orders", href: "/orders" },
      { label: "Plans & Credits", href: "/subscriptions" },
      { label: "Company & KYB", href: "/kyb" },
      { label: "Support", href: "/tickets" },
    ],
    [Role.LOGISTICS]: [
      { label: "Overview", href: "/dashboard" },
      { label: "Shipments", href: "/shipments" },
      { label: "Fleet & Corridors", href: "/fleet" },
      { label: "Company & KYB", href: "/kyb" },
      { label: "Support", href: "/tickets" },
    ],
  } as Record<"public" | Role.BUYER | Role.SUPPLIER | Role.LOGISTICS, NavItem[]>,
};
