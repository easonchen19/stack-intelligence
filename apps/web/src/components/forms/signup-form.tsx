"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/form";
import { track } from "@/lib/analytics";
import { mpTrack } from "@/lib/mixpanel";
import { earlyAccessProps } from "@/lib/mixpanel-events";
import { cn } from "@/lib/cn";
import { site } from "@/lib/site";
import { signupAction } from "@/server/growth/actions";
import { IDLE, type FormState } from "@/server/growth/form-state";
import { FormFeedback, Honeypot, PrivacyNote } from "./form-feedback";

const ROLES = [
  ["agent_builder", "Agent builder"],
  ["ai_engineer", "AI engineer"],
  ["founder", "Founder"],
  ["mcp_publisher", "MCP publisher"],
  ["devrel", "Developer relations"],
  ["other", "Other"],
] as const;

const INTERESTS = [
  ["gateway_beta", "Gateway private beta", "One MCP endpoint for your stack, when it opens"],
  ["benchmarks", "Benchmark results", "When the first controlled study is published"],
  ["research_updates", "Research updates", "New reports, roughly monthly"],
] as const;

const val = (state: FormState, key: string): string | undefined => {
  if (state.status !== "error") return undefined;
  const v = state.values?.[key];
  return typeof v === "string" ? v : undefined;
};
const vals = (state: FormState, key: string): string[] | undefined => {
  if (state.status !== "error") return undefined;
  const v = state.values?.[key];
  return Array.isArray(v) ? v : undefined;
};

/**
 * Early-access signup (full) or research-updates subscription (compact).
 * A server action with progressive enhancement: works without JavaScript.
 */
export function SignupForm({
  variant,
  path,
  idPrefix = "signup",
  interest = "research_updates",
}: {
  variant: "full" | "compact";
  path: string;
  idPrefix?: string;
  /** What the compact form subscribes to. */
  interest?: "research_updates" | "benchmarks";
}) {
  const [state, action, pending] = useActionState(signupAction, IDLE);
  const errors = state.status === "error" ? (state.fieldErrors ?? {}) : {};
  // What was submitted, read at submit time (the form still works without JavaScript).
  const submitted = useRef<{ email: string; role: string } | null>(null);

  useEffect(() => {
    if (state.status !== "success") return;
    track("signup_submitted", { form: variant });
    // Product analytics gets the email's domain and the role only, never the address.
    if (variant === "full" && submitted.current) {
      mpTrack("early_access_requested", earlyAccessProps(submitted.current.email, submitted.current.role));
    }
  }, [state, variant]);

  if (state.status === "success") return <FormFeedback state={state} />;

  const checked = vals(state, "interests");
  const id = (name: string) => `${idPrefix}-${name}`;

  return (
    <form
      action={action}
      onSubmit={(e) => {
        const data = new FormData(e.currentTarget);
        submitted.current = { email: String(data.get("email") ?? ""), role: String(data.get("role") ?? "") };
      }}
      className="relative flex flex-col gap-4"
      noValidate
      data-testid={`signup-form-${variant}`}
    >
      <Honeypot />
      <input type="hidden" name="path" value={path} />
      <FormFeedback state={state} />
      {variant === "compact" ? (
        <>
          <input type="hidden" name="interests" value={interest} />
          <div className="@container">
            <div className="flex flex-col gap-2 @md:flex-row @md:items-start">
              <Field id={id("email")} label="Email" error={errors.email} className="flex-1">
                <Input
                  type="email"
                  name="email"
                  autoComplete="email"
                  required
                  maxLength={254}
                  placeholder="you@company.com"
                  defaultValue={val(state, "email")}
                />
              </Field>
              <Button type="submit" disabled={pending} className="@md:mt-[1.625rem]">
                {pending ? "Subscribing…" : interest === "benchmarks" ? "Notify me" : "Get research updates"}
              </Button>
            </div>
          </div>
        </>
      ) : (
        <>
          <Field id={id("email")} label="Work email" error={errors.email}>
            <Input
              type="email"
              name="email"
              autoComplete="email"
              required
              maxLength={254}
              placeholder="you@company.com"
              defaultValue={val(state, "email")}
            />
          </Field>
          <Field id={id("role")} label="Your role" optional error={errors.role}>
            <Select name="role" defaultValue={val(state, "role") ?? ""}>
              <option value="">Choose a role</option>
              {ROLES.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          </Field>
          <Field
            id={id("useCase")}
            label="What are you building?"
            optional
            hint="Never shared, and never used in analytics."
            error={errors.useCase}
          >
            <Textarea name="useCase" maxLength={500} rows={3} defaultValue={val(state, "useCase")} />
          </Field>
          <fieldset
            className="flex flex-col gap-2"
            aria-describedby={errors.interests ? id("interests-error") : undefined}
          >
            <legend className="mb-1 text-sm font-medium text-text">Keep me posted about</legend>
            {INTERESTS.map(([value, label, hint]) => (
              <label key={value} className="flex items-start gap-2.5 rounded-md py-1 text-sm">
                <Checkbox
                  name="interests"
                  value={value}
                  defaultChecked={checked ? checked.includes(value) : value !== "research_updates"}
                  className="mt-0.5"
                />
                <span>
                  <span className="font-medium text-text">{label}</span>
                  <span className="block text-xs text-text-muted">{hint}</span>
                </span>
              </label>
            ))}
            {errors.interests && (
              <p id={id("interests-error")} role="alert" className="text-xs font-medium text-danger">
                {errors.interests}
              </p>
            )}
          </fieldset>
          <Button type="submit" size="lg" disabled={pending} className={cn("self-start")}>
            {pending ? "Joining…" : "Join the early-access list"}
          </Button>
        </>
      )}
      <PrivacyNote>
        We use your email only to write to you about {site.name}, and you can ask us to delete it at any time. See our{" "}
        <Link href="/privacy" className="underline underline-offset-2 hover:text-text">
          privacy notice
        </Link>
        .
      </PrivacyNote>
    </form>
  );
}
