import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import { MixpanelConsent } from "@/components/analytics/mixpanel";
import { VercelAnalytics } from "@/components/analytics/vercel-analytics";
import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";
import { indexingAllowed, site, siteUrl } from "@/lib/site";
import { DEFAULT_THEME, themeInitScript } from "@/lib/theme";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: siteUrl(),
  title: { default: site.name, template: `%s · ${site.name}` },
  description: site.description,
  applicationName: site.name,
  openGraph: {
    type: "website",
    siteName: site.name,
    locale: "en_US",
    title: `${site.name}: independent intelligence for AI agent tools`,
    description: site.description,
  },
  twitter: { card: "summary_large_image" },
  // Until launch (SI_ALLOW_INDEXING=1), nothing is indexed. Pages that are
  // never indexed (builder, stacks, server pages) set their own robots too.
  ...(indexingAllowed() ? {} : { robots: { index: false, follow: false } }),
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#07090d" },
    { media: "(prefers-color-scheme: light)", color: "#fbfbfd" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      data-theme={DEFAULT_THEME}
      suppressHydrationWarning
      className={`${GeistSans.variable} ${GeistMono.variable} h-full antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="flex min-h-full flex-col font-sans">
        <a
          href="#main"
          className="sr-only z-50 rounded-md bg-accent px-3 py-2 text-sm font-medium text-accent-fg focus:not-sr-only focus:fixed focus:left-3 focus:top-3"
        >
          Skip to content
        </a>
        <SiteHeader />
        <main id="main" tabIndex={-1} className="flex min-h-svh flex-1 flex-col focus:outline-none">
          {children}
        </main>
        <SiteFooter />
        {/* Production only: preview and local builds send nothing. */}
        {process.env.VERCEL_ENV === "production" && <VercelAnalytics />}
        {/* Only where a Mixpanel token is configured (Vercel Production); asks before loading anything. */}
        {/* Reads the current path (replay start/stop), so it can't be prerendered: render it on the client. */}
        {process.env.NEXT_PUBLIC_MIXPANEL_TOKEN && (
          <Suspense fallback={null}>
            <MixpanelConsent />
          </Suspense>
        )}
      </body>
    </html>
  );
}
