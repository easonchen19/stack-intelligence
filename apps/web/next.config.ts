import type { NextConfig } from "next";
import { securityHeaders } from "./src/lib/security-headers";

const nextConfig: NextConfig = {
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders(process.env) }];
  },
  // NEXT_STANDALONE=1 builds a self-contained server holding only traced files,
  // the same way serverless platforms package functions. CI uses it to catch
  // files that exist locally but are missing once deployed.
  ...(process.env.NEXT_STANDALONE === "1" ? { output: "standalone" as const } : {}),
  cacheComponents: true,
  partialPrefetching: true,
  poweredByHeader: false,
  // Files read with fs at runtime are not always detected by tracing; list them.
  outputFileTracingIncludes: {
    "/opengraph-image": ["./assets/og/*.ttf"],
    "/research/[slug]/opengraph-image": ["./assets/og/*.ttf"],
  },
  transpilePackages: ["@stack-intel/contracts"],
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
