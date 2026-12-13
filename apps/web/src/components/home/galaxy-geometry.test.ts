import { describe, expect, it } from "vitest";
import {
  angleAt,
  computeLayout,
  depthStyle,
  orbitPosition,
  RING_PERIOD_S,
  seededRandom,
  textFade,
} from "./galaxy-geometry";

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
