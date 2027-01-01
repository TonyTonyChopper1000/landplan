import { memo, useId } from 'react';
import { regionToPath, polyToPath, rotate, type Poly, type Pt, type Region } from '@/engine/geometry';
import type { Constraint, Layout, Plot } from '@/engine/types';
import { apartmentKpis } from '@/engine/towers';
import { toWorld } from '@/house/geom';
import type { HouseRecord } from '@/house/types';
import { drawingOf, labelSpot, numbersAt, upright } from '@/engine/drawing';
import { area as fmtArea } from '@/lib/format';
import { useUi } from '@/state/ui';
import { OPEN_FILL, OPEN_LABEL, plotFill, plotLine } from './style';

/** `s` is pixels per metre; hatching keeps the same weight on screen at every zoom. */
export function Defs({ s = 2 }: { s?: number }) {
  return (
    <defs>
      <pattern
        id="hatch-mort"
        width="6"
        height="6"
        patternUnits="userSpaceOnUse"
        patternTransform={`rotate(45) scale(${1.2 / s})`}
      >
        <line x1="0" y1="0" x2="0" y2="6" stroke="var(--mortgage)" strokeOpacity="0.8" strokeWidth="1" />
      </pattern>
      <pattern
        id="hatch-buffer"
        width="7"
        height="7"
        patternUnits="userSpaceOnUse"
        patternTransform={`rotate(-35) scale(${1.2 / s})`}
      >
        <line x1="0" y1="0" x2="0" y2="7" stroke="var(--buffer)" strokeWidth="1.1" />
      </pattern>
      <marker
        id="dim-arrow"
        viewBox="0 0 10 10"
        refX="5"
        refY="5"
        markerWidth="7"
        markerHeight="7"
        orient="auto-start-reverse"
      >
        <path d="M0 2 10 5 0 8z" fill="var(--action)" />
      </marker>
    </defs>
  );
}

const still = { vectorEffect: 'non-scaling-stroke' as const };

/** Land, kerbs and block outlines. Lines get heavier from plot to block to boundary. */
export const ParcelLayer = memo(function ParcelLayer({ layout }: { layout: Layout }) {
  const d = drawingOf(layout);
  const id = `site-${useId().replace(/:/g, '')}`;
  const blocks = regionToPath(d.blocks);
  return (
    <g>
      <clipPath id={id}>
        <path d={polyToPath(layout.parcel)} />
      </clipPath>
      <path className="land" d={polyToPath(layout.parcel)} fill="var(--road)" />
      <g clipPath={`url(#${id})`}>
        <path className="kerb" d={blocks} fill="none" stroke="var(--road-edge)" strokeWidth={3.6} />
        <path className="verge" d={blocks} fill="none" stroke="var(--paper)" strokeWidth={3} />
      </g>
      {layout.params.roads.boundary > 0 && (
        <path
          d={regionToPath(layout.inset)}
          fill="none"
          stroke="var(--road-edge)"
          strokeDasharray="6 4"
          strokeWidth={1}
          {...still}
        />
      )}
    </g>
  );
});

/** Drawn over the plots, so shared plot lines never thin out the block outline or the boundary. */
export const OutlineLayer = memo(function OutlineLayer({ layout }: { layout: Layout }) {
  const d = drawingOf(layout);
  return (
    <g fill="none" stroke="var(--ink)" strokeLinejoin="round" pointerEvents="none">
      <path d={regionToPath(d.blocks)} strokeWidth={1.1} strokeOpacity={0.65} {...still} />
      <path d={polyToPath(layout.parcel)} strokeWidth={2.6} {...still} />
    </g>
  );
});

export const ConstraintLayer = memo(function ConstraintLayer({
  layout,
  constraints,
}: {
  layout: Layout;
  constraints: Constraint[];
}) {
  return (
    <g>
      {layout.buffers.map((b) => (
        <g key={b.id}>
          <path
            d={regionToPath(b.region)}
            fill="url(#hatch-buffer)"
            stroke="var(--buffer)"
            strokeWidth={1.2}
            strokeDasharray="3 3"
            vectorEffect="non-scaling-stroke"
          />
        </g>
      ))}
      {constraints.map((c) => {
        if (c.kind === 'lake' && c.pts.length >= 3)
          return (
            <g key={c.id}>
              <clipPath id={`lake-${c.id}`}>
                <path d={polyToPath(c.pts)} />
              </clipPath>
              <path d={polyToPath(c.pts)} fill="var(--water)" />
              <g clipPath={`url(#lake-${c.id})`} fill="none" stroke="var(--paper)">
                {[26, 14].map((w) => (
                  <path key={w} d={polyToPath(c.pts)} strokeOpacity={0.22} strokeWidth={w} {...still} />
                ))}
              </g>
              <path d={polyToPath(c.pts)} fill="none" stroke="var(--info)" strokeWidth={1.4} {...still} />
            </g>
          );
        if (c.kind === 'heritage' && c.pts[0])
          return (
            <g key={c.id}>
              <circle
                cx={c.pts[0].x}
                cy={-c.pts[0].y}
                r={200}
                fill="none"
                stroke="var(--band-3)"
                strokeDasharray="8 6"
                strokeWidth={1}
                vectorEffect="non-scaling-stroke"
              />
              <circle cx={c.pts[0].x} cy={-c.pts[0].y} r={4} fill="var(--band-3)" />
            </g>
          );
        const color = c.kind === 'ht' ? 'var(--band-1)' : c.kind === 'rail' ? 'var(--muted)' : 'var(--info)';
        return (
          <polyline
            key={c.id}
            points={c.pts.map((q) => `${q.x},${-q.y}`).join(' ')}
            fill="none"
            stroke={color}
            strokeWidth={c.kind === 'rail' ? 3 : 2}
            strokeDasharray={c.kind === 'ht' ? '10 4 2 4' : c.kind === 'rail' ? '2 6' : undefined}
            vectorEffect="non-scaling-stroke"
          />
        );
      })}
    </g>
  );
});

export const RoadsLayer = memo(function RoadsLayer({ layout, genKey }: { layout: Layout; genKey: number }) {
  return (
    <g key={genKey}>
      {layout.roadRuns.map((r) => (
        <g key={r.id}>
          <line
            x1={r.a.x}
            y1={-r.a.y}
            x2={r.b.x}
            y2={-r.b.y}
            stroke="var(--line-strong)"
            strokeWidth={0.9}
            strokeDasharray="14 5 3 5"
            vectorEffect="non-scaling-stroke"
          />
          <line
            className="road-draw"
            pathLength={1}
            x1={r.a.x}
            y1={-r.a.y}
            x2={r.b.x}
            y2={-r.b.y}
            stroke="var(--road-edge)"
            strokeWidth={2}
            vectorEffect="non-scaling-stroke"
          />
        </g>
      ))}
      {layout.splays.length > 0 && (
        <path d={regionToPath(layout.splays)} fill="var(--road-edge)" fillOpacity={0.3} />
      )}
    </g>
  );
});

export const OpenLayer = memo(function OpenLayer({ layout, genKey }: { layout: Layout; genKey: number }) {
  return (
    <g key={genKey} className="block-in">
      {layout.open.map((o) => (
        <path
          key={o.id}
          d={regionToPath(o.region)}
          fill={OPEN_FILL[o.use]}
          stroke={o.use === 'park' ? 'var(--park-edge)' : 'var(--muted)'}
          strokeWidth={1}
          vectorEffect="non-scaling-stroke"
          fillRule="evenodd"
        />
      ))}
    </g>
  );
});

/** Parks planted to scale. Left out when they would be specks. */
export const TreesLayer = memo(function TreesLayer({ layout, far }: { layout: Layout; far: boolean }) {
  if (far) return null;
  return (
    <g className="trees" pointerEvents="none">
      {drawingOf(layout).trees.map((t, i) => (
        <g key={i}>
          <circle className="canopy" cx={t.x} cy={-t.y} r={t.r} />
          <circle className="crown" cx={t.x - t.r * 0.12} cy={-t.y - t.r * 0.12} r={t.r * 0.62} />
        </g>
      ))}
    </g>
  );
});

/** Open space names and areas, road widths and boundary lengths. Each waits until there is room for it. */
export const LabelsLayer = memo(function LabelsLayer({ layout, s }: { layout: Layout; s: number }) {
  const units = useUi((u) => u.units);
  const d = drawingOf(layout);
  const halo = { stroke: 'var(--road)', strokeWidth: 5 / s, paintOrder: 'stroke' as const };
  return (
    <g pointerEvents="none" textAnchor="middle" className="num">
      {layout.open.map((o) => {
        const spot = labelSpot(o.region);
        const size = fmtArea(o.area, units);
        if (!spot) return null;
        const ys = o.region[0].map((q) => q.y);
        const tall = (Math.max(...ys) - Math.min(...ys)) * s;
        const wide = spot.room * s;
        if (tall < 18 || wide < OPEN_LABEL[o.use].length * 8) return null;
        const two = tall > 44 && wide > size.length * 7.5;
        return (
          <g key={o.id} stroke={OPEN_FILL[o.use]} strokeWidth={5 / s} paintOrder="stroke">
            <text
              x={spot.at.x}
              y={-spot.at.y - (two ? 7 / s : 0)}
              dominantBaseline="central"
              fontSize={13 / s}
              fontWeight={600}
              fill="var(--ink)"
            >
              {OPEN_LABEL[o.use]}
            </text>
            {two && (
              <text
                x={spot.at.x}
                y={-spot.at.y + 9 / s}
                dominantBaseline="central"
                fontSize={12 / s}
                fill="var(--ink)"
              >
                {size}
              </text>
            )}
          </g>
        );
      })}
      {d.roads.map((r) =>
        r.room * s > 84 && r.width * s > 13 ? (
          <text
            key={r.id}
            transform={`translate(${r.at.x} ${-r.at.y}) rotate(${-r.angle})`}
            dominantBaseline="central"
            fontSize={11.5 / s}
            fill="var(--muted)"
            {...halo}
          >
            {r.text}
          </text>
        ) : null,
      )}
      {d.edges.map((e, i) =>
        e.room * s > 76 ? (
          <text
            key={i}
            transform={`translate(${e.at.x + (e.out.x * 13) / s} ${-(e.at.y + (e.out.y * 13) / s)}) rotate(${-e.angle})`}
            dominantBaseline="central"
            fontSize={12 / s}
            fill="var(--ink)"
            {...halo}
            stroke="var(--paper)"
          >
            {e.text}
          </text>
        ) : null,
      )}
    </g>
  );
});

function plotDelay(p: Plot, maxD: number) {
  return Math.round((Math.hypot(p.centroid.x, p.centroid.y) / (maxD || 1)) * 220 + 150);
}

export const PlotsLayer = memo(function PlotsLayer({ layout, genKey }: { layout: Layout; genKey: number }) {
  const maxD = Math.max(1, ...layout.plots.map((p) => Math.hypot(p.centroid.x, p.centroid.y)));
  return (
    <g key={genKey}>
      {layout.plots.map((p) => {
        const d = regionToPath(p.region);
        return (
          <g
            key={p.no}
            className="plot-in"
            style={{ animationDelay: `${plotDelay(p, maxD)}ms` }}
            data-no={p.no}
          >
            <path
              d={d}
              className="plot"
              fill={plotFill(p)}
              stroke={plotLine(p)}
              strokeWidth={0.7}
              vectorEffect="non-scaling-stroke"
            />
            {p.mortgaged && <path d={d} fill="url(#hatch-mort)" pointerEvents="none" />}
          </g>
        );
      })}
    </g>
  );
});

/** Every plot number that can be read at this zoom, in line with the plot. Close up, the area joins it. */
export const NumbersLayer = memo(function NumbersLayer({ layout, s }: { layout: Layout; s: number }) {
  const units = useUi((u) => u.units);
  if (s < 0.5) return null;
  return (
    <g pointerEvents="none" textAnchor="middle" className="num" fill="var(--ink)">
      {numbersAt(layout.plots, s).map(({ p, fit }) => {
        const size = fmtArea(p.area, units);
        const two = !fit.turned && p.depth * s > 64 && p.width * s > size.length * 7;
        const px = two ? 15 : fit.px;
        return (
          <g
            key={p.no}
            transform={`translate(${p.centroid.x} ${-p.centroid.y}) rotate(${-upright(layout.theta + (fit.turned ? 90 : 0))})`}
          >
            <text
              y={two ? -8 / s : 0}
              dominantBaseline="central"
              fontSize={px / s}
              fontWeight={two ? 600 : 550}
            >
              {p.no}
            </text>
            {two && (
              <text y={10 / s} dominantBaseline="central" fontSize={11.5 / s}>
                {size}
              </text>
            )}
          </g>
        );
      })}
    </g>
  );
});

export function regionsOf(
  layout: Layout,
  h: { plots?: number[]; open?: string[]; buffers?: string[] },
): Region {
  const out: Region = [];
  const ps = new Set(h.plots ?? []);
  for (const p of layout.plots) if (ps.has(p.no)) out.push(...p.region);
  const os = new Set(h.open ?? []);
  for (const o of layout.open) if (os.has(o.id)) out.push(...o.region);
  const bs = new Set(h.buffers ?? []);
  for (const b of layout.buffers) if (bs.has(b.id)) out.push(...b.region);
  return out;
}

/** Dimension lines with arrowheads for a hovered plot. */
export function Dimensions({ p, theta, origin, s }: { p: Plot; theta: number; origin: Pt; s: number }) {
  const th = (theta * Math.PI) / 180;
  const off = 2.2;
  const r = p.rect;
  const ya = p.row === -1 ? r.y0 - off : r.y1 + off;
  const xa = r.x1 + off;
  const a1 = rotate({ x: r.x0, y: ya }, th, origin);
  const a2 = rotate({ x: r.x1, y: ya }, th, origin);
  const b1 = rotate({ x: xa, y: r.y0 }, th, origin);
  const b2 = rotate({ x: xa, y: r.y1 }, th, origin);
  const mid = (a: Pt, b: Pt) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  const fs = 12.5 / s;
  const lbl = (a: Pt, b: Pt, txt: string) => {
    const m = mid(a, b);
    return (
      <text
        x={m.x}
        y={-m.y}
        fontSize={fs}
        textAnchor="middle"
        dominantBaseline="central"
        className="num"
        fill="var(--action-ink)"
        stroke="var(--paper)"
        strokeWidth={4 / s}
        paintOrder="stroke"
      >
        {txt}
      </text>
    );
  };
  return (
    <g pointerEvents="none">
      <line
        x1={a1.x}
        y1={-a1.y}
        x2={a2.x}
        y2={-a2.y}
        stroke="var(--action)"
        strokeWidth={1}
        vectorEffect="non-scaling-stroke"
        markerStart="url(#dim-arrow)"
        markerEnd="url(#dim-arrow)"
      />
      <line
        x1={b1.x}
        y1={-b1.y}
        x2={b2.x}
        y2={-b2.y}
        stroke="var(--action)"
        strokeWidth={1}
        vectorEffect="non-scaling-stroke"
        markerStart="url(#dim-arrow)"
        markerEnd="url(#dim-arrow)"
      />
      {lbl(a1, a2, `${p.width.toFixed(2)} m`)}
      {lbl(b1, b2, `${p.depth.toFixed(2)} m`)}
    </g>
  );
}

/** Gated apartments: tower footprints with their name and floor count. */
export const TowersLayer = memo(function TowersLayer({ layout, s = 1 }: { layout: Layout; s?: number }) {
  const apt = apartmentKpis(layout);
  if (!apt || !apt.list.length) return null;
  return (
    <g>
      {apt.list.map((t) => {
        const a = (t.theta * Math.PI) / 180;
        const u = { x: Math.cos(a), y: Math.sin(a) };
        const v = { x: -u.y, y: u.x };
        const P = (x: number, y: number) => ({
          x: t.centre.x + u.x * x + v.x * y,
          y: t.centre.y + u.y * x + v.y * y,
        });
        const ring: Poly = [
          P(-t.w / 2, -t.d / 2),
          P(t.w / 2, -t.d / 2),
          P(t.w / 2, t.d / 2),
          P(-t.w / 2, t.d / 2),
        ];
        // Flat divisions along the long side.
        let x = -t.w / 2;
        const cuts = t.bays.slice(0, -1).map((b) => {
          x += b.width;
          return [P(x, -t.d / 2), P(x, t.d / 2)];
        });
        const fs = Math.max(2.4, Math.min(t.d * 0.32, 12 / Math.max(0.2, s)));
        return (
          <g key={t.id}>
            <path
              d={polyToPath(ring)}
              fill="color-mix(in srgb, var(--info) 28%, transparent)"
              stroke="var(--info)"
              strokeWidth={1.6}
              vectorEffect="non-scaling-stroke"
            />
            {cuts.map(([p, q], i) => (
              <line
                key={i}
                x1={p.x}
                y1={-p.y}
                x2={q.x}
                y2={-q.y}
                stroke="var(--info)"
                strokeWidth={0.8}
                strokeDasharray="3 2"
                vectorEffect="non-scaling-stroke"
              />
            ))}
            <text
              x={t.centre.x}
              y={-t.centre.y}
              fontSize={fs}
              textAnchor="middle"
              dominantBaseline="middle"
              fill="var(--ink)"
              style={{ fontWeight: 600 }}
              transform={`rotate(${-t.theta} ${t.centre.x} ${-t.centre.y})`}
            >
              {`${t.name.replace('Tower ', '')} · ${t.floors}F`}
            </text>
          </g>
        );
      })}
    </g>
  );
});

/** Footprints of the houses designed here, in their real place. */
export const HousesLayer = memo(function HousesLayer({ houses }: { houses: HouseRecord[] }) {
  return (
    <g pointerEvents="none">
      {houses.map((h) => {
        if (!h.plan || !h.link || h.review) return null;
        const f = h.plan.footprint;
        const ring = [
          { x: f.x0, y: f.y0 },
          { x: f.x1, y: f.y0 },
          { x: f.x1, y: f.y1 },
          { x: f.x0, y: f.y1 },
        ].map((q) => toWorld(q, h.site.transform));
        return (
          <path
            key={h.id}
            d={polyToPath(ring)}
            fill="var(--paper)"
            fillOpacity={0.85}
            stroke="var(--ink)"
            strokeWidth={2}
            vectorEffect="non-scaling-stroke"
          />
        );
      })}
    </g>
  );
});
