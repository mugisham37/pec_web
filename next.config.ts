import type { NextConfig } from "next";

// Unset: production builds talk to the server, `pnpm dev` runs on demo data.
const dataSource = process.env.NEXT_PUBLIC_DATA_SOURCE || (process.env.NODE_ENV === "production" ? "api" : "demo");

const nextConfig: NextConfig = {
  env: { NEXT_PUBLIC_DATA_SOURCE: dataSource },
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
      // Api mode: no demo code or data in the bundle (docs/data-source.md).
      ...(dataSource === "api" && {
        "*.ts": { condition: { path: /src\/data\/(api\/[\w-]+|seed\/index)\.ts$/ }, loaders: ["./scripts/strip-demo.cjs"] },
      }),
    },
  },
};

export default nextConfig;
