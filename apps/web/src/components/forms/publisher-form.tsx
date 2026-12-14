"use client";

import Link from "next/link";
import { useActionState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/form";
import { track } from "@/lib/analytics";
import { publisherInquiryAction } from "@/server/growth/actions";
import { IDLE, type FormState } from "@/server/growth/form-state";
import { FormFeedback, Honeypot, PrivacyNote } from "./form-feedback";

export type CapabilityOption = { slug: string; name: string; category: string };

const OBJECTIVES = [
  ["independent_evaluation", "Independent evaluation on real tasks"],
  ["capability_intelligence", "Capability and schema feedback"],
  ["adoption_insights", "Aggregated adoption insights"],
  ["private_evaluation", "Private pre-release evaluation"],
  ["developer_distribution", "Developer distribution"],
  ["other", "Something else"],
] as const;

const val = (state: FormState, key: string): string | undefined => {
  if (state.status !== "error") return undefined;
  const v = state.values?.[key];
  return typeof v === "string" ? v : undefined;
};

/** Publisher collaboration inquiry. Submitted URLs are stored, never fetched. */
export function PublisherForm({ capabilities }: { capabilities: CapabilityOption[] }) {
  const [state, action, pending] = useActionState(publisherInquiryAction, IDLE);
  const errors = state.status === "error" ? (state.fieldErrors ?? {}) : {};
  const chosen = state.status === "error" && Array.isArray(state.values?.capabilities) ? state.values.capabilities : [];
  const categories = [...new Set(capabilities.map((c) => c.category))];

  useEffect(() => {
    if (state.status === "success") track("publisher_inquiry_submitted");
  }, [state]);

  if (state.status === "success") return <FormFeedback state={state} />;

  return (
    <form action={action} className="relative flex flex-col gap-5" noValidate data-testid="publisher-form">
      <Honeypot />
      <FormFeedback state={state} />
      <div className="grid gap-5 sm:grid-cols-2">
        <Field id="pub-company" label="Company or project" error={errors.company}>
          <Input
            name="company"
            required
            maxLength={120}
            autoComplete="organization"
            defaultValue={val(state, "company")}
          />
        </Field>
        <Field id="pub-email" label="Contact email" error={errors.email}>
          <Input
            type="email"
            name="email"
            required
            maxLength={254}
            autoComplete="email"
            defaultValue={val(state, "email")}
          />
        </Field>
      </div>
      <Field
        id="pub-url"
        label="MCP server or documentation URL"
        hint="An https:// link. We store it for our review; nothing on our side visits it automatically."
        error={errors.serverUrl}
      >
        <Input
          type="url"
          name="serverUrl"
          required
          maxLength={500}
          placeholder="https://"
          inputMode="url"
          defaultValue={val(state, "serverUrl")}
        />
      </Field>
      <fieldset aria-describedby={errors.capabilities ? "pub-capabilities-error" : "pub-capabilities-hint"}>
        <legend className="text-sm font-medium text-text">Relevant capabilities</legend>
        <p id="pub-capabilities-hint" className="mt-1 text-xs text-text-muted">
          Choose up to ten.
        </p>
        <div className="mt-3 grid gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
          {categories.map((category) => (
            <div key={category}>
              <p className="eyebrow mb-1.5 text-text-subtle">{category}</p>
              <ul className="flex flex-col gap-1">
                {capabilities
                  .filter((c) => c.category === category)
                  .map((c) => (
                    <li key={c.slug}>
                      <label className="flex items-center gap-2 py-0.5 text-sm">
                        <Checkbox name="capabilities" value={c.slug} defaultChecked={chosen.includes(c.slug)} />
                        {c.name}
                      </label>
                    </li>
                  ))}
              </ul>
            </div>
          ))}
        </div>
        {errors.capabilities && (
          <p id="pub-capabilities-error" role="alert" className="mt-2 text-xs font-medium text-danger">
            {errors.capabilities}
          </p>
        )}
      </fieldset>
      <Field id="pub-objective" label="What would you like to explore?" error={errors.objective}>
        <Select name="objective" required defaultValue={val(state, "objective") ?? ""}>
          <option value="" disabled>
            Choose one
          </option>
          {OBJECTIVES.map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </Select>
      </Field>
      <Field id="pub-message" label="Anything else we should know?" optional error={errors.message}>
        <Textarea name="message" maxLength={2000} rows={4} defaultValue={val(state, "message")} />
      </Field>
      <Button type="submit" size="lg" disabled={pending} className="self-start">
        {pending ? "Sending…" : "Send inquiry"}
      </Button>
      <PrivacyNote>
        We use these details only to reply to you and to review your server. Submitting doesn&apos;t mean we&apos;ll
        evaluate it, and collaboration never affects independent rankings. See our{" "}
        <Link href="/privacy" className="underline underline-offset-2 hover:text-text">
          privacy notice
        </Link>
        .
      </PrivacyNote>
    </form>
  );
}
