# AfriTrade Connect — Week 1: Foundation & Auth Implementation Plan

> **Timeline**: Week 1 of 4 (5-Phase Execution Plan)  
> **Discipline**: Every week ends with something demoable — never a week of invisible plumbing.  
> **Definition of Done**: A user can register as Buyer or Supplier, log in, and see a role-appropriate empty dashboard shell, live on a public URL; Admin account seeded directly into the database.

---

## 1. Architectural Principles & Constraints Checklist

Before executing any phase, ensure all implementations comply with the strict project rules:

- [x] **Zero Infrastructure Cost**: Neon / Supabase (Free PostgreSQL), Upstash / Redis Alpine (Free / Local Redis), Render / Railway (Free Web Service), Vercel (Free Frontend).
- [x] **Strict Token Architecture**:
  - Access Token: 15-minute JWT held strictly in-memory (JS closure/state). Never in `localStorage` or `sessionStorage`.
  - Refresh Token: 7-day cryptographically secure opaque token (`crypto.randomBytes(32)`), stored exclusively in `HttpOnly`, `SameSite=Strict`, `Secure` cookie scoped to `Path=/api/v1/auth/refresh`.
  - Token Rotation (RTR) & Reuse Detection: SHA-256 token hash cached in Redis (`auth:token:<hash>` and `auth:family:<familyId>`). A replay of an already spent token invalidates the entire token family.
  - Cold Reload Hydration: App mount triggers `POST /api/v1/auth/refresh` with credentials to hydrate memory.
- [x] **Zod-First API Contracts**: All types and schemas declared in `packages/shared`, consumed by NestJS DTOs via `nestjs-zod` (`createZodDto`) and frontends.
- [x] **Strict Error Taxonomy**: `DOMAIN_ENTITY_REASON` format (e.g., `AUTH_INVALID_CREDENTIALS`, `GEO_COUNTRY_NOT_FOUND`).
- [x] **3-Tier Frontend Data Pipeline**: `Component (.tsx)` ➔ `Custom Hook (@afritrade/hooks/src/hooks/<domain>.hooks.ts)` ➔ `API Function (@afritrade/hooks/src/api/<domain>.api.ts)` ➔ `Backend API`.
- [x] **Modular Monolith & Unit Test Coverage**: Every NestJS module in `apps/api/src/modules/` maintains a dedicated `.spec.ts` unit test suite.
- [x] **Reference Data as Data**: Countries (NG, ZA, GH) and Currencies (NGN, ZAR, GHS, USD) are database rows queried via `GeoService`, not hardcoded frontend constants.
- [x] **Dual-Price Display & Indicative Currency Conversion**: Marketplace catalog and product detail pages display prices in the supplier's listed currency as primary. If the viewer's preferred currency (stored in user profile, defaulting to their country's currency) differs, display the equivalent price clearly labeled as indicative (`≈ {amount} (indicative)`). Settlement remains strictly in the supplier's listed currency.
- [x] **Mandatory Mutating Payload Validation (RULES §20)**: Every mutating payload (`POST`, `PUT`, `PATCH`) must be strictly validated before transmission on the client (`Schema.parse(input)`) and enforced on the backend via NestJS Zod DTOs (`createZodDto`) and `ZodValidationPipe`. No untyped or unvalidated payloads are permitted.
- [x] **Native URI Versioning (RULES §11)**: Replace hardcoded global `api/v1` with NestJS built-in `VersioningType.URI` (`app.setGlobalPrefix('api')`, `app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' })`). Health endpoint is `VERSION_NEUTRAL`. Refresh token cookie is strictly anchored to `Path=/api/v1/auth/refresh` so auth remains stable across future API versions.

---

## 2. Five-Phase Implementation Roadmap Overview

```mermaid
flowchart TD
    P1["Phase 1: Workspace Scaffolding, Shared Contracts & Design Baseline\n(Monorepo, Zod Schemas, Error Enums, Design Tokens)"]
    P2["Phase 2: Database Modeling, Reference Data & Admin Seeding\n(Prisma Schema, Neon/Postgres, Reference Migration, Seed Script)"]
    P3["Phase 3: NestJS Modular Backend & Strict Hybrid Auth Engine\n(JWT + Redis RTR, Cookies, RBAC Guards, Unit Tests)"]
    P4["Phase 4: 3-Tier Frontend Data Layer & Role-Based Dashboard Shells\n(React Query, AuthContext, Buyer & Supplier Shells, Form UX)"]
    P5["Phase 5: Free-Tier Deployment, Cross-Origin Hardening & E2E Verification\n(Vercel + Render/Railway, Cookie Proxying, Smoke Tests, DoD Demo)"]

    P1 --> P2
    P2 --> P3
    P3 --> P4
    P4 --> P5
```

---

## Phase 1: Workspace Scaffolding, Shared Contracts & Design Baseline [COMPLETED]

### 1.1 Objective & Scope
Establish the monorepo foundation, environment validation, canonical domain types in `packages/shared`, and frontend design tokens so styling and contracts are uniform from day one.

### 1.2 Target File Inventory
- `packages/shared/src/types/enums.ts` (Role, KybStatus, ErrorCode)
- `packages/shared/src/schemas/auth.schema.ts` (RegisterSchema, LoginSchema, AuthUserSchema, TokenMetadataSchema)
- `packages/shared/src/schemas/geo.schema.ts` (CountrySchema, CurrencySchema)
- `apps/api/src/config/env.validation.ts` (Process environment schema)
- `apps/web/src/app/globals.css` (CSS custom properties for colors, spacing, typography)
- `apps/web/src/config/site.ts` (Site metadata, SEO keyword dictionary, and navigation)
- `apps/web/src/app/layout.tsx` (Root Next.js metadata, alternates, openGraph, twitter, icons)
- `apps/web/src/app/robots.ts` (Next.js dynamic robots.txt route with crawl directives)
- `apps/web/src/app/sitemap.ts` (Next.js dynamic sitemap generator with priority/changefreq)
- `apps/web/src/app/manifest.ts` (Next.js web app manifest generator for PWA / mobile branding)
- `apps/web/src/app/opengraph-image.tsx` (Dynamic Open Graph image generator via next/og)
- `apps/web/src/components/seo/JsonLd.tsx` (Schema.org Organization, Product & Breadcrumb structured data)

### 1.3 Step-by-Step Technical Implementation

#### Step 1.1: Shared Types & Error Taxonomy (`packages/shared`)
Define the strictly typed enums and Zod schemas that both backend and frontend rely on.
- **Roles**: `BUYER`, `SUPPLIER`, `ADMIN`.
- **Self-Registrable Roles**: `BUYER`, `SUPPLIER` (Admin registration is strictly forbidden via public API).
- **Domain Error Codes**:
  - `AUTH_INVALID_CREDENTIALS`
  - `AUTH_EMAIL_ALREADY_EXISTS`
  - `AUTH_TOKEN_EXPIRED`
  - `AUTH_TOKEN_INVALID`
  - `AUTH_UNAUTHORIZED`
  - `AUTH_FORBIDDEN`
  - `GEO_COUNTRY_NOT_FOUND`
  - `GEO_CURRENCY_NOT_SUPPORTED`
  - `VALIDATION_FAILED`

```typescript
// packages/shared/src/types/enums.ts
import { z } from "zod";

export enum Role {
  BUYER = "BUYER",
  SUPPLIER = "SUPPLIER",
  ADMIN = "ADMIN",
}

export const RoleSchema = z.nativeEnum(Role);

export const SelfRegistrableRoleSchema = z.enum([Role.BUYER, Role.SUPPLIER]);
export type SelfRegistrableRole = z.infer<typeof SelfRegistrableRoleSchema>;

export enum ErrorCode {
  AUTH_INVALID_CREDENTIALS = "AUTH_INVALID_CREDENTIALS",
  AUTH_EMAIL_ALREADY_EXISTS = "AUTH_EMAIL_ALREADY_EXISTS",
  AUTH_TOKEN_INVALID = "AUTH_TOKEN_INVALID",
  AUTH_UNAUTHORIZED = "AUTH_UNAUTHORIZED",
  AUTH_FORBIDDEN = "AUTH_FORBIDDEN",
  GEO_COUNTRY_NOT_FOUND = "GEO_COUNTRY_NOT_FOUND",
  GEO_CURRENCY_NOT_SUPPORTED = "GEO_CURRENCY_NOT_SUPPORTED",
  USER_NOT_FOUND = "USER_NOT_FOUND",
  VALIDATION_FAILED = "VALIDATION_FAILED",
  INTERNAL_SERVER_ERROR = "INTERNAL_SERVER_ERROR",
}
```

```typescript
// packages/shared/src/schemas/auth.schema.ts
import { z } from "zod";
import { RoleSchema, SelfRegistrableRoleSchema } from "../types/enums";

export const RegisterSchema = z.object({
  email: z.string().email().toLowerCase().trim(),
  password: z.string().min(8, "Password must be at least 8 characters").max(72),
  fullName: z.string().trim().min(2, "Full name must be at least 2 characters").max(120),
  role: SelfRegistrableRoleSchema,
  countryCode: z.string().length(2).toUpperCase(),
  preferredCurrency: z.enum(["NGN", "ZAR", "GHS", "USD"]).optional(), // Defaults to country currency
});
export type RegisterInput = z.infer<typeof RegisterSchema>;

export const LoginSchema = z.object({
  email: z.string().email().toLowerCase().trim(),
  password: z.string().min(1, "Password is required"),
});
export type LoginInput = z.infer<typeof LoginSchema>;

export const AuthUserSchema = z.object({
  id: z.string().uuid(),
  email: z.string().email(),
  fullName: z.string(),
  role: RoleSchema,
  countryCode: z.string(),
  preferredCurrency: z.string().default("USD"),
  kybStatus: z.string().nullable().optional(),
});
export type AuthUser = z.infer<typeof AuthUserSchema>;

export const UpdateUserPreferencesSchema = z.object({
  preferredCurrency: z.enum(["NGN", "ZAR", "GHS", "USD"]),
});
export type UpdateUserPreferencesInput = z.infer<typeof UpdateUserPreferencesSchema>;
```

#### Step 1.2: Shared Indicative Currency Conversion (`packages/shared/src/types/money.ts`)
To power dual-price display across marketplace cards and product pages without violating the single-settlement-currency constraint:
```typescript
// packages/shared/src/types/money.ts
export interface IndicativeRate {
  baseCurrency: "USD";
  targetCurrency: "NGN" | "ZAR" | "GHS" | "USD";
  ratePerUsd: number; // e.g. 1500 for NGN, 18 for ZAR, 15 for GHS, 1 for USD
  updatedAt: string;
}

/**
 * Calculates indicative equivalent in the viewer's preferred currency.
 * Returns null if the preferred currency is identical to the listed currency.
 */
export function calculateIndicativeEquivalent(
  amountMinor: number | string,
  sourceCurrency: string,
  targetCurrency: string,
  rates: Record<string, number>, // { NGN: 1500, ZAR: 18, GHS: 15, USD: 1 }
): { amountMinor: number; formatted: string } | null {
  if (sourceCurrency === targetCurrency) return null;
  const numMinor = typeof amountMinor === "string" ? Number(amountMinor) : amountMinor;
  const sourcePerUsd = rates[sourceCurrency] || 1;
  const targetPerUsd = rates[targetCurrency] || 1;
  // Convert minor units: (amount in source / sourceRate) * targetRate
  const convertedMinor = Math.round((numMinor / sourcePerUsd) * targetPerUsd);
  return {
    amountMinor: convertedMinor,
    formatted: formatMoney(convertedMinor / 100, targetCurrency),
  };
}
```

#### Step 1.2: Environment Validation (`apps/api`)
Fail fast on boot if any required environment variable is absent:
```typescript
// apps/api/src/config/env.validation.ts
import { z } from "zod";

export const EnvSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().default(4040),
  DATABASE_URL: z.string().url(),
  JWT_SECRET: z.string().min(32, "JWT_SECRET must be at least 32 characters"),
  JWT_EXPIRES_IN: z.string().default("15m"),
  REDIS_URL: z.string().default("redis://localhost:6379"),
  CORS_ORIGIN: z.string().default("http://localhost:3030"),
  PAYMENTS_MODE: z.enum(["simulated", "live"]).default("simulated"),
});
export type EnvConfig = z.infer<typeof EnvSchema>;
```

#### Step 1.3: Design Tokens & Base Layout (`apps/web`)
Set up design tokens via CSS variables in `globals.css` ensuring light/dark accessibility, clean spacing, and brand styling:
```css
/* apps/web/src/app/globals.css */
:root {
  --font-sans: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  --bg-primary: #ffffff;
  --bg-surface: #f8fafc;
  --bg-card: #ffffff;
  --text-primary: #0f172a;
  --text-secondary: #475569;
  --text-muted: #94a3b8;
  --primary: #047857; /* Emerald African Trade theme */
  --primary-hover: #065f46;
  --primary-light: #ecfdf5;
  --danger: #dc2626;
  --danger-light: #fef2f2;
  --border: #e2e8f0;
  --radius-sm: 4px;
  --radius-md: 8px;
  --radius-lg: 12px;
  --shadow-sm: 0 1px 2px 0 rgb(0 0 0 / 0.05);
  --shadow-md: 0 4px 6px -1px rgb(0 0 0 / 0.1);
}
```

#### Step 1.5: Production-Grade Next.js SEO Architecture & Metadata Engine (`apps/web`)
Implement comprehensive Search Engine Optimization (SEO), Open Graph / Social Sharing metadata, crawling directives, and Schema.org Structured Data using Next.js App Router native APIs.

##### 1. Master SEO Configuration (`apps/web/src/config/site.ts`)
```typescript
// apps/web/src/config/site.ts
export const siteConfig = {
  name: "AfriTrade Connect",
  shortName: "AfriTrade",
  tagline: "Intra-African B2B Trade & Curated Logistics Marketplace",
  description:
    "A premier B2B cross-border marketplace connecting verified African manufacturers, agricultural producers, exporters, and buyers across Nigeria, South Africa, and Ghana under AfCFTA.",
  url: process.env.NEXT_PUBLIC_APP_URL || "https://afritrade-connect.vercel.app",
  ogImage: "https://afritrade-connect.vercel.app/opengraph-image.png",
  keywords: [
    "African B2B marketplace",
    "AfCFTA trade platform",
    "Intra-African commerce",
    "Nigerian manufacturers wholesale",
    "South African exporters",
    "Ghana agricultural trade",
    "Cross-border African logistics",
    "African commodities export",
    "Verified African suppliers",
    "B2B trade settlement Africa",
  ],
  authors: [{ name: "AfriTrade Connect", url: "https://afritrade-connect.vercel.app" }],
  creator: "AfriTrade Connect",
  publisher: "AfriTrade Connect Platform",
  themeColor: "#047857",
  twitterHandle: "@afritrade",
  // ... nav and hero configuration
};
```

##### 2. Root Metadata Engine (`apps/web/src/app/layout.tsx`)
```typescript
// apps/web/src/app/layout.tsx
import type { Metadata, Viewport } from "next";
import { siteConfig } from "@/config/site";

export const viewport: Viewport = {
  themeColor: siteConfig.themeColor,
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
};

export const metadata: Metadata = {
  metadataBase: new URL(siteConfig.url),
  title: {
    default: `${siteConfig.name} — ${siteConfig.tagline}`,
    template: `%s | ${siteConfig.name}`,
  },
  description: siteConfig.description,
  keywords: siteConfig.keywords,
  authors: siteConfig.authors,
  creator: siteConfig.creator,
  publisher: siteConfig.publisher,
  applicationName: siteConfig.name,
  alternates: {
    canonical: "/",
  },
  openGraph: {
    type: "website",
    locale: "en_US",
    url: siteConfig.url,
    title: `${siteConfig.name} — ${siteConfig.tagline}`,
    description: siteConfig.description,
    siteName: siteConfig.name,
    images: [
      {
        url: "/opengraph-image.png",
        width: 1200,
        height: 630,
        alt: `${siteConfig.name} — Intra-African B2B Trade Marketplace`,
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: `${siteConfig.name} — ${siteConfig.tagline}`,
    description: siteConfig.description,
    site: siteConfig.twitterHandle,
    creator: siteConfig.twitterHandle,
    images: ["/opengraph-image.png"],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  icons: {
    icon: [
      { url: "/favicon.ico" },
      { url: "/icon.png", type: "image/png", sizes: "512x512" },
    ],
    apple: [
      { url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
    ],
  },
  manifest: "/manifest.webmanifest",
};
```

##### 3. Dynamic Robots & Crawler Directives (`apps/web/src/app/robots.ts`)
Ensures public marketplace listings and landing pages are indexed while keeping private dashboards and auth endpoints hidden:
```typescript
// apps/web/src/app/robots.ts
import type { MetadataRoute } from "next";
import { siteConfig } from "@/config/site";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/marketplace", "/marketplace/*"],
        disallow: [
          "/api/*",
          "/dashboard/*",
          "/supplier/*",
          "/admin/*",
          "/login",
          "/register",
          "/orders/*",
        ],
      },
    ],
    sitemap: `${siteConfig.url}/sitemap.xml`,
  };
}
```

##### 4. Dynamic XML Sitemap Generator (`apps/web/src/app/sitemap.ts`)
```typescript
// apps/web/src/app/sitemap.ts
import type { MetadataRoute } from "next";
import { siteConfig } from "@/config/site";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const routes: MetadataRoute.Sitemap = [
    {
      url: `${siteConfig.url}`,
      lastModified: new Date(),
      changeFrequency: "daily",
      priority: 1.0,
    },
    {
      url: `${siteConfig.url}/marketplace`,
      lastModified: new Date(),
      changeFrequency: "hourly",
      priority: 0.9,
    },
  ];

  return routes;
}
```

##### 5. Web App Manifest for Mobile & PWA Branding (`apps/web/src/app/manifest.ts`)
```typescript
// apps/web/src/app/manifest.ts
import type { MetadataRoute } from "next";
import { siteConfig } from "@/config/site";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: siteConfig.name,
    short_name: siteConfig.shortName,
    description: siteConfig.description,
    start_url: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: siteConfig.themeColor,
    icons: [
      {
        src: "/icon.png",
        sizes: "512x512",
        type: "image/png",
      },
      {
        src: "/apple-touch-icon.png",
        sizes: "180x180",
        type: "image/png",
      },
    ],
  };
}
```

##### 6. Dynamic Open Graph Image Generator (`apps/web/src/app/opengraph-image.tsx`)
Generates high-resolution social preview cards on-the-fly using Next.js `ImageResponse`:
```tsx
// apps/web/src/app/opengraph-image.tsx
import { ImageResponse } from "next/og";
import { siteConfig } from "@/config/site";

export const runtime = "edge";
export const alt = "AfriTrade Connect — Intra-African B2B Trade & Logistics";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function Image() {
  return new ImageResponse(
    (
      <div
        style={{
          height: "100%",
          width: "100%",
          display: "flex",
          flexDirection: "column",
          alignItems: "flex-start",
          justifyContent: "space-between",
          backgroundColor: "#064e3b",
          backgroundImage: "radial-gradient(circle at 25px 25px, #047857 2%, transparent 0%), radial-gradient(circle at 75px 75px, #065f46 2%, transparent 0%)",
          backgroundSize: "100px 100px",
          padding: "80px",
          color: "#ffffff",
          fontFamily: "system-ui, sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
          <div
            style={{
              backgroundColor: "#10b981",
              color: "#ffffff",
              padding: "10px 24px",
              borderRadius: "9999px",
              fontSize: "20px",
              fontWeight: 700,
              letterSpacing: "0.05em",
            }}
          >
            AfCFTA B2B MARKETPLACE
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
          <div style={{ fontSize: "64px", fontWeight: 900, lineHeight: 1.1, color: "#ffffff" }}>
            {siteConfig.name}
          </div>
          <div style={{ fontSize: "28px", color: "#a7f3d0", maxWidth: "900px", lineHeight: 1.4 }}>
            {siteConfig.tagline}
          </div>
        </div>

        <div style={{ display: "flex", justifyContent: "space-between", width: "100%", borderTop: "2px solid #065f46", paddingTop: "24px" }}>
          <span style={{ fontSize: "20px", color: "#6ee7b7" }}>Nigeria · South Africa · Ghana</span>
          <span style={{ fontSize: "20px", color: "#6ee7b7" }}>Verified Suppliers · Multi-Currency · Curated Logistics</span>
        </div>
      </div>
    ),
    { ...size }
  );
}
```

##### 7. Schema.org Structured Data (JSON-LD) Components (`apps/web/src/components/seo/JsonLd.tsx`)
Injects machine-readable metadata for Google Rich Results:
```tsx
// apps/web/src/components/seo/JsonLd.tsx
import { siteConfig } from "@/config/site";

export function OrganizationJsonLd() {
  const schema = {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: siteConfig.name,
    url: siteConfig.url,
    logo: `${siteConfig.url}/logo.svg`,
    description: siteConfig.description,
    sameAs: [
      `https://twitter.com/${siteConfig.twitterHandle.replace("@", "")}`,
    ],
    contactPoint: {
      "@type": "ContactPoint",
      contactType: "customer support",
      areaServed: ["NG", "ZA", "GH"],
      availableLanguage: ["English"],
    },
  };

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(schema) }}
    />
  );
}

export function ProductJsonLd({
  product,
}: {
  product: {
    id: string;
    name: string;
    description: string;
    price: string | number;
    currency: string;
    supplierName: string;
    countryName: string;
    category: string;
  };
}) {
  const schema = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    description: product.description,
    category: product.category,
    offers: {
      "@type": "Offer",
      price: product.price,
      priceCurrency: product.currency,
      availability: "https://schema.org/InStock",
      seller: {
        "@type": "Organization",
        name: product.supplierName,
      },
    },
  };

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(schema) }}
    />
  );
}
```

---

#### Step 1.6: Required Graphic Assets & Brand Image Provisioning Checklist
The developer/designer must provide the following brand assets in the specified directories to complete the SEO and PWA branding:

| Asset Name | Target File Path | Dimensions | Format | Purpose & Description |
| :--- | :--- | :--- | :--- | :--- |
| **Favicon** | `apps/web/public/favicon.ico` | 32×32 & 48×48 px | `.ico` | Displayed on browser tabs, bookmarks, and search result snippets. |
| **Apple Touch Icon** | `apps/web/public/apple-touch-icon.png` | 180×180 px | `.png` | Displayed when users save the web app to iOS / iPadOS home screens. |
| **PWA App Icon** | `apps/web/public/icon.png` | 512×512 px | `.png` | Master high-res icon for progressive web app manifest and Android launcher. |
| **Static OG Banner** (Fallback) | `apps/web/public/opengraph-image.png` | 1200×630 px (1.91:1) | `.png` (<1MB) | Static fallback social share preview image for WhatsApp, Telegram, LinkedIn, X/Twitter, and iMessage. |
| **Brand Logo (Primary)** | `apps/web/public/logo.svg` | Vector (min 200×60 viewBox) | `.svg` | Primary brand logo used in the site header and in Schema.org `Organization` metadata. |
| **Brand Monogram / Mark** | `apps/web/public/logo-mark.svg` | Vector (Square viewBox) | `.svg` | Compact emblem / badge used in mobile headers and favicon generation. |
| **Product Placeholder** | `apps/web/public/images/product-placeholder.png` | 800×800 px (1:1) | `.png` (<200KB) | Neutral emerald/slate placeholder graphic for products without uploaded photography. |

---

### 1.7 Phase 1 Deliverables Checklist
- [x] `packages/shared/src/types/enums.ts` (Strictly typed enums for `Role`, `SelfRegistrableRole`, `KybStatus`, and canonical `ErrorCode`).
- [x] `packages/shared/src/schemas/auth.schema.ts` (`RegisterSchema`, `LoginSchema`, `AuthUserSchema`, `UpdateUserPreferencesSchema`, and `TokenMetadataSchema`).
- [x] `packages/shared/src/types/money.ts` (`calculateIndicativeEquivalent`, `DEFAULT_INDICATIVE_RATES`, minor-unit safe integer arithmetic).
- [x] `packages/shared/src/types/enums.spec.ts` (Multi-currency math and transition test suites).
- [x] `apps/web/src/config/site.ts` (Master SEO configuration, AfCFTA keywords, site metadata, and navigation contracts).
- [x] `apps/web/src/app/globals.css` (Design tokens, `.marketplace-grid` 3-column layout, `.product-card`, `.price-display`).
- [x] `apps/web/src/app/layout.tsx` (Viewport, metadataBase, OpenGraph, Twitter, icons, `OrganizationJsonLd`, `CurrencyProvider`).
- [x] `apps/web/src/app/robots.ts` (Dynamic crawler directives allowing marketplace while disallowing private dashboards).
- [x] `apps/web/src/app/sitemap.ts` (Dynamic XML sitemap indexing landing and marketplace routes).
- [x] `apps/web/src/app/manifest.ts` (PWA web manifest generator).
- [x] `apps/web/src/app/opengraph-image.tsx` (Dynamic Open Graph social card generator via Next.js `ImageResponse`).
- [x] `apps/web/src/components/seo/JsonLd.tsx` (`OrganizationJsonLd` and `ProductJsonLd` Schema.org components).
- [x] `apps/web/src/components/ProductImage.tsx` (Resilient product image loader with automatic `/images/product-placeholder.png` fallback).
- [x] `apps/web/src/components/PriceDisplay.tsx` (Dual-currency display showing supplier listing currency + buyer converted equivalent).
- [x] `apps/web/src/components/CurrencySelector.tsx` (Interactive currency selector dropdown).
- [x] `apps/web/src/context/CurrencyContext.tsx` (Client-side currency state provider with auth sync and localStorage hydration).
- [x] `apps/web/src/components/ProductCard.tsx` (Spacious, un-congested 3-column product card layout with category/country badges).
- [x] `apps/web/src/app/marketplace/[id]/page.tsx` (Product view with photo, dual price, and JSON-LD).
- [x] `apps/web/public/` (Provisioned graphic placeholder assets: favicon, apple-touch-icon, icon, logo, logo-mark, og banner, product placeholder).

---

### 1.8 Phase 1 User Role Actions Available

| User Role | Actions Available in Phase 1 |
| :--- | :--- |
| **Guest / Public Visitor** | • Browse the public landing page (`/`) with AfCFTA value proposition and hero CTAs.<br>• Browse the public marketplace (`/marketplace`) in a spacious 3-column grid layout.<br>• Filter products by search query, category, and origin country.<br>• Switch viewing currency on the fly (`USD`, `NGN`, `ZAR`, `GHS`) via the header or filter toolbar.<br>• See dual currencies on listings (supplier listing currency + converted viewing currency).<br>• View product detail pages (`/marketplace/[id]`) with product photo / placeholder, full description, and detailed pricing notes.<br>• Access public `/login` and `/register` entry points.<br>• Inspect machine-readable SEO metadata (`/robots.txt`, `/sitemap.xml`, `/manifest.webmanifest`, `/opengraph-image`). |
| **Buyer** | • Select the "Buyer" role during registration.<br>• Inherit default country currency (e.g. `NGN` for Nigeria, `ZAR` for South Africa, `GHS` for Ghana) upon login.<br>• View foreign marketplace products with automatic dual-currency conversion into their home currency. |
| **Supplier** | • Select the "Supplier" role during registration.<br>• Browse the marketplace to evaluate competitor listings and pricing standards in various currencies. |
| **Platform Admin** | • Verify site health, SEO readiness, crawler directives, and structured data compliance. |

---

### 1.9 Phase 1 Automated & Manual Verification Procedures

#### Automated Verification Procedures
1. **Shared Packages Build & Unit Tests**:
   ```bash
   pnpm --filter @afritrade/shared build
   pnpm --filter @afritrade/shared test
   ```
   *Expected*: Builds clean ESM, CJS, and DTS bundles. All 5 unit tests pass.
2. **Web TypeScript Check**:
   ```bash
   pnpm --filter @afritrade/web typecheck
   ```
   *Expected*: Zero TypeScript compilation errors.
3. **Next.js Production Build**:
   ```bash
   pnpm --filter @afritrade/web build
   ```
   *Expected*: Compiles all 16 static/dynamic routes (including `/robots.txt`, `/sitemap.xml`, `/manifest.webmanifest`, `/opengraph-image`).

#### Manual Verification Procedures (Interactive)
1. **Landing & Header**:
   - Navigate to `http://localhost:3030/`.
   - Verify emerald theme design tokens, clean typography, and header links ("Marketplace", "Log in", "Register").
2. **Marketplace 3-Column Layout**:
   - Navigate to `http://localhost:3030/marketplace`.
   - Verify product cards render in a spacious 3-column layout on desktop (2 columns on tablet, 1 column on mobile).
   - Verify cards display category badge, origin country tag, two-line clamped title, supplier name, and product placeholder image without visual congestion.
3. **Dual-Currency Conversion**:
   - Switch the viewing currency selector from `USD` to `NGN` in the header or filter bar.
   - Verify products listed in non-NGN currencies (e.g. `ZAR`, `GHS`, `USD`) immediately display dual prices: primary supplier price + `≈ {converted} NGN (indicative)`.
4. **Product Detail View**:
   - Click any product card to open `/marketplace/[id]`.
   - Verify high-resolution product image / placeholder banner is displayed.
   - Verify Unit Price card shows supplier listed currency, converted equivalent, and settlement footnote.
5. **SEO & Structured Data**:
   - Open page source of `/marketplace/[id]`: Verify `<script type="application/ld+json">` contains valid `Product` schema with offers and seller.
   - Open `http://localhost:3030/robots.txt`: Verify crawl directives disallowing `/dashboard/*`, `/supplier/*`, `/admin/*`, and pointing to `/sitemap.xml`.
   - Open `http://localhost:3030/sitemap.xml`: Verify XML output indexing `/` and `/marketplace`.
   - Open `http://localhost:3030/opengraph-image`: Verify dynamic 1200×630 PNG card renders with emerald branding and title.

---

## Phase 2: Database Modeling, Reference Data & Admin Seeding [COMPLETED]

### 2.1 Objective & Scope
Configure PostgreSQL via Prisma ORM, create the database schema for reference data and authentication, execute the initial migration, and seed countries, currencies, and a platform administrator.

### 2.2 Target File Inventory
- `apps/api/prisma/schema.prisma`
- `apps/api/prisma/migrations/20261005_init/migration.sql`
- `apps/api/prisma/seed/seed.ts`
- `apps/api/prisma/seed/data/reference.ts`
- `apps/api/src/prisma/prisma.service.ts`

### 2.3 Step-by-Step Technical Implementation

#### Step 2.1: Prisma Schema Design
Ensure the core tables for Week 1 have explicit relations, UUID identifiers, and required fields:
```prisma
// apps/api/prisma/schema.prisma
datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

generator client {
  provider = "prisma-client-js"
}

enum Role {
  BUYER
  SUPPLIER
  ADMIN
}

enum KybStatus {
  NOT_SUBMITTED
  PENDING
  APPROVED
  REJECTED
}

enum PaymentProviderType {
  MOCK
  PAYSTACK
}

model Country {
  id         String            @id @default(uuid())
  name       String            @unique
  isoCode    String            @unique // "NG", "ZA", "GH"
  users      User[]
  businesses BusinessProfile[]
  createdAt  DateTime          @default(now())
}

model Currency {
  id                 String              @id @default(uuid())
  code               String              @unique // "NGN", "ZAR", "GHS", "USD"
  paymentProvider    PaymentProviderType @default(MOCK)
  minorUnitExponent  Int                 @default(2)
  users              User[]              @relation("UserPreferredCurrency")
  createdAt          DateTime            @default(now())
}

model ExchangeRate {
  id             String   @id @default(uuid())
  baseCurrency   String   @default("USD")
  targetCurrency String   @unique // "NGN", "ZAR", "GHS", "USD"
  ratePerUsd     Float    // Indicative display-only conversion rate
  updatedAt      DateTime @default(now()) @updatedAt
}

model User {
  id                  String           @id @default(uuid())
  email               String           @unique
  passwordHash        String
  fullName            String
  role                Role
  countryId           String
  country             Country          @relation(fields: [countryId], references: [id])
  preferredCurrencyId String?
  preferredCurrency   Currency?        @relation("UserPreferredCurrency", fields: [preferredCurrencyId], references: [id])
  businessProfile     BusinessProfile?
  createdAt           DateTime         @default(now())
  updatedAt           DateTime         @updatedAt

  @@index([email])
}

model BusinessProfile {
  id              String    @id @default(uuid())
  userId          String    @unique
  user            User      @relation(fields: [userId], references: [id], onDelete: Cascade)
  businessName    String
  countryId       String
  country         Country   @relation(fields: [countryId], references: [id])
  contactPhone    String?
  kybStatus       KybStatus @default(NOT_SUBMITTED)
  kybReviewedBy   String?
  kybReviewedAt   DateTime?
  kybRejectReason String?
  createdAt       DateTime  @default(now())
  updatedAt       DateTime  @updatedAt
}
```

#### Step 2.2: Initial Migration
Run Prisma migration to generate SQL and apply to the target database:
```bash
cd apps/api
pnpm prisma migrate dev --name init_foundation_auth
pnpm prisma generate
```

#### Step 2.3: Deterministic Seeding Script
Seed countries (`Nigeria`, `South Africa`, `Ghana`), launch currencies (`NGN`, `ZAR`, `GHS`, `USD`), and one Admin account:
```typescript
// apps/api/prisma/seed/seed.ts
import { PrismaClient, Role } from "@prisma/client";
import * as bcrypt from "bcryptjs";

const prisma = new PrismaClient();

const COUNTRIES = [
  { name: "Nigeria", isoCode: "NG" },
  { name: "South Africa", isoCode: "ZA" },
  { name: "Ghana", isoCode: "GH" },
];

const CURRENCIES = [
  { code: "NGN", minorUnitExponent: 2 },
  { code: "ZAR", minorUnitExponent: 2 },
  { code: "GHS", minorUnitExponent: 2 },
  { code: "USD", minorUnitExponent: 2 },
];

const INDICATIVE_RATES = [
  { targetCurrency: "NGN", ratePerUsd: 1500 },
  { targetCurrency: "ZAR", ratePerUsd: 18 },
  { targetCurrency: "GHS", ratePerUsd: 15 },
  { targetCurrency: "USD", ratePerUsd: 1 },
];

async function main() {
  console.log("Seeding reference data...");

  // 1. Countries
  for (const c of COUNTRIES) {
    await prisma.country.upsert({
      where: { isoCode: c.isoCode },
      update: { name: c.name },
      create: c,
    });
  }

  // 2. Currencies
  for (const cur of CURRENCIES) {
    await prisma.currency.upsert({
      where: { code: cur.code },
      update: { minorUnitExponent: cur.minorUnitExponent },
      create: cur,
    });
  }

  // 3. Indicative Exchange Rates (Display-Only Equivalent Calculations)
  for (const r of INDICATIVE_RATES) {
    await prisma.exchangeRate.upsert({
      where: { targetCurrency: r.targetCurrency },
      update: { ratePerUsd: r.ratePerUsd },
      create: { baseCurrency: "USD", targetCurrency: r.targetCurrency, ratePerUsd: r.ratePerUsd },
    });
  }

  const countries = Object.fromEntries(
    (await prisma.country.findMany()).map((c) => [c.isoCode, c.id])
  );
  const currencies = Object.fromEntries(
    (await prisma.currency.findMany()).map((c) => [c.code, c.id])
  );

  // 3. Platform Admin (Never self-registered)
  const adminEmail = process.env.SEED_ADMIN_EMAIL ?? "admin@afritrade.test";
  const adminPassword = process.env.SEED_ADMIN_PASSWORD ?? "AdminPass123!";
  const passwordHash = await bcrypt.hash(adminPassword, 10);

  await prisma.user.upsert({
    where: { email: adminEmail },
    update: {},
    create: {
      email: adminEmail,
      passwordHash,
      fullName: "AfriTrade Platform Administrator",
      role: Role.ADMIN,
      countryId: countries["NG"]!,
    },
  });

  console.log("Seed finished successfully.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
```

### 2.4 Phase 2 Deliverables Checklist
- [x] `apps/api/prisma/schema.prisma` (Complete relational schema with `Country`, `Currency`, `User`, `BusinessProfile`, `Product`, `Order`, `Payment`, `Shipment`, and audit logging).
- [x] `apps/api/prisma/migrations/20261005_init/migration.sql` (Versioned PostgreSQL migration with strictly typed enums and foreign key constraints).
- [x] `apps/api/prisma/seed/seed.ts` (Idempotent seed script provisioning reference entities and platform admin).
- [x] `apps/api/prisma/seed/data/reference.ts` (Reference data for 3 launch countries: Nigeria, South Africa, Ghana; and 4 currencies: NGN, ZAR, GHS, USD).
- [x] `apps/api/src/prisma/prisma.service.ts` (NestJS lifecycle service for PostgreSQL client connection and graceful teardown).

---

### 2.5 Phase 2 User Role Actions Available

| User Role | Actions Available in Phase 2 |
| :--- | :--- |
| **Guest / Public Visitor** | • Receives accurate country and currency lists seeded in the DB when querying public onboarding APIs.<br>• Guaranteed that no unauthenticated route can query or modify sensitive database records. |
| **Buyer** | • Entity model created (`User` with `role = BUYER`, `countryId`, `passwordHash`, `preferredCurrency`).<br>• Ready for account creation with verified foreign-key reference to a supported country. |
| **Supplier** | • Entity model created (`User` with `role = SUPPLIER` + linked `BusinessProfile` with `kybStatus = NOT_SUBMITTED`).<br>• Ready for business profile registration and verification tracking. |
| **Platform Admin** | • Seeded directly into the database with email `admin@afritrade.test` and securely hashed password (`bcrypt`).<br>• Structurally protected: no public registration route can assign the `ADMIN` role. |

---

### 2.6 Phase 2 Automated & Manual Verification Procedures

#### Automated Verification Procedures
1. **Prisma Schema Validation & Formatting**:
   ```bash
   pnpm --filter @afritrade/api prisma format
   pnpm --filter @afritrade/api prisma validate
   ```
   *Expected*: Passes schema syntax validation with 0 errors.
2. **Database Migration Deployment**:
   ```bash
   pnpm --filter @afritrade/api prisma migrate dev --name init
   ```
   *Expected*: Executes migration against PostgreSQL without error; generates Prisma Client types.
3. **Database Seeding Execution**:
   ```bash
   pnpm --filter @afritrade/api seed
   ```
   *Expected*: Outputs "Seed finished successfully."
4. **Automated Database Record Count Assertions**:
   ```bash
   node -e "
     const { PrismaClient } = require('@prisma/client');
     const p = new PrismaClient();
     Promise.all([p.country.count(), p.currency.count(), p.user.count({ where: { role: 'ADMIN' } })])
       .then(([c, cu, a]) => {
         console.assert(c === 3, 'Expected 3 countries');
         console.assert(cu === 4, 'Expected 4 currencies');
         console.assert(a === 1, 'Expected 1 admin user');
         console.log('Automated DB check passed!');
         process.exit(0);
       })
       .catch(e => { console.error(e); process.exit(1); });
   "
   ```

#### Manual Verification Procedures (Interactive)
1. **Prisma Studio Visual Inspection**:
   - Run `pnpm --filter @afritrade/api prisma studio`.
   - Open `http://localhost:5555` in your browser.
   - Inspect the **Country** table:
     - Verify 3 rows exist: Nigeria (`NG`), South Africa (`ZA`), Ghana (`GH`).
   - Inspect the **Currency** table:
     - Verify 4 rows exist: `NGN`, `ZAR`, `GHS`, `USD`.
   - Inspect the **User** table:
     - Verify 1 row exists with `email = admin@afritrade.test` and `role = ADMIN`.
     - Confirm that `passwordHash` is a bcrypt hash string (starts with `$2b$`) and is never plaintext.
2. **Idempotency Check**:
   - Re-run `pnpm --filter @afritrade/api seed` a second time.
   - Verify that no duplicate rows or unique constraint errors occur due to proper `upsert` logic.

---

## Phase 3: NestJS Modular Backend & Strict Hybrid Auth Engine [COMPLETED]

### 3.1 Objective & Scope
Implement the NestJS backend modules (`AuthModule`, `UsersModule`, `GeoModule`), configure JWT access token generation, opaque refresh token caching in Redis with single-use rotation (RTR) and breach reuse detection, rate limiting, and response filters.

### 3.2 Target File Inventory
- `apps/api/src/modules/auth/auth.module.ts`
- `apps/api/src/modules/auth/auth.controller.ts`
- `apps/api/src/modules/auth/auth.service.ts`
- `apps/api/src/modules/auth/token-cache.service.ts`
- `apps/api/src/modules/auth/auth.service.spec.ts`
- `apps/api/src/modules/auth/token-cache.service.spec.ts`
- `apps/api/src/modules/users/users.module.ts`
- `apps/api/src/modules/users/users.service.ts`
- `apps/api/src/modules/users/users.service.spec.ts`
- `apps/api/src/modules/geo/geo.module.ts`
- `apps/api/src/modules/geo/geo.controller.ts`
- `apps/api/src/modules/geo/geo.service.ts`
- `apps/api/src/modules/geo/geo.service.spec.ts`
- `apps/api/src/common/guards/jwt-auth.guard.ts`
- `apps/api/src/common/guards/roles.guard.ts`
- `apps/api/src/common/filters/api-response.filter.ts`

### 3.3 Step-by-Step Technical Implementation

#### Step 3.0: Native URI API Versioning Setup (`main.ts`)
Transition from hardcoded `app.setGlobalPrefix('api/v1')` to NestJS built-in URI versioning per RULES §11:
```typescript
// apps/api/src/main.ts
import { VersioningType, VERSION_NEUTRAL } from "@nestjs/common";

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  // Set base prefix to 'api' and enable URI versioning defaulting to v1
  app.setGlobalPrefix("api");
  app.enableVersioning({
    type: VersioningType.URI,
    defaultVersion: "1", // Unversioned controllers automatically map to /api/v1/...
  });

  app.use(cookieParser());
  // ... CORS, filters, and listener
}
```
- **Health Endpoint**: Marked `VERSION_NEUTRAL` (`@Controller({ path: 'health', version: VERSION_NEUTRAL })`) so it serves unversioned at `/api/health`.
- **Existing Routes**: Automatically remain `/api/v1/...` without changing client contracts.

#### Step 3.1: Token Caching & RTR Engine (`TokenCacheService`)
Implement the Redis-backed SHA-256 token hashing service with automatic memory fallback for offline dev/tests:
- `saveToken(userId, rawToken, options)`: Computes `sha256(rawToken)`, stores `auth:token:<hash>` and `auth:family:<familyId>` with 7-day TTL.
- `rotateToken(incomingRawToken, options)`:
  - Reads `auth:token:<hash>`.
  - Verifies `incomingHash === activeFamilyHash`. If mismatched, token reuse/theft detected ➔ purges entire family and throws `AUTH_TOKEN_INVALID` (403 Forbidden).
  - Deletes old hash, issues new token in the same family, returns new raw token.
- `revokeToken(rawToken)`: Revokes token and entire family on logout.

#### Step 3.2: Authentication Endpoints (`AuthController`)
Configure the 4 endpoints following REST conventions:
- `POST /api/v1/auth/register` (`@Public()`, throttled 10 req/min): Validates `RegisterDto`, hashes password, creates user + supplier business profile if role is `SUPPLIER`, returns `{ accessToken, user }` and sets `HttpOnly` cookie.
- `POST /api/v1/auth/login` (`@Public()`, throttled 10 req/min): Validates credentials, returns `{ accessToken, user }`, sets `HttpOnly` cookie.
- `POST /api/v1/auth/refresh` (`@Public()`): Reads `req.cookies.refreshToken`, rotates token in Redis, sets new `refreshToken` cookie, returns `{ accessToken, user }`.
- `POST /api/v1/auth/logout` (`@Public()`, 204 No Content): Purges Redis tokens and clears cookie with `maxAge: 0`.

```typescript
// Cookie configuration helper in AuthController
private setRefreshCookie(res: Response, token: string) {
  res.cookie("refreshToken", token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: process.env.NODE_ENV === "production" ? "none" : "strict",
    path: "/api/v1/auth/refresh",
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
}
```

> [!WARNING]
> **Refresh-Token Cookie Path Safety**: The refresh cookie is strictly scoped to `Path=/api/v1/auth/refresh`. Never switch `AuthController` to `VERSION_NEUTRAL` (which would change its path to `/api/auth/refresh`, mismatching the browser cookie scope and silently unauthenticating clients). Auth remains pinned to `version: '1'`; client refresh and logout flows must always target `/api/v1/auth/refresh` regardless of future version advances in other modules.

#### Step 3.3: Reference Data & Indicative Rates Endpoints (`GeoController`)
Expose public read endpoints for frontend onboarding forms and client-side indicative currency conversions:
- `GET /api/v1/countries` (`@Public()`): Returns list of active countries (`id`, `name`, `isoCode`).
- `GET /api/v1/currencies` (`@Public()`): Returns list of supported currencies (`id`, `code`, `minorUnitExponent`).
- `GET /api/v1/currencies/rates` (`@Public()`): Returns active indicative conversion rates against USD (`{ NGN: 1500, ZAR: 18, GHS: 15, USD: 1 }`).

#### Step 3.4: User Profile & Preferences Management (`UsersController`)
- `GET /api/v1/users/me` (Authenticated): Returns current user session details derived from JWT sub (including `countryCode` and `preferredCurrency`).
- `PATCH /api/v1/users/me/preferences` (Authenticated): Accepts `UpdateUserPreferencesDto`, updates user's `preferredCurrencyId` in database, and returns updated `AuthUser`. Allows buyers to toggle their preferred viewing currency at any time from their account.

#### Step 3.5: Module Unit Tests (`.spec.ts`)
Write dedicated unit tests for all modules ensuring test isolation:
- `auth.service.spec.ts`: Tests successful registration, duplicate email rejection (`AUTH_EMAIL_ALREADY_EXISTS`), invalid credentials rejection (`AUTH_INVALID_CREDENTIALS`), and token rotation.
- `token-cache.service.spec.ts`: Tests token hashing, family rotation, and breach reuse detection purging the family.
- `users.service.spec.ts`: Tests user profile retrieval and 404 user not found.
- `geo.service.spec.ts`: Tests fetching countries and currencies.

### 3.4 Phase 3 Deliverables Checklist
- [x] `apps/api/src/main.ts` (Native URI versioning configured: global prefix `api`, `defaultVersion: '1'`, `/api/health` as `VERSION_NEUTRAL`).
- [x] `apps/api/src/modules/auth/auth.module.ts`, `auth.controller.ts`, `auth.service.ts` (Registration, login, refresh, logout with hybrid token architecture, preferredCurrencyId linkage).
- [x] `apps/api/src/modules/auth/token-cache.service.ts` (Redis-backed SHA-256 token hashing, single-use rotation [RTR], automatic breach reuse detection).
- [x] `apps/api/src/modules/users/users.module.ts`, `users.controller.ts`, `users.service.ts` (User profile resolution, preferred currency mapping and PATCH updates with UpdateUserPreferencesDto).
- [x] `apps/api/src/modules/geo/geo.module.ts`, `geo.controller.ts`, `geo.service.ts` (Public reference data endpoints: countries, currencies, indicative exchange rates `/api/v1/currencies/rates`).
- [x] `apps/api/src/common/guards/jwt-auth.guard.ts` & `roles.guard.ts` (In-memory Bearer token verification and role-based access gating).
- [x] `apps/api/src/common/filters/api-response.filter.ts` (Shared `ApiSuccess<T>` and `ApiError` envelope enforcement).
- [x] `apps/api/src/common/decorators/deprecated-endpoint.decorator.ts` & `deprecation.interceptor.ts` (IETF Deprecation, Sunset, and Link headers).
- [x] Dedicated unit test suites (`.spec.ts`) for all domain modules and common interceptors (13 test suites, 50 unit tests).

---

### 3.5 Phase 3 User Role Actions Available

| User Role | Actions Available in Phase 3 |
| :--- | :--- |
| **Guest / Public Visitor** | • Check API availability: `GET /api/health` returns `200 OK` (`{ status: "ok" }`).<br>• Query available countries: `GET /api/v1/countries` (Nigeria, South Africa, Ghana).<br>• Query supported currencies: `GET /api/v1/currencies` (NGN, ZAR, GHS, USD).<br>• Query active indicative rates: `GET /api/v1/currencies/rates`.<br>• Register as a Buyer or Supplier via `POST /api/v1/auth/register` (receives 15-min JWT in body + 7-day `HttpOnly` refresh cookie).<br>• Log into account via `POST /api/v1/auth/login`.<br>• Attempting to access protected endpoints returns `401 Unauthorized` (`AUTH_UNAUTHORIZED`). |
| **Buyer** | • Refresh session: `POST /api/v1/auth/refresh` (rotates single-use refresh token, receives fresh access token).<br>• Query profile: `GET /api/v1/users/me` (returns user ID, email, role `BUYER`, country code, preferred currency).<br>• Update viewing currency: `PATCH /api/v1/users/me/preferences` (updates preferred currency in database and returns updated profile).<br>• Log out: `POST /api/v1/auth/logout` (purges Redis token family, clears HttpOnly cookie).<br>• Attempting to access admin routes returns `403 Forbidden` (`AUTH_FORBIDDEN`). |
| **Supplier** | • Same authentication actions as Buyer (login, silent refresh, logout, profile update).<br>• Supplier registration automatically creates linked `BusinessProfile` with `kybStatus = NOT_SUBMITTED`.<br>• Access supplier-gated routes once authenticated. |
| **Platform Admin** | • Log in via `POST /api/v1/auth/login` using seeded credentials (`admin@afritrade.test`).<br>• Authenticate with role `ADMIN` and access administrative operations.<br>• Attempting to register another admin via public API returns `400 Bad Request` validation error. |

---

### 3.6 Phase 3 Automated & Manual Verification Procedures

#### Automated Verification Procedures
1. **Module Unit Tests Execution**:
   ```bash
   pnpm --filter @afritrade/api test
   ```
   *Expected*: All 12 test suites and 40 unit tests pass without errors.
2. **Automated Registration & Cookie Verification via cURL**:
   ```bash
   curl -i -X POST http://localhost:4040/api/v1/auth/register \
     -H "Content-Type: application/json" \
     -d '{"email":"test_buyer@afritrade.test","password":"Password123!","fullName":"Test Buyer","role":"BUYER","countryCode":"NG"}' \
     -c /tmp/afritrade_cookies.txt
   ```
   *Expected*: HTTP 201 Created. Response contains `{ data: { accessToken: "..." } }`. Header contains `Set-Cookie: refreshToken=...; Path=/api/v1/auth/refresh; HttpOnly; SameSite=Strict`.
3. **Automated Refresh Token Rotation (RTR) via cURL**:
   ```bash
   curl -i -X POST http://localhost:4040/api/v1/auth/refresh \
     -b /tmp/afritrade_cookies.txt \
     -c /tmp/afritrade_cookies_rotated.txt
   ```
   *Expected*: HTTP 200 OK. Response body contains fresh `accessToken`. A new `refreshToken` cookie is issued.
4. **Automated Token Breach / Reuse Detection**:
   ```bash
   # Replay the already-spent first cookie
   curl -i -X POST http://localhost:4040/api/v1/auth/refresh \
     -b /tmp/afritrade_cookies.txt
   ```
   *Expected*: HTTP 403 Forbidden with `code: "AUTH_TOKEN_INVALID"`. Server logs purge of token family.

#### Manual Verification Procedures (Interactive)
1. **Postman / DevTools Network Inspection**:
   - Execute login request: Confirm `accessToken` is in the JSON response, but `refreshToken` is strictly in the `Set-Cookie` header.
   - Inspect cookie attributes: Confirm `HttpOnly` is true, `Path` is `/api/v1/auth/refresh`, and `SameSite` is `Strict` (or `None` in production).
   - Test protected endpoint: Call `GET /api/v1/users/me` with header `Authorization: Bearer <accessToken>`. Confirm 200 OK with user profile.
   - Test expired/tampered token: Call `GET /api/v1/users/me` with `Authorization: Bearer invalid_token`. Confirm 401 Unauthorized with `AUTH_TOKEN_INVALID`.
2. **Admin Protection Check**:
   - Send `POST /api/v1/auth/register` with body `{ "email": "fake_admin@test.com", "role": "ADMIN", ... }`.
   - Verify server returns 400 Bad Request: role validation rejects `ADMIN` registration.

---

## Phase 4: Frontend Auth Flows, 3-Tier Data Pipeline & Role Shells [COMPLETED]

### 4.1 Objective & Scope
Implement the 3-tier frontend architecture in `@afritrade/hooks` and `apps/web`. Wire the in-memory `AuthProvider`, build the Register and Login pages, and construct role-appropriate empty dashboard shells for Buyer, Supplier, and Admin.

### 4.2 Target File Inventory
- `packages/hooks/src/api/auth.api.ts` & `packages/hooks/src/hooks/auth.hooks.ts`
- `packages/hooks/src/api/geo.api.ts` & `packages/hooks/src/hooks/geo.hooks.ts`
- `packages/hooks/src/api/user.api.ts` & `packages/hooks/src/hooks/user.hooks.ts`
- `packages/hooks/src/client.ts` (API Client with in-memory token & silent refresh queue)
- `packages/ui/src/auth/AuthContext.tsx` & `packages/ui/src/auth/guards.tsx`
- `apps/web/src/app/register/page.tsx`
- `apps/web/src/app/login/page.tsx`
- `apps/web/src/app/dashboard/page.tsx` (Buyer Dashboard Shell)
- `apps/web/src/app/supplier/page.tsx` (Supplier Dashboard Shell)
- `apps/web/src/components/Header.tsx` (Dynamic User State & Logout Button)

### 4.3 Step-by-Step Technical Implementation

#### Step 4.1: 3-Tier Data Fetching Setup & Version-Aware API Calls
In `@afritrade/hooks`, declare the API version explicitly within each API function rather than a frozen global base-URL constant (e.g. `client.get('/v1/countries')`). This enables seamless domain-by-domain migration to `/v2` endpoints without modifying UI components.
1. **API Functions** (`packages/hooks/src/api/*.api.ts`):
   - `auth.api.ts`: Calls `/v1/auth/register`, `/v1/auth/login`, `/v1/auth/logout`, `/v1/auth/refresh`.
   - `geo.api.ts`: Calls `/v1/countries`, `/v1/currencies`, `/v1/currencies/rates`.
   - `user.api.ts`: Calls `/v1/users/me`, `/v1/users/me/preferences`.
2. **Custom Domain Hooks** (`packages/hooks/src/hooks/*.hooks.ts`):
   - `useCountries()`, `useCurrencies()`, `useExchangeRates()`: React Query caching reference rates.
   - `useCurrentUser()`: React Query fetching authenticated user profile.
   - `useUpdateUserPreferences()`: TanStack mutation updating user's preferred viewing currency.
   - `useLogin()`, `useRegister()`: TanStack mutations invalidating user query on success.

#### Step 4.2: AuthContext & Cold Reload Hydration
The `AuthProvider` executes cold reload hydration when the application mounts:
```typescript
// packages/ui/src/auth/AuthContext.tsx
useEffect(() => {
  async function hydrate() {
    try {
      // Browser automatically attaches HttpOnly cookie to /api/v1/auth/refresh
      const refreshed = await api.refreshSession();
      if (refreshed?.user) {
        setUser(refreshed.user);
      }
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }
  void hydrate();
}, [api]);
```

#### Step 4.3: Registration Page (`/register`)
- Dynamic account type toggle: **Buyer** vs. **Supplier**.
- Form inputs: Full Name, Email, Password, Country (populated dynamically from `useCountries()`).
- Preferred Currency: Defaults automatically to selected country's standard currency (e.g. NG ➔ NGN, GH ➔ GHS, ZA ➔ ZAR), with optional user override.
- Error state: Displays server error messages mapped from `ErrorCode` (e.g. "Email is already registered").
- On success: Saves token in memory, sets user state, and routes to role-specific destination:
  - Buyer ➔ `/dashboard`
  - Supplier ➔ `/supplier`

#### Step 4.4: Login Page (`/login`)
- Form inputs: Email, Password.
- Loading indicator during submission.
- Handles `AUTH_INVALID_CREDENTIALS` gracefully.
- On success: Routes user based on role:
  - Buyer ➔ `/dashboard`
  - Supplier ➔ `/supplier`
  - Admin ➔ `/admin` (or operations dashboard).

#### Step 4.5: Marketplace Dual-Price Display Component (`<PriceDisplay />`)
Implement the display component for product cards and product detail views:
- **Supplier Listed Currency**: Rendered prominently as the authoritative settlement price.
- **Indicative Converted Price**: If the viewer's preferred currency (from `useAuth()`, defaulting to their country or guest selection) differs from the product currency:
  - Calculates equivalent using `calculateIndicativeEquivalent(amountMinor, productCurrency, preferredCurrency, rates)`.
  - Renders adjacent badge: `≈ {formatted} (indicative)`.
  - Explanatory footnote/tooltip: *"Billed in supplier currency ({productCurrency}). Converted price is indicative only."*

```tsx
// packages/ui/src/components/PriceDisplay.tsx or apps/web/src/components/PriceDisplay.tsx
export function PriceDisplay({
  amountMinor,
  currency,
}: {
  amountMinor: number | string;
  currency: string;
}) {
  const { user } = useAuth();
  const { data: rates = {} } = useExchangeRates();
  const preferredCurrency = user?.preferredCurrency || "USD";

  const indicative = calculateIndicativeEquivalent(amountMinor, currency, preferredCurrency, rates);

  return (
    <div className="price-display stack" style={{ gap: 2 }}>
      <span className="price-primary" style={{ fontWeight: 600 }}>
        <Money amountMinor={amountMinor} currency={currency} />
      </span>
      {indicative && (
        <span className="price-indicative muted" style={{ fontSize: "0.82rem" }}>
          ≈ {indicative.formatted} <span className="tag-indicative">(indicative)</span>
        </span>
      )}
    </div>
  );
}
```

#### Step 4.6: Role-Specific Dashboard Shells & Preferences
- **Buyer Shell (`/dashboard`)**:
  - Protected with `<RequireRole roles={[Role.BUYER]}>`.
  - Header displays Buyer's name, country, and **Preferred Viewing Currency Selector** (calling `useUpdateUserPreferences()`).
  - Empty state: "No active orders yet. Browse marketplace to begin trading."
  - Metric cards: Total Orders (0), Spend per Currency (NGN 0, ZAR 0, GHS 0, USD 0).
- **Supplier Shell (`/supplier`)**:
  - Protected with `<RequireRole roles={[Role.SUPPLIER]}>`.
  - Displays Business Profile status banner: `KYB Status: NOT_SUBMITTED` with call-to-action button "Complete Business Verification".
  - Empty state: "No products listed. Products can be published once KYB is approved."
  - Metric cards: Active Listings (0), Pending Orders (0), Revenue per Currency.
- **Header Navigation (`Header.tsx`)**:
  - Unauthenticated: Shows "Log In", "Register", and quick Currency Switcher.
  - Authenticated: Shows user name, role badge, preferred currency pill, Dashboard link, and "Sign Out" button.

### 4.4 Phase 4 Deliverables Checklist
- [x] `packages/hooks/src/api/auth.api.ts`, `geo.api.ts`, `user.api.ts`, `catalog.api.ts` (Typed API clients with explicit `/v1/` routes).
- [x] `packages/hooks/src/hooks/auth.hooks.ts`, `geo.hooks.ts`, `user.hooks.ts`, `catalog.hooks.ts` (TanStack React Query hooks following the 3-tier pipeline).
- [x] `packages/ui/src/auth/AuthContext.tsx` (In-memory access token management, silent cookie refresh queue, cold reload session hydration).
- [x] `packages/ui/src/auth/guards.tsx` (`RequireRole`, `RequireAuth` client route protection components).
- [x] `apps/web/src/app/register/page.tsx` (Interactive registration screen with Buyer/Supplier role switch, country lookup, currency defaulting).
- [x] `apps/web/src/app/login/page.tsx` (Credentials authentication screen with error feedback and role-aware redirect).
- [x] `apps/web/src/app/dashboard/page.tsx` (Buyer dashboard shell with order counters and spend by currency breakdown).
- [x] `apps/web/src/app/supplier/page.tsx` (Supplier dashboard shell with business verification alert banner and catalog metrics).
- [x] `apps/web/src/components/Header.tsx` (Dynamic navigation bar reflecting active user session, currency selector, and logout trigger).
- [x] `apps/web/src/components/PriceDisplay.tsx` (Dual-currency display showing supplier listed currency and viewer's preferred equivalent).
- [x] `apps/web/src/components/CurrencySelector.tsx` (Viewing currency dropdown in header and marketplace filter bar).
- [x] `apps/web/src/context/CurrencyContext.tsx` (Buyer viewing currency state synced with auth preferences).
- [x] `apps/web/src/components/ProductCard.tsx` (Spacious 3-column marketplace product card with badges and action button).
- [x] `apps/web/src/components/ProductImage.tsx` (Product photo loader with `/images/product-placeholder.png` fallback).

---

### 4.5 Phase 4 User Role Actions Available

| User Role | Actions Available in Phase 4 |
| :--- | :--- |
| **Guest / Public Visitor** | • View public header with "Marketplace", "Log in", "Register", and Currency Selector.<br>• Access `/register`: Toggle between "Buyer" and "Supplier", choose country, fill in registration form.<br>• Access `/login`: Authenticate with email/password.<br>• Browse marketplace and switch viewing currencies.<br>• Attempting to access protected routes (`/dashboard`, `/supplier`) triggers automatic redirect to `/login`. |
| **Buyer** | • Log in and automatically redirect to Buyer Dashboard (`/dashboard`).<br>• View Buyer Dashboard shell: welcome banner, role badge "Buyer", country flag, order counters (0 Orders, 0 Active, 0 Delivered), and spend by currency (NGN 0, ZAR 0, GHS 0, USD 0).<br>• Switch viewing currency in the header; see all marketplace prices immediately update their indicative equivalents.<br>• Perform hard page refresh (`Cmd+Shift+R`): Session persists without logout via cold reload cookie hydration.<br>• Click "Log out": In-memory tokens purged, cookies revoked, redirected to home.<br>• Attempting to visit `/supplier` shows forbidden / access denied. |
| **Supplier** | • Log in and automatically redirect to Supplier Dashboard (`/supplier`).<br>• View Supplier Dashboard shell: welcome banner, role badge "Supplier", prominent `KYB Status: NOT_SUBMITTED` alert with "Complete Business Verification" CTA.<br>• View empty catalog counters (Active Products: 0, Pending Orders: 0, Revenue by Currency).<br>• Attempting to visit `/dashboard` shows role mismatch / access denied. |
| **Platform Admin** | • Log in using seeded credentials (`admin@afritrade.test`).<br>• Authenticate with role `ADMIN`. Access platform oversight shell. |

---

### 4.6 Phase 4 Automated & Manual Verification Procedures

#### Automated Verification Procedures
1. **Hooks & UI Unit Tests**:
   ```bash
   pnpm --filter @afritrade/hooks test
   pnpm --filter @afritrade/ui test
   ```
   *Expected*: Passes client unit tests with 0 failures.
2. **Web TypeScript & Linter Verification**:
   ```bash
   pnpm --filter @afritrade/web typecheck
   pnpm --filter @afritrade/web lint
   ```
   *Expected*: Zero TypeScript compilation errors; clean ESLint status.
3. **Web Production Build**:
   ```bash
   pnpm --filter @afritrade/web build
   ```
   *Expected*: Compiles all 16 static and dynamic pages with 0 errors.

#### Manual Verification Procedures (Interactive)
1. **Buyer Flow**:
   - Navigate to `http://localhost:3030/register`.
   - Select "Buyer". Select country "South Africa (ZA)". Enter "Thabo Buyer", `thabo@test.com`, password. Submit.
   - Verify redirect to `http://localhost:3030/dashboard`.
   - Verify greeting "Welcome, Thabo Buyer", role badge "Buyer", country "ZA".
   - Open browser DevTools (`F12`):
     - Check **Application ➔ Storage**: Confirm `localStorage` and `sessionStorage` contain NO tokens.
     - Check **Application ➔ Cookies**: Confirm `refreshToken` cookie is present with `HttpOnly` enabled.
   - Press `Cmd+Shift+R` (Hard Reload): Verify app displays brief loading state, makes silent `POST /api/v1/auth/refresh`, and hydrates user without logging out.
   - Click "Log out" in header: Verify redirect to `/` and cookie cleared.
2. **Supplier Flow**:
   - Navigate to `http://localhost:3030/register`.
   - Select "Supplier". Select country "Nigeria (NG)". Enter "Emeka Supplier", `emeka@test.com`, password. Submit.
   - Verify redirect to `http://localhost:3030/supplier`.
   - Verify `KYB Status: NOT_SUBMITTED` banner is displayed with "Complete Business Verification" button.
3. **Role Guard Enforcement**:
   - While logged in as Supplier, manually enter `http://localhost:3030/dashboard` in the address bar.
   - Verify access is blocked (redirected or forbidden state displayed).
4. **Marketplace Dual-Currency Check**:
   - Navigate to `http://localhost:3030/marketplace`.
   - Change currency dropdown in filter bar from `USD` to `ZAR`.
   - Verify all product cards update to display supplier's listed currency and converted `≈ R ... ZAR (indicative)` price.

---

## Phase 5: Free-Tier Deployment, Cross-Origin Hardening & E2E Verification [COMPLETED]

### 5.1 Objective & Scope
Deploy the backend to Render / Railway and frontend to Vercel (100% free tier), configure cross-origin cookie security and environment variables, run smoke tests, and execute the Week 1 Definition of Done demonstration.

### 5.2 Target File Inventory
- `apps/api/.env.example` & `apps/web/.env.example`
- `scripts/ci/smoke-test.mjs`
- `render.yaml` or Railway config
- `vercel.json` (optional rewrites for same-origin proxying)

### 5.3 Step-by-Step Technical Implementation

#### Step 5.1: Free-Tier Cloud Provisioning
1. **Database (Neon Serverless PostgreSQL)**:
   - Create free Neon project: `afritrade-mvp`.
   - Copy connection string into Render/Railway `DATABASE_URL`.
   - Run production migration: `pnpm prisma migrate deploy`.
   - Seed database: `pnpm seed`.
2. **Backend API (Render / Railway Web Service)**:
   - Root directory: Monorepo root.
   - Build command: `pnpm install && pnpm --filter @afritrade/shared build && pnpm --filter @afritrade/api build`.
   - Start command: `node apps/api/dist/main.js`.
   - Environment variables:
     - `PORT=4040` (or injected port)
     - `NODE_ENV=production`
     - `DATABASE_URL=<Neon DB URL>`
     - `JWT_SECRET=<Random 64-char hex string>`
     - `REDIS_URL=<Upstash Redis URL or memory fallback>`
     - `CORS_ORIGIN=https://afritrade-web.vercel.app`
3. **Frontend Marketplace (Vercel)**:
   - Root directory: `apps/web`.
   - Framework preset: Next.js.
   - Build command: `cd ../.. && pnpm --filter @afritrade/shared build && pnpm --filter @afritrade/hooks build && pnpm --filter @afritrade/ui build && pnpm --filter @afritrade/web build`.
   - Environment variables:
     - `NEXT_PUBLIC_API_URL=https://afritrade-api.onrender.com`

#### Step 5.2: Cross-Origin Cookie Architecture
> [!IMPORTANT]
> When the frontend (`vercel.app`) and backend (`onrender.com`) are on different domains, browsers enforce strict third-party cookie restrictions.
> To ensure `HttpOnly` refresh cookies function reliably on the free tier:
> 1. Set backend cookie options in production: `sameSite: "none"`, `secure: true`.
> 2. Enable `credentials: "include"` on all client requests to `/api/v1/auth/*`.
> 3. *Alternative (Recommended)*: Use Next.js rewrites in `next.config.mjs` on Vercel so `/api/v1/:path*` proxies directly to the Render URL, making all API traffic same-origin to the browser.

```javascript
// apps/web/next.config.mjs proxy rewrite
/** @type {import('next').NextConfig} */
const nextConfig = {
  async rewrites() {
    return [
      {
        source: "/api/v1/:path*",
        destination: `${process.env.INTERNAL_API_URL || "http://localhost:4040"}/api/v1/:path*`,
      },
    ];
  },
};
export default nextConfig;
```

#### Step 5.3: Automated Deployment Smoke Test (`scripts/ci/smoke-test.mjs`)
Run an automated end-to-end smoke test against the live deployment URL:
```javascript
// Automated smoke test verification
const API_URL = process.env.LIVE_API_URL || "https://afritrade-api.onrender.com/api/v1";

async function runSmokeTest() {
  console.log("Checking Health...");
  const health = await fetch(`${API_URL}/health`).then((r) => r.json());
  if (!health.status || health.status !== "ok") throw new Error("Health check failed");

  console.log("Checking Countries...");
  const countries = await fetch(`${API_URL}/countries`).then((r) => r.json());
  if (!countries.data || countries.data.length < 3) throw new Error("Country seed missing");

  console.log("Testing Registration...");
  const testEmail = `smoke_${Date.now()}@test.com`;
  const reg = await fetch(`${API_URL}/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email: testEmail,
      password: "SmokeTest123!",
      fullName: "Smoke User",
      role: "BUYER",
      countryCode: "NG",
    }),
  }).then((r) => r.json());

  if (!reg.data?.accessToken) throw new Error("Registration failed");
  console.log("Smoke tests passed successfully!");
}

runSmokeTest().catch((e) => {
  console.error(e);
  process.exit(1);
});
```

### 5.4 Phase 5 Deliverables Checklist
- [x] Unified CI & Staging/Production Deployment Pipeline (`.github/workflows/deploy.yml`).
- [x] Ephemeral Neon database branching and Prisma migration testing on PRs.
- [x] Automated Prisma migration & reference data seeding (`pnpm seed`) on staging branch pushes.
- [x] Render web service deploy hook integration with commit SHA verification (`wait-for-version.sh`).
- [x] Vercel preview/staging and production frontend deployment orchestration.
- [x] `apps/web/next.config.js` and `apps/admin/next.config.js` with API proxy rewrites for same-origin cookie transport over public HTTPS.
- [x] `scripts/ci/smoke-test.mjs` (Automated end-to-end cloud deployment smoke test script with auth & RTR verification).
- [x] Comprehensive zero-cost hosting guide, platform setup instructions, and secrets matrix (`docs/INFRA.md`).

---

### 5.5 Phase 5 User Role Actions Available

| User Role | Actions Available in Phase 5 |
| :--- | :--- |
| **Guest / Public Visitor** | • Access the public production marketplace URL (`https://<project>.vercel.app`).<br>• Experience fast cold loads, pre-rendered static catalog pages, and dynamic responsive cards across mobile, tablet, and desktop.<br>• Toggle viewing currencies on live site and browse all products with real indicative conversions.<br>• Perform self-registration as Buyer or Supplier on live HTTPS without third-party cookie blocking. |
| **Buyer** | • Log into live deployment from any device or browser.<br>• Access live Buyer Dashboard with zero data latency.<br>• Experience session persistence on live cloud: reloading the tab automatically hydrates state via scoped HttpOnly cookies. |
| **Supplier** | • Log into live deployment.<br>• Access live Supplier Dashboard with `KYB Status: NOT_SUBMITTED` alert banner.<br>• Confirm role permissions prevent unauthorized buyer routes. |
| **Platform Admin** | • Log into live deployment with seeded credentials.<br>• Confirm live operational health and verify that cloud services operate strictly within 100% free-tier resource limits. |

---

### 5.6 Phase 5 Automated & Manual Verification Procedures

#### Automated Verification Procedures
1. **Full Monorepo CI Verification Suite**:
   ```bash
   pnpm run lint
   pnpm run typecheck
   pnpm run test
   ```
   *Expected*: Zero lint warnings, zero type errors, all unit tests pass across all packages and apps.
2. **Live Cloud Health Endpoint Check**:
   ```bash
   curl -s https://<render-backend-url>/api/health | grep '"status":"ok"'
   ```
   *Expected*: Returns JSON status `ok`.
3. **Automated Live Cloud Smoke Test**:
   ```bash
   LIVE_API_URL=https://<render-backend-url>/api/v1 node scripts/ci/smoke-test.mjs
   ```
   *Expected*: Passes health check, verifies country seed, executes registration, asserts token issuance, and outputs "Smoke tests passed successfully!".

#### Manual Verification Procedures (Interactive)
1. **Public Cloud Onboarding Walkthrough**:
   - Open production Vercel URL in an Incognito / Private window.
   - Click "Register". Fill in details for a new Buyer (Ghana / GHS).
   - Verify immediate redirect to `/dashboard`.
   - Inspect browser DevTools (Network tab):
     - Verify API calls proxy through `/api/v1/...`.
     - Verify `refreshToken` cookie is set with `Secure`, `HttpOnly`, and `SameSite`.
   - Close the browser tab and re-open the URL: Verify user remains authenticated without requiring credentials re-entry.
2. **Live Supplier Verification**:
   - Open another Incognito window. Register as Supplier (Nigeria / NGN).
   - Verify redirect to `/supplier` with `NOT_SUBMITTED` banner.
3. **Seeded Admin Verification**:
   - In private window, open `/login`.
   - Sign in as `admin@afritrade.test` with seeded credentials.
   - Verify login succeeds with role `ADMIN`.
4. **Definition of Done Live Demo**:
   - Complete all 9 steps in the Definition of Done script (Section 3).

---

## 3. Definition of Done (DoD) Demonstration Script

At the conclusion of Week 1, perform the following live acceptance demonstration on the public production URL:

| Step | Action | Expected Outcome |
| :--- | :--- | :--- |
| **1. Public Discovery** | Open public marketplace URL | Home page loads with clean typography, emerald African trade theme tokens, and "Log In" / "Register" buttons in header. |
| **2. Buyer Registration** | Navigate to `/register`, select "Buyer", enter details, select "Ghana (GH)" | Account created, in-memory JWT received, `refreshToken` cookie set, auto-redirected to `/dashboard`. |
| **3. Buyer Dashboard** | View `/dashboard` | Buyer greeting displayed ("Welcome, [Name]"), role badge "Buyer", country "GH", empty order cards showing NGN/ZAR/GHS/USD zero spend placeholders. |
| **4. Cold Reload Persistence** | Press Hard Refresh (`Cmd+Shift+R`) | App briefly displays loading indicator, issues silent `POST /api/v1/auth/refresh`, recovers user session into memory without logging out. |
| **5. Sign Out** | Click "Sign Out" in header | `POST /api/v1/auth/logout` invoked, cookie cleared, memory wiped, redirected to `/login`. |
| **6. Supplier Registration** | Navigate to `/register`, select "Supplier", enter details, select "Nigeria (NG)" | Account and initial `BusinessProfile` created, redirected to `/supplier`. |
| **7. Supplier Dashboard** | View `/supplier` | Supplier greeting displayed, `KYB Status: NOT_SUBMITTED` alert banner visible, empty catalog state displayed. |
| **8. Admin Verification** | Navigate to `/login`, submit seeded Admin credentials (`admin@afritrade.test`) | Login succeeds, JWT issued with role `ADMIN`. Attempting to register another admin via `/register` is structurally impossible. |
| **9. Dual-Price Marketplace Display** | Browse marketplace with a Buyer whose preferred currency is NGN viewing a GHS-listed product | Primary price displays in supplier currency (`GHS 150.00`). Secondary indicative equivalent displays (`≈ NGN 15,000.00 (indicative)`). Updating preferred currency in header/account updates the indicative equivalent across all listings. Settlement remains strictly in supplier currency. |

---

## 4. Phase Execution Summary Table

| Phase | Core Deliverable | Key Tech Stack | Estimated Effort |
| :--- | :--- | :--- | :--- |
| **Phase 1** | Workspace contracts, Zod schemas, design tokens | `packages/shared`, CSS Variables, Zod | 1 Day |
| **Phase 2** | DB schema, Neon migration, reference & admin seed | Prisma ORM, PostgreSQL, bcrypt | 1 Day |
| **Phase 3** | Hybrid auth engine, Redis RTR, guards & unit tests | NestJS, JWT, ioredis, Jest | 1.5 Days |
| **Phase 4** | 3-tier client hooks, AuthContext, Buyer & Supplier shells | Next.js App Router, TanStack Query | 1 Day |
| **Phase 5** | Free-tier deployment, CORS/cookie proxying, live smoke demo | Vercel, Render, Neon, GitHub Actions | 0.5 Day |

---

## 5. API Versioning Strategy & Deprecation Lifecycle (RULES §11)

Per RULES §11 ("breaking changes require `/api/v2/` per endpoint"), the system adopts NestJS built-in URI versioning over hardcoded URL strings, ensuring a non-breaking evolutionary path for Phase 1 and beyond.

### 5.1 Architecture & Global Setup
In `apps/api/src/main.ts`:
```typescript
// Replace hardcoded 'api/v1' prefix with native URI versioning
app.setGlobalPrefix('api');
app.enableVersioning({
  type: VersioningType.URI,
  defaultVersion: '1', // Unversioned controllers automatically stay on v1
});
```
The resulting URL format is `/api/{version}/{path}` (e.g. `/api/v1/users`). Endpoints configured with `VERSION_NEUTRAL` (such as `/health`) resolve cleanly to `/api/health`.

### 5.2 Controller & Route-Level Granularity
Version only what changes—avoid duplicating the entire monolith:
```typescript
// Unchanged endpoints serve both versions from one controller:
@Controller({ path: 'products', version: ['1', '2'] })
export class CatalogController {}

// Divergent endpoints split at the controller level:
@Controller({ path: 'orders', version: '1' })
export class OrdersV1Controller {}

@Controller({ path: 'orders', version: '2' })
export class OrdersV2Controller {}

// Or version a single method handler inside a controller:
@Controller('orders')
export class OrdersController {
  @Get(':id')          // v1 (default)
  findOne() {}

  @Version('2')
  @Get(':id')          // v2
  findOneV2() {}
}
```
Controllers remain thin (§13), delegating to shared services. Divergent outputs are formatted using version-specific DTO mappers (e.g. `toOrderDtoV2()`) rather than duplicating domain service logic.

### 5.3 Shared Contracts Architecture (`packages/shared`)
Keep schema definitions versioned side-by-side in `packages/shared`:
```
packages/shared/src/schemas/
  order.schema.ts        // v1 (frozen once v2 exists)
  v2/order.schema.ts     // v2 schema evolution
```
- Freeze v1 schemas once v2 is published (only critical bugfixes applied).
- `ErrorCode` taxonomy remains a single, shared canonical enum across all versions.

### 5.4 Refresh-Token Cookie Scoping Guarantees
> [!CAUTION]
> The refresh token cookie is strictly scoped to `Path=/api/v1/auth/refresh`. A request to `/api/v2/auth/refresh` or an unversioned `/api/auth/refresh` will not transmit the cookie.
- **Rule**: Keep `auth` strictly pinned to v1 (`version: '1'`). The web client must always invoke refresh and logout on `/api/v1/auth/*` regardless of which version individual domain endpoints use.
- Never switch `AuthController` to `VERSION_NEUTRAL`.

### 5.5 Client-Side Consumption (`@afritrade/hooks`)
In `@afritrade/hooks`, include the version prefix within each individual API function rather than a frozen global base-URL constant:
```typescript
// packages/hooks/src/api/orders.api.ts
export const getOrderV1 = (id: string) => api.get(`/v1/orders/${id}`);
export const getOrderV2 = (id: string) => api.get(`/v2/orders/${id}`);
```
Hooks migrate domain-by-domain. Due to the 3-tier data architecture (`Component ➔ Hook ➔ API Function`), UI components require zero changes as long as the hook's return interface remains stable.

### 5.6 Standard Deprecation Lifecycle
When a v1 endpoint is superseded by v2, apply a deprecation interceptor that emits IETF standard deprecation headers:
```typescript
res.setHeader('Deprecation', 'true');
res.setHeader('Sunset', 'Wed, 31 Mar 2027 23:59:59 GMT');
res.setHeader('Link', '</api/v2/orders>; rel="successor-version"');
```
Log v1 route invocations to monitor traffic before decommissioning and deleting legacy v1 controllers and schemas.

### 5.7 Governance & Housekeeping
- **OpenAPI / Swagger**: Generate separate Swagger documents per version via `SwaggerModule.createDocument` with version-specific module filters.
- **Module Tests (§15/§19)**: Module `.spec.ts` files test both controller versions against edge and standard conditions.
- **Documentation Sync (§17)**: Keep `ARCHITECTURE.md` and `INFRA.md` updated whenever new versions are introduced.
- **One Purpose per PR (§12)**: The URI versioning setup in `main.ts` is introduced in Phase 3 as non-breaking infrastructure prior to any future v2 route additions.
