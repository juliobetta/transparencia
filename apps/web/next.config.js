const { loadLegacySlugRedirects } = require("./lib/legacy-slug-redirects");

/** @type {import('next').NextConfig} */
const nextConfig = {
  transpilePackages: ["@transparencia/ui", "@transparencia/db"],
  serverExternalPackages: ["pg", "kysely"],
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "server.arcgisonline.com",
        pathname:
          "/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/**",
      },
    ],
  },
  experimental: {
    optimizePackageImports: ["lucide-react", "recharts"],
  },
  async rewrites() {
    return [
      {
        source: "/ingest/static/:path*",
        destination: "https://us-assets.i.posthog.com/static/:path*",
      },
      {
        source: "/ingest/array/:path*",
        destination: "https://us-assets.i.posthog.com/array/:path*",
      },
      {
        source: "/ingest/:path*",
        destination: "https://us.i.posthog.com/:path*",
      },
    ];
  },
  async redirects() {
    return [
      ...loadLegacySlugRedirects(),
      {
        source: "/:portalSlug/caprem",
        destination: "/:portalSlug/previdencia",
        permanent: true,
      },
      {
        source: "/:portalSlug/caprem/:path*",
        destination: "/:portalSlug/previdencia/:path*",
        permanent: true,
      },
    ];
  },
  async headers() {
    return [
      {
        source: "/sw.js",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=0, must-revalidate",
          },
        ],
      },
    ];
  },
  // Required to support PostHog trailing slash API requests
  skipTrailingSlashRedirect: true,
};

module.exports = nextConfig;
