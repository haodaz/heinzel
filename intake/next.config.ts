import type { NextConfig } from "next";

// 好大壮's product intent (content/owner-intent.md) is read from disk at run time by the desk and /studio: ship it
// with those routes' server functions.
const nextConfig: NextConfig = {
  outputFileTracingIncludes: {
    "/api/desk": ["./content/**/*"],
    "/studio": ["./content/**/*"],
  },
};

export default nextConfig;
