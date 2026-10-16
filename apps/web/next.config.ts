import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // cacheComponents (Next 16's static-by-default caching) is off for now so the
  // multi-tenant, DB-backed pages render dynamically without extra ceremony.
  // Revisit once the data layer is settled (can be a per-route opt-in).
  cacheComponents: false,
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
