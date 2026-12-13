"use client";

import { ArrowRight } from "lucide-react";
import { useRef, useState } from "react";
import { buttonStyles } from "@/components/ui/button";
import { cn } from "@/lib/cn";

type Example = { id: string; label: string; intent: string };

/**
 * Natural-language intent → /builder?intent=… (a plain GET form).
 * Progressive enhancement: without JavaScript, example chips submit the form
 * with ?example=<id>; with JavaScript they fill the text box for editing.
 */
export function IntentForm({ examples }: { examples: Example[] }) {
  const [intent, setIntent] = useState("");
  const [exampleId, setExampleId] = useState<string | null>(null);
  const textarea = useRef<HTMLTextAreaElement>(null);

  return (
    <form
      action="/builder"
      method="get"
      className={cn(
        "rounded-lg border border-border bg-surface shadow-[0_1px_2px_rgb(6_8_12/0.04),0_8px_24px_-12px_rgb(6_8_12/0.12)] transition-colors",
        "focus-within:border-focus focus-within:ring-2 focus-within:ring-focus/30",
      )}
    >
      <label htmlFor="intent-input" className="block px-4 pt-4 text-sm font-medium text-text">
        What are you building?
      </label>
      <textarea
        id="intent-input"
        name="intent"
        ref={textarea}
        value={intent}
        onChange={(e) => {
          setIntent(e.target.value);
          setExampleId(null);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) e.currentTarget.form?.requestSubmit();
        }}
        required
        minLength={10}
        maxLength={500}
        rows={3}
        placeholder="An agent that researches companies, extracts pricing, and tracks competitor changes..."
        aria-describedby="intent-hint"
        className="block w-full resize-none bg-transparent px-4 py-2 text-base leading-relaxed text-text placeholder:text-text-subtle focus:outline-none"
      />
      {exampleId && <input type="hidden" name="example" value={exampleId} />}
      <div className="flex flex-col gap-3 border-t border-border p-3 md:flex-row md:items-center md:justify-between">
        <div role="group" aria-label="Example tasks" className="flex flex-wrap gap-1.5">
          {examples.map((ex) => (
            <button
              key={ex.id}
              type="submit"
              name="example"
              value={ex.id}
              formNoValidate
              aria-pressed={exampleId === ex.id}
              onClick={(e) => {
                e.preventDefault();
                setIntent(ex.intent);
                setExampleId(ex.id);
                textarea.current?.focus();
              }}
              className={cn(
                "inline-flex h-8 items-center rounded-full border px-3 text-sm transition-colors",
                exampleId === ex.id
                  ? "border-accent-text/50 bg-accent-soft text-text"
                  : "border-border bg-surface text-text-muted hover:border-border-strong hover:text-text",
              )}
            >
              {ex.label}
            </button>
          ))}
        </div>
        <button type="submit" className={buttonStyles({ className: "shrink-0" })}>
          Find my stack
          <ArrowRight aria-hidden />
        </button>
      </div>
      <p id="intent-hint" className="sr-only">
        Describe the job your agent does. Press Control or Command and Enter to submit.
      </p>
    </form>
  );
}
