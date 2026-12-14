import { CopyButton } from "@/components/code/copy-button";
import { buttonStyles } from "@/components/ui/button";

/**
 * Share a public URL on LinkedIn or X. Plain links to each network's official
 * share endpoint: no scripts, no trackers, and only the public URL and title
 * leave this site, when the person clicks.
 */
export function shareUrls(url: string, title: string) {
  return {
    linkedin: `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(url)}`,
    x: `https://x.com/intent/post?url=${encodeURIComponent(url)}&text=${encodeURIComponent(title)}`,
  };
}

function LinkedInLogo() {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className="size-3.5" fill="currentColor">
      <path d="M20.45 20.45h-3.56v-5.57c0-1.33-.02-3.04-1.85-3.04-1.85 0-2.14 1.45-2.14 2.94v5.67H9.34V9h3.42v1.56h.05c.48-.9 1.64-1.85 3.37-1.85 3.6 0 4.27 2.37 4.27 5.46zM5.34 7.43a2.07 2.07 0 1 1 0-4.14 2.07 2.07 0 0 1 0 4.14M7.12 20.45H3.56V9h3.56zM22.22 0H1.77C.79 0 0 .77 0 1.73v20.54C0 23.23.79 24 1.77 24h20.45c.98 0 1.78-.77 1.78-1.73V1.73C24 .77 23.2 0 22.22 0" />
    </svg>
  );
}

function XLogo() {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className="size-3.5" fill="currentColor">
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
    </svg>
  );
}

export function ShareLinks({ url, title }: { url: string; title: string }) {
  const links = shareUrls(url, title);
  const style = buttonStyles({ variant: "secondary", size: "sm" });
  return (
    <div className="flex flex-wrap items-center gap-2" data-testid="share-links">
      <span className="text-xs text-text-subtle">Share</span>
      <a href={links.linkedin} target="_blank" rel="noopener noreferrer" className={style}>
        <LinkedInLogo /> LinkedIn
        <span className="sr-only"> (opens in a new tab)</span>
      </a>
      <a href={links.x} target="_blank" rel="noopener noreferrer" className={style}>
        <XLogo /> X<span className="sr-only"> (opens in a new tab)</span>
      </a>
      <CopyButton value={url} label="Copy link" />
    </div>
  );
}
