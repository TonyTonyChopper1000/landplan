// Geometry shared by the generator, checks, drawings and 3D.
import { area as polyArea, type Poly, type Pt, type Region } from '@/engine/geometry';
import { bufferLine, difference, intersect } from '@/engine/clip';
import type { Box, Floor, HousePlan, HouseSite, Opening, Room, Side, Transform } from './types';

export const EPS = 1e-6;
export const w = (b: Box) => b.x1 - b.x0;
export const d = (b: Box) => b.y1 - b.y0;
export const boxPoly = (b: Box): Poly => [
  { x: b.x0, y: b.y0 },
  { x: b.x1, y: b.y0 },
  { x: b.x1, y: b.y1 },
  { x: b.x0, y: b.y1 },
];
export const bboxOf = (pts: Pt[]): Box => ({
  x0: Math.min(...pts.map((p) => p.x)),
  y0: Math.min(...pts.map((p) => p.y)),
  x1: Math.max(...pts.map((p) => p.x)),
  y1: Math.max(...pts.map((p) => p.y)),
});
export const mid = (b: Box): Pt => ({ x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 });
/** Work in whole millimetres so edits, saves and exports compare exactly. */
export const mm = (n: number) => Math.round(n * 1000) / 1000;

export function toWorld(p: Pt, t: Transform): Pt {
  const c = Math.cos(t.rot);
  const s = Math.sin(t.rot);
  return { x: t.x + p.x * c - p.y * s, y: t.y + p.x * s + p.y * c };
}
export function toLocal(p: Pt, t: Transform): Pt {
  const c = Math.cos(t.rot);
  const s = Math.sin(t.rot);
  const dx = p.x - t.x;
  const dy = p.y - t.y;
  return { x: dx * c + dy * s, y: -dx * s + dy * c };
}

/** Angle to rotate an up-pointing arrow so it shows true north on the local drawing (degrees clockwise). */
export function northOnDrawing(site: HouseSite): number {
  // World north direction, expressed in the local frame.
  const a = Math.PI / 2 + (site.northOffset * Math.PI) / 180 - site.transform.rot;
  return 90 - (a * 180) / Math.PI;
}

/** Which setback applies to a boundary edge, by the direction its outside faces. */
export function edgeSide(a: Pt, b: Pt): Side {
  const nx = b.y - a.y;
  const ny = -(b.x - a.x);
  if (Math.abs(ny) >= Math.abs(nx)) return ny < 0 ? 'front' : 'rear';
  return nx < 0 ? 'left' : 'right';
}

/** Site minus edge-specific setbacks and no-build areas. */
export function envelope(site: HouseSite): Region {
  let r: Region = [site.polygon];
  site.polygon.forEach((a, i) => {
    const b = site.polygon[(i + 1) % site.polygon.length];
    const s = site.setbacks[edgeSide(a, b)];
    if (s > 0) r = difference(r, bufferLine([a, b], s));
  });
  if (site.restricted.length) r = difference(r, site.restricted);
  return r.filter((ring) => polyArea(ring) > 0.5);
}

const inside = (b: Box, env: Region, tol = 0.02): boolean => {
  const out = difference([boxPoly(b)], env);
  return out.reduce((s, ring) => s + polyArea(ring), 0) <= tol;
};

/** Largest street-aligned rectangle that fits the envelope, at least minW wide. */
export function largestRect(env: Region, minW = 0): Box | null {
  if (!env.length) return null;
  const xs = env.flat().map((p) => p.x);
  const ys = env.flat().map((p) => p.y);
  const x0 = Math.min(...xs);
  const x1 = Math.max(...xs);
  const y0 = Math.min(...ys);
  const y1 = Math.max(...ys);
  const full = { x0: mm(x0), y0: mm(y0), x1: mm(x1), y1: mm(y1) };
  if (inside(full, env)) return full;
  const n = 0.2;
  const nx = Math.floor((x1 - x0) / n + 1e-6);
  const ny = Math.floor((y1 - y0) / n + 1e-6);
  if (nx < 1 || ny < 1 || nx * ny > 90000) return null;
  const cell = (i: number, j: number): Box => ({
    x0: x0 + i * n,
    y0: y0 + j * n,
    x1: x0 + (i + 1) * n,
    y1: y0 + (j + 1) * n,
  });
  const h = new Array<number>(nx).fill(0);
  let best: { b: Box; a: number } | null = null;
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) h[i] = cellInside(cell(i, j), env) ? h[i] + 1 : 0;
    for (let i = 0; i < nx; i++) {
      let min = Infinity;
      for (let k = i; k < nx && h[k] > 0; k++) {
        min = Math.min(min, h[k]);
        const wide = (k - i + 1) * n;
        const a = wide * min * n;
        if (wide >= minW && (!best || a > best.a))
          best = {
            a,
            b: { x0: x0 + i * n, y0: y0 + (j + 1 - min) * n, x1: x0 + (k + 1) * n, y1: y0 + (j + 1) * n },
          };
      }
    }
  }
  if (!best) return null;
  const b = { x0: mm(best.b.x0), y0: mm(best.b.y0), x1: mm(best.b.x1), y1: mm(best.b.y1) };
  return inside(b, env, 0.05) ? b : null;
}

function cellInside(b: Box, env: Region): boolean {
  // All four corners and the centre; holes and notches thinner than the grid are caught by the final check.
  return [...boxPoly(b), mid(b)].every(
    (p) => env.reduce((n, ring) => n + (hit(p, ring) ? 1 : 0), 0) % 2 === 1,
  );
}
function hit(p: Pt, ring: Poly): boolean {
  let c = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i];
    const b = ring[j];
    // Count a point on the boundary as inside.
    const cross = (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);
    if (
      Math.abs(cross) < 1e-6 &&
      Math.min(a.x, b.x) - 1e-6 <= p.x &&
      p.x <= Math.max(a.x, b.x) + 1e-6 &&
      Math.min(a.y, b.y) - 1e-6 <= p.y &&
      p.y <= Math.max(a.y, b.y) + 1e-6
    )
      return true;
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) c = !c;
  }
  return c;
}

export const containedIn = (b: Box, env: Region) => inside(b, env, 0.05);
export const overlapArea = (a: Box, b: Box) =>
  Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) *
  Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0));
export const envelopeArea = (env: Region) => env.reduce((s, r) => s + polyArea(r), 0);
export const clipTo = (r: Region, env: Region) => intersect(r, env);

/** Centreline rectangle of the outside walls. */
export const shell = (p: Pick<HousePlan, 'footprint' | 'wall'>): Box => {
  const t = p.wall.ext / 2;
  return {
    x0: mm(p.footprint.x0 + t),
    y0: mm(p.footprint.y0 + t),
    x1: mm(p.footprint.x1 - t),
    y1: mm(p.footprint.y1 - t),
  };
};

const same = (a: number, b: number) => Math.abs(a - b) < 1e-4;

export function outerSides(b: Box, s: Box): Side[] {
  const out: Side[] = [];
  if (same(b.y0, s.y0)) out.push('front');
  if (same(b.y1, s.y1)) out.push('rear');
  if (same(b.x0, s.x0)) out.push('left');
  if (same(b.x1, s.x1)) out.push('right');
  return out;
}

/** Inside faces of a room: what a tape measure would read. */
export function clearBox(room: Room, plan: Pick<HousePlan, 'footprint' | 'wall'>): Box {
  const s = shell(plan);
  const o = outerSides(room.box, s);
  const t = (side: Side) => (o.includes(side) ? plan.wall.ext : plan.wall.int) / 2;
  return {
    x0: mm(room.box.x0 + t('left')),
    y0: mm(room.box.y0 + t('front')),
    x1: mm(room.box.x1 - t('right')),
    y1: mm(room.box.y1 - t('rear')),
  };
}
export const clearArea = (room: Room, plan: Pick<HousePlan, 'footprint' | 'wall'>) => {
  const c = clearBox(room, plan);
  return w(c) * d(c);
};

export type WallLine = { axis: 'h' | 'v'; c: number; lo: number; hi: number };

/** The stretch of wall two rooms share, or null. */
export function sharedEdge(a: Box, b: Box): WallLine | null {
  if (same(a.x1, b.x0) || same(a.x0, b.x1)) {
    const lo = Math.max(a.y0, b.y0);
    const hi = Math.min(a.y1, b.y1);
    if (hi - lo > 0.05) return { axis: 'v', c: same(a.x1, b.x0) ? a.x1 : a.x0, lo, hi };
  }
  if (same(a.y1, b.y0) || same(a.y0, b.y1)) {
    const lo = Math.max(a.x0, b.x0);
    const hi = Math.min(a.x1, b.x1);
    if (hi - lo > 0.05) return { axis: 'h', c: same(a.y1, b.y0) ? a.y1 : a.y0, lo, hi };
  }
  return null;
}
export function sideEdge(b: Box, side: Side): WallLine {
  if (side === 'front') return { axis: 'h', c: b.y0, lo: b.x0, hi: b.x1 };
  if (side === 'rear') return { axis: 'h', c: b.y1, lo: b.x0, hi: b.x1 };
  if (side === 'left') return { axis: 'v', c: b.x0, lo: b.y0, hi: b.y1 };
  return { axis: 'v', c: b.x1, lo: b.y0, hi: b.y1 };
}

export const roomOf = (f: Floor, id: string) => f.rooms.find((r) => r.id === id);

/** Where an opening sits now. Openings follow their rooms, so a moved wall carries its doors with it. */
export function openingLine(f: Floor, o: Opening, s: Box): WallLine | null {
  const a = roomOf(f, o.a);
  if (!a) return null;
  if (typeof o.b === 'object')
    return outerSides(a.box, s).includes(o.b.side) ? sideEdge(a.box, o.b.side) : null;
  const b = roomOf(f, o.b);
  return b ? sharedEdge(a.box, b.box) : null;
}

export type WallSegment = WallLine & {
  exterior: boolean;
  thickness: number;
  rooms: string[];
  openings: { o: Opening; lo: number; hi: number }[];
  /** 'none': open edge (car bay to street). 'rail': balcony or courtyard edge. */
  build: 'wall' | 'rail' | 'none';
};

/** Every wall on a floor, split where the rooms on either side change. */
export function wallsOf(plan: HousePlan, level: number): WallSegment[] {
  const f = plan.floors[level];
  const s = shell(plan);
  const out: WallSegment[] = [];
  const lines = new Map<string, { axis: 'h' | 'v'; c: number }>();
  for (const r of f.rooms)
    for (const [axis, c] of [
      ['v', r.box.x0],
      ['v', r.box.x1],
      ['h', r.box.y0],
      ['h', r.box.y1],
    ] as const)
      lines.set(`${axis}${c.toFixed(3)}`, { axis, c });
  for (const { axis, c } of lines.values()) {
    const v = axis === 'v';
    const touching = f.rooms.filter((r) =>
      v ? same(r.box.x0, c) || same(r.box.x1, c) : same(r.box.y0, c) || same(r.box.y1, c),
    );
    const cuts = Array.from(
      new Set(touching.flatMap((r) => (v ? [r.box.y0, r.box.y1] : [r.box.x0, r.box.x1])).map((n) => mm(n))),
    ).sort((p, q) => p - q);
    for (let i = 0; i + 1 < cuts.length; i++) {
      const lo = cuts[i];
      const hi = cuts[i + 1];
      const m = (lo + hi) / 2;
      const rs = touching.filter((r) => (v ? r.box.y0 < m && r.box.y1 > m : r.box.x0 < m && r.box.x1 > m));
      if (!rs.length || hi - lo < 1e-3) continue;
      const exterior = v ? same(c, s.x0) || same(c, s.x1) : same(c, s.y0) || same(c, s.y1);
      const kinds = rs.map((r) => r.kind);
      let build: WallSegment['build'] = 'wall';
      if (exterior && kinds.every((k) => k === 'balcony' || k === 'terrace')) build = 'rail';
      if (exterior && kinds.every((k) => k === 'parking') && !v && same(c, s.y0)) build = 'none';
      const openings = f.openings.flatMap((o) => {
        const ids = [o.a, ...(typeof o.b === 'string' ? [o.b] : [])];
        const l = openingLine(f, o, s);
        if (!l || l.axis !== axis || !same(l.c, c)) return [];
        if (!ids.every((id) => rs.some((r) => r.id === id))) return [];
        if (o.at < lo - 1e-6 || o.at > hi + 1e-6) return [];
        return [{ o, lo: Math.max(lo, o.at - o.width / 2), hi: Math.min(hi, o.at + o.width / 2) }];
      });
      out.push({
        axis,
        c,
        lo,
        hi,
        exterior,
        thickness: exterior ? plan.wall.ext : plan.wall.int,
        rooms: rs.map((r) => r.id),
        openings,
        build,
      });
    }
  }
  return out;
}

export function quantities(plan: HousePlan) {
  const perFloor = plan.floors.map((f) => {
    const outdoor = f.rooms.filter((r) => ['balcony', 'parking', 'courtyard', 'terrace'].includes(r.kind));
    const inside = f.rooms.filter((r) => !outdoor.includes(r));
    const carpet = inside
      .filter((r) => r.kind !== 'stairs' && r.kind !== 'lift')
      .reduce((s, r) => s + clearArea(r, plan), 0);
    const circ = inside
      .filter((r) => r.kind === 'hall' || r.kind === 'stairs' || r.kind === 'lift')
      .reduce((s, r) => s + clearArea(r, plan), 0);
    // Built-up counts covered floor. Terraces and courtyards are open to the sky, so they are left out.
    const sky = f.rooms
      .filter((r) => r.kind === 'terrace' || r.kind === 'courtyard')
      .reduce((s, r) => s + clearArea(r, plan), 0);
    return {
      level: f.level,
      name: f.name,
      builtUp: w(plan.footprint) * d(plan.footprint) - sky,
      carpet,
      circulation: circ,
      outdoor: outdoor.reduce((s, r) => s + clearArea(r, plan), 0),
    };
  });
  const sum = (k: 'builtUp' | 'carpet' | 'circulation' | 'outdoor') => perFloor.reduce((s, f) => s + f[k], 0);
  return {
    perFloor,
    builtUp: sum('builtUp'),
    carpet: sum('carpet'),
    circulation: sum('circulation'),
    outdoor: sum('outdoor'),
  };
}
