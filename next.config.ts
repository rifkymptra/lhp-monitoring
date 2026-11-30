import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Standalone output makes Docker/VPS deployment in 2027 trivial
  output: "standalone",
  images: {
    unoptimized: true,
  },
  serverExternalPackages: ["postgres"],
};

export default nextConfig;
