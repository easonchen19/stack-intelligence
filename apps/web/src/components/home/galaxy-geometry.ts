/**
 * Pure geometry for the hero galaxy (no DOM). Unit-tested in
 * galaxy-geometry.test.ts.
 *
 * Model: rings are circles on a tilted plane, projected to ellipses. A node at
 * angle θ sits at (cx + rx·cosθ, cy + ry·sinθ), rotated by the ring tilt.
 * sinθ < 0 is the far side (top, "back"), sinθ > 0 the near side ("front").
 * θ increases over time, so the back of the ring drifts right and the front
 * drifts left, as in a system viewed slightly from above.
 */

export type Layout = {
  width: number;
  height: number;
  cx: number;
  cy: number;
  /** Radius unit; ring i has rx = unit · RING_SCALE[i]. */
  unit: number;
  /** Below this x, decoration fades so the headline stays readable (0 = no fade). */
  fadeStart: number;
  fadeEnd: number;
  /** Node disc size in CSS px. */
  disc: number;
};

export const RING_SCALE = [1.32, 1.04, 0.78, 0.54] as const;
export const RING_FLATTEN = 0.4;
export const TILT_RAD = (-8 * Math.PI) / 180;
/** Seconds per revolution for each ring (outer rings are slower). */
export const RING_PERIOD_S = [320, 270, 220, 180] as const;
/** Extra decorative rings beyond the node rings, sweeping past the hero edges. */
export const DECOR_RING_SCALE = [1.62, 1.95, 2.3] as const;

/** `wide` should come from the same media query as the CSS (lg, 1024px) so canvas and HTML agree. */
export function computeLayout(width: number, height: number, wide = width >= 1024): Layout {
  if (wide) {
    const unit = Math.min(width * 0.27, height * 0.62, 470);
    return {
      width,
      height,
      cx: width * 0.7,
      cy: height * 0.5,
      unit,
      fadeStart: width * 0.36,
      fadeEnd: width * 0.52,
      disc: 36,
    };
  }
  const unit = Math.min(width * 0.36, height * 0.9);
  return { width, height, cx: width * 0.5, cy: height * 0.52, unit, fadeStart: 0, fadeEnd: 0, disc: 28 };
}

export function ringRadii(layout: Layout, ring: number) {
  const rx = layout.unit * RING_SCALE[ring]!;
  return { rx, ry: rx * RING_FLATTEN };
}

export function angleAt(baseDeg: number, ring: number, seconds: number): number {
  return (baseDeg * Math.PI) / 180 + (2 * Math.PI * seconds) / RING_PERIOD_S[ring]!;
}

export function orbitPosition(layout: Layout, ring: number, theta: number) {
  const { rx, ry } = ringRadii(layout, ring);
  const x = rx * Math.cos(theta);
  const y = ry * Math.sin(theta);
  const cos = Math.cos(TILT_RAD);
  const sin = Math.sin(TILT_RAD);
  return {
    x: layout.cx + x * cos - y * sin,
    y: layout.cy + x * sin + y * cos,
    /** -1 = far side (back), +1 = near side (front). */
    depth: Math.sin(theta),
  };
}

/** Front nodes are slightly larger and fully opaque; back nodes recede. */
export function depthStyle(depth: number) {
  return { scale: 0.86 + 0.14 * ((depth + 1) / 2), opacity: 0.62 + 0.38 * ((depth + 1) / 2) };
}

/** 1 away from the headline, easing down to `floor` over [fadeStart, fadeEnd]. */
export function textFade(layout: Layout, x: number, floor = 0.08): number {
  if (layout.fadeEnd <= layout.fadeStart) return 1;
  const t = Math.min(1, Math.max(0, (x - layout.fadeStart) / (layout.fadeEnd - layout.fadeStart)));
  const eased = t * t * (3 - 2 * t);
  return floor + (1 - floor) * eased;
}

/** Deterministic PRNG so the galaxy looks the same on every load. */
export function seededRandom(seed: number) {
  let t = seed >>> 0;
  return () => {
    t = (t + 0x6d2b79f5) >>> 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}
