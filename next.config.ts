import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Plain files in out/: Cloudflare Pages serves them in production, and the
  // Docker image serves the same files locally (see docker/Caddyfile). Response
  // headers live in public/_headers, as next.config headers() needs a server.
  output: "export",
  images: {
    // A static export has no optimizer to call. Assets here are a handful of
    // screenshots and GIFs, which gain nothing from re-encoding — GIFs would
    // in fact lose their animation.
    unoptimized: true,
  },
};

export default nextConfig;
