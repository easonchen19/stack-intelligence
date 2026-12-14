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

/**
 * Right edge of the hero copy on wide screens, mirroring the CSS: `container-page`
 * (max 80rem, 2rem padding) holding a column of at most 560px.
 */
export function heroCopyRight(width: number): number {
  return (width - Math.min(width, 1280)) / 2 + 32 + 560;
}

/** `wide` should come from the same media query as the CSS (lg, 1024px) so canvas and HTML agree. */
export function computeLayout(width: number, height: number, wide = width >= 1024): Layout {
  if (wide) {
    const unit = Math.min(width * 0.27, height * 0.62, 470);
    const copyRight = heroCopyRight(width);
    return {
      width,
      height,
      cx: width * 0.7,
      cy: height * 0.5,
      unit,
      // Decoration fades out over the copy and is fully visible just past it.
      fadeStart: copyRight - 120,
      fadeEnd: copyRight + 40,
      disc: 36,
    };
  }
  const unit = Math.min(width * 0.4, height * 0.9);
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

export const DISC_TOUCH_PX = 6;

/** What `composedStart` needs to know about each node. */
export type NodeSpec = { ring: number; angle: number; label: string; labelVisible: boolean };

type Box = { x0: number; y0: number; x1: number; y1: number };

/** Disc plus, when shown, the label centred beneath it (sizes match the HTML in galaxy-hero.tsx). */
function nodeBox(layout: Layout, x: number, y: number, node: NodeSpec): Box {
  const half = layout.disc / 2;
  if (!node.labelVisible) return { x0: x - half, y0: y - half, x1: x + half, y1: y + half };
  const charWidth = layout.disc >= 36 ? 6.8 : 6.2;
  const halfWidth = Math.max(half, (node.label.length * charWidth) / 2);
  return { x0: x - halfWidth, y0: y - half, x1: x + halfWidth, y1: y + half + 4 + 15 };
}

/** Gap between two boxes: negative when they overlap. */
function gap(a: Box, b: Box): number {
  return Math.max(b.x0 - a.x1, a.x0 - b.x1, b.y0 - a.y1, a.y0 - b.y1);
}

/**
 * How crowded the frame at time `t` is: total overlap (px) between visible
 * node boxes and the centre tile, plus a large penalty for each selected node
 * that is faded or out of view, and the smallest gap between any two boxes.
 * An unselected node passing behind the tile is ordinary depth (the tile
 * occludes it), so that is not counted, and two unlabelled discs may touch by
 * up to `DISC_TOUCH_PX` (they read as orbs passing; both icons stay visible).
 */
export function frameScore(
  layout: Layout,
  nodes: readonly (NodeSpec & { selected?: boolean })[],
  tileSize: number,
  t: number,
): { overlap: number; minGap: number } {
  const tileHalf = tileSize / 2 + 4;
  const tile: Box = {
    x0: layout.cx - tileHalf,
    y0: layout.cy - tileHalf,
    x1: layout.cx + tileHalf,
    y1: layout.cy + tileHalf,
  };
  const boxes: { box: Box; behindTile: boolean; labelled: boolean }[] = [];
  let overlap = 0;
  for (const node of nodes) {
    const p = orbitPosition(layout, node.ring, angleAt(node.angle, node.ring, t));
    const box = nodeBox(layout, p.x, p.y, node);
    // Nodes faded out behind the copy don't count; selected ones must be clear of it and in view.
    const fade = textFade(layout, p.x, 0);
    if (node.selected && fade < 0.99) overlap += 1e6;
    if (fade < 0.5) continue;
    const inView = box.x0 >= 0 && box.x1 <= layout.width && box.y0 >= 0 && box.y1 <= layout.height;
    if (node.selected && !inView) overlap += 1e6;
    boxes.push({ box, behindTile: p.depth < 0 && !node.selected && !node.labelVisible, labelled: node.labelVisible });
  }
  let minGap = Infinity;
  for (let i = 0; i < boxes.length; i++) {
    const { box, behindTile, labelled } = boxes[i]!;
    if (!behindTile) {
      const toTile = gap(box, tile);
      minGap = Math.min(minGap, toTile);
      if (toTile < 0) overlap -= toTile;
    }
    for (let j = i + 1; j < boxes.length; j++) {
      const other = boxes[j]!;
      const g = gap(box, other.box) + (labelled || other.labelled ? 0 : DISC_TOUCH_PX);
      minGap = Math.min(minGap, g);
      if (g < 0) overlap -= g;
    }
  }
  return { overlap, minGap };
}

/**
 * The orbit time to show first (and as the still frame under reduced motion):
 * the moment within `searchSeconds` where no visible node, label or the centre
 * tile overlap, and the selected nodes sit fully in view. It stops at the
 * first clean moment with at least `goodGapPx` between boxes, otherwise picks
 * the most spacious one. Deterministic for a given layout.
 */
export function composedStart(
  layout: Layout,
  nodes: readonly (NodeSpec & { selected?: boolean })[],
  tileSize: number,
  { searchSeconds = 1440, stepSeconds = 0.5, goodGapPx = 8 } = {},
): number {
  let best = { t: 0, overlap: Infinity, minGap: -Infinity };
  for (let t = 0; t <= searchSeconds; t += stepSeconds) {
    const { overlap, minGap } = frameScore(layout, nodes, tileSize, t);
    if (overlap < best.overlap || (overlap === best.overlap && minGap > best.minGap)) best = { t, overlap, minGap };
    if (best.overlap === 0 && best.minGap >= goodGapPx) break;
  }
  return best.t;
}
