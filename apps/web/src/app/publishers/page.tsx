import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { StatusTag, type ProductStatus } from "@/components/home/status-tag";
import { PageHeader } from "@/components/layout/page-header";
import { buttonStyles } from "@/components/ui/button";
import { Input } from "@/components/ui/form";

export const metadata: Metadata = {
  title: "For MCP publishers",
  description:
    "Understand how AI agents discover, select, and use your tools: independent evaluation, capability intelligence and how your servers appear in our catalog. Collaboration never affects rankings.",
  alternates: { canonical: "/publishers" },
};

const OFFERS: { title: string; body: string; status: ProductStatus }[] = [
  {
    title: "See how agents see you",
    body: "How your servers appear in our catalog today: verification, hosting, transports, observed tools and the capabilities we map them to. Corrections welcome.",
    status: "live",
  },
  {
    title: "Independent evaluation",
    body: "Your tools run against competing tools on the same real tasks, under the same controls, with every run published. Results stand on their own; we can't promise every server a place in a study.",
    status: "research_in_progress",
  },
  {
    title: "Capability and schema feedback",
    body: "Where tool names, descriptions and input schemas make models choose or call your tools badly, from controlled runs rather than opinion.",
    status: "research_in_progress",
  },
  {
    title: "Adoption insights",
    body: "Aggregated, anonymized patterns of which tools agents select and combine, once our gateway carries real workloads. Never individual customers' data.",
    status: "planned",
  },
  {
    title: "Private pre-release evaluation",
    body: "Run our task suites against an unreleased version before launch, with results shared only with you.",
    status: "planned",
  },
];

const FAQ: [string, string][] = [
  [
    "Does working with you affect rankings or recommendations?",
    "No. Evaluations follow the published methodology whoever the publisher is, and commercial relationships are kept separate from rankings and disclosed. We don't sell placement.",
  ],
  [
    "Will you evaluate my server if I get in touch?",
    "Not necessarily. Studies are designed around tasks and capabilities, and we can only include servers with a verified, hosted endpoint we're permitted to test.",
  ],
  [
    "What data about my users will I see?",
    "None at the individual level. Any adoption insight we offer is aggregated across customers and anonymized, and customers' private execution data is never shared with publishers or published.",
  ],
  [
    "Something about my server is wrong in your catalog.",
    "Our records mirror what you published to the Official MCP Registry, so updating your registry entry fixes most issues at our next sync. For anything else, use the form and we'll look.",
  ],
];

export default function PublishersPage() {
  return (
    <>
      <PageHeader
        eyebrow="For MCP publishers"
        title="Understand how AI agents discover, select, and use your tools."
        description="Agents pick tools from names, descriptions and schemas, then succeed or fail on real tasks. We study both, independently, and share what we learn with the teams who build the tools."
        actions={
          <Link href="/publishers/submit" className={buttonStyles({ size: "lg" })}>
            Start a conversation <ArrowRight aria-hidden />
          </Link>
        }
      />
      <div className="container-page flex flex-col gap-16 py-12">
        <section aria-labelledby="offers">
          <h2 id="offers" className="display-2 text-3xl">
            What we can do together
          </h2>
          <ul className="mt-6 flex flex-col divide-y divide-border border-y border-border">
            {OFFERS.map((o) => (
              <li key={o.title} className="grid gap-3 py-6 md:grid-cols-[16rem_1fr_auto] md:items-start md:gap-8">
                <h3 className="text-lg font-semibold tracking-tight">{o.title}</h3>
                <p className="max-w-prose leading-relaxed text-text-muted">{o.body}</p>
                <div>
                  <StatusTag status={o.status} />
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section
          aria-labelledby="lookup"
          className="grid gap-8 rounded-lg border border-border bg-canvas-2 p-6 md:grid-cols-2 md:p-8"
        >
          <div>
            <h2 id="lookup" className="display-2 text-2xl">
              Find your servers in our catalog
            </h2>
            <p className="mt-2 leading-relaxed text-text-muted">
              Enter the registry namespace you publish under, such as{" "}
              <code className="font-mono text-sm">com.example</code> or{" "}
              <code className="font-mono text-sm">io.github.your-org</code>.
            </p>
          </div>
          <form action="/explore" method="get" className="flex flex-col gap-2 sm:flex-row sm:items-end">
            <div className="flex flex-1 flex-col gap-1.5">
              <label htmlFor="ns-lookup" className="text-sm font-medium">
                Registry namespace
              </label>
              <Input
                id="ns-lookup"
                name="ns"
                required
                pattern="[a-zA-Z0-9.\-]{1,200}"
                placeholder="com.example"
                autoComplete="off"
              />
            </div>
            <button type="submit" className={buttonStyles({ variant: "secondary" })}>
              Show servers
            </button>
          </form>
        </section>

        <section aria-labelledby="independence" className="grid gap-8 lg:grid-cols-2">
          <div>
            <h2 id="independence" className="display-2 text-3xl">
              Independence comes first
            </h2>
            <p className="mt-4 max-w-prose leading-relaxed text-text-muted">
              Our research is only useful to agent builders if it can&apos;t be bought. Paid collaboration and
              sponsorship are kept apart from benchmark results, rankings and recommendations, and are disclosed where
              relevant. Read the{" "}
              <Link
                href="/methodology#independence"
                className="font-medium text-accent-text underline underline-offset-2"
              >
                independence policy
              </Link>
              .
            </p>
          </div>
          <dl className="flex flex-col divide-y divide-border rounded-lg border border-border bg-surface">
            {FAQ.map(([q, a]) => (
              <div key={q} className="p-5">
                <dt className="font-medium">{q}</dt>
                <dd className="mt-2 text-sm leading-relaxed text-text-muted">{a}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="flex flex-col items-start gap-4 border-t border-border pt-12">
          <h2 className="display-2 text-3xl">Tell us about your server</h2>
          <p className="max-w-prose leading-relaxed text-text-muted">
            A short form: who you are, where your server lives and what you&apos;d like to explore. We read every
            submission.
          </p>
          <Link href="/publishers/submit" className={buttonStyles({ size: "lg" })}>
            Start a conversation <ArrowRight aria-hidden />
          </Link>
        </section>
      </div>
    </>
  );
}
