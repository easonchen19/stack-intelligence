# Design System

> Status: **foundation tokens only.** The full system (light theme, components,
> preview route, motion, chart styles) is implemented in Step 2. This document
> is then expanded into the component reference.

## Direction

A premium developer infrastructure product that feels like an independent
technical research institution. It is technical, intelligent, independent,
scientific, and trustworthy. Hierarchy, whitespace, typography, and information
density do the work instead of decorative effects.

**Our charts, tool graphs, and benchmark evidence are the visual identity.**

## Avoid

Excessive gradients, glassmorphism, generic AI illustrations, glowing orbs,
fake customer logos, marketing buzzwords, and long runs of identical
feature-card grids.

## Tokens: dark theme (default)

| Token | Value | Use |
| --- | --- | --- |
| `--canvas` | `#0B1014` | Main background |
| `--canvas-2` | `#111920` | Secondary background, alternating sections |
| `--surface` | `#141E25` | Cards, panels, inputs |
| `--border` | `#28343D` | Thin 1px borders, dividers |
| `--text` | `#F1F4F2` | Primary text |
| `--text-muted` | `#9BA9B3` | Secondary text, labels |
| `--accent` | `#A5ED83` | Primary actions, focus, key data highlights |

A complementary light theme is defined in Step 2. Both themes must meet WCAG
AA contrast for text.

## Typography

- **Interface:** Geist Sans (self-hosted via the `geist` package), with Inter
  as a fallback option.
- **Technical:** Geist Mono for metrics, commands, schemas, tool names, and
  metadata (for example `tools/list`).
- Eyebrows: mono, uppercase, letter-spaced, small.

## Shape and depth

| Element | Direction |
| --- | --- |
| Corners | Moderate 6–12px radius |
| Borders | Thin (1px), low contrast |
| Shadows | Restrained; prefer borders and surface contrast |
| Layout | Editorial research aesthetic for public pages; data-dense product views |
| Charts | Clean, analytical, consistent scales, units, legends, and sample sizes |
| Graphics | Tool graphs, execution timelines, composition diagrams |
| Motion | Restrained, meaningful, and fully disabled under `prefers-reduced-motion` |

## UX requirements (apply to every page)

- Responsive from 360px to wide desktop, with no horizontal overflow.
- Keyboard accessible, with visible focus indicators.
- Sufficient contrast in both themes.
- Reduced-motion support.
- No unnecessary client-side JavaScript. Server Components by default.
- No nonfunctional buttons. Unavailable features use an explicit "unavailable"
  state, or are hidden.
