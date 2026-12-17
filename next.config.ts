import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
      },
    },
  },
  experimental: {
    turbopackFileSystemCacheForDev: false,
  },
  allowedDevOrigins: ['169.254.83.107'],
};

export default nextConfig;
