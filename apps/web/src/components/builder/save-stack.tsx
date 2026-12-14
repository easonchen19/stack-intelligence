import { Save } from "lucide-react";
import { saveStackAction } from "@/app/builder/actions";
import { builderQuery, type BuilderState } from "@/builder/state";
import { Button } from "@/components/ui/button";

/** Saves through a Server Action: a plain form post, no client component. */
export function SaveStack({ state, stackId }: { state: BuilderState; stackId: string | null }) {
  return (
    <form
      action={saveStackAction}
      className="flex flex-col gap-3 rounded-lg border border-border bg-surface-2 p-4 sm:flex-row sm:items-center sm:justify-between"
      data-testid="save-stack"
    >
      <input type="hidden" name="query" value={builderQuery(state)} />
      <p className="text-sm text-text-muted">
        {stackId
          ? "Save your changes as a new revision of this stack."
          : "Save the stack to get a shareable link and a manifest file to connect later."}
      </p>
      <Button type="submit" size="sm" className="shrink-0">
        <Save aria-hidden className="size-4" />
        {stackId ? "Save new revision" : "Save stack"}
      </Button>
    </form>
  );
}
