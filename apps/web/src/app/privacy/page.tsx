import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { AnalyticsChoice } from "@/components/analytics/mixpanel";
import { PageHeader } from "@/components/layout/page-header";
import { Notice } from "@/components/states/states";
import { contactEmail, site } from "@/lib/site";

export const metadata: Metadata = {
  title: "Privacy",
  description: `What ${site.name} collects, why, where it is stored, how long we keep it and how to ask us to delete it.`,
  alternates: { canonical: "/privacy" },
};

const UPDATED = "15 December 2026";

function Block({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-3">
      <h2 id={id} className="text-xl font-semibold tracking-tight">
        {title}
      </h2>
      <div className="flex flex-col gap-3 leading-relaxed text-text-muted">{children}</div>
    </section>
  );
}

const a = "font-medium text-accent-text underline underline-offset-2 hover:text-text";

export default function PrivacyPage() {
  const email = contactEmail();
  return (
    <>
      <PageHeader
        eyebrow="Privacy"
        title="What we collect, and why"
        description="This notice describes what this website actually does today. We'll update it, with a new date, whenever that changes."
        meta={<span>Last updated {UPDATED}</span>}
      />
      <div className="container-page flex max-w-3xl flex-col gap-10 py-12">
        <Block id="operator" title="Who runs this site">
          <p>
            {site.name} is operated by{" "}
            <a href={site.operator.url} className={a} rel="noopener">
              {site.operator.name}
            </a>
            . This notice covers {site.name} only; {site.operator.name}&apos;s other products have their own notices.
          </p>
        </Block>

        <Block id="short" title="The short version">
          <ul className="flex list-disc flex-col gap-2 pl-5 marker:text-text-subtle">
            <li>No advertising and no tracking cookies.</li>
            <li>
              We store what you choose to send us through our forms, and use it only to reply or keep you updated.
            </li>
            <li>
              We count visits with our own event counter and with our host Vercel&apos;s page-view and page-speed
              statistics, and we record nothing in any of them if your browser sends Do Not Track or Global Privacy
              Control.
            </li>
            <li>
              Only if you allow it: product analytics with Mixpanel, including session replays with all text and form
              fields hidden. You&apos;re asked once, and can change your mind{" "}
              <a href="#product-analytics" className={a}>
                below
              </a>
              .
            </li>
            <li>You can ask us to delete what we hold about you.</li>
          </ul>
        </Block>

        <Block id="forms" title="Forms">
          <p>
            <strong className="text-text">Early access and research updates:</strong> your email address, and if you
            give them, your role, a short description of what you&apos;re building and the updates you chose; plus the
            page you signed up from, the time, and the version of the notice shown next to the form. We use them to
            email you about early access and new research, and to understand who the product is for.
          </p>
          <p>
            <strong className="text-text">Publisher inquiries:</strong> your company or project name, contact email, the
            URL you give us, the capabilities and topic you chose, and your message. We use them to reply and to review
            your server. Nothing visits that URL automatically.
          </p>
          <p>
            Form fields are never sent to our analytics. To limit abuse, each form also checks a salted hash of your
            network address against a per-hour limit; the hash is deleted within about a day.
          </p>
        </Block>

        <Block id="stacks" title="Saved stacks">
          <p>
            When you save a stack in the{" "}
            <Link href="/builder" className={a}>
              Stack Builder
            </Link>
            , we store its configuration, including the objective you typed, and give it a link.{" "}
            <strong className="text-text">Anyone with the link can view the stack and its objective</strong>, so
            don&apos;t put confidential details in it. Your browser keeps a cookie that lets it, and only it, save new
            revisions; the cookie contains a random token, is not readable by scripts and expires after a year.
          </p>
          <p>
            Objectives you type without saving are used to make a recommendation and are not stored in our database.
            They are part of the builder&apos;s page address, so they can appear in our hosting provider&apos;s
            short-lived request logs.
          </p>
        </Block>

        <Block id="analytics" title="Usage analytics">
          <p>
            To learn which parts of the site help people, pages send a small event to our own server when, for example,
            a report is opened, a recommendation is shown or a form is submitted. An event contains its name, the page
            path (without query strings), the referring site&apos;s hostname, campaign tags (utm_source, utm_medium,
            utm_campaign) if the link you followed had them, and a few non-personal details such as which report was
            opened or how many servers a recommendation contained.
          </p>
          <p>
            Events carry an anonymous identifier computed on our server from a secret value, the date, your network
            address and your browser&apos;s user-agent string. It changes every day, so it can&apos;t follow you across
            days, and your network address itself is not stored. Campaign tags are kept in your browser&apos;s session
            storage for the current tab only. No cookies are used. If your browser sends Do Not Track or Global Privacy
            Control, no events are recorded at all.
          </p>
          <p>
            We also use Vercel Web Analytics, provided by our host, to count page views. Before a page view leaves your
            browser, the query string is removed (campaign tags excepted), saved-stack IDs are replaced with a
            placeholder, and nothing is sent at all if your browser sends Do Not Track or Global Privacy Control. Vercel
            records the page path, the referring site, your country, device type, browser and operating system, and
            assigns an anonymous visitor identifier; it does not set cookies. How Vercel processes this is described in
            its{" "}
            <a href="https://vercel.com/docs/analytics" className={a} rel="noopener noreferrer">
              Web Analytics documentation
            </a>
            .
          </p>
          <p>
            We use Vercel Speed Insights, also provided by our host, to measure how quickly pages load (Core Web
            Vitals). It sends loading and responsiveness timings together with the same redacted page address, and sends
            nothing if your browser sends Do Not Track or Global Privacy Control. See Vercel&apos;s{" "}
            <a href="https://vercel.com/docs/speed-insights" className={a} rel="noopener noreferrer">
              Speed Insights documentation
            </a>
            .
          </p>
        </Block>

        <Block id="product-analytics" title="Product analytics (Mixpanel), only if you allow it">
          <p>
            The first time you visit, we ask whether you allow product analytics. Until you choose &ldquo;Allow&rdquo;,
            Mixpanel isn&apos;t loaded and nothing is sent to it; if you decline, or your browser sends Do Not Track or
            Global Privacy Control, it never is. Events from the page you were on when you allowed it are sent at that
            moment.
          </p>
          <p>
            With your permission, your browser sends Mixpanel an event when you view the homepage (how you arrived: the
            campaign tag or the referring site&apos;s name, and whether you&apos;ve visited before); when you use the
            Stack Builder (whether you started from an example, how many capabilities your objective needs and how many
            were matched, how many catalog servers were considered, the ranking priority, how many servers the stack has
            and their evidence levels); when you request early access (your email&apos;s domain, such as
            &ldquo;example.com&rdquo;, and the role you chose); and when you download a stack manifest. Each event also
            carries its time, the page address with the query string removed (campaign tags excepted), your browser,
            operating system, device type and screen size, and an approximate location (country and city) that Mixpanel
            works out from your network address. Mixpanel assigns a random identifier, kept in your browser&apos;s local
            storage; no cookies are used.
          </p>
          <p>
            <strong className="text-text">Never sent to Mixpanel:</strong> what you type into the builder or any form,
            email addresses, and the names of servers or tools you choose.
          </p>
          <p>
            <strong className="text-text">Session replay:</strong> Mixpanel also records how pages are laid out and how
            you move through them (clicks, scrolling, page changes) so we can see where the site is confusing. All text
            and every form field are hidden in these recordings, and images aren&apos;t recorded. Nothing is recorded in
            the Stack Builder, on saved stacks or on pages showing search results, because their addresses can contain
            what you typed.
          </p>
          <p>
            Mixpanel, Inc. processes this on our behalf in the United States; see its{" "}
            <a href="https://mixpanel.com/legal/privacy-policy/" className={a} rel="noopener noreferrer">
              privacy policy
            </a>
            .
          </p>
          <AnalyticsChoice />
        </Block>

        <Block id="local" title="Stored in your browser">
          <p>
            Your light or dark theme choice and your product-analytics choice are kept in your browser&apos;s local
            storage; the theme is never sent to us. Campaign tags, as above, live in session storage. If you allow
            product analytics, Mixpanel keeps its identifier and settings in local and session storage and unsent
            session-replay data in your browser&apos;s database, and we note the date of your first visit there to tell
            new visitors from returning ones. Declining later removes all of these.
          </p>
        </Block>

        <Block id="processors" title="Where data is stored">
          <p>
            The site runs on Vercel and its database on Supabase, both in the United States. They process data on our
            behalf (Vercel also provides the page-view and page-speed statistics above); Vercel also keeps short-lived
            request logs (including network addresses) to operate the service, which we use only for debugging. If you
            allow product analytics, Mixpanel also processes data on our behalf, in the United States (see above). We
            don&apos;t sell or share personal data with anyone else.
          </p>
          <p>
            Share buttons are plain links to LinkedIn and X: nothing is sent to them unless you click one. Fonts are
            served from our own domain.
          </p>
        </Block>

        <Block id="retention" title="How long we keep it">
          <ul className="flex list-disc flex-col gap-2 pl-5 marker:text-text-subtle">
            <li>Signups: until you unsubscribe or ask us to delete them.</li>
            <li>Publisher inquiries: up to 24 months after our last exchange.</li>
            <li>Usage events: 395 days, then deleted automatically.</li>
            <li>
              Page-view and page-speed statistics in Vercel Web Analytics and Speed Insights: for the period
              Vercel&apos;s service keeps them.
            </li>
            <li>
              Product analytics and session replays in Mixpanel (only if you allowed them): for the retention period of
              our Mixpanel plan; ask us and we&apos;ll delete yours.
            </li>
            <li>Rate-limit hashes: about a day.</li>
            <li>Saved stacks: until you ask us to delete one.</li>
          </ul>
        </Block>

        <Block id="choices" title="Your choices">
          <p>
            You can ask us what we hold about you, to correct it or to delete it, and you can unsubscribe from any email
            we send. You can allow or decline product analytics at any time in the{" "}
            <a href="#product-analytics" className={a}>
              product analytics section
            </a>
            .
          </p>
          {email ? (
            <p>
              Write to{" "}
              <a href={`mailto:${email}`} className={a}>
                {email}
              </a>
              .
            </p>
          ) : (
            <Notice title="Contact address">
              A contact email address will be published here before public launch. Until then, use the{" "}
              <Link href="/publishers/submit" className={a}>
                inquiry form
              </Link>{" "}
              and say what you&apos;d like us to do.
            </Notice>
          )}
        </Block>
      </div>
    </>
  );
}
