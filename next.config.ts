import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  output: "standalone", // Dockerfile
  // `pnpm build` runs the incremental `tsc --noEmit` first (seconds), so skip Next's slower uncached copy.
  typescript: { ignoreBuildErrors: true },
  cacheComponents: true,
  partialPrefetching: true,
  // Same origin for the browser, so the session and CSRF cookies just work.
  rewrites: async () => [{ source: "/api/v1/:path*", destination: `${process.env.API_ORIGIN ?? "http://localhost:4000"}/api/v1/:path*` }],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
