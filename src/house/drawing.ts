// One description of the floor drawing. The editor, SVG, PDF and DXF all render this list.
import { fmt1 } from '@/lib/format';
import { FT } from '@/engine/geometry';
import { clearArea, clearBox, d, mid, openingLine, quantities, shell, w, wallsOf } from './geom';
import { allFurniture } from './furniture/place';
import { symbolOf } from './furniture/symbols';
import { stairRun } from './mesh';
import type { HousePlan, HouseSite, Room } from './types';

export type HouseUnits = 'm' | 'ft';
export type Layer =
  | 'SITE'
  | 'SETBACK'
  | 'ROOMS'
  | 'WALLS'
  | 'DOORS'
  | 'WINDOWS'
  | 'STAIRS'
  | 'FURNITURE'
  | 'DIMENSIONS'
  | 'TEXT';
export type Item =
  | { t: 'poly'; layer: Layer; pts: [number, number][]; closed: boolean; id?: string; style: string }
  | { t: 'arc'; layer: Layer; cx: number; cy: number; r: number; a0: number; a1: number; style: string }
  | {
      t: 'text';
      layer: Layer;
      x: number;
      y: number;
      s: string;
      size: number;
      anchor: 'start' | 'middle' | 'end';
      rot?: number;
      style: string;
    };

export const ftIn = (m: number) => {
  let inches = Math.round((m / FT) * 12);
  const f = Math.floor(inches / 12);
  inches -= f * 12;
  return `${f}′${inches}″`;
};
export const len = (m: number, u: HouseUnits) => (u === 'ft' ? ftIn(m) : `${m.toFixed(2)} m`);
export const houseArea = (m2: number, u: HouseUnits) =>
  u === 'ft' ? `${fmt1(m2 / (FT * FT))} sq ft` : `${m2.toFixed(1)} m²`;

const rect = (x: number, y: number, ww: number, dd: number): [number, number][] => [
  [x, y],
  [x + ww, y],
  [x + ww, y + dd],
  [x, y + dd],
];

export type DrawOpts = {
  units: HouseUnits;
  furniture?: boolean;
  dimensions?: boolean;
  site?: boolean;
  labels?: boolean;
};

export function floorDrawing(plan: HousePlan, site: HouseSite, level: number, o: DrawOpts): Item[] {
  const out: Item[] = [];
  const f = plan.floors[level];
  const s = shell(plan);
  if (o.site !== false)
    out.push({
      t: 'poly',
      layer: 'SITE',
      pts: site.polygon.map((p) => [p.x, p.y]),
      closed: true,
      style: 'site',
    });
  for (const r of f.rooms) {
    const c = clearBox(r, plan);
    out.push({
      t: 'poly',
      layer: 'ROOMS',
      id: r.id,
      pts: rect(c.x0, c.y0, w(c), d(c)),
      closed: true,
      style: `room-${r.kind}`,
    });
  }
  if (o.furniture !== false)
    for (const { p } of allFurniture(plan, level))
      for (const l of symbolOf(p))
        out.push({
          t: 'poly',
          layer: 'FURNITURE',
          pts: l.pts,
          closed: l.closed,
          style: l.closed && l.fill ? 'furniture' : 'furniture-line',
        });
  // Walls, cut at openings.
  for (const l of wallsOf(plan, level)) {
    const t = l.thickness;
    const lim = l.axis === 'h' ? [s.x0, s.x1] : [s.y0, s.y1];
    const ext = plan.wall.ext / 2;
    const lo = l.lo - (Math.abs(l.lo - lim[0]) < 1e-4 ? ext : 0);
    const hi = l.hi + (Math.abs(l.hi - lim[1]) < 1e-4 ? ext : 0);
    const seg = (a: number, b: number, th: number): [number, number][] =>
      l.axis === 'h' ? rect(a, l.c - th / 2, b - a, th) : rect(l.c - th / 2, a, th, b - a);
    if (l.build === 'none') {
      out.push({
        t: 'poly',
        layer: 'WALLS',
        pts:
          l.axis === 'h'
            ? [
                [lo, l.c],
                [hi, l.c],
              ]
            : [
                [l.c, lo],
                [l.c, hi],
              ],
        closed: false,
        style: 'open-edge',
      });
      continue;
    }
    if (l.build === 'rail') {
      out.push({ t: 'poly', layer: 'WALLS', pts: seg(lo, hi, 0.08), closed: true, style: 'rail' });
      continue;
    }
    let at = lo;
    for (const q of [...l.openings].sort((a, b) => a.lo - b.lo)) {
      if (q.lo - at > 1e-3)
        out.push({ t: 'poly', layer: 'WALLS', pts: seg(at, q.lo, t), closed: true, style: 'wall' });
      at = q.hi;
      if (q.o.kind === 'window') {
        out.push({ t: 'poly', layer: 'WINDOWS', pts: seg(q.lo, q.hi, t), closed: true, style: 'window' });
        out.push({
          t: 'poly',
          layer: 'WINDOWS',
          pts:
            l.axis === 'h'
              ? [
                  [q.lo, l.c],
                  [q.hi, l.c],
                ]
              : [
                  [l.c, q.lo],
                  [l.c, q.hi],
                ],
          closed: false,
          style: 'window-line',
        });
      }
    }
    if (hi - at > 1e-3)
      out.push({ t: 'poly', layer: 'WALLS', pts: seg(at, hi, t), closed: true, style: 'wall' });
  }
  // Door leaves and swings.
  for (const op of f.openings) {
    if (op.kind === 'window' || op.kind === 'open' || !op.swing) continue;
    const l = openingLine(f, op, s);
    const into = f.rooms.find((r) => r.id === op.swing);
    if (!l || !into) continue;
    const plus = l.axis === 'h' ? into.box.y0 >= l.c - 1e-4 : into.box.x0 >= l.c - 1e-4;
    const hinge = op.hinge === 'hi' ? op.at + op.width / 2 : op.at - op.width / 2;
    const dir = op.hinge === 'hi' ? -1 : 1;
    const sg = plus ? 1 : -1;
    const P = (along: number, off: number): [number, number] =>
      l.axis === 'h' ? [along, l.c + off] : [l.c + off, along];
    const [hx, hy] = P(hinge, 0);
    out.push({
      t: 'poly',
      layer: 'DOORS',
      pts: [P(hinge, 0), P(hinge, sg * op.width)],
      closed: false,
      style: 'door',
    });
    const angle = (x: number, y: number) => Math.atan2(y - hy, x - hx);
    let a0 = angle(...P(hinge + dir * op.width, 0));
    let a1 = angle(...P(hinge, sg * op.width));
    if ((a1 - a0 + Math.PI * 4) % (Math.PI * 2) > Math.PI) [a0, a1] = [a1, a0];
    out.push({
      t: 'arc',
      layer: 'DOORS',
      cx: hx,
      cy: hy,
      r: op.width,
      a0,
      a1,
      style: op.kind === 'main' ? 'door-main' : 'door-arc',
    });
  }
  // Stairs: treads and direction of travel.
  for (const r of f.rooms.filter((q) => q.kind === 'stairs')) {
    const c = clearBox(r, plan);
    const run = stairRun(r, plan, Math.min(level, plan.floors.length - 1));
    const n = run.risers / 2;
    const L = run.along === 'x' ? w(c) : d(c);
    const W = run.along === 'x' ? d(c) : w(c);
    const P = (a: number, b: number): [number, number] => {
      const q = run.fromLo ? a : L - a;
      return run.along === 'x' ? [c.x0 + q, c.y0 + b] : [c.x0 + b, c.y0 + q];
    };
    for (let i = 0; i < n; i++)
      out.push({
        t: 'poly',
        layer: 'STAIRS',
        pts: [P(i * run.tread, 0), P(i * run.tread, W)],
        closed: false,
        style: 'tread',
      });
    out.push({
      t: 'poly',
      layer: 'STAIRS',
      pts: [P(0, W / 2), P((n - 1) * run.tread, W / 2)],
      closed: false,
      style: 'tread',
    });
    const up = level < plan.floors.length - 1;
    const e = (n - 1) * run.tread + 0.35;
    out.push({
      t: 'poly',
      layer: 'STAIRS',
      pts: up
        ? [P(0.05, W * 0.25), P(e, W * 0.25), P(e, W * 0.75), P(0.15, W * 0.75)]
        : [P(0.05, W * 0.75), P(e, W * 0.75), P(e, W * 0.25), P(0.15, W * 0.25)],
      closed: false,
      style: 'stair-arrow',
    });
    const [tx, ty] = P(0.32, up ? W * 0.25 : W * 0.75);
    out.push({
      t: 'text',
      layer: 'STAIRS',
      x: tx,
      y: ty,
      s: up ? 'UP' : 'DN',
      size: 0.17,
      anchor: 'middle',
      style: 'small',
    });
  }
  if (o.labels !== false) for (const r of f.rooms) label(out, r, plan, o.units);
  if (o.dimensions !== false) dimensions(out, plan, level, o.units);
  return out;
}

function label(out: Item[], r: Room, plan: HousePlan, u: HouseUnits) {
  if (r.kind === 'stairs') return;
  const c = clearBox(r, plan);
  const m = mid(c);
  const tall = d(c) > w(c) * 1.7 && w(c) < 1.9;
  const room = tall ? d(c) : w(c);
  const size = Math.min(0.26, Math.max(0.13, (room * 1.55) / Math.max(8, r.name.length)));
  const dim = u === 'ft' ? `${ftIn(w(c))} × ${ftIn(d(c))}` : `${w(c).toFixed(2)} × ${d(c).toFixed(2)}`;
  const rot = tall ? 90 : undefined;
  const at = (k: number): [number, number] => (tall ? [m.x - k, m.y] : [m.x, m.y + k]);
  const [ax, ay] = at(size * 0.62);
  const [bx, by] = at(-size * 0.62);
  out.push({
    t: 'text',
    layer: 'TEXT',
    x: ax,
    y: ay,
    s: r.name,
    size,
    anchor: 'middle',
    rot,
    style: 'room-name',
  });
  out.push({
    t: 'text',
    layer: 'TEXT',
    x: bx,
    y: by,
    s: dim,
    size: Math.min(size * 0.82, (room * 1.6) / dim.length),
    anchor: 'middle',
    rot,
    style: 'room-dim',
  });
}

/** Overall and wall-to-wall dimension chains on the street side and the left side. */
export function dimensions(out: Item[], plan: HousePlan, level: number, u: HouseUnits) {
  const e = plan.footprint;
  const f = plan.floors[level];
  const s = shell(plan);
  const uniq = (v: number[]) =>
    Array.from(new Set(v.map((n) => n.toFixed(3))))
      .map(Number)
      .sort((a, b) => a - b);
  const xs = uniq([
    e.x0,
    e.x1,
    ...f.rooms
      .filter((r) => Math.abs(r.box.y0 - s.y0) < 1e-4)
      .flatMap((r) => [r.box.x0, r.box.x1])
      .filter((x) => Math.abs(x - s.x0) > 1e-4 && Math.abs(x - s.x1) > 1e-4),
  ]);
  const ys = uniq([
    e.y0,
    e.y1,
    ...f.rooms
      .filter((r) => Math.abs(r.box.x0 - s.x0) < 1e-4)
      .flatMap((r) => [r.box.y0, r.box.y1])
      .filter((y) => Math.abs(y - s.y0) > 1e-4 && Math.abs(y - s.y1) > 1e-4),
  ]);
  const chain = (v: number[], axis: 'x' | 'y', at: number) => {
    for (let i = 0; i + 1 < v.length; i++) {
      const [a, b] = [v[i], v[i + 1]];
      const P = (n: number, off = 0): [number, number] => (axis === 'x' ? [n, at + off] : [at + off, n]);
      out.push({ t: 'poly', layer: 'DIMENSIONS', pts: [P(a), P(b)], closed: false, style: 'dim' });
      for (const n of [a, b])
        out.push({
          t: 'poly',
          layer: 'DIMENSIONS',
          pts: [P(n, -0.12), P(n, 0.12)],
          closed: false,
          style: 'dim',
        });
      const txt = len(b - a, u);
      const size = Math.min(0.2, ((b - a) * 1.6) / txt.length);
      const [tx, ty] = P((a + b) / 2, axis === 'x' ? 0.17 : -0.17);
      out.push({
        t: 'text',
        layer: 'DIMENSIONS',
        x: tx,
        y: ty,
        s: txt,
        size,
        anchor: 'middle',
        rot: axis === 'y' ? 90 : undefined,
        style: 'dim-text',
      });
    }
  };
  chain(xs, 'x', e.y0 - 0.55);
  if (xs.length > 2) chain([e.x0, e.x1], 'x', e.y0 - 1.1);
  chain(ys, 'y', e.x0 - 0.55);
  if (ys.length > 2) chain([e.y0, e.y1], 'y', e.x0 - 1.1);
}

export type ScheduleRow = { floor: string; room: string; width: number; depth: number; area: number };
export function areaSchedule(plan: HousePlan): {
  rows: ScheduleRow[];
  totals: ReturnType<typeof quantities>;
} {
  return {
    rows: plan.floors.flatMap((f) =>
      f.rooms.map((r) => ({
        floor: f.name,
        room: r.name,
        width: w(clearBox(r, plan)),
        depth: d(clearBox(r, plan)),
        area: clearArea(r, plan),
      })),
    ),
    totals: quantities(plan),
  };
}
