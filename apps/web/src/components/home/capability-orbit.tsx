import {
  BookOpen,
  Code2,
  Database,
  FileText,
  Globe,
  MessageSquare,
  Search,
  Table2,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/cn";

/**
 * Decorative hero graphic: capabilities orbiting a stack. The three violet
 * links show a composed stack (search + extraction + storage). Purely
 * illustrative: no providers, no logos, no numbers. Hidden from assistive tech.
 */
const W = 640;
const H = 520;
const CX = 330;
const CY = 262;
const TILT = (-9 * Math.PI) / 180;
const RINGS = [
  { rx: 300, ry: 150 },
  { rx: 222, ry: 106 },
  { rx: 146, ry: 66 },
];

type Node = { label: string; icon: LucideIcon; ring: number; angle: number; selected?: boolean };
const NODES: Node[] = [
  { label: "Web search", icon: Search, ring: 1, angle: 205, selected: true },
  { label: "Extraction", icon: FileText, ring: 1, angle: 318, selected: true },
  { label: "Storage", icon: Database, ring: 2, angle: 40, selected: true },
  { label: "Code", icon: Code2, ring: 0, angle: 150 },
  { label: "Browser", icon: Globe, ring: 0, angle: 262 },
  { label: "Academic", icon: BookOpen, ring: 0, angle: 22 },
  { label: "Data", icon: Table2, ring: 0, angle: 330 },
  { label: "Messaging", icon: MessageSquare, ring: 1, angle: 115 },
];

/** Small deterministic PRNG so server and client render identical dots. */
function rng(seed: number) {
  let t = seed >>> 0;
  return () => {
    t = (t + 0x6d2b79f5) >>> 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

function place(ring: number, angleDeg: number) {
  const { rx, ry } = RINGS[ring]!;
  const a = (angleDeg * Math.PI) / 180;
  const x = rx * Math.cos(a);
  const y = ry * Math.sin(a);
  return {
    x: CX + x * Math.cos(TILT) - y * Math.sin(TILT),
    y: CY + x * Math.sin(TILT) + y * Math.cos(TILT),
  };
}

function Cluster({ x, y, seed, selected }: { x: number; y: number; seed: number; selected?: boolean }) {
  const r = rng(seed);
  const dots = Array.from({ length: 14 }, () => {
    const a = r() * Math.PI * 2;
    const d = 24 + r() * 26;
    return { x: x + Math.cos(a) * d, y: y + Math.sin(a) * d, s: 1 + r() * 2.2, o: 0.25 + r() * 0.55, link: r() < 0.45 };
  });
  return (
    <g>
      {dots.map((p, i) =>
        p.link ? (
          <line key={`l${i}`} x1={x} y1={y} x2={p.x} y2={p.y} stroke="var(--text-subtle)" strokeOpacity={0.22} />
        ) : null,
      )}
      {dots.map((p, i) => (
        <circle
          key={`d${i}`}
          cx={p.x}
          cy={p.y}
          r={p.s}
          fill={selected && i % 4 === 0 ? "var(--accent)" : "var(--text-subtle)"}
          fillOpacity={p.o}
        />
      ))}
    </g>
  );
}

export function CapabilityOrbit({ className }: { className?: string }) {
  const nodes = NODES.map((n, i) => ({ ...n, ...place(n.ring, n.angle), seed: 97 + i * 31 }));
  return (
    <div
      aria-hidden
      // closest-side sizing fades the haze out fully inside the box: no hard edges.
      className={cn("relative bg-[radial-gradient(closest-side,var(--haze),transparent)]", className)}
    >
      <svg viewBox={`0 0 ${W} ${H}`} className="relative h-full w-full" preserveAspectRatio="xMidYMid meet">
        <defs>
          <filter id="orbit-tile-shadow" x="-40%" y="-40%" width="180%" height="180%">
            <feDropShadow dx="0" dy="10" stdDeviation="14" floodColor="var(--text)" floodOpacity="0.12" />
          </filter>
        </defs>
        <g transform={`rotate(-9 ${CX} ${CY})`}>
          {RINGS.map((ring, i) => (
            <ellipse
              key={i}
              cx={CX}
              cy={CY}
              rx={ring.rx}
              ry={ring.ry}
              fill="none"
              stroke="var(--text-subtle)"
              strokeOpacity={0.18}
            />
          ))}
        </g>
        {nodes
          .filter((n) => n.selected)
          .map((n) => (
            <line
              key={`link-${n.label}`}
              x1={CX}
              y1={CY}
              x2={n.x}
              y2={n.y}
              stroke="var(--accent)"
              strokeOpacity={0.55}
              strokeWidth={1.5}
              strokeDasharray="4 5"
              className="si-orbit-link"
            />
          ))}
        {nodes.map((n) => (
          <Cluster key={`c-${n.label}`} x={n.x} y={n.y} seed={n.seed} selected={n.selected} />
        ))}
        {nodes.map((n) => {
          const Icon = n.icon;
          return (
            <g key={n.label}>
              <circle
                cx={n.x}
                cy={n.y}
                r={18}
                fill="var(--surface)"
                stroke={n.selected ? "var(--accent)" : "var(--border-strong)"}
                strokeOpacity={n.selected ? 0.9 : 0.35}
                strokeWidth={n.selected ? 1.5 : 1}
              />
              <Icon
                x={n.x - 8}
                y={n.y - 8}
                width={16}
                height={16}
                stroke={n.selected ? "var(--accent-text)" : "var(--text-muted)"}
              />
              <text
                x={n.x}
                y={n.y + 34}
                textAnchor="middle"
                fontSize={11}
                fill={n.selected ? "var(--text)" : "var(--text-subtle)"}
                fontWeight={n.selected ? 600 : 400}
                stroke="var(--canvas)"
                strokeWidth={4}
                strokeLinejoin="round"
                paintOrder="stroke"
              >
                {n.label}
              </text>
            </g>
          );
        })}
        <g filter="url(#orbit-tile-shadow)">
          <rect x={CX - 54} y={CY - 54} width={108} height={108} rx={22} fill="var(--surface)" stroke="var(--border)" />
        </g>
        <g transform={`translate(${CX - 30} ${CY - 30}) scale(3)`} fill="var(--accent)">
          <rect x="2" y="3" width="16" height="3.5" rx="1.25" />
          <rect x="2" y="8.25" width="11.5" height="3.5" rx="1.25" opacity=".72" />
          <rect x="2" y="13.5" width="7" height="3.5" rx="1.25" opacity=".46" />
        </g>
      </svg>
    </div>
  );
}
