import { describe, expect, it } from "vitest";
import {
  angleAt,
  composedStart,
  computeLayout,
  frameScore,
  heroCopyRight,
  depthStyle,
  orbitPosition,
  RING_PERIOD_S,
  seededRandom,
  textFade,
} from "./galaxy-geometry";
import { nodeSpecs, TILE_SIZE } from "./galaxy-hero";

const wide = computeLayout(1440, 700);

describe("galaxy geometry", () => {
  it("rotates so the back of the ring drifts right and the front drifts left", () => {
    const back = (t: number) => orbitPosition(wide, 0, angleAt(270, 0, t)); // top of ring
    const front = (t: number) => orbitPosition(wide, 0, angleAt(90, 0, t)); // bottom of ring
    expect(back(1).x).toBeGreaterThan(back(0).x);
    expect(front(1).x).toBeLessThan(front(0).x);
    expect(back(0).depth).toBeLessThan(0);
    expect(front(0).depth).toBeGreaterThan(0);
  });

  it("completes one revolution per ring period", () => {
    const p0 = orbitPosition(wide, 1, angleAt(30, 1, 0));
    const p1 = orbitPosition(wide, 1, angleAt(30, 1, RING_PERIOD_S[1]));
    expect(p1.x).toBeCloseTo(p0.x, 6);
    expect(p1.y).toBeCloseTo(p0.y, 6);
  });

  it("makes front nodes larger and more opaque than back nodes", () => {
    expect(depthStyle(1).scale).toBeGreaterThan(depthStyle(-1).scale);
    expect(depthStyle(1).opacity).toBe(1);
    expect(depthStyle(-1).opacity).toBeLessThan(1);
  });

  it("centres the system right of the headline on wide screens and fades decoration behind it", () => {
    expect(wide.cx).toBeGreaterThan(wide.width * 0.6);
    expect(textFade(wide, wide.width * 0.1)).toBeLessThan(0.1);
    expect(textFade(wide, wide.width * 0.9)).toBe(1);
  });

  it("fades decoration over the hero copy and shows it fully just past the copy", () => {
    for (const w of [1024, 1440, 1920]) {
      const layout = computeLayout(w, 915);
      expect(textFade(layout, heroCopyRight(w) - 140, 0)).toBe(0);
      expect(textFade(layout, heroCopyRight(w) + 40, 0)).toBe(1);
    }
  });

  it("centres and does not fade on narrow screens", () => {
    const narrow = computeLayout(390, 230);
    expect(narrow.cx).toBe(195);
    expect(textFade(narrow, 0)).toBe(1);
  });

  it("is deterministic", () => {
    const a = seededRandom(42);
    const b = seededRandom(42);
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
  });
});

describe("composed first frame", () => {
  // Hero galaxy sizes measured in the browser (width x height of the galaxy box).
  const sizes: [number, number][] = [
    [2560, 915],
    [1920, 915],
    [1440, 915],
    [1366, 915],
    [1280, 915],
    [1024, 915],
    [768, 288],
    [430, 224],
    [414, 224],
    [390, 224],
    [375, 224],
    [360, 224],
  ];
  it.each(sizes)("has no overlapping nodes, labels or centre tile at %ix%i", (w, h) => {
    const wide = w >= 1024;
    const layout = computeLayout(w, h, wide);
    const tile = wide ? TILE_SIZE.wide : TILE_SIZE.narrow;
    const t = composedStart(layout, nodeSpecs(w), tile);
    const score = frameScore(layout, nodeSpecs(w), tile, t);
    expect(score.overlap).toBe(0);
    expect(score.minGap).toBeGreaterThanOrEqual(0);
  });

  it("finds the old fixed start crowded on phones, which is why it is computed", () => {
    const layout = computeLayout(390, 224, false);
    expect(frameScore(layout, nodeSpecs(390), TILE_SIZE.narrow, 18).overlap).toBeGreaterThan(0);
  });

  it("hides wide-only nodes and generic labels where they don't fit", () => {
    expect(nodeSpecs(390).some((n) => n.label === "Academic")).toBe(false);
    expect(nodeSpecs(1024).some((n) => n.label === "Academic")).toBe(true);
    expect(nodeSpecs(1024).filter((n) => n.labelVisible)).toHaveLength(3);
    expect(nodeSpecs(1280).every((n) => n.labelVisible)).toBe(true);
  });
});
