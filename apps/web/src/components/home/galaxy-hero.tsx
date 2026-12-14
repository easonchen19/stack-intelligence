"use client";

import { BookOpen, Boxes, FileText, Globe, Search, Waypoints, type LucideIcon } from "lucide-react";
import { useEffect, useRef } from "react";
import { PROVIDER_LOGOS, type ProviderLogo, type ProviderLogoKey } from "@/content/provider-logos";
import { cn } from "@/lib/cn";
import {
  angleAt,
  composedStart,
  computeLayout,
  depthStyle,
  orbitPosition,
  ringRadii,
  DECOR_RING_SCALE,
  RING_SCALE,
  seededRandom,
  textFade,
  TILT_RAD,
  type Layout,
  type NodeSpec,
} from "./galaxy-geometry";

/**
 * Animated hero background: capabilities orbiting a stack, with particle
 * bursts, drifting haze, and violet "packets" flowing from the three selected
 * capabilities into the stack. Decorative (aria-hidden). Some capabilities
 * show an example provider's logo; only providers with a verified, active
 * Official MCP Registry server qualify (see src/content/provider-logos.ts),
 * and the hero carries a no-affiliation note.
 *
 * Canvas draws rings, haze, particles and packets; nodes are HTML moved with
 * GPU transforms so icons stay crisp. Pauses off-screen and in hidden tabs;
 * renders one still frame under prefers-reduced-motion.
 */
type GalaxyNode = {
  label: string;
  icon: LucideIcon | ProviderLogoKey;
  ring: number;
  angle: number;
  burst: number;
  selected?: boolean;
  /** Hidden below lg: phones can't fit every node without collisions. */
  wideOnly?: boolean;
};

export const NODES: GalaxyNode[] = [
  { label: "Web search", icon: Search, ring: 1, angle: 200, burst: 54, selected: true },
  { label: "Extraction", icon: FileText, ring: 2, angle: 320, burst: 48, selected: true },
  { label: "Storage", icon: "storage", ring: 3, angle: 60, burst: 42, selected: true },
  { label: "Code", icon: "code", ring: 0, angle: 150, burst: 38 },
  { label: "Git", icon: "git", ring: 0, angle: 30, burst: 29 },
  { label: "Browser", icon: Globe, ring: 0, angle: 262, burst: 38, wideOnly: true },
  { label: "Crawling", icon: Waypoints, ring: 0, angle: 338, burst: 32, wideOnly: true },
  { label: "Academic", icon: BookOpen, ring: 1, angle: 80, burst: 26, wideOnly: true },
  { label: "Data", icon: "data", ring: 1, angle: 330, burst: 35 },
  { label: "Vector search", icon: Boxes, ring: 1, angle: 268, burst: 29, wideOnly: true },
  { label: "Projects", icon: "projects", ring: 2, angle: 140, burst: 26 },
  { label: "Monitoring", icon: "monitoring", ring: 2, angle: 228, burst: 22 },
  { label: "Docs", icon: "docs", ring: 3, angle: 200, burst: 19 },
  { label: "Payments", icon: "payments", ring: 3, angle: 292, burst: 16 },
];

/** Centre tile size in CSS px; keep in step with the tile's classes below. */
export const TILE_SIZE = { narrow: 56, wide: 124 } as const;

/**
 * The nodes shown at a given width, as the HTML below renders them: wide-only
 * nodes appear from lg (1024px); unselected labels only from xl (1280px).
 */
export function nodeSpecs(width: number): (NodeSpec & { selected?: boolean })[] {
  const wide = width >= 1024;
  return NODES.filter((n) => wide || !n.wideOnly).map((n) => ({
    ...n,
    labelVisible: Boolean(n.selected) || width >= 1280,
  }));
}

/** Near-black brand colours would vanish on dark surfaces: draw those in the text colour. */
function logoFill(logo: ProviderLogo): string {
  const [r, g, b] = [0, 2, 4].map((i) => {
    const c = parseInt(logo.hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return luminance < 0.06 ? "currentColor" : `#${logo.hex}`;
}

function NodeGlyph({ icon }: { icon: GalaxyNode["icon"] }) {
  if (typeof icon === "string") {
    const logo = PROVIDER_LOGOS[icon];
    return (
      <svg viewBox="0 0 24 24" className="size-3.5 lg:size-[18px]" fill={logoFill(logo)} data-provider={logo.provider}>
        <path d={logo.path} />
      </svg>
    );
  }
  const Icon = icon;
  return <Icon className="size-3.5 lg:size-4" />;
}

type Particle = { a: number; d: number; size: number; alpha: number; spoke: boolean; phase: number; violet: boolean };

const PARTICLES: Particle[][] = NODES.map((node, i) => {
  const r = seededRandom(1009 + i * 97);
  return Array.from({ length: node.burst }, () => ({
    a: r() * Math.PI * 2,
    d: 10 + r() * (node.selected ? 54 : 42),
    size: 0.8 + r() * 2.6,
    alpha: 0.3 + r() * 0.6,
    spoke: r() < 0.62,
    phase: r() * Math.PI * 2,
    violet: Boolean(node.selected) && r() < 0.18,
  }));
});

const HAZE = [
  { x: 0.62, y: 0.32, r: 0.42, k: 0 },
  { x: 0.84, y: 0.62, r: 0.36, k: 1.7 },
  { x: 0.4, y: 0.7, r: 0.34, k: 3.1 },
  { x: 0.18, y: 0.2, r: 0.3, k: 4.4 },
  { x: 0.95, y: 0.15, r: 0.28, k: 5.6 },
];

type Colors = { ring: string; particle: string; accent: string; haze: string };
type Packet = { node: number; born: number };
type Ping = { node: number; born: number; strong: boolean };

function readColors(): Colors {
  const s = getComputedStyle(document.documentElement);
  const v = (name: string, fallback: string) => s.getPropertyValue(name).trim() || fallback;
  return {
    ring: v("--border-strong", "#868c96"),
    particle: v("--text-subtle", "#5f6672"),
    accent: v("--accent", "#6a3cf0"),
    haze: v("--haze", "rgb(6 8 12 / 0.06)"),
  };
}

export function GalaxyHero({ className }: { className?: string }) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const nodeRefs = useRef<(HTMLDivElement | null)[]>([]);

  useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!wrap || !canvas || !ctx) return;

    const reduceQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    const wideQuery = window.matchMedia("(min-width: 1024px)");
    let colors = readColors();
    let layout: Layout = computeLayout(1, 1);
    // Start at a moment where nothing overlaps; it is also the still frame under reduced motion.
    let elapsed = 0;
    let composed = false;
    const compose = () => {
      const wide = wideQuery.matches;
      elapsed = composedStart(layout, nodeSpecs(layout.width), wide ? TILE_SIZE.wide : TILE_SIZE.narrow);
      composed = true;
    };
    let last = 0;
    let raf = 0;
    let onScreen = true;
    let packets: Packet[] = [];
    let pings: Ping[] = [];
    let nextPacket = 0;
    let nextPing = 0;
    let selectedCursor = 0;
    const selected = NODES.map((n, i) => (n.selected ? i : -1)).filter((i) => i >= 0);
    const others = NODES.map((n, i) => (n.selected ? -1 : i)).filter((i) => i >= 0);
    const rand = seededRandom(7);

    const resize = () => {
      const { width, height } = wrap.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.round(width * dpr));
      canvas.height = Math.max(1, Math.round(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      layout = computeLayout(width, height, wideQuery.matches);
      if (!composed || reduceQuery.matches) compose();
      draw();
    };

    /** Wide-only nodes are hidden below lg, so the canvas skips their bursts and pings too. */
    const shown = (i: number) => wideQuery.matches || !NODES[i]!.wideOnly;
    const positions = () => NODES.map((n) => orbitPosition(layout, n.ring, angleAt(n.angle, n.ring, elapsed)));

    function draw() {
      const L = layout;
      const t = elapsed;
      ctx!.clearRect(0, 0, L.width, L.height);

      // 1. Drifting haze
      // Horizontal cloud streaks: radial gradients stretched into wide ellipses.
      for (const h of HAZE) {
        const x = L.width * (h.x + 0.035 * Math.sin(t / 23 + h.k));
        const y = L.height * (h.y + 0.05 * Math.cos(t / 31 + h.k));
        const r = Math.max(L.width, L.height) * h.r;
        ctx!.save();
        ctx!.translate(x, y);
        ctx!.scale(1.9, 0.62);
        const g = ctx!.createRadialGradient(0, 0, 0, 0, 0, r);
        g.addColorStop(0, colors.haze);
        g.addColorStop(1, "rgba(0,0,0,0)");
        ctx!.fillStyle = g;
        ctx!.fillRect(-r, -r, r * 2, r * 2);
        ctx!.restore();
      }

      // 2. Orbit rings
      ctx!.save();
      ctx!.translate(L.cx, L.cy);
      ctx!.rotate(TILT_RAD);
      ctx!.strokeStyle = colors.ring;
      ctx!.lineWidth = 1;
      RING_SCALE.forEach((_, ring) => {
        const { rx, ry } = ringRadii(L, ring);
        ctx!.globalAlpha = 0.3;
        ctx!.beginPath();
        ctx!.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
        ctx!.stroke();
      });
      DECOR_RING_SCALE.forEach((scale, k) => {
        const rx = L.unit * scale;
        ctx!.globalAlpha = 0.22 - k * 0.05;
        ctx!.beginPath();
        ctx!.ellipse(0, 0, rx, rx * 0.4, 0, 0, Math.PI * 2);
        ctx!.stroke();
      });
      ctx!.restore();
      ctx!.globalAlpha = 1;

      const pos = positions();
      const scaleBase = L.disc / 36;

      // 3. Stack links: dashed violet lines from selected capabilities to the stack
      ctx!.save();
      ctx!.strokeStyle = colors.accent;
      ctx!.lineWidth = 1.25;
      ctx!.setLineDash([4, 6]);
      ctx!.lineDashOffset = -t * 14;
      for (const i of selected) {
        const p = pos[i]!;
        ctx!.globalAlpha = 0.45 * textFade(L, p.x);
        ctx!.beginPath();
        ctx!.moveTo(L.cx, L.cy);
        ctx!.lineTo(p.x, p.y);
        ctx!.stroke();
      }
      ctx!.restore();

      // 4. Particle bursts
      NODES.forEach((node, i) => {
        if (!shown(i)) return;
        const p = pos[i]!;
        const ds = depthStyle(p.depth);
        const fade = textFade(L, p.x) * ds.opacity;
        const s = ds.scale * scaleBase;
        const spin = t * (i % 2 ? 0.05 : -0.04);
        const inner = (L.disc / 2) * ds.scale + 2;
        for (const q of PARTICLES[i]!) {
          const ang = q.a + spin;
          const dist = inner + q.d * s * (1 + 0.09 * Math.sin(t * 0.8 + q.phase));
          const px = p.x + Math.cos(ang) * dist;
          const py = p.y + Math.sin(ang) * dist;
          if (q.spoke) {
            ctx!.globalAlpha = 0.2 * fade;
            ctx!.strokeStyle = colors.particle;
            ctx!.lineWidth = 0.8;
            ctx!.beginPath();
            ctx!.moveTo(p.x + Math.cos(ang) * inner, p.y + Math.sin(ang) * inner);
            ctx!.lineTo(px, py);
            ctx!.stroke();
          }
          ctx!.globalAlpha = q.alpha * fade;
          ctx!.fillStyle = q.violet ? colors.accent : colors.particle;
          ctx!.beginPath();
          ctx!.arc(px, py, q.size * s, 0, Math.PI * 2);
          ctx!.fill();
        }
      });

      // 5. Pings (expanding rings) and packets flowing into the stack
      for (const ping of pings) {
        const age = t - ping.born;
        const p = pos[ping.node]!;
        const u = age / 1.4;
        ctx!.globalAlpha = (ping.strong ? 0.7 : 0.4) * (1 - u) * textFade(L, p.x);
        ctx!.strokeStyle = colors.accent;
        ctx!.lineWidth = 1.2;
        ctx!.beginPath();
        ctx!.arc(p.x, p.y, (L.disc / 2) * (1 + u * 1.3), 0, Math.PI * 2);
        ctx!.stroke();
      }
      for (const pk of packets) {
        const u = Math.min(1, (t - pk.born) / 1.8);
        const e = u * u * (3 - 2 * u);
        const p = pos[pk.node]!;
        for (let k = 0; k < 4; k++) {
          const ek = Math.max(0, e - k * 0.035);
          const x = p.x + (L.cx - p.x) * ek;
          const y = p.y + (L.cy - p.y) * ek;
          ctx!.globalAlpha = (0.9 - k * 0.22) * Math.min(1, (1 - u) * 6) * textFade(L, x);
          ctx!.fillStyle = colors.accent;
          ctx!.beginPath();
          ctx!.arc(x, y, 2.6 - k * 0.45, 0, Math.PI * 2);
          ctx!.fill();
        }
      }
      ctx!.globalAlpha = 1;

      // 6. Move HTML nodes (depth: back nodes pass behind the stack tile)
      NODES.forEach((_, i) => {
        const el = nodeRefs.current[i];
        if (!el) return;
        const p = pos[i]!;
        const ds = depthStyle(p.depth);
        const half = el.offsetWidth / 2;
        el.style.transform = `translate3d(${(p.x - half).toFixed(1)}px, ${(p.y - half).toFixed(1)}px, 0) scale(${ds.scale.toFixed(3)})`;
        el.style.opacity = (ds.opacity * textFade(L, p.x, 0)).toFixed(3);
        el.style.zIndex = p.depth < 0 ? "10" : "30";
      });
      wrap!.dataset.ready = "true";
    }

    function step(now: number) {
      const dt = last ? Math.min((now - last) / 1000, 0.05) : 0;
      last = now;
      elapsed += dt;
      const t = elapsed;
      if (t >= nextPacket) {
        packets.push({ node: selected[selectedCursor++ % selected.length]!, born: t });
        pings.push({ node: packets[packets.length - 1]!.node, born: t, strong: true });
        nextPacket = t + 0.9 + rand() * 0.5;
      }
      if (t >= nextPing) {
        const pool = others.filter(shown);
        pings.push({ node: pool[Math.floor(rand() * pool.length)]!, born: t, strong: false });
        nextPing = t + 0.7 + rand() * 0.8;
      }
      packets = packets.filter((p) => t - p.born < 1.8);
      pings = pings.filter((p) => t - p.born < 1.4);
      draw();
      raf = requestAnimationFrame(step);
    }

    const start = () => {
      if (raf || reduceQuery.matches || !onScreen || document.hidden) return;
      last = 0;
      raf = requestAnimationFrame(step);
    };
    const stop = () => {
      cancelAnimationFrame(raf);
      raf = 0;
    };

    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(wrap);
    const intersection = new IntersectionObserver(([entry]) => {
      onScreen = Boolean(entry?.isIntersecting);
      if (onScreen) start();
      else stop();
    });
    intersection.observe(wrap);
    const themeObserver = new MutationObserver(() => {
      colors = readColors();
      draw();
    });
    themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    const onVisibility = () => (document.hidden ? stop() : start());
    document.addEventListener("visibilitychange", onVisibility);
    const onReduce = () => {
      stop();
      packets = [];
      pings = [];
      if (reduceQuery.matches) compose();
      draw();
      start();
    };
    reduceQuery.addEventListener("change", onReduce);
    wideQuery.addEventListener("change", resize);

    resize();
    start();
    return () => {
      stop();
      resizeObserver.disconnect();
      intersection.disconnect();
      themeObserver.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      reduceQuery.removeEventListener("change", onReduce);
      wideQuery.removeEventListener("change", resize);
    };
  }, []);

  return (
    <div ref={wrapRef} aria-hidden data-testid="galaxy" className={cn("relative isolate overflow-hidden", className)}>
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />
      {NODES.map((node, i) => {
        return (
          <div
            key={node.label}
            ref={(el) => {
              nodeRefs.current[i] = el;
            }}
            data-galaxy-node
            className={cn(
              "pointer-events-none absolute left-0 top-0 transition-opacity duration-700 will-change-transform",
              node.wideOnly && "hidden lg:block",
            )}
            style={{ opacity: 0 }}
          >
            <span
              className={cn(
                "flex size-7 items-center justify-center rounded-full border bg-surface shadow-[0_1px_3px_rgb(6_8_12/0.08)] lg:size-9",
                node.selected ? "border-accent text-accent-text" : "border-border text-text-muted",
              )}
            >
              <NodeGlyph icon={node.icon} />
            </span>
            <span
              className={cn(
                "absolute left-1/2 top-full mt-1 -translate-x-1/2 whitespace-nowrap text-[10px] lg:text-[11px]",
                node.selected ? "font-semibold text-text" : "hidden text-text-subtle xl:block",
              )}
            >
              {node.label}
            </span>
          </div>
        );
      })}
      {/* The stack: positioned by CSS so it shows on first paint, even before JS. */}
      <div className="absolute left-1/2 top-[52%] z-20 flex size-14 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-[14px] border border-border bg-surface shadow-[0_12px_32px_-8px_rgb(6_8_12/0.18)] lg:left-[70%] lg:top-1/2 lg:size-[124px] lg:rounded-[28px]">
        <svg viewBox="0 0 20 20" className="size-7 text-accent lg:size-16" fill="currentColor" aria-hidden>
          <rect x="2" y="3" width="16" height="3.5" rx="1.25" />
          <rect x="2" y="8.25" width="11.5" height="3.5" rx="1.25" opacity=".72" />
          <rect x="2" y="13.5" width="7" height="3.5" rx="1.25" opacity=".46" />
        </svg>
      </div>
    </div>
  );
}
