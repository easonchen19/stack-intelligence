import "server-only";
import { EarlyAccessSignup, PublisherInquiry } from "@stack-intel/contracts";
import type { z } from "zod";
import { getCapability } from "@/catalog/taxonomy";
import { query } from "@/server/db/client";

/**
 * Validation and storage for the Release 01 forms. Inputs are parsed with the
 * shared contracts; errors are mapped to fields and never echo raw input back
 * into logs. Submitted URLs are stored as text and never fetched.
 */

/** Bumped whenever the notice shown next to a form changes. */
export const CONSENT_VERSION = "2026-12-14";

export type FieldErrors = Partial<Record<string, string>>;
export type Parsed<T> = { ok: true; value: T } | { ok: false; fieldErrors: FieldErrors };

const text = (fd: FormData, key: string) => {
  const v = fd.get(key);
  return typeof v === "string" ? v.trim() : "";
};
const optional = (v: string) => (v === "" ? undefined : v);
const all = (fd: FormData, key: string) =>
  fd
    .getAll(key)
    .filter((v): v is string => typeof v === "string")
    .map((v) => v.trim())
    .filter(Boolean);

/** Bots fill every field; people never see this one. */
export function isHoneypotFilled(fd: FormData): boolean {
  return text(fd, "website") !== "";
}

function fieldErrors(error: z.ZodError, messages: Record<string, string>): FieldErrors {
  const out: FieldErrors = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "form");
    out[key] ??= messages[key] ?? "Check this field.";
  }
  return out;
}

const SIGNUP_MESSAGES: Record<string, string> = {
  email: "Enter a valid email address.",
  role: "Choose one of the listed roles.",
  useCase: "Keep this under 500 characters.",
  interests: "Choose from the listed options.",
};

export function parseSignup(fd: FormData): Parsed<EarlyAccessSignup> {
  const result = EarlyAccessSignup.safeParse({
    email: text(fd, "email").toLowerCase(),
    role: optional(text(fd, "role")),
    useCase: optional(text(fd, "useCase")),
    interests: [...new Set(all(fd, "interests"))],
  });
  if (!result.success) return { ok: false, fieldErrors: fieldErrors(result.error, SIGNUP_MESSAGES) };
  if (result.data.interests.length === 0)
    return { ok: false, fieldErrors: { interests: "Choose at least one option." } };
  return { ok: true, value: result.data };
}

const PUBLISHER_MESSAGES: Record<string, string> = {
  company: "Enter your company or project name (up to 120 characters).",
  email: "Enter a valid email address.",
  serverUrl: "Enter an https:// link to your MCP server or its documentation.",
  capabilities: "Choose between one and ten capabilities.",
  objective: "Choose what you'd like to explore with us.",
  message: "Keep this under 2,000 characters.",
};

export function parsePublisherInquiry(fd: FormData): Parsed<PublisherInquiry> {
  const capabilities = [...new Set(all(fd, "capabilities"))];
  const result = PublisherInquiry.safeParse({
    company: text(fd, "company"),
    email: text(fd, "email").toLowerCase(),
    serverUrl: text(fd, "serverUrl"),
    capabilities,
    objective: text(fd, "objective"),
    message: optional(text(fd, "message")),
  });
  if (!result.success) return { ok: false, fieldErrors: fieldErrors(result.error, PUBLISHER_MESSAGES) };
  if (result.data.serverUrl.length > 500)
    return { ok: false, fieldErrors: { serverUrl: PUBLISHER_MESSAGES.serverUrl } };
  if (!result.data.capabilities.every((c) => getCapability(c)))
    return { ok: false, fieldErrors: { capabilities: PUBLISHER_MESSAGES.capabilities } };
  return { ok: true, value: result.data };
}

/** Pathname of the page a form was submitted from, or null. */
export function sourcePath(fd: FormData): string | null {
  const p = text(fd, "path");
  return /^\/[a-z0-9/_-]{0,199}$/i.test(p) ? p : null;
}

/** Insert or merge a signup. The response never reveals whether the address was already known. */
export async function saveSignup(s: EarlyAccessSignup, path: string | null): Promise<void> {
  await query(
    `insert into signups (email, role, use_case, interests, source_path, consent_version)
     values ($1, $2, $3, $4, $5, $6)
     on conflict (email) do update set
       role = coalesce(excluded.role, signups.role),
       use_case = coalesce(excluded.use_case, signups.use_case),
       interests = array(select distinct i from unnest(signups.interests || excluded.interests) i order by 1),
       updated_at = now()`,
    [s.email, s.role ?? null, s.useCase ?? null, s.interests, path, CONSENT_VERSION],
  );
}

export async function savePublisherInquiry(p: PublisherInquiry): Promise<void> {
  await query(
    `insert into publisher_inquiries (company, email, server_url, capabilities, objective, message, consent_version)
     values ($1, $2, $3, $4, $5, $6, $7)`,
    [p.company, p.email, p.serverUrl, p.capabilities, p.objective, p.message ?? null, CONSENT_VERSION],
  );
}
