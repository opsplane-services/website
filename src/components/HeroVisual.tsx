'use client';

import { useCallback, useEffect, useRef } from 'react';
import {
  AlertTriangle,
  BellRing,
  Flag,
  KeyRound,
  MessagesSquare,
  Network,
  Repeat,
  Shield,
  type LucideIcon,
} from 'lucide-react';
import { content } from '@/lib/content';

// Hero illustration: eight separate, tangled tools snap together into one block
// around the visitor's business logic. It plays once when it scrolls into view,
// stays still afterwards, and replays on click. With reduced motion switched on
// only the finished block is shown.

const ACCENT = '#FF5A1F';
const TILE = 166; // tile size, in viewBox units
const STEP = 172; // distance between tile centres once assembled
const CENTRE = 300;
const LOOSE = 0.66; // tile scale while tangled
const DURATION = 4600; // ms

type ToolId = keyof typeof content.hero.visual.tools;

interface Tool {
  id: ToolId;
  icon: LucideIcon;
  /** Column and row in the assembled block, relative to the centre tile. */
  cell: [number, number];
  /** Position and tilt while tangled. */
  from: [number, number, number];
}

const tools: Tool[] = [
  { id: 'gateway', icon: Network, cell: [-1, -1], from: [210, 92, -9] },
  { id: 'flags', icon: Flag, cell: [0, -1], from: [478, 120, 12] },
  { id: 'ai', icon: MessagesSquare, cell: [1, -1], from: [520, 330, -7] },
  { id: 'security', icon: Shield, cell: [-1, 0], from: [84, 236, 10] },
  { id: 'oncall', icon: BellRing, cell: [1, 0], from: [352, 520, 8] },
  { id: 'secrets', icon: KeyRound, cell: [-1, 1], from: [330, 214, -13] },
  { id: 'workflows', icon: Repeat, cell: [0, 1], from: [108, 452, -11] },
  { id: 'incidents', icon: AlertTriangle, cell: [1, 1], from: [505, 500, 14] },
];

// Seeded, so the server and the browser render the same tangle.
let seed = 77;
const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

const phases = tools.map(() => random() * 6);

// One wire per pair of tiles, the centre tile (index 8) included.
const wires = tools.flatMap((_, a) =>
  Array.from({ length: tools.length - a }, (_, k) => ({
    a,
    b: a + 1 + k,
    bend: Array.from({ length: 4 }, () => (random() - 0.5) * 420),
  })),
);

const clamp = (x: number) => Math.min(1, Math.max(0, x));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
// Lands with a small overshoot, so the tiles feel like they click into place.
const settle = (t: number) => 1 + 2.15 * (t - 1) ** 3 + 1.15 * (t - 1) ** 2;

/** Every animated attribute at `t` milliseconds. */
function frame(t: number) {
  const s = t / 1000;

  const points = tools.map(({ cell, from }, i) => {
    const progress = clamp((t - 1900 - i * 75) / 1250);
    const m = progress === 0 ? 0 : settle(ease(progress));
    const drift = 1 - progress;
    const lit = ease(clamp((t - 3650 - Math.hypot(...cell) * 170) / 650));
    const x = mix(from[0] + Math.sin(s * 1.5 + phases[i]) * 7 * drift, CENTRE + cell[0] * STEP, m);
    const y = mix(from[1] + Math.cos(s * 1.3 + phases[i]) * 7 * drift, CENTRE + cell[1] * STEP, m);
    const tilt = mix(from[2] + Math.sin(s + phases[i]) * 2 * drift, 0, m);
    return {
      x,
      y,
      progress,
      transform: `translate(${x.toFixed(2)} ${y.toFixed(2)}) rotate(${tilt.toFixed(2)}) scale(${mix(LOOSE, 1, m).toFixed(3)})`,
      lit: lit.toFixed(3),
      edge: mix(0.75, 0.28, lit).toFixed(3),
    };
  });

  const glow = ease(clamp((t - 3400) / 550));
  const pulse = 1 + 0.045 * Math.sin(Math.PI * clamp((t - 3400) / 650));
  const coreScale = mix(LOOSE, 1, ease(clamp((t - 2300) / 1100))) * pulse;

  const ends = [...points, { x: CENTRE, y: CENTRE, progress: clamp((t - 2100) / 1300) }];
  const paths = wires.map(({ a, b, bend }) => {
    const p = ends[a];
    const q = ends[b];
    const slack = (1 - Math.max(p.progress, q.progress)) ** 1.5;
    const n = (v: number) => v.toFixed(1);
    return {
      opacity: (slack * 0.55).toFixed(3),
      d:
        `M${n(p.x)} ${n(p.y)}` +
        `C${n(mix(p.x, q.x, 0.3) + bend[0] * slack)} ${n(mix(p.y, q.y, 0.3) + bend[1] * slack)}` +
        ` ${n(mix(p.x, q.x, 0.7) + bend[2] * slack)} ${n(mix(p.y, q.y, 0.7) + bend[3] * slack)}` +
        ` ${n(q.x)} ${n(q.y)}`,
    };
  });

  return {
    points,
    paths,
    glow: glow.toFixed(3),
    coreFill: mix(0.8, 1, glow).toFixed(3),
    core: `translate(${CENTRE} ${CENTRE}) scale(${coreScale.toFixed(3)})`,
  };
}

const start = frame(0);
const square = { x: -TILE / 2, y: -TILE / 2, width: TILE, height: TILE };

export function HeroVisual({ className }: { className?: string }) {
  const svg = useRef<SVGSVGElement>(null);
  const raf = useRef(0);

  // Writes straight to the DOM: re-rendering React on every frame would be waste.
  const draw = useCallback((t: number) => {
    const root = svg.current;
    if (!root) return;
    const f = frame(t);
    const all = (name: string) => root.querySelectorAll(`[data-part="${name}"]`);
    all('tile').forEach((el, i) => el.setAttribute('transform', f.points[i].transform));
    all('lit').forEach((el, i) => el.setAttribute('opacity', f.points[i].lit));
    all('edge').forEach((el, i) => el.setAttribute('opacity', f.points[i].edge));
    all('wire').forEach((el, i) => {
      el.setAttribute('opacity', f.paths[i].opacity);
      el.setAttribute('d', f.paths[i].d);
    });
    all('halo').forEach((el) => el.setAttribute('opacity', f.glow));
    all('core').forEach((el) => el.setAttribute('transform', f.core));
    all('core-fill').forEach((el) => el.setAttribute('opacity', f.coreFill));
  }, []);

  const play = useCallback(() => {
    cancelAnimationFrame(raf.current);
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      draw(DURATION);
      return;
    }
    let began: number | undefined;
    const tick = (now: number) => {
      began ??= now;
      const t = Math.min(now - began, DURATION);
      draw(t);
      if (t < DURATION) raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
  }, [draw]);

  useEffect(() => {
    const root = svg.current;
    if (!root) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      draw(DURATION);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        observer.disconnect();
        play();
      },
      { threshold: 0.35 },
    );
    observer.observe(root);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(raf.current);
    };
  }, [draw, play]);

  return (
    <div className={className}>
      <svg
        ref={svg}
        viewBox="0 0 600 600"
        role="img"
        aria-label={content.hero.visual.alt}
        onClick={play}
        className="block h-auto w-full cursor-pointer select-none overflow-visible text-foreground"
      >
        <defs>
          <radialGradient id="hero-halo" gradientUnits="userSpaceOnUse" cx={CENTRE} cy={CENTRE} r={330}>
            <stop offset="0" stopColor={ACCENT} stopOpacity={0.5} />
            <stop offset="0.45" stopColor={ACCENT} stopOpacity={0.26} />
            <stop offset="0.8" stopColor={ACCENT} stopOpacity={0.06} />
            <stop offset="1" stopColor={ACCENT} stopOpacity={0} />
          </radialGradient>
          {/* Each tile is lit from where the centre tile sits relative to it. */}
          {tools.map(({ id, cell }) => (
            <radialGradient
              key={id}
              id={`hero-lit-${id}`}
              gradientUnits="userSpaceOnUse"
              cx={-cell[0] * STEP}
              cy={-cell[1] * STEP}
              r={300}
            >
              <stop offset="0.2" stopColor={ACCENT} stopOpacity={0.5} />
              <stop offset="0.55" stopColor={ACCENT} stopOpacity={0.17} />
              <stop offset="1" stopColor={ACCENT} stopOpacity={0} />
            </radialGradient>
          ))}
        </defs>

        <rect data-part="halo" x={-30} y={-30} width={660} height={660} fill="url(#hero-halo)" opacity={start.glow} />

        <g fill="none" stroke="currentColor" strokeWidth={1.5}>
          {start.paths.map((path, i) => (
            <path key={i} data-part="wire" d={path.d} opacity={path.opacity} />
          ))}
        </g>

        <g data-part="core" transform={start.core}>
          <rect {...square} className="fill-background" />
          <rect {...square} data-part="core-fill" fill={ACCENT} opacity={start.coreFill} />
          <text textAnchor="middle" fill="#1A0800" fontSize={25} fontWeight={600} letterSpacing="-0.01em">
            {content.hero.visual.core.map((line, i) => (
              <tspan key={line} x={0} y={-21 + i * 30}>
                {line}
              </tspan>
            ))}
          </text>
        </g>

        {tools.map(({ id, icon: Icon }, i) => (
          <g key={id} data-part="tile" transform={start.points[i].transform}>
            <rect {...square} className="fill-background" />
            <rect {...square} data-part="lit" fill={`url(#hero-lit-${id})`} opacity={start.points[i].lit} />
            <rect
              {...square}
              data-part="edge"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.5}
              opacity={start.points[i].edge}
            />
            <Icon x={-20} y={-44} width={40} height={40} strokeWidth={1.5} />
            <text y={37} textAnchor="middle" fill="currentColor" fontSize={23} fontWeight={600} letterSpacing="-0.01em">
              {content.hero.visual.tools[id]}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
}
