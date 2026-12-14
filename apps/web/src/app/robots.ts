import type { MetadataRoute } from "next";
import { indexingAllowed, siteUrl } from "@/lib/site";

export default function robots(): MetadataRoute.Robots {
  if (!indexingAllowed()) return { rules: { userAgent: "*", disallow: "/" } };
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/api/", "/dev/", "/stacks/", "/builder"] },
    sitemap: new URL("/sitemap.xml", siteUrl()).toString(),
  };
}
