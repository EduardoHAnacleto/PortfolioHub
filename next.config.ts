import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  images: {
    // No sharp in the runtime image and no optimizer process on the VPS.
    // Assets here are a handful of screenshots and GIFs, which gain nothing
    // from re-encoding — GIFs would in fact lose their animation.
    unoptimized: true,
  },
};

export default nextConfig;
