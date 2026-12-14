import { CircleAlert, CircleCheck } from "lucide-react";
import type { ReactNode } from "react";
import type { FormState } from "@/server/growth/form-state";

/** Outcome of a submission: a status message (success) or an alert (failure). */
export function FormFeedback({ state }: { state: FormState }) {
  if (state.status === "success") {
    return (
      <div
        role="status"
        data-testid="form-success"
        className="flex gap-3 rounded-md border border-positive/35 bg-positive/5 px-4 py-3 text-sm leading-relaxed"
      >
        <CircleCheck aria-hidden className="mt-0.5 size-4 shrink-0 text-positive" />
        <p className="text-text">{state.message}</p>
      </div>
    );
  }
  if (state.status === "error") {
    return (
      <div
        role="alert"
        data-testid="form-error"
        className="flex gap-3 rounded-md border border-danger/35 bg-danger/5 px-4 py-3 text-sm leading-relaxed"
      >
        <CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0 text-danger" />
        <p className="text-text">{state.message}</p>
      </div>
    );
  }
  return null;
}

/** Hidden from people; bots that fill every field reveal themselves. */
export function Honeypot() {
  return (
    <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
      <label htmlFor="website-field">Leave this field empty</label>
      <input id="website-field" type="text" name="website" tabIndex={-1} autoComplete="off" defaultValue="" />
    </div>
  );
}

export function PrivacyNote({ children }: { children: ReactNode }) {
  return <p className="text-xs leading-relaxed text-text-subtle">{children}</p>;
}
