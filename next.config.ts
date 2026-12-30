import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  experimental: {
    agentFeedback: true,
    serverActions: {
      bodySizeLimit: "320mb",
      allowedOrigins: [
        "wmd.mnfsr.gov.pk",
        "ndisb.gov.pk",
        "10.2.52.115",
      ],
    },
  },
  serverExternalPackages: ["@prisma/adapter-mariadb", "mariadb", "bcryptjs"],
  cacheComponents: true,
  partialPrefetching: true,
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
