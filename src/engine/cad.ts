// 2D drafting core for the Studio CAD mode. Pure functions, world metres (x east, y north).
// Entities live in params.cad, so they save, undo and share with the layout.

import type { Pt } from './geometry';

export type CadLayer = { id: string; name: string; color: string; visible: boolean; locked: boolean };
type Base = { id: string; layer: string };
export type CadLine = Base & { kind: 'line'; a: Pt; b: Pt };
export type CadPoly = Base & { kind: 'poly'; pts: Pt[]; closed: boolean };
export type CadCircle = Base & { kind: 'circle'; c: Pt; r: number };
export type CadText = Base & { kind: 'text'; p: Pt; text: string; h: number; rot: number };
/** Aligned dimension: measured points a, b; the dimension line sits at signed offset `off` from a→b. */
export type CadDim = Base & { kind: 'dim'; a: Pt; b: Pt; off: number };
export type CadEntity = CadLine | CadPoly | CadCircle | CadText | CadDim;
export type CadDoc = { layers: CadLayer[]; entities: CadEntity[] };

export const DEFAULT_CAD_LAYERS: CadLayer[] = [
  { id: 'notes', name: 'Notes', color: '#e8e6df', visible: true, locked: false },
  { id: 'plots', name: 'Plots', color: '#f2b632', visible: true, locked: false },
  { id: 'roads', name: 'Roads', color: '#9aa3ad', visible: true, locked: false },
  { id: 'open', name: 'Open space', color: '#4fbf73', visible: true, locked: false },
  { id: 'site', name: 'Site', color: '#ff6b1a', visible: true, locked: false },
  { id: 'dims', name: 'Dimensions', color: '#3fc1d9', visible: true, locked: false },
];

export const emptyCad = (): CadDoc => ({ layers: DEFAULT_CAD_LAYERS.map((l) => ({ ...l })), entities: [] });

let seq = 0;
export const cadId = () => `e${Date.now().toString(36)}${(seq++).toString(36)}`;

// --- Vector helpers -----------------------------------------------------------------------
const sub = (a: Pt, b: Pt): Pt => ({ x: a.x - b.x, y: a.y - b.y });
const add = (a: Pt, b: Pt): Pt => ({ x: a.x + b.x, y: a.y + b.y });
const mul = (a: Pt, k: number): Pt => ({ x: a.x * k, y: a.y * k });
export const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);
const rot = (p: Pt, c: Pt, ang: number): Pt => {
  const s = Math.sin(ang);
  const k = Math.cos(ang);
  const d = sub(p, c);
  return { x: c.x + d.x * k - d.y * s, y: c.y + d.x * s + d.y * k };
};

/** Segments that make up an entity (circles and text have none). */
export function segments(e: CadEntity): [Pt, Pt][] {
  if (e.kind === 'line') return [[e.a, e.b]];
  if (e.kind === 'poly') {
    const out: [Pt, Pt][] = [];
    for (let i = 0; i + 1 < e.pts.length; i++) out.push([e.pts[i], e.pts[i + 1]]);
    if (e.closed && e.pts.length > 2) out.push([e.pts[e.pts.length - 1], e.pts[0]]);
    return out;
  }
  return [];
}

/** Editable vertices (grips) of an entity, in a stable order used by `moveGrip`. */
export function grips(e: CadEntity): Pt[] {
  switch (e.kind) {
    case 'line':
      return [e.a, e.b];
    case 'poly':
      return e.pts;
    case 'circle':
      return [e.c, { x: e.c.x + e.r, y: e.c.y }];
    case 'text':
      return [e.p];
    case 'dim':
      return [e.a, e.b, dimLine(e)[0]];
  }
}

export function moveGrip(e: CadEntity, i: number, p: Pt): CadEntity {
  switch (e.kind) {
    case 'line':
      return i === 0 ? { ...e, a: p } : { ...e, b: p };
    case 'poly':
      return { ...e, pts: e.pts.map((q, j) => (j === i ? p : q)) };
    case 'circle':
      return i === 0 ? { ...e, c: p } : { ...e, r: Math.max(0.01, dist(e.c, p)) };
    case 'text':
      return { ...e, p };
    case 'dim': {
      if (i === 0) return { ...e, a: p };
      if (i === 1) return { ...e, b: p };
      return { ...e, off: dimOffset(e.a, e.b, p) };
    }
  }
}

/** Signed distance of p from the line a→b (positive to the left). */
export function dimOffset(a: Pt, b: Pt, p: Pt): number {
  const L = dist(a, b) || 1;
  return ((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x)) / L;
}

/** The two ends of a dimension's dimension line. */
export function dimLine(d: CadDim): [Pt, Pt] {
  const L = dist(d.a, d.b) || 1;
  const n = { x: -(d.b.y - d.a.y) / L, y: (d.b.x - d.a.x) / L };
  return [add(d.a, mul(n, d.off)), add(d.b, mul(n, d.off))];
}

// --- Measurement --------------------------------------------------------------------------
export function length(e: CadEntity): number {
  if (e.kind === 'circle') return 2 * Math.PI * e.r;
  if (e.kind === 'dim') return dist(e.a, e.b);
  return segments(e).reduce((s, [a, b]) => s + dist(a, b), 0);
}

/** Enclosed area for closed polylines and circles; 0 otherwise. */
export function areaOf(e: CadEntity): number {
  if (e.kind === 'circle') return Math.PI * e.r * e.r;
  if (e.kind !== 'poly' || !e.closed || e.pts.length < 3) return 0;
  let a = 0;
  for (let i = 0; i < e.pts.length; i++) {
    const p = e.pts[i];
    const q = e.pts[(i + 1) % e.pts.length];
    a += p.x * q.y - q.x * p.y;
  }
  return Math.abs(a) / 2;
}

// --- Hit testing --------------------------------------------------------------------------
export function segDist(p: Pt, a: Pt, b: Pt): number {
  const d = sub(b, a);
  const L2 = d.x * d.x + d.y * d.y;
  const t = L2 ? Math.max(0, Math.min(1, ((p.x - a.x) * d.x + (p.y - a.y) * d.y) / L2)) : 0;
  return dist(p, add(a, mul(d, t)));
}

/** Distance from p to the entity's drawn geometry (metres). */
export function distanceTo(e: CadEntity, p: Pt): number {
  if (e.kind === 'circle') return Math.abs(dist(p, e.c) - e.r);
  if (e.kind === 'text') {
    const w = e.text.length * e.h * 0.6;
    const q = rot(p, e.p, -e.rot);
    const dx = Math.max(0, Math.abs(q.x - (e.p.x + w / 2)) - w / 2);
    const dy = Math.max(0, Math.abs(q.y - (e.p.y + e.h / 2)) - e.h / 2);
    return Math.hypot(dx, dy);
  }
  if (e.kind === 'dim') {
    const [a, b] = dimLine(e);
    return Math.min(segDist(p, a, b), segDist(p, e.a, a), segDist(p, e.b, b));
  }
  let best = Infinity;
  for (const [a, b] of segments(e)) best = Math.min(best, segDist(p, a, b));
  return best;
}

export function bounds(e: CadEntity): { x0: number; y0: number; x1: number; y1: number } {
  const pts = e.kind === 'circle' ? [{ x: e.c.x - e.r, y: e.c.y - e.r }, { x: e.c.x + e.r, y: e.c.y + e.r }] : e.kind === 'text' ? [e.p, rot({ x: e.p.x + e.text.length * e.h * 0.6, y: e.p.y + e.h }, e.p, e.rot)] : e.kind === 'dim' ? [e.a, e.b, ...dimLine(e)] : grips(e);
  return {
    x0: Math.min(...pts.map((q) => q.x)),
    y0: Math.min(...pts.map((q) => q.y)),
    x1: Math.max(...pts.map((q) => q.x)),
    y1: Math.max(...pts.map((q) => q.y)),
  };
}

/**
 * Box selection, AutoCAD style: dragging left→right ("window") takes entities fully inside;
 * right→left ("crossing") also takes anything the box touches.
 */
export function boxSelect(entities: CadEntity[], a: Pt, b: Pt, crossing: boolean): string[] {
  const x0 = Math.min(a.x, b.x);
  const x1 = Math.max(a.x, b.x);
  const y0 = Math.min(a.y, b.y);
  const y1 = Math.max(a.y, b.y);
  const inside = (p: Pt) => p.x >= x0 && p.x <= x1 && p.y >= y0 && p.y <= y1;
  const edges: [Pt, Pt][] = [
    [{ x: x0, y: y0 }, { x: x1, y: y0 }],
    [{ x: x1, y: y0 }, { x: x1, y: y1 }],
    [{ x: x1, y: y1 }, { x: x0, y: y1 }],
    [{ x: x0, y: y1 }, { x: x0, y: y0 }],
  ];
  return entities
    .filter((e) => {
      const bb = bounds(e);
      const full = bb.x0 >= x0 && bb.x1 <= x1 && bb.y0 >= y0 && bb.y1 <= y1;
      if (full) return true;
      if (!crossing) return false;
      if (bb.x1 < x0 || bb.x0 > x1 || bb.y1 < y0 || bb.y0 > y1) return false;
      if (grips(e).some(inside)) return true;
      if (e.kind === 'circle') return edges.some(([p, q]) => segDist(e.c, p, q) <= e.r) || inside(e.c);
      return segments(e).some(([p, q]) => edges.some(([r, s]) => intersect(p, q, r, s)));
    })
    .map((e) => e.id);
}

// --- Intersections and snapping -----------------------------------------------------------
/** Intersection of segments p→q and r→s, or null. */
export function intersect(p: Pt, q: Pt, r: Pt, s: Pt): Pt | null {
  const d1 = sub(q, p);
  const d2 = sub(s, r);
  const den = d1.x * d2.y - d1.y * d2.x;
  if (Math.abs(den) < 1e-12) return null;
  const t = ((r.x - p.x) * d2.y - (r.y - p.y) * d2.x) / den;
  const u = ((r.x - p.x) * d1.y - (r.y - p.y) * d1.x) / den;
  if (t < -1e-9 || t > 1 + 1e-9 || u < -1e-9 || u > 1 + 1e-9) return null;
  return add(p, mul(d1, t));
}

export type SnapKind = 'end' | 'mid' | 'center' | 'int' | 'perp' | 'near';
export type Snap = { p: Pt; kind: SnapKind };
export type SnapSources = { points: Pt[]; segments: [Pt, Pt][]; centers: Pt[] };
export const SNAP_ORDER: SnapKind[] = ['end', 'int', 'mid', 'center', 'perp', 'near'];

/** Everything snappable: CAD entities plus extra layout geometry (plot corners, road ends, parcel). */
export function snapSources(entities: CadEntity[], extra: SnapSources = { points: [], segments: [], centers: [] }): SnapSources {
  const points = [...extra.points];
  const segs = [...extra.segments];
  const centers = [...extra.centers];
  for (const e of entities) {
    if (e.kind === 'circle') {
      centers.push(e.c);
      continue;
    }
    if (e.kind === 'text') {
      points.push(e.p);
      continue;
    }
    if (e.kind === 'dim') {
      points.push(e.a, e.b);
      continue;
    }
    points.push(...grips(e));
    segs.push(...segments(e));
  }
  return { points, segments: segs, centers };
}

/**
 * Best snap within `tol` metres of the cursor. Endpoints win over intersections over midpoints
 * over centres; perpendicular needs a base point (the last picked point); nearest is the fallback.
 */
export function findSnap(src: SnapSources, p: Pt, tol: number, from: Pt | null, enabled: Set<SnapKind> = new Set(SNAP_ORDER)): Snap | null {
  const near = (q: Pt) => dist(p, q) <= tol;
  const cand: Snap[] = [];
  if (enabled.has('end')) for (const q of src.points) if (near(q)) cand.push({ p: q, kind: 'end' });
  const close = src.segments.filter(([a, b]) => segDist(p, a, b) <= tol * 2);
  if (enabled.has('int'))
    for (let i = 0; i < close.length; i++)
      for (let j = i + 1; j < close.length; j++) {
        const x = intersect(close[i][0], close[i][1], close[j][0], close[j][1]);
        if (x && near(x)) cand.push({ p: x, kind: 'int' });
      }
  if (enabled.has('mid'))
    for (const [a, b] of close) {
      const m = mul(add(a, b), 0.5);
      if (near(m)) cand.push({ p: m, kind: 'mid' });
    }
  if (enabled.has('center')) for (const c of src.centers) if (near(c)) cand.push({ p: c, kind: 'center' });
  if (from && enabled.has('perp'))
    for (const [a, b] of close) {
      const d = sub(b, a);
      const L2 = d.x * d.x + d.y * d.y;
      if (!L2) continue;
      const t = ((from.x - a.x) * d.x + (from.y - a.y) * d.y) / L2;
      if (t < 0 || t > 1) continue;
      const f = add(a, mul(d, t));
      if (near(f)) cand.push({ p: f, kind: 'perp' });
    }
  if (enabled.has('near') && !cand.length)
    for (const [a, b] of close) {
      const d = sub(b, a);
      const L2 = d.x * d.x + d.y * d.y;
      const t = L2 ? Math.max(0, Math.min(1, ((p.x - a.x) * d.x + (p.y - a.y) * d.y) / L2)) : 0;
      const f = add(a, mul(d, t));
      if (near(f)) cand.push({ p: f, kind: 'near' });
    }
  if (!cand.length) return null;
  cand.sort((x, y) => SNAP_ORDER.indexOf(x.kind) - SNAP_ORDER.indexOf(y.kind) || dist(p, x.p) - dist(p, y.p));
  return cand[0];
}

/** Ortho: constrain p so last→p runs along the nearest of the two axes rotated by `baseDeg`. */
export function ortho(last: Pt, p: Pt, baseDeg: number): Pt {
  const a = (baseDeg * Math.PI) / 180;
  const u = { x: Math.cos(a), y: Math.sin(a) };
  const v = { x: -u.y, y: u.x };
  const d = sub(p, last);
  const du = d.x * u.x + d.y * u.y;
  const dv = d.x * v.x + d.y * v.y;
  return Math.abs(du) >= Math.abs(dv) ? add(last, mul(u, du)) : add(last, mul(v, dv));
}

// --- Typed input --------------------------------------------------------------------------
/**
 * Parse a typed point, AutoCAD style:
 *  "x,y" absolute · "@dx,dy" relative · "@d<a" polar (degrees counter-clockwise from east) ·
 *  "d" a distance along the cursor direction from the last point ("direct distance entry").
 */
export function parsePoint(raw: string, last: Pt | null, cursor: Pt | null): Pt | null {
  const s = raw.trim().replace(/\s+/g, '');
  if (!s) return null;
  const num = '(-?\\d+(?:\\.\\d+)?)';
  let m = new RegExp(`^@${num}<${num}$`).exec(s);
  if (m) {
    if (!last) return null;
    const a = (Number(m[2]) * Math.PI) / 180;
    return { x: last.x + Number(m[1]) * Math.cos(a), y: last.y + Number(m[1]) * Math.sin(a) };
  }
  m = new RegExp(`^@${num},${num}$`).exec(s);
  if (m) return last ? { x: last.x + Number(m[1]), y: last.y + Number(m[2]) } : null;
  m = new RegExp(`^${num},${num}$`).exec(s);
  if (m) return { x: Number(m[1]), y: Number(m[2]) };
  m = new RegExp(`^${num}$`).exec(s);
  if (m && last && cursor) {
    const d = sub(cursor, last);
    const L = Math.hypot(d.x, d.y);
    if (L < 1e-9) return null;
    return add(last, mul(d, Number(m[1]) / L));
  }
  return null;
}

// --- Transforms ---------------------------------------------------------------------------
export function transform(e: CadEntity, f: (p: Pt) => Pt, angleDelta = 0, mirrored = false): CadEntity {
  switch (e.kind) {
    case 'line':
      return { ...e, a: f(e.a), b: f(e.b) };
    case 'poly':
      return { ...e, pts: e.pts.map(f) };
    case 'circle':
      return { ...e, c: f(e.c) };
    case 'text':
      return { ...e, p: f(e.p), rot: e.rot + angleDelta };
    case 'dim':
      return { ...e, a: f(e.a), b: f(e.b), off: mirrored ? -e.off : e.off };
  }
}
export const moveBy = (e: CadEntity, d: Pt) => transform(e, (p) => add(p, d));
export const rotateAbout = (e: CadEntity, c: Pt, deg: number) => transform(e, (p) => rot(p, c, (deg * Math.PI) / 180), deg);
export function mirrorAcross(e: CadEntity, a: Pt, b: Pt): CadEntity {
  const d = sub(b, a);
  const L2 = d.x * d.x + d.y * d.y || 1;
  const f = (p: Pt) => {
    const t = ((p.x - a.x) * d.x + (p.y - a.y) * d.y) / L2;
    const foot = add(a, mul(d, t));
    return sub(mul(foot, 2), p);
  };
  return transform(e, f, 0, true);
}

/** Rectangle from two opposite corners, aligned to axes rotated by `baseDeg` (the layout grid). */
export function rectangle(a: Pt, c: Pt, baseDeg: number): Pt[] {
  const ang = (baseDeg * Math.PI) / 180;
  const u = { x: Math.cos(ang), y: Math.sin(ang) };
  const v = { x: -u.y, y: u.x };
  const d = sub(c, a);
  const du = d.x * u.x + d.y * u.y;
  return [a, add(a, mul(u, du)), c, sub(c, mul(u, du))].map((p, i) => (i === 3 ? add(a, mul(v, d.x * v.x + d.y * v.y)) : p));
}

/** Angle in degrees (counter-clockwise from east) of a→b. */
export const angleOf = (a: Pt, b: Pt) => (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
