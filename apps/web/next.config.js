/** @type {import('next').NextConfig} */
module.exports = {
  reactStrictMode: true,
  transpilePackages: ["@afritrade/shared", "@afritrade/ui", "@afritrade/hooks"],
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "**.r2.cloudflarestorage.com" },
      { protocol: "https", hostname: "**.r2.dev" },
    ],
  },
  async rewrites() {
    const rules = [
      {
        source: "/supplier",
        destination: "/dashboard",
      },
      {
        source: "/supplier/:path*",
        destination: "/:path*",
      },
      {
        source: "/logistics",
        destination: "/dashboard",
      },
      {
        source: "/logistics/:path*",
        destination: "/:path*",
      },
    ];
    const apiUrl = process.env.INTERNAL_API_URL || process.env.NEXT_PUBLIC_API_URL || "http://localhost:4040";
    if (apiUrl) {
      rules.push({
        source: "/api/:path*",
        destination: `${apiUrl.replace(/\/+$/, "")}/api/:path*`,
      });
    }
    return rules;
  },
};
