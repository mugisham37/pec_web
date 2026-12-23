import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  output: "standalone", // Dockerfile
  // `pnpm build` runs the incremental `tsc --noEmit` first (seconds), so skip Next's slower uncached copy.
  typescript: { ignoreBuildErrors: true },
  cacheComponents: true,
  partialPrefetching: true,
  // *.localhost hosts in dev (hostname routing, src/proxy.ts).
  allowedDevOrigins: ["site.localhost", "admin.localhost", "console.localhost"],
  // Same origin for the browser, so the session and CSRF cookies just work.
  rewrites: async () => {
    const api = process.env.API_ORIGIN ?? "http://localhost:4000";
    return [
      ...["v1", "public/v1", "account/v1", "platform/v1", "hooks"].map((p) => ({ source: `/api/${p}/:path*`, destination: `${api}/api/${p}/:path*` })),
      // Liveness and readiness sit outside the API prefix on the server.
      { source: "/api/health", destination: `${api}/health` },
      { source: "/api/ready", destination: `${api}/ready` },
    ];
  },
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
