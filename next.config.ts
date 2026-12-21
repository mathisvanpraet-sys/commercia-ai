import type { NextConfig } from "next";

const isolatedDistDir = process.env.NEXT_DIST_DIR?.trim();

const nextConfig: NextConfig = {
  /* config options here */
  ...(isolatedDistDir ? { distDir: isolatedDistDir } : {}),
  experimental: {
    agentFeedback: true,
  },
  cacheComponents: true,
  partialPrefetching: true,
  async redirects() {
    return [
      {
        source: "/:path*",
        has: [{ type: "host", value: "www.commercia-ai.com" }],
        destination: "https://commercia-ai.com/:path*",
        permanent: true,
      },
      {
        source: "/abonnements",
        destination: "/tarifs",
        permanent: false,
      },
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
