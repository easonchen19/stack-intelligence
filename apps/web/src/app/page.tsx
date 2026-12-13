import { site } from "@/lib/site";

/**
 * Foundation placeholder. Replaced by the production homepage in Step 3.
 * Intentionally contains no CTAs: nothing it could link to is live yet.
 */
export default function Home() {
  return (
    <div className="container-page flex flex-1 flex-col justify-center py-24">
      <div className="max-w-3xl">
        <p className="eyebrow text-accent-text">{site.tagline}</p>
        <h1 className="mt-4 text-4xl font-semibold tracking-tight text-balance sm:text-5xl">
          Better agents start with better tools.
        </h1>
        <p className="mt-6 max-w-xl text-lg leading-relaxed text-text-muted">{site.description}</p>
        <div className="mt-12 rounded-lg border border-border bg-surface p-5">
          <p className="eyebrow text-text-muted">Build status</p>
          <p className="mt-2 text-sm leading-relaxed">
            The public site, catalog and research pages are under construction and are not yet available.
          </p>
        </div>
      </div>
    </div>
  );
}
