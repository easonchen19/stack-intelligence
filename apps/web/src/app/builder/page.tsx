import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { Suspense } from "react";
import { builderEvents } from "@/builder/analytics";
import { builderMixpanelEvents } from "@/builder/mixpanel";
import { parseBuilderState } from "@/builder/state";
import { MixpanelEvents } from "@/components/analytics/mixpanel";
import { TrackEvent } from "@/components/analytics/track-event";
import { EvidencePanel } from "@/components/builder/evidence-panel";
import { ObjectiveForm, RequirementsPanel } from "@/components/builder/requirements-panel";
import { SaveStack } from "@/components/builder/save-stack";
import { StackPanel } from "@/components/builder/stack-panel";
import { CatalogError, CatalogNotConfigured } from "@/components/explore/catalog-states";
import { PageHeader } from "@/components/layout/page-header";
import { LoadingState, Notice } from "@/components/states/states";
import { Badge } from "@/components/ui/badge";
import { recommend } from "@/server/builder/recommend";
import { editCookieName } from "@/server/builder/stacks";
import { isDatabaseConfigured } from "@/server/db/client";

export const metadata: Metadata = {
  title: "Stack Builder",
  description:
    "Turn an agent objective into a minimal, explainable stack of real MCP servers, with the evidence behind every choice.",
  // Every combination of objective and options is a distinct URL: keep them out of search results.
  robots: { index: false, follow: true },
};

const NOTICES: Record<string, { tone: "info" | "warning"; text: string }> = {
  "save-unavailable": { tone: "warning", text: "Saving isn't available here: the catalog database isn't connected." },
  "save-preview": {
    tone: "warning",
    text: "Saving is off on preview deployments, so tests never reach the production database.",
  },
  "rate-limited": { tone: "warning", text: "Too many saves from your network. Try again later." },
  "nothing-to-save": { tone: "info", text: "There's nothing to save yet: the stack has no servers." },
  "save-failed": { tone: "warning", text: "Saving failed. Your builder state is unchanged; try again." },
};

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

async function Workspace({ searchParams }: { searchParams: PageProps<"/builder">["searchParams"] }) {
  const params = await searchParams;
  await connection();
  const state = parseBuilderState(params);
  if (!isDatabaseConfigured()) {
    return (
      <div className="flex max-w-3xl flex-col gap-8">
        <ObjectiveForm state={state} />
        <CatalogNotConfigured />
      </div>
    );
  }
  // Offer "new revision" only to the browser holding this stack's edit token;
  // anyone else saving from a shared link gets a new stack.
  const jar = await cookies();
  const stackId = state.stack && jar.get(editCookieName(state.stack)) ? state.stack : null;
  const notice = NOTICES[first(params.notice) ?? ""];

  let rec;
  try {
    rec = await recommend(state);
  } catch (err) {
    console.error("builder: recommendation failed", err);
    return <CatalogError />;
  }

  return (
    <div className="flex flex-col gap-6">
      {builderEvents(state, rec).map((e) => (
        <TrackEvent key={e.name} name={e.name} props={e.props} />
      ))}
      <MixpanelEvents events={builderMixpanelEvents(state, rec)} />
      {notice && (
        <Notice tone={notice.tone} className="max-w-3xl">
          <span data-testid="builder-notice">{notice.text}</span>
        </Notice>
      )}
      <div className="grid gap-8 lg:grid-cols-[17rem_minmax(0,1fr)] xl:grid-cols-[17rem_minmax(0,1fr)_19rem]">
        <aside aria-label="Requirements" className="lg:sticky lg:top-20 lg:self-start">
          {rec.picks.length > 0 && (
            <a
              href="#stack"
              className="mb-5 inline-flex items-center gap-1 text-sm font-medium text-accent-text underline-offset-4 hover:underline lg:hidden"
            >
              Jump to your stack ({rec.picks.length} server{rec.picks.length === 1 ? "" : "s"}) ↓
            </a>
          )}
          <RequirementsPanel state={state} rec={rec} />
        </aside>
        <div id="stack" className="min-w-0 scroll-mt-20">
          <StackPanel
            state={state}
            rec={rec}
            save={rec.picks.length > 0 && <SaveStack state={state} stackId={stackId} />}
          />
        </div>
        <aside aria-label="Evidence and alternatives" className="min-w-0 lg:col-span-2 xl:col-span-1">
          {rec.picks.length > 0 || rec.excluded.length > 0 ? <EvidencePanel state={state} rec={rec} /> : null}
        </aside>
      </div>
    </div>
  );
}

export default function BuilderPage({ searchParams }: PageProps<"/builder">) {
  return (
    <>
      <PageHeader
        eyebrow="Stack Builder"
        title="Build your stack"
        description="From a plain-language objective to the fewest real MCP servers that cover it, with the evidence behind each choice."
        breadcrumbs={[{ label: "Home", href: "/" }, { label: "Stack Builder" }]}
        actions={
          <div className="flex flex-wrap items-center gap-3">
            <Badge tone="outline">Candidate recommendations · not benchmark-tested</Badge>
            <Link href="/stacks" className="text-sm text-accent-text underline-offset-4 hover:underline">
              Starter stacks
            </Link>
          </div>
        }
      />
      <div className="container-page py-8">
        <Suspense fallback={<LoadingState rows={4} label="Composing your stack" />}>
          <Workspace searchParams={searchParams} />
        </Suspense>
      </div>
    </>
  );
}
