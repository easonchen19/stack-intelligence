import type { Metadata } from "next";
import { PublisherForm } from "@/components/forms/publisher-form";
import { PageHeader } from "@/components/layout/page-header";
import { CAPABILITIES } from "@/catalog/taxonomy";
import { site } from "@/lib/site";

export const metadata: Metadata = {
  title: "Publisher inquiry",
  description: `Tell ${site.name} about your MCP server and what you'd like to explore: evaluation, feedback or collaboration.`,
  alternates: { canonical: "/publishers/submit" },
};

export default function PublisherSubmitPage() {
  const capabilities = CAPABILITIES.map(({ slug, name, category }) => ({ slug, name, category }));
  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: "For publishers", href: "/publishers" }, { label: "Inquiry" }]}
        eyebrow="For MCP publishers"
        title="Tell us about your server"
        description="Who you are, where your server lives and what you'd like to explore. It takes about two minutes."
      />
      <div className="container-page grid gap-10 py-12 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <PublisherForm capabilities={capabilities} />
        <aside className="flex flex-col gap-4 text-sm leading-relaxed text-text-muted lg:border-l lg:border-border lg:pl-8">
          <h2 className="text-base font-semibold text-text">What happens next</h2>
          <ol className="flex list-decimal flex-col gap-2 pl-4 marker:text-text-subtle">
            <li>We store your inquiry and read it. Nothing visits the URL you give us automatically.</li>
            <li>If there&apos;s a fit with current or planned research, we reply by email.</li>
            <li>Any evaluation follows our published methodology, whatever we agree commercially.</li>
          </ol>
          <p>We can&apos;t reply to every inquiry or evaluate every server.</p>
        </aside>
      </div>
    </>
  );
}
