import { z } from "zod";

/** ISO-8601 timestamp with an explicit offset (e.g. 2026-12-13T02:36:00Z). */
export const IsoDateTime = z.iso.datetime({ offset: true });

/** HTTPS-only URL. Plain HTTP is rejected everywhere in public data. */
export const HttpsUrl = z.url({ protocol: /^https$/ });

/** URL-safe lowercase slug used in public routes. */
export const Slug = z
  .string()
  .min(1)
  .max(160)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Slugs are lowercase words separated by single hyphens");

/** Opaque, prefixed identifier, e.g. `srv_ab12cd34`. */
export const prefixedId = (prefix: string) =>
  z
    .string()
    .regex(new RegExp(`^${prefix}_[a-z0-9]{8,40}$`), `Expected an id like ${prefix}_xxxxxxxx`);
