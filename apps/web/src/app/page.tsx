import { site } from "@/lib/site";

/**
 * Foundation placeholder. Replaced by the production homepage in Step 3.
 * Intentionally contains no links or buttons: nothing here is wired up yet.
 */
export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center px-6 py-24">
      <p className="font-mono text-xs uppercase tracking-[0.16em] text-accent">{site.tagline}</p>
      <h1 className="mt-4 text-4xl font-semibold tracking-tight text-balance sm:text-5xl">
        Better agents start with better tools.
      </h1>
      <p className="mt-6 max-w-xl text-lg leading-relaxed text-text-muted">{site.description}</p>
      <div className="mt-12 rounded-lg border border-border bg-surface p-5">
        <p className="font-mono text-xs uppercase tracking-[0.12em] text-text-muted">Build status</p>
        <p className="mt-2 text-sm leading-relaxed">
          Engineering foundation. The public site, catalog and research pages are under construction and are not yet
          available.
        </p>
      </div>
    </main>
  );
}
