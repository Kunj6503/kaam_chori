import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: false, // hide the Next.js "N" badge while developing
  cacheComponents: true,
  partialPrefetching: true,
};

export default nextConfig;
