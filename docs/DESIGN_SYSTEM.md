# Design System

> Status: **implemented (Step 2).** Live reference: `/dev/components`, an
> internal route that is noindex and gated (see [Preview route](#preview-route)).
> Source: `apps/web/src/app/globals.css` (tokens) and
> `apps/web/src/components/**` (components).

## Direction

A premium developer infrastructure product that feels like an independent
technical research institution: technical, intelligent, independent,
scientific, and trustworthy. Hierarchy, whitespace, typography, and information
density do the work, not decoration. **Our charts, tool graphs, and benchmark
evidence are the visual identity.**

**Design refresh (13 Dec 2026, at the owner's request):** the look now takes
its *vibe* from OpenRouter's landing page. That means light-first and airy,
bold and tightly tracked headlines, a restrained violet accent, hairline cards
without shadows, and alternating "copy + product-UI panel" feature rows. We
borrow layout rhythm and colour feel only. Our violet (`#6A3CF0`) is our own,
and there is no OpenRouter branding, logo, imagery or copy. The earlier
dark/lime direction is superseded.

**Avoid:** excessive gradients, glassmorphism, generic AI illustrations,
glowing orbs, fake customer logos, marketing buzzwords, and long runs of
identical feature-card grids.

## Tokens

Themes are selected by `data-theme` on `<html>`. **Light is the default.**
Without a saved choice, the OS preference (`prefers-color-scheme`) decides. A
saved choice (`localStorage["si-theme"]`) always wins. An inline `<head>`
script applies the theme before first paint, so there's no flash (e2e-tested
for saved and OS-preference cases).

| Token | Light (default) | Dark | Use |
| --- | --- | --- | --- |
| `--canvas` | `#FBFBFD` | `#07090D` | Page background |
| `--canvas-2` | `#F4F4F8` | `#0C1016` | Tinted areas, inputs-in-panels, footer |
| `--surface` | `#FFFFFF` | `#10151C` | Cards, panels, inputs |
| `--surface-2` | `#F6F6F9` | `#161C24` | Hover, tracks, raised elements |
| `--border` | `#E7E8ED` | `#232A33` | Hairline borders (decorative) |
| `--border-strong` | `#868C96` | `#69737F` | Input boundaries (≥ 3:1) |
| `--text` | `#06080C` | `#F3F4F6` | Primary text |
| `--text-muted` | `#535A65` | `#9AA3AE` | Secondary text |
| `--text-subtle` | `#5F6672` | `#858F9B` | Tertiary text and metadata (≥ 4.5:1) |
| `--accent` | `#6A3CF0` | `#6E4CF5` | Primary action fill (white text ≥ 5:1) |
| `--accent-text` / `--focus` | `#5A2DE0` / `#6A3CF0` | `#A897FF` / `#A897FF` | Accent as text; focus ring |
| `--positive` / `--warning` / `--danger` / `--info` | `#1B7030` / `#8A5A00` / `#B42F2B` / `#1F5FAE` | `#74D48E` / `#F0C25A` / `#F58C87` / `#82B9F2` | Status text and badges |
| `--haze` | 6% ink | 5% white | Soft background haze behind the hero graphic |

**Guarded by tests.** `src/styles/tokens.test.ts` parses each theme block
separately, failing if a block can't be found unambiguously. It asserts WCAG
2.x contrast for every text token on every background (≥ 4.5:1), input
boundaries and focus rings (≥ 3:1), text on the accent fill, status-badge text
on its own tint, and label ink inside each chart fill. The chart palette was
re-validated with the dataviz validator against both chart surfaces.

### Shape, depth, motion

| | Value |
| --- | --- |
| Radii | `rounded-sm` 4px · `rounded-md` 6px · `rounded-lg` 10px; pills (`rounded-full`) for chips |
| Shadows | `shadow-sm/md/lg`: restrained, theme-aware; borders and surface contrast do most of the work |
| Spacing | Tailwind 4px scale; airy sections `py-20 md:py-28`; page gutter `container-page` (max 80rem, 20px → 32px) |
| Motion | `animate-fade-in`, `animate-slide-in-right/up` (160–200ms). All motion is disabled under `prefers-reduced-motion`. |

### Typography

- **Display headings:** the `display-1` utility (700, −0.04em, leading 1.04) is
  for the hero and final CTA, and `display-2` (700, −0.03em) is for section
  headings.

- **Geist Sans** for interface text, self-hosted through the `geist` package
  (no network at build time).
- **Geist Mono** for metrics, tool names, ids, commands, schemas, and the
  `eyebrow` utility (uppercase, 0.14em tracking).
- Scale: hero `text-5xl` · page title `text-3xl/4xl` · section title
  `text-2xl/3xl` · card title `text-base` · body `text-base` / `text-sm` ·
  meta `text-xs` / `text-2xs` (11px).
- Use `tabular` (tabular-nums) only in table columns and axis ticks. Standalone
  figures use proportional digits.

## Components

All components are Server Components unless marked **(client)**, and client
islands are kept small.

### Primitives (`components/ui`)

| Component | Notes |
| --- | --- |
| `Button`, `buttonStyles()` | `primary` / `secondary` / `ghost` / `link`; `sm` / `md` / `lg` / `icon`. Use `asChild` with `<Link>` for navigation. **Every button must do something.** |
| `Badge` | `neutral` / `accent` / `positive` / `warning` / `danger` / `info` / `outline`. Long labels wrap. |
| `Card` family | `interactive` adds hover and stretched-link focus styling. |
| `Input`, `Textarea`, `Select`, `Checkbox`, `Label`, `Field` | Native controls. `Field` wires `id`, `aria-describedby`, `aria-invalid` and the error `role="alert"` automatically. |
| `SearchInput` | Native `type="search"`; works inside a plain GET form. |
| `FilterChip` | A **link** to the URL with the filter toggled: shareable, works without JS, `aria-current` when selected. |
| `Tabs` **(client)** | Radix Tabs with an underline style. |
| `Dialog`, `DrawerContent` **(client)** | Radix Dialog with focus trap; Escape closes and focus returns to the trigger. Drawer is a right or bottom sheet. |
| `Tooltip` **(client)** | Radix Tooltip. **Never the only path to information.** |
| `Table`, `THead`, `TBody`, `TR`, `TH`, `TD`, `SortableTH` | Scrolls inside its own focusable region; `caption` is required. Sorting is URL state via links with `aria-sort`. |
| `Skeleton` | Used by `LoadingState`. |

### Shell (`components/layout`, `components/brand`)

| Component | Notes |
| --- | --- |
| `SiteHeader` | Reads the feature registry and renders **live destinations only**. Uses container queries (`@5xl` primary nav, `@6xl` secondary, menu below that), so it adapts to the width it's given. |
| `MobileNav` **(client)** | Drawer menu. Rendered only when at least one destination is live. Closes on navigation. |
| `ThemeToggle` **(client)** | `useSyncExternalStore` on the `data-theme` attribute, persisted to localStorage. |
| `NavLinks` **(client)** | `aria-current="page"` from the pathname. |
| `SiteFooter` | Link groups from the registry (empty groups hidden); independence statement. |
| `PageHeader`, `Breadcrumbs`, `Section` | Eyebrow, title, description, actions, meta row. The last breadcrumb is never a link. |
| `Logo`, `LogoMark` | Three stacked bars of decreasing length (tools composing into a stack). Also the favicon. |
| Root layout | Skip link → `#main`, sticky header, footer, `not-found.tsx`, `error.tsx`. |

### Domain components

| Component | Rule it enforces |
| --- | --- |
| `EvidenceBadge`, `EvidenceLegend` | Four evidence levels as **icon + label + 4-step meter**, never color alone. Definitions are always available in the legend. |
| `DataClassBadge` | Every data display states its data class. `synthetic_demo` renders as a warning badge reading "Illustrative data, not measured". |
| `MetricValue`, `StatTile`, `SampleSize` | Take the `Metric` contract. **Unknown renders as "Unknown" with its reason, never 0.** Measured values show `n`. |
| `ProviderIdentity` | Neutral monogram plus name and registry namespace. **No fetched third-party logos.** |
| `ToolCard`, `StackCard` | Exact tool names in mono; MCP annotations shown as "Declares read-only" (a publisher hint, not verified); coverage `3/3` and provider count. |
| `EmptyState`, `ErrorState`, `UnavailableState`, `LoadingState`, `Notice` | Unavailable features say why and link to something that works. Errors never substitute mock data. |
| `CodeBlock`, `CommandLine`, `CopyButton` **(client: copy only)** | Server-rendered code; copy reports success or failure through `aria-live`. |

### Charts (`components/charts`)

Built on the dataviz method: the form fits the job, color comes last, the
palette is validated, and every chart is accessible.

| Component | Form | Rendering |
| --- | --- | --- |
| `ChartFrame` | Title, subtitle with units, data-class badge, footnote, **"View data table" twin** (server-rendered) | Server |
| `RankedBarChart` | Horizontal bars for one ratio metric, with 95% CI whiskers and the value past the whisker. Unknown rows are labelled "Unknown" at the baseline. | Recharts **(client)** |
| `ScatterPlot` | Cost against quality, **≤ 3 series** (all-pairs color cap), 8px dots with a 2px surface ring and 24px hit targets, nice rounded ticks | Recharts **(client)** |
| `LatencyDistribution` | Box P25–P75, median tick, whisker to P95, values printed per row | Pure HTML/CSS, **zero JS** |
| `SegmentedBars` | Part-to-whole (≤ 6 parts), e.g. tool selection by model | Pure HTML/CSS, **zero JS** |
| `ChartLegend`, `ChartTooltip` | Text uses text tokens; series identity comes from swatches and line keys | |

**Chart rules**

- Categorical slots `--series-1…8` are assigned in a fixed order and follow the
  entity, never its rank (`seriesColorMap`). There is no 9th color: the code
  throws instead.
- The palette was validated with the dataviz validator against our actual chart
  surfaces. Dark: all checks pass. Light: slots 2–5 are below 3:1 against the
  surface, so the relief rule applies (every chart has a table view and
  selective direct labels).
- Label ink inside fills uses `--on-series-N`, whichever of near-black or white
  meets WCAG 4.5:1 on that fill.
- Status colors are never used as series colors. Text never takes the series
  color.
- One axis only (no dual-axis charts). Bars are ≤ 24px with a 4px rounded data
  end. Gridlines are solid hairlines.
- Recharts charts render after mount (`DeferUntilMounted`), because Recharts
  uses `Math.random()` during render, which Next 16 forbids in prerendering. A
  fixed-height placeholder prevents layout shift, and the server-rendered table
  keeps values accessible.

## Homepage patterns

| Pattern | Component | Notes |
| --- | --- | --- |
| Announcement bar | `home/announcement.tsx` | One line in an accent-soft tint, linking to a real section |
| Hero | `page.tsx` + `home/galaxy-hero.tsx` + `home/galaxy-geometry.ts` + `home/hero-stats.tsx` | Copy on the left over an **animated galaxy** (full-width canvas behind the hero; a band above the copy on phones). Details below the table. |
| Ecosystem strip | `home/registry-strip.tsx` | Typographic counts per package registry, from the snapshot (no customer logos) |
| Feature row | `home/feature-row.tsx` (`FeatureRow`, `UiPanel`) | Kicker, H2, body, optional link next to a product-UI panel, alternating sides |
| Panels | `home/panels.tsx` | Registry breakdown (real), pilot study (design only, "Not measured"), builder preview (our blueprint), gateway policy (labelled placeholders), run anatomy; `PreviewSwitch` is a visual switch with `role="img"`, not a control |

### Hero galaxy (motion spec)

Modelled on the motion of OpenRouter's hero (studied from timed frames), told
with our own meaning:

- **Orbits:** 14 capability nodes ride 4 tilted rings, with 3 extra decorative
  rings that sweep past the edges. Rotation is anticlockwise as seen from above
  (the back drifts right, the front drifts left), with periods of 180–320 s,
  about 7 px/s.
- **Depth:** back nodes are smaller and dimmer and pass behind the stack tile;
  front nodes pass in front.
- **Bursts:** each node has a seeded "dandelion" of particles and spokes that
  slowly rotates and breathes.
- **Story:** violet packets flow from the three selected capabilities (web
  search, extraction, storage) into the stack, with pings as they leave.
- **Atmosphere:** horizontal cloud haze (`--haze`) drifts slowly.
- **Readability:** on wide screens, nodes and particles fade out behind the
  headline (`textFade`).
- **Behaviour:** canvas for rings, haze, particles and packets; HTML nodes
  moved with GPU transforms (crisp icons). It pauses off-screen and in hidden
  tabs, draws a single still frame under `prefers-reduced-motion`, is
  theme-aware (re-reads tokens on theme change), caps DPR at 2 and is
  `aria-hidden`. The stack tile is placed by CSS, so it shows on first paint.
- **Tests:** geometry is unit-tested (direction, period, depth, fade,
  determinism). E2E checks that the hero animates, stays still under reduced
  motion, and is hidden from assistive tech.

### Provider logos

Logos appear only where they identify a real provider that publishes its own
server in the Official MCP Registry under a namespace the registry verified
(their domain or GitHub organization). The list lives in
`src/content/provider-logos.ts`; `pnpm --filter web logos:verify` re-checks the
registry and a unit test fails if a server is missing, inactive, under someone
else's namespace, or the check is older than 120 days. Any page that shows
logos says they are examples, with no affiliation or endorsement. Glyphs come
from Simple Icons (CC0 SVG data); marks stay their owners' trademarks.
Near-black brand colours render in the text colour so they stay visible in
dark mode. Never use logos as customers, partners, or rankings.

### Scroll reveals

Homepage panels fade up as they enter the viewport; registry bars grow,
builder checks pop in and run-timeline connectors draw, staggered by `--i`.
They are CSS scroll-driven animations (`.reveal`, `.grow-x`, `.grow-y`,
`.pop-in` in `globals.css`): no JavaScript, no effect in browsers without
`animation-timeline`, and none under `prefers-reduced-motion`. Each animates
from hidden to the element's normal state, so the resting page is the same
without them. Children of clipped panels (`overflow: hidden`) follow the
wrapper's named timeline `--si-reveal`, because a clipped ancestor would
otherwise become their scroller and freeze the animation.

## Accessibility baseline

- Responsive from 360px; **no horizontal overflow** (e2e-tested at 1440, 768,
  and 360 on the home and preview pages).
- **axe-core WCAG 2.1 A/AA scans pass** on `/` and `/dev/components` in both
  themes at all three widths.
- Keyboard: skip link, visible focus ring, focusable scroll regions, focus trap
  and focus return in dialogs, and every button named (all e2e-tested).
- Reduced motion is respected globally.

## Preview route

`/dev/components` shows every component in both themes, using clearly
fictional fixture data (`app/dev/components/fixtures.ts`, data class
`synthetic_demo`, generic names like "Stack A" and "Example Search Co").

- Available in development, on Vercel **preview** deployments (`VERCEL_ENV=preview`,
  login-protected), or with `SI_INTERNAL_ROUTES=1`. Otherwise
  `proxy.ts` rewrites it to the 404 page (verified against a production server).
- `robots: noindex, nofollow`. Never linked from the product.
- Fixtures must never be imported by product routes.
