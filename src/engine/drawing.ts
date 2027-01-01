// What a surveyor's plan shows beyond the plots: block outlines, road widths, edge lengths and trees.
// Plain geometry worked out from the layout, shared by the screen and the printed sheet.
import { offsetRegion, union } from './clip';
import {
  bbox,
  horizontalRuns,
  pointInRegion,
  regionArea,
  signedArea,
  type Poly,
  type Pt,
  type Region,
} from './geometry';
import type { Layout, Plot, RoadRun } from './types';

export type Label = { at: Pt; angle: number; room: number };
export type Tree = { x: number; y: number; r: number };
export type Drawing = {
  /** Outline of each group of touching plots and open space. */
  blocks: Region;
  roads: (Label & { id: string; width: number; text: string })[];
  edges: (Label & { text: string; out: Pt })[];
  trees: Tree[];
};

/** Text stays readable: never upside down. */
export const upright = (deg: number) => {
  const a = ((deg % 180) + 180) % 180;
  return a > 90 ? a - 180 : a;
};
const angle = (a: Pt, b: Pt) => upright((Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI);
const metres = (n: number) => `${Number(n.toFixed(1))} m`;

/** Where run `q` meets run `r`, as a distance along `r`. Null if they never meet. */
function meets(r: RoadRun, q: RoadRun): number | null {
  const d = { x: (r.b.x - r.a.x) / r.length, y: (r.b.y - r.a.y) / r.length };
  const e = { x: (q.b.x - q.a.x) / q.length, y: (q.b.y - q.a.y) / q.length };
  const k = d.x * e.y - d.y * e.x;
  if (Math.abs(k) < 0.1) return null;
  const w = { x: q.a.x - r.a.x, y: q.a.y - r.a.y };
  const t = (w.x * e.y - w.y * e.x) / k;
  const u = (w.x * d.y - w.y * d.x) / k;
  const slack = Math.max(r.width, q.width);
  return t >= -slack && t <= r.length + slack && u >= -slack && u <= q.length + slack ? t : null;
}

const along = (r: RoadRun, t: number): Pt => ({
  x: r.a.x + ((r.b.x - r.a.x) * t) / r.length,
  y: r.a.y + ((r.b.y - r.a.y) * t) / r.length,
});

/** The road width, written in the longest stretch between two junctions. */
function roadLabels(runs: RoadRun[]): Drawing['roads'] {
  return runs.map((r) => {
    const stops = [
      0,
      r.length,
      ...runs.flatMap((q) => (q === r ? [] : [meets(r, q)])).filter((t): t is number => t !== null),
    ]
      .map((t) => Math.min(r.length, Math.max(0, t)))
      .sort((a, b) => a - b);
    let best = [0, r.length];
    let room = 0;
    for (let i = 1; i < stops.length; i++)
      if (stops[i] - stops[i - 1] > room + 0.01) {
        room = stops[i] - stops[i - 1];
        best = [stops[i - 1], stops[i]];
      }
    return {
      id: r.id,
      at: along(r, (best[0] + best[1]) / 2),
      angle: angle(r.a, r.b),
      room,
      width: r.width,
      text: metres(r.width),
    };
  });
}

function edgeLabels(parcel: Poly): Drawing['edges'] {
  const turn = signedArea(parcel) > 0 ? 1 : -1;
  return parcel.map((a, i) => {
    const b = parcel[(i + 1) % parcel.length];
    const L = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    return {
      at: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
      out: { x: (turn * (b.y - a.y)) / L, y: (-turn * (b.x - a.x)) / L },
      angle: angle(a, b),
      room: L,
      text: `${L.toFixed(1)} m`,
    };
  });
}

/** The same park always gets the same trees. */
const noise = (i: number, j: number, k: number) => {
  const n = Math.sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453;
  return n - Math.floor(n);
};
const MOST_TREES = 500;

function plant(layout: Layout): Tree[] {
  const parks = layout.open.filter((o) => o.use === 'park');
  const total = parks.reduce((s, o) => s + regionArea(o.region), 0);
  const gap = Math.max(8, Math.sqrt((total * 0.6) / MOST_TREES));
  const out: Tree[] = [];
  for (const o of parks) {
    const inside = offsetRegion(o.region, -2.8);
    if (!inside.length) continue;
    const b = bbox(inside.flat());
    // Room for the name and area in the middle.
    const spot = labelSpot(o.region)?.at;
    for (let i = Math.floor(b.x0 / gap); i * gap <= b.x1; i++)
      for (let j = Math.floor(b.y0 / gap); j * gap <= b.y1; j++) {
        if (noise(i, j, 1) > 0.6) continue;
        const q = { x: (i + noise(i, j, 2) * 0.7) * gap, y: (j + noise(i, j, 3) * 0.7) * gap };
        if (spot && Math.abs(q.x - spot.x) < 14 && Math.abs(q.y - spot.y) < 7) continue;
        if (pointInRegion(q, inside)) out.push({ ...q, r: (0.19 + noise(i, j, 4) * 0.13) * gap });
      }
  }
  return out;
}

/** The widest level stretch near the middle of an area, so a label never lands outside an L-shaped one. */
export function labelSpot(r: Region): { at: Pt; room: number } | null {
  if (!r[0]?.length) return null;
  const b = bbox(r.flat());
  let best: { at: Pt; room: number } | null = null;
  for (const f of [0.5, 0.35, 0.65, 0.2, 0.8]) {
    const y = b.y0 + (b.y1 - b.y0) * f;
    for (const [x0, x1] of horizontalRuns(r, y))
      if (x1 - x0 > (best?.room ?? 0) * 1.15) best = { at: { x: (x0 + x1) / 2, y }, room: x1 - x0 };
  }
  return best;
}

const kept = new WeakMap<Layout, Drawing>();
export function drawingOf(layout: Layout): Drawing {
  const had = kept.get(layout);
  if (had) return had;
  const runs = layout.roadRuns.filter((r) => r.length > 1);
  const d: Drawing = {
    blocks: union([...layout.plots.flatMap((p) => p.region), ...layout.open.flatMap((o) => o.region)]),
    roads: roadLabels(runs),
    edges: edgeLabels(layout.parcel),
    trees: plant(layout),
  };
  kept.set(layout, d);
  return d;
}

type Numbered = Pick<Plot, 'no' | 'width' | 'depth' | 'area'>;
export type NumberFit = { px: number; turned: boolean };
/** Number size in pixels and whether it has to run along the plot's depth. Null when it would not be readable. */
export function numberFit(p: Numbered, s: number): NumberFit | null {
  const n = String(p.no).length * 0.64;
  // A plot cut by the boundary has less room than its full width.
  const width = Math.min(p.width, p.area / (p.depth || 1));
  const fit = (w: number, h: number) => Math.min(12.5, (w * s * 0.86) / n, h * s * 0.62);
  const flat = fit(width, p.depth);
  if (flat >= 9) return { px: flat, turned: false };
  const tall = fit(p.depth, width);
  if (tall >= 8 && tall > flat) return { px: Math.min(tall, 11), turned: true };
  return flat >= 8 ? { px: flat, turned: false } : null;
}

/** The numbers to write at this zoom. When many would not fit, each row shows only its first and last. */
export function numbersAt<P extends Numbered & Pick<Plot, 'blockId' | 'row'>>(plots: P[], s: number) {
  const all = plots.flatMap((p) => {
    const fit = numberFit(p, s);
    return fit ? [{ p, fit }] : [];
  });
  if (all.length >= plots.length * 0.8) return all;
  const ends = new Map<string, [number, number]>();
  for (const { p } of all) {
    const k = `${p.blockId}/${p.row}`;
    const e = ends.get(k);
    ends.set(k, e ? [Math.min(e[0], p.no), Math.max(e[1], p.no)] : [p.no, p.no]);
  }
  return all.filter(({ p }) => ends.get(`${p.blockId}/${p.row}`)!.includes(p.no));
}
