# QA Report: Release 01 (Public Research)

Date: 14 Dec 2026 (Step 7). Scope: every public route of the research site.
The gateway and workspace (journeys D and E, gate `LIVE_GATEWAY_READY`) are
not built in this release and are not advertised anywhere on the site.

## Verdict

| Gate | Decision | Why |
| --- | --- | --- |
| `PUBLIC_RESEARCH_READY` | **GO, pending owner actions** | Everything the code controls is built and verified. Launch waits on owner decisions: a public contact address, the indexing switch, removing the internal-routes variable, deployment protection or a custom domain, and one logged-out production form check. See [OPERATIONS.md → Going live](OPERATIONS.md#going-live-owner-actions) |
| `LIVE_GATEWAY_READY` | **NO-GO** | Not built (Steps 10–12). Nothing on the site claims it exists |

## How it was checked

All checks ran against a production build (`next build` + `next start`) on the
**real catalog** (90,525 active servers in a local copy of the registry), unless
noted. Browser: Chromium via Playwright.

| Check | Result |
| --- | --- |
| Page audit: 22 routes × 5 widths (1440, 1280, 768, 390, 360) for horizontal overflow, layout shift, render errors (`digest`), console errors and CSP violations | **0 issues** (the not-found page's own 404 is the only console error) |
| Accessibility: axe WCAG 2.0/2.1 A + AA on 22 routes at 1440 and 360, light and dark (88 scans) | **0 violations** |
| Largest layout shift (CLS) across the 110 page/width loads | 0.054 (`/explore` at 390px); was 0.51 before fixes |
| Unit tests (Vitest) | 301 passed (15 contracts + 286 web) |
| Browser tests (Playwright, desktop/tablet/mobile) incl. axe scans and journeys | 397 passed, 8 skipped |
| Deployment-shaped build (standalone) browser tests | 203 passed, 3 skipped |
| Dependency audit (`pnpm audit`, prod and dev) | No known vulnerabilities |
| Format, lint, typecheck | Clean |

## Phase 1: design audit

Screenshots: [`docs/screenshots/step-7/`](screenshots/step-7/) (homepage at
all five widths, explore, server page, builder).

Problems found and fixed:

- **Header overflowed by 24px at 390px** on every page: the "Get early access"
  button appeared from 384px, before there was room. It now appears from 448px
  (it's in the mobile menu below that). A test checks 375/390/414/430px.
- **Footer jumped on streamed pages** (CLS up to 0.51 on server, tool and
  capability pages on phones): the footer showed before the content streamed
  in. `<main>` now fills the viewport, so the footer starts below the fold.
  A test checks CLS < 0.1 on four streamed pages.
- **Hero galaxy, still frame on phones:** the start moment was fixed, and at
  phone sizes a node covered the centre tile and another hid the "Storage"
  label. The start moment is now computed (`composedStart`): the first moment
  in the orbit where no node, label or the tile overlap and the highlighted
  nodes are fully visible. It is unit-tested at 12 screen sizes from 360 to
  2560px. To make that possible on phones, the centre tile is smaller (56px),
  four generic nodes are hidden below 1024px (all provider logos stay), and
  unhighlighted labels show from 1280px.
- **Galaxy nodes drew over the intent card** (visible at 1024px): the galaxy
  didn't isolate its stacking order. Nodes now pass behind the hero copy. The
  fade zone follows the copy's real right edge instead of a percentage.
- **Hover-only links inside sentences** (axe `link-in-text-block`): links in
  running text are now underlined by default.
- Lighthouse findings: disabled pagination link failed contrast (now hidden);
  filter group headings skipped a level (h3 → h2); four small builder links
  were under the 24px target size (enlarged).

## Phase 2: functional audit (user journeys)

Automated in `apps/web/e2e/journeys.spec.ts`, which runs in the normal and the
deployment-shaped browser suites against the fixture catalog.

| Journey | Result |
| --- | --- |
| A. Homepage → intent → recommendation → customize stack | ✅ |
| B. Explore → server → tool → add to stack | ✅ |
| C. Research → benchmarks → stack selection | ✅ (benchmarks has no results yet; it links to a web-research stack labelled as untested candidates) |
| D. Sign in → credentials → endpoint → tool call | Not in this release (gateway) |
| E. Workspace → trace → outcome | Not in this release (workspace) |
| F. Publisher page → submission → stored | ✅ (verified in Postgres) |
| G. Early access → stored → confirmation | ✅ (verified in Postgres) |

Every CTA leads to a working page; navigation and CTAs render only features
marked `live` in `features.ts`.

**Not verified:** a form submission on the production deployment. My tools
can only read production pages, not post forms. This is the last
smoke-test item before launch.

## Phase 3: data integrity audit

- **Provenance:** every server, tool and publisher page shows its source
  (Official MCP Registry or observed `tools/list`), dates, version and hash.
- **No fabricated content:** a scan of the site's source for testimonials,
  adoption claims, "trusted by", compliance claims and filler text found none.
  The only `example.com` URL belongs to the labelled test fixture.
- **Benchmarks:** no results exist and none are shown. Unmeasured values read
  "Not measured" or "Unknown", never zero (`Metric` contract).
- **Research report:** computed from a versioned dataset; unit tests check that
  the page, the CSV and the JSON downloads all equal the dataset.
- **Recommendations** cite their evidence level for each pick (candidate,
  keyword match, reviewed mapping, observed tools); ties are disclosed.
- **Logos** in the hero are shown only for providers with their own verified
  server in the registry, with a no-affiliation note.

## Phase 4: security audit

| Area | Finding |
| --- | --- |
| HTTP headers | **Added:** Content-Security-Policy (`default-src 'self'`, no frames, `form-action 'self'`, `object-src 'none'`), `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `X-Frame-Options: DENY`, `Cross-Origin-Opener-Policy: same-origin`, `Permissions-Policy` (camera, microphone, geolocation, payment, USB, topics off). HSTS is set by Vercel. Browser tests assert the headers and that key pages raise no CSP violations |
| CSP limitation | `script-src` allows `'unsafe-inline'`: the prerendered shell streams inline scripts, and nonces need per-request rendering, which this setup avoids. Mitigations: no user-supplied HTML is rendered, React escapes text, and framing is blocked |
| Authentication / workspaces | No accounts in this release. Saved stacks are edited with a per-stack token (24 random bytes, stored hashed, compared in constant time, httpOnly cookie) |
| Input validation | Strict zod schemas on every API and form; JSON bodies capped at 16 KB (413), analytics beacons at 2 KB, server actions at Next's 1 MB default. Errors never echo input |
| Rate limits | Postgres-backed per client: 30 recommendations/min, 20 saves/hour, 5 signups and 3 inquiries/hour, 120 events/min. Client keys are salted hashes |
| Fail-closed secrets | **Fixed:** on a deployment without `SI_HASH_SALT`, the code used to fall back to a development salt. Deployed environments now refuse writes instead; local development keeps a fixed salt |
| Scheduled job | `/api/cron/maintenance` requires `Authorization: Bearer $CRON_SECRET` (constant-time comparison, ≥16 characters, refuses when unset) |
| SSRF | Only tool discovery contacts third parties: exact-endpoint allowlist, DNS + private-range checks, no redirects, size/time caps, no credentials. Submitted URLs are stored, never fetched |
| CORS | None configured: the API sends no `Access-Control-*` headers, so browsers block cross-origin reads. The analytics endpoint also checks same-origin |
| Client addresses | `x-forwarded-for` is trusted only on Vercel, which overwrites it |
| Secrets | Only in Vercel sensitive variables; none in the repository (scan of tracked files found only test fixtures). `.env.example` has no values |
| Logging | Counts and error classes only; no form content, addresses or secrets |
| Retention | **Fixed:** the privacy notice's promises were only enforced on writes. A daily job now deletes usage events after 395 days, rate-limit rows after a day, and publisher inquiries after 24 months |
| Dependencies | `pnpm audit`: no known vulnerabilities |
| **Open: previews share the production database** | Preview deployments get production's `DATABASE_URL` from the Neon integration. Only `main` is deployed today; fix before using branches (OPERATIONS.md) |

## Phase 5: performance (Lighthouse 12, lab)

Local production build on the real catalog, indexing allowed so the SEO score
is meaningful. Mobile = Lighthouse's default throttled phone.

| Page | Mobile perf / a11y / best practices / SEO | Desktop perf / a11y / BP / SEO | Mobile LCP |
| --- | --- | --- | --- |
| Home | 95 / 100 / 100 / 100 | 100 / 100 / 100 / 100 | 2.9 s |
| Explore | 93 / 100 / 100 / 100 | 100 / 100 / 100 / 100 | 3.3 s |
| Server page (`ai.exa/exa`) | 92–96 / 100 / 100 / 91* | 100 / 100 / 100 / 91* | 2.7–3.3 s |
| Research report | 96 / 100 / 100 / 100 | 100 / 100 / 100 / 100 | 2.7 s |
| Builder | 98 / 100 / 100 / 63† | 100 / 100 / 100 / 63† | 1.8 s |
| Benchmarks | 96 / 100 / 100 / 100 | 100 / 100 / 100 / 100 | 2.7 s |

CLS was 0 on every run. Targets (perf ≥ 90, a11y/BP/SEO ≥ 95) are met except
where marked:

- \* Server pages stream their metadata after the data loads, which Lighthouse
  doesn't read. Crawlers that need it in `<head>` (social previews, Bingbot)
  receive it there; Googlebot reads the streamed tags. Server pages now carry
  their own description.
- † Builder pages are deliberately `noindex` (they hold the user's input), so
  "page is blocked from indexing" is expected.

Field data (Core Web Vitals from real visitors) needs real traffic.

## Test results

Final run on the Step 7 commit (local, production builds):

| Suite | Result |
| --- | --- |
| Unit (Vitest): contracts + web | 15 + 286 passed |
| Browser (Playwright): desktop 1440, tablet 768, mobile 360, with the fixture catalog | 397 passed, 8 skipped (viewport-specific tests), 0 failed |
| Deployment-shaped build (standalone): desktop + mobile, incl. journeys and ops | 203 passed, 3 skipped, 0 failed |
| Format, lint, typecheck | Clean |
| `pnpm audit` | No known vulnerabilities |

CI runs the same suites on every push; its result is visible in the
repository's Actions tab (not from the development container).

## Remaining blockers and known limitations

Owner actions before launch: see [OPERATIONS.md → Going live](OPERATIONS.md#going-live-owner-actions).

Known limitations (not blockers):

- No emails are sent; forms confirm on screen.
- The builder and catalog pages need JavaScript to reveal streamed content.
- Search relevance is basic (short queries like "exa" also match "example").
- Recommendations are candidates only: no benchmark evidence exists yet.
- The catalog refreshes on each production deploy and once a day.
- No third-party error monitoring; Vercel logs only.
