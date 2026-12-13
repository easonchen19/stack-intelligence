import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

/**
 * Guards WCAG 2.x contrast for every theme token pair we use for text and UI
 * boundaries. Edit globals.css freely: this test fails if a change breaks AA.
 */
const css = readFileSync(fileURLToPath(new URL("../app/globals.css", import.meta.url)), "utf8");

function block(selector: string): Record<string, string> {
  // Match only where the selector opens a rule ("<selector> {"), never e.g.
  // inside @custom-variant, so each theme is checked against its own tokens.
  const opener = `${selector} {`;
  const start = css.indexOf(opener);
  if (start < 0 || css.indexOf(opener, start + 1) >= 0) throw new Error(`Expected exactly one rule: ${opener}`);
  const body = css.slice(start + opener.length, css.indexOf("}", start));
  const vars: Record<string, string> = {};
  for (const [, name, value] of body.matchAll(/--([\w-]+):\s*(#[0-9a-fA-F]{6})\s*;/g)) {
    vars[name!] = value!.toLowerCase();
  }
  if (Object.keys(vars).length < 20) throw new Error(`Theme block ${selector} looks incomplete`);
  return vars;
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
}

const themes = {
  light: block(':root,\n[data-theme="light"]'),
  dark: block('[data-theme="dark"]'),
};

const BACKGROUNDS = ["canvas", "canvas-2", "surface", "surface-2"];
const TEXT = ["text", "text-muted", "text-subtle", "accent-text", "positive", "warning", "danger", "info"];

describe.each(Object.entries(themes))("%s theme", (_name, t) => {
  it.each(TEXT.flatMap((fg) => BACKGROUNDS.map((bg) => [fg, bg] as const)))("%s on %s meets 4.5:1 (text)", (fg, bg) => {
    expect(contrast(t[fg]!, t[bg]!)).toBeGreaterThanOrEqual(4.5);
  });

  it.each(BACKGROUNDS)("input boundary and focus ring on %s meet 3:1", (bg) => {
    expect(contrast(t["border-strong"]!, t[bg]!)).toBeGreaterThanOrEqual(3);
    expect(contrast(t.focus!, t[bg]!)).toBeGreaterThanOrEqual(3);
  });

  it("text on the accent fill meets 4.5:1", () => {
    expect(contrast(t["accent-fg"]!, t.accent!)).toBeGreaterThanOrEqual(4.5);
  });

  it("defines all eight chart series", () => {
    for (let i = 1; i <= 8; i++) expect(t[`series-${i}`]).toMatch(/^#[0-9a-f]{6}$/);
  });

  it("label ink inside each series fill meets 4.5:1", () => {
    for (let i = 1; i <= 8; i++) {
      expect(contrast(t[`on-series-${i}`]!, t[`series-${i}`]!), `on-series-${i}`).toBeGreaterThanOrEqual(4.5);
    }
  });

  // Status badges draw the status color as text over a 10% tint of itself.
  it.each(["positive", "warning", "danger", "info"].flatMap((tone) => BACKGROUNDS.map((bg) => [tone, bg] as const)))(
    "%s badge text on its tint over %s meets 4.5:1",
    (tone, bg) => {
      expect(contrast(t[tone]!, mix(t[tone]!, t[bg]!, 0.1))).toBeGreaterThanOrEqual(4.5);
    },
  );
});

function mix(fg: string, bg: string, alpha: number): string {
  const channels = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const [f, b] = [channels(fg), channels(bg)];
  return `#${f
    .map((v, i) =>
      Math.round(v * alpha + b[i]! * (1 - alpha))
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;
}

it("dark chart series clear 3:1 on the dark chart surface", () => {
  // Light-mode slots 2–5 sit below 3:1 by design (dataviz relief rule):
  // every chart therefore ships a table view and selective direct labels.
  for (let i = 1; i <= 8; i++) {
    expect(contrast(themes.dark[`series-${i}`]!, themes.dark["chart-surface"]!)).toBeGreaterThanOrEqual(3);
  }
});

it("light and dark blocks are parsed separately", () => {
  expect(themes.light.canvas).not.toBe(themes.dark.canvas);
  expect(themes.light["chart-surface"]).toBe("#ffffff");
});
