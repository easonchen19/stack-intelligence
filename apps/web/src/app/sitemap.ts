import type { MetadataRoute } from "next";
import { CAPABILITIES } from "@/catalog/taxonomy";
import { PUBLICATIONS } from "@/content/research/publications";
import { siteUrl } from "@/lib/site";

/**
 * Indexable pages only. Left out on purpose: the builder and individual saved
 * stacks (user input), individual server, tool and publisher pages (registry records
 * we add nothing to yet: thin), internal routes and the API.
 */
export const SITEMAP_PATHS = [
  "/",
  "/explore",
  "/capabilities",
  "/stacks",
  "/benchmarks",
  "/research",
  "/methodology",
  "/publishers",
  "/publishers/submit",
  "/early-access",
  "/docs",
  "/privacy",
] as const;

export default function sitemap(): MetadataRoute.Sitemap {
  const base = siteUrl();
  const url = (path: string) => new URL(path, base).toString();
  return [
    ...SITEMAP_PATHS.map((path) => ({ url: url(path) })),
    ...CAPABILITIES.map((c) => ({ url: url(`/capabilities/${c.slug}`) })),
    ...PUBLICATIONS.map((p) => ({ url: url(`/research/${p.slug}`), lastModified: p.updatedAt })),
  ];
}
