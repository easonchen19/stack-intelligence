import type { Metadata } from "next";
import Link from "next/link";
import { SignupForm } from "@/components/forms/signup-form";
import { StatusTag, type ProductStatus } from "@/components/home/status-tag";
import { PageHeader } from "@/components/layout/page-header";
import { site } from "@/lib/site";

export const metadata: Metadata = {
  title: "Get early access",
  description: `Join the early-access list for the ${site.name} gateway private beta, benchmark results and research updates.`,
  alternates: { canonical: "/early-access" },
};

const STATUS: { label: string; href?: string; status: ProductStatus }[] = [
  { label: "Catalog explorer", href: "/explore", status: "live" },
  { label: "Stack Builder", href: "/builder", status: "live" },
  { label: "Research", href: "/research", status: "live" },
  { label: "Controlled benchmarks", href: "/benchmarks", status: "research_in_progress" },
  { label: "Gateway: one MCP endpoint for your stack", status: "planned" },
  { label: "Execution analytics", status: "planned" },
];

export default function EarlyAccessPage() {
  return (
    <>
      <PageHeader
        eyebrow="Early access"
        title="Connect your stack through one endpoint"
        description="The gateway will expose the tools you choose, from several providers, as one authenticated MCP server for your own agent, with execution analytics. It isn't open yet. Join the list to hear first, and tell us what you're building."
      />
      <div className="container-page grid gap-12 py-12 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <section aria-labelledby="join" className="max-w-xl">
          <h2 id="join" className="sr-only">
            Join the list
          </h2>
          <SignupForm variant="full" path="/early-access" idPrefix="early-access" />
        </section>
        <aside aria-labelledby="today" className="flex flex-col gap-4">
          <h2 id="today" className="text-base font-semibold tracking-tight">
            What you can use today
          </h2>
          <ul className="flex flex-col divide-y divide-border rounded-lg border border-border bg-surface">
            {STATUS.map((s) => (
              <li key={s.label} className="flex flex-col gap-2 p-4">
                {s.href ? (
                  <Link href={s.href} className="text-sm font-medium hover:text-accent-text">
                    {s.label}
                  </Link>
                ) : (
                  <span className="text-sm font-medium">{s.label}</span>
                )}
                <div>
                  <StatusTag status={s.status} />
                </div>
              </li>
            ))}
          </ul>
          <p className="text-xs leading-relaxed text-text-subtle">
            Joining doesn&apos;t guarantee a place in the beta, and the gateway will still need your own provider keys
            and your agent&apos;s approval to connect.
          </p>
        </aside>
      </div>
    </>
  );
}
