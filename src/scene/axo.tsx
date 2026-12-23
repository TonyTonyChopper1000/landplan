// The same model as a flat drawing: used when WebGL is missing, and wherever a still picture is enough.
import { useMemo } from 'react';
import { materials, roomsDark, roomsLight, themes, type RoomTone, type ThemeName } from '@/theme/tokens';
import type { Layout } from '@/engine/types';
import { shell } from '@/house/geom';
import { houseBoxes, type MeshBox } from '@/house/mesh';
import type { HousePlan } from '@/house/types';

const C = Math.cos(Math.PI / 6);
const Sn = Math.sin(Math.PI / 6);
/** Isometric from the front-left corner: x runs right and down, y runs right and up. */
const iso = (x: number, y: number, z: number): [number, number] => [(x + y) * C, (x - y) * Sn - z];
const poly = (p: [number, number][]) => p.map((q) => q.map((v) => v.toFixed(3)).join(',')).join(' ');

const shade = (hex: string, k: number) =>
  `#${[1, 3, 5]
    .map((i) =>
      Math.max(0, Math.min(255, Math.round(parseInt(hex.slice(i, i + 2), 16) * k)))
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;

function boxFaces(b: MeshBox, z0: number, h: number, colour: string) {
  const { x, y } = b;
  const X = x + b.w;
  const Y = y + b.d;
  const z = z0 + b.z;
  const Z = z + h;
  return [
    { pts: [iso(x, y, z), iso(X, y, z), iso(X, y, Z), iso(x, y, Z)], fill: shade(colour, 0.86) },
    { pts: [iso(X, y, z), iso(X, Y, z), iso(X, Y, Z), iso(X, y, Z)], fill: shade(colour, 0.74) },
    { pts: [iso(x, y, Z), iso(X, y, Z), iso(X, Y, Z), iso(x, Y, Z)], fill: colour },
  ] as { pts: [number, number][]; fill: string }[];
}

export function HouseAxo({
  plan,
  theme,
  lift = 1,
  className,
}: {
  plan: HousePlan;
  theme: ThemeName;
  lift?: number;
  className?: string;
}) {
  const { faces, box } = useMemo(() => {
    const m = materials[theme];
    const rooms = theme === 'light' ? roomsLight : roomsDark;
    const S = shell(plan);
    const all: { pts: [number, number][]; fill: string }[] = [];
    plan.floors.forEach((_, l) => {
      const z0 = l * (plan.floorHeight + lift * 2.6);
      const bs = houseBoxes(plan).filter((b) => b.level === l && b.kind !== 'parapet' && b.kind !== 'glass');
      // Near walls are cut low so the rooms can be seen; the rest are cut at 1.3 m.
      const cut = (b: MeshBox) => {
        if (b.kind !== 'wall' && b.kind !== 'door' && b.kind !== 'frame') return b.h;
        const near = b.y + b.d / 2 < S.y0 + 0.02 || b.x + b.w / 2 > S.x1 - 0.02;
        const top = near ? 0.25 : 1.3;
        return Math.max(0, Math.min(b.h, top - b.z));
      };
      const flat = bs.filter((b) => b.kind === 'slab' || b.kind === 'floor');
      const rest = bs
        .filter((b) => b.kind !== 'slab' && b.kind !== 'floor')
        .sort((p, q) => p.x + p.w / 2 - (p.y + p.d / 2) - (q.x + q.w / 2 - (q.y + q.d / 2)) || p.z - q.z);
      const col = (b: MeshBox) =>
        b.kind === 'floor'
          ? b.tone === 2
            ? m.soft
            : rooms[(b.roomKind ?? 'hall') as RoomTone]
          : b.kind === 'soft'
            ? b.tone
              ? m.fixture
              : m.soft
            : b.kind === 'rail'
              ? m.wall
              : b.kind === 'plant'
                ? m.tree
                : b.kind === 'parapet'
                  ? m.wall
                  : b.kind === 'glass'
                    ? m.glass
                    : m[b.kind];
      for (const b of [...flat, ...rest]) {
        const h = cut(b);
        if (h > 0.002) all.push(...boxFaces(b, z0, h, col(b)));
      }
    });
    const xs = all.flatMap((q) => q.pts.map((p) => p[0]));
    const ys = all.flatMap((q) => q.pts.map((p) => p[1]));
    const x0 = Math.min(...xs) - 0.4;
    const y0 = Math.min(...ys) - 0.4;
    return { faces: all, box: `${x0} ${y0} ${Math.max(...xs) - x0 + 0.4} ${Math.max(...ys) - y0 + 0.4}` };
  }, [plan, theme, lift]);
  return (
    <svg
      viewBox={box}
      className={className}
      role="img"
      aria-label="Cutaway drawing of the house, floor by floor"
    >
      {faces.map((q, i) => (
        <polygon
          key={i}
          points={poly(q.pts)}
          fill={q.fill}
          stroke={themes[theme].muted}
          strokeWidth={0.012}
          strokeLinejoin="round"
        />
      ))}
    </svg>
  );
}

/** The layout as a plain plan, with one plot picked out. Clickable. */
export function SitePlan({
  layout,
  selected,
  onPick,
  className,
  zoom,
}: {
  layout: Layout;
  selected?: number | null;
  onPick?: (no: number) => void;
  className?: string;
  /** Zoom to the selected plot. */ zoom?: boolean;
}) {
  const sel = layout.plots.find((p) => p.no === selected);
  const pts =
    zoom && sel
      ? layout.plots
          .filter((p) => Math.hypot(p.centroid.x - sel.centroid.x, p.centroid.y - sel.centroid.y) < 30)
          .flatMap((p) => p.region.flat())
      : layout.parcel;
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  const pad = 4;
  const vb = [
    Math.min(...xs) - pad,
    -Math.max(...ys) - pad,
    Math.max(...xs) - Math.min(...xs) + pad * 2,
    Math.max(...ys) - Math.min(...ys) + pad * 2,
  ];
  const d = (r: { x: number; y: number }[]) =>
    r.map((q, i) => `${i ? 'L' : 'M'}${q.x.toFixed(2)} ${(-q.y).toFixed(2)}`).join('') + 'Z';
  return (
    <svg viewBox={vb.join(' ')} className={className} role="group" aria-label="Site plan">
      <path d={d(layout.parcel)} fill="var(--road)" stroke="var(--ink)" strokeWidth={0.5} />
      {layout.open.map((o) => (
        <path key={o.id} d={o.region.map(d).join('')} fill={`var(--${o.use})`} fillRule="evenodd" />
      ))}
      {layout.plots.map((p) => {
        const on = p.no === selected;
        return (
          <g
            key={p.no}
            role={onPick ? 'button' : undefined}
            tabIndex={onPick ? 0 : undefined}
            aria-label={
              onPick
                ? `Plot ${p.no}, ${p.width.toFixed(1)} by ${p.depth.toFixed(1)} metres, facing ${p.facing}`
                : undefined
            }
            aria-pressed={onPick ? on : undefined}
            onClick={onPick && (() => onPick(p.no))}
            onKeyDown={
              onPick && ((e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onPick(p.no)))
            }
            className={onPick ? 'cursor-pointer' : undefined}
          >
            <path
              d={p.region.map(d).join('')}
              fill={on ? 'var(--tint)' : 'var(--paper)'}
              stroke="var(--road-edge)"
              strokeWidth={0.25}
            />
            <text
              x={p.centroid.x}
              y={-p.centroid.y}
              fontSize={3.2}
              textAnchor="middle"
              dominantBaseline="central"
              fill="var(--ink)"
              className="num"
            >
              {p.no}
            </text>
          </g>
        );
      })}
      {sel && (
        <g pointerEvents="none">
          <path d={sel.region.map(d).join('')} fill="none" stroke="var(--halo)" strokeWidth={2} />
          <path d={sel.region.map(d).join('')} fill="none" stroke="var(--select)" strokeWidth={0.9} />
        </g>
      )}
    </svg>
  );
}
