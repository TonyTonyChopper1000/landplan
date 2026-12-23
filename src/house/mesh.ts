// Turns a plan into plain boxes. The 3D views, the axonometric preview and the tests all read this one list,
// so a wall in 3D always has the measurements of the wall in the plan.
import { clearBox, d, mm, shell, w, wallsOf } from './geom';
import type { Box, HousePlan, Room } from './types';

export type MeshKind =
  | 'wall'
  | 'slab'
  | 'floor'
  | 'glass'
  | 'frame'
  | 'door'
  | 'stair'
  | 'rail'
  | 'furniture'
  | 'soft'
  | 'fixture'
  | 'car'
  | 'parapet'
  | 'plant';
/** Box in local metres; z is up from the floor's own level. */
export type MeshBox = {
  kind: MeshKind;
  level: number;
  x: number;
  y: number;
  z: number;
  w: number;
  d: number;
  h: number;
  room?: string;
  roomKind?: Room['kind'];
  rooms?: string[];
  tone?: number;
};

export const SLAB = 0.15;

export function houseBoxes(plan: HousePlan): MeshBox[] {
  const out: MeshBox[] = [];
  const S = shell(plan);
  plan.floors.forEach((f, level) => {
    const H = plan.floorHeight - SLAB;
    const top = level === plan.floors.length - 1;
    for (const r of f.rooms) {
      if (r.kind === 'courtyard' || (r.kind === 'stairs' && level > 0) || (r.kind === 'lift' && level > 0))
        continue;
      const o = r.box;
      const edge = (v: number, s: number, sign: number) =>
        Math.abs(v - s) < 1e-4 ? (sign * plan.wall.ext) / 2 : 0;
      const b: Box = {
        x0: o.x0 + edge(o.x0, S.x0, -1),
        x1: o.x1 + edge(o.x1, S.x1, 1),
        y0: o.y0 + edge(o.y0, S.y0, -1),
        y1: o.y1 + edge(o.y1, S.y1, 1),
      };
      out.push({
        kind: 'slab',
        level,
        x: b.x0,
        y: b.y0,
        z: -SLAB,
        w: w(b),
        d: d(b),
        h: SLAB - 0.02,
        room: r.id,
        roomKind: r.kind,
      });
      const c = clearBox(r, plan);
      out.push({
        kind: 'floor',
        level,
        x: c.x0,
        y: c.y0,
        z: -0.02,
        w: w(c),
        d: d(c),
        h: 0.02,
        room: r.id,
        roomKind: r.kind,
      });
    }
    for (const s of wallsOf(plan, level)) {
      if (s.build === 'none') continue;
      const t = s.thickness;
      const box = (
        lo: number,
        hi: number,
        z: number,
        h: number,
        kind: MeshKind,
        th = t,
        extra: Partial<MeshBox> = {},
      ) => {
        if (hi - lo < 1e-3 || h < 1e-3) return;
        out.push({
          kind,
          level,
          ...(s.axis === 'h'
            ? { x: lo, y: s.c - th / 2, w: hi - lo, d: th }
            : { x: s.c - th / 2, y: lo, w: th, d: hi - lo }),
          z,
          h,
          rooms: s.rooms,
          ...extra,
        });
      };
      // Run walls through the corner so no notch shows, but never past the outside face.
      const lim = s.axis === 'h' ? [S.x0, S.x1] : [S.y0, S.y1];
      const cap = (v: number, sign: number) =>
        mm(v + (Math.abs(v - lim[sign < 0 ? 0 : 1]) < 1e-4 ? (sign * plan.wall.ext) / 2 : 0));
      const lo = cap(s.lo, -1);
      const hi = cap(s.hi, 1);
      if (s.build === 'rail') {
        box(lo, hi, 0, 1.05, 'rail', 0.08);
        continue;
      }
      let at = lo;
      for (const q of [...s.openings].sort((a, b) => a.lo - b.lo)) {
        box(at, q.lo, 0, H, 'wall');
        const { o } = q;
        if (o.sill > 0) box(q.lo, q.hi, 0, o.sill, 'wall');
        const head = o.sill + o.height;
        box(q.lo, q.hi, head, H - head, 'wall');
        if (o.kind === 'window') {
          box(q.lo, q.hi, o.sill, o.height, 'glass', 0.03);
          box(q.lo, q.hi, o.sill - 0.04, 0.05, 'frame', t + 0.06);
        } else if (o.kind !== 'open') box(q.lo, q.hi, 0, o.height, 'door', 0.045, { room: o.id });
        at = q.hi;
      }
      box(at, hi, 0, H, 'wall');
    }
    for (const r of f.rooms) out.push(...furnish(r, clearBox(r, plan), level, plan, top));
    if (top) {
      const e = plan.footprint;
      for (const b of [
        { x: e.x0, y: e.y0, w: w(e), d: 0.12 },
        { x: e.x0, y: e.y1 - 0.12, w: w(e), d: 0.12 },
        { x: e.x0, y: e.y0, w: 0.12, d: d(e) },
        { x: e.x1 - 0.12, y: e.y0, w: 0.12, d: d(e) },
      ])
        out.push({ kind: 'parapet', level, ...b, z: plan.floorHeight, h: 0.9 });
    }
  });
  return out;
}

/** Furniture at real sizes, kept off doors by choosing the wall opposite the hall. */
function furnish(r: Room, c: Box, level: number, plan: HousePlan, top: boolean): MeshBox[] {
  const out: MeshBox[] = [];
  const W = w(c);
  const D = d(c);
  const S = shell(plan);
  const put = (kind: MeshKind, x: number, y: number, ww: number, dd: number, h: number, z = 0, tone = 0) => {
    const bx = Math.max(c.x0, Math.min(c.x1 - ww, x));
    const by = Math.max(c.y0, Math.min(c.y1 - dd, y));
    if (ww > W + 1e-6 || dd > D + 1e-6) return;
    out.push({ kind, level, x: bx, y: by, z, w: ww, d: dd, h, room: r.id, roomKind: r.kind, tone });
  };
  const front = Math.abs(r.box.y0 - S.y0) < 1e-4;
  const cx = (c.x0 + c.x1) / 2;
  const cy = (c.y0 + c.y1) / 2;
  const far = (dd: number) => (front ? c.y0 : c.y1 - dd);
  switch (r.kind) {
    case 'bedroom': {
      const bw = W * D > 11 ? 1.8 : 1.5;
      const bed = (x: number, y: number, ww: number, dd: number, head: 'x0' | 'x1' | 'y0' | 'y1') => {
        put('furniture', x, y, ww, dd, 0.28);
        put('soft', x + 0.04, y + 0.04, ww - 0.08, dd - 0.08, 0.2, 0.28);
        const p = 0.42;
        const strip =
          head === 'x0'
            ? [x + 0.08, y + 0.12, p, dd - 0.24]
            : head === 'x1'
              ? [x + ww - p - 0.08, y + 0.12, p, dd - 0.24]
              : head === 'y0'
                ? [x + 0.12, y + 0.08, ww - 0.24, p]
                : [x + 0.12, y + dd - p - 0.08, ww - 0.24, p];
        put('soft', strip[0], strip[1], strip[2], strip[3], 0.1, 0.48, 1);
      };
      if (D >= 2.9) {
        const y = far(2);
        bed(cx - bw / 2, y, bw, 2, front ? 'y0' : 'y1');
        for (const x of [cx - bw / 2 - 0.5, cx + bw / 2 + 0.05])
          if (x > c.x0 && x + 0.45 < c.x1) put('furniture', x, far(0.4), 0.45, 0.4, 0.45);
      } else bed(c.x0, cy - bw / 2, 2, bw, 'x0');
      break;
    }
    case 'living': {
      const l = Math.min(2.2, W - 1.2);
      put('soft', cx - l / 2, far(0.9) + (front ? 0.15 : -0.15), l, 0.85, 0.42);
      put('soft', cx - l / 2, front ? c.y0 + 0.15 : c.y1 - 0.4, l, 0.22, 0.42, 0.42, 1);
      put('furniture', cx - 0.5, cy - 0.25, 1, 0.55, 0.38);
      put('soft', c.x1 - 0.95, cy - 0.4, 0.8, 0.8, 0.42, 0, 1);
      put('floor', cx - 1.1, cy - 0.8, 2.2, 1.5, 0.015, 0.002);
      out[out.length - 1].tone = 2;
      break;
    }
    case 'dining':
      if (Math.min(W, D) >= 1.7) {
        const tl = Math.min(1.5, W - 1.6);
        if (tl < 0.8) break;
        put('furniture', cx - tl / 2, cy - 0.4, tl, 0.8, 0.05, 0.7);
        put('furniture', cx - 0.08, cy - 0.08, 0.16, 0.16, 0.7);
        for (const k of [0.25, 0.75])
          for (const s of [-1, 1])
            put('soft', cx - tl / 2 + tl * k - 0.2, cy + s * 0.55 - 0.2, 0.4, 0.4, 0.45, 0, 1);
      }
      break;
    case 'kitchen': {
      put('furniture', c.x0, far(0.6), W, 0.6, 0.86);
      put('fixture', cx - 0.3, far(0.42) + (front ? 0.08 : -0.08), 0.6, 0.42, 0.03, 0.87);
      const right = Math.abs(r.box.x1 - S.x1) < 1e-4;
      if (D > 2.4) {
        put('furniture', right ? c.x1 - 0.6 : c.x0, front ? c.y0 + 0.6 : c.y1 - 2, 0.6, 1.4, 0.86);
        put('fixture', right ? c.x0 : c.x1 - 0.65, front ? c.y0 + 0.65 : c.y1 - 1.3, 0.65, 0.65, 1.75);
      }
      break;
    }
    case 'bath':
      put('fixture', cx - 0.19, far(0.68), 0.38, 0.68, 0.42);
      if (D > 1.6) put('fixture', c.x0, cy - 0.25, 0.42, 0.5, 0.12, 0.72);
      break;
    case 'study':
      put('furniture', cx - 0.7, far(0.6), 1.4, 0.6, 0.74);
      put('soft', cx - 0.25, front ? c.y0 + 0.7 : c.y1 - 1.2, 0.5, 0.5, 0.46);
      break;
    case 'puja':
      put('furniture', cx - 0.4, far(0.35), 0.8, 0.35, 0.9);
      break;
    case 'utility':
      put('fixture', c.x0, far(0.6), 0.6, 0.6, 0.85);
      break;
    case 'parking':
      put('car', cx - 0.85, Math.max(c.y0, c.y1 - 4), 1.7, Math.min(3.9, D - 0.1), 0.55, 0.28);
      put('car', cx - 0.75, Math.max(c.y0 + 0.5, c.y1 - 3), 1.5, Math.min(2, D - 1), 0.5, 0.83, 1);
      break;
    case 'balcony':
    case 'terrace':
      put('plant', c.x0 + 0.1, c.y0 + 0.1, 0.4, 0.4, 0.7);
      put('plant', c.x1 - 0.5, c.y0 + 0.1, 0.4, 0.4, 0.55);
      break;
    case 'courtyard':
      if (level === 0) put('plant', cx - 0.45, cy - 0.45, 0.9, 0.9, 2.2);
      break;
    case 'stairs': {
      if (top) break;
      out.push(...stairBoxes(r, c, level, plan));
      break;
    }
  }
  return out;
}

export type StairRun = { risers: number; riser: number; tread: number; along: 'x' | 'y'; fromLo: boolean };
/** Dog-leg stair: two equal flights with a landing at the closed end. */
export function stairRun(r: Room, plan: HousePlan, level: number): StairRun {
  const along = w(r.box) >= d(r.box) ? 'x' : 'y';
  const f = plan.floors[level];
  const hub = f.rooms.find((q) => q.kind === 'hall' || q.kind === 'dining');
  const fromLo = hub ? (along === 'x' ? hub.box.x1 <= r.box.x0 + 1e-4 : hub.box.y1 <= r.box.y0 + 1e-4) : true;
  let risers = Math.ceil(plan.floorHeight / 0.175);
  if (risers % 2) risers++;
  const c = clearBox(r, plan);
  const len = along === 'x' ? w(c) : d(c);
  const wide = along === 'x' ? d(c) : w(c);
  const landing = Math.min(1.1, Math.max(0.9, wide / 2 - 0.05));
  return {
    risers,
    riser: plan.floorHeight / risers,
    tread: Math.min(0.28, (len - landing) / (risers / 2 - 1)),
    along,
    fromLo,
  };
}

function stairBoxes(r: Room, c: Box, level: number, plan: HousePlan): MeshBox[] {
  const s = stairRun(r, plan, level);
  const out: MeshBox[] = [];
  const n = s.risers / 2;
  const len = s.along === 'x' ? w(c) : d(c);
  const wide = s.along === 'x' ? d(c) : w(c);
  const fw = (wide - 0.08) / 2;
  const run = (n - 1) * s.tread;
  const land = len - run;
  const add = (a: number, b: number, side: 0 | 1, z: number, h: number, full = false) => {
    const lo = s.fromLo ? a : len - b;
    const p = side ? wide - fw : 0;
    const ww = full ? wide : fw;
    const q = full ? 0 : p;
    out.push({
      kind: 'stair',
      level,
      ...(s.along === 'x'
        ? { x: c.x0 + lo, y: c.y0 + q, w: b - a, d: ww }
        : { x: c.x0 + q, y: c.y0 + lo, w: ww, d: b - a }),
      z,
      h,
      room: r.id,
      roomKind: 'stairs',
    });
  };
  for (let i = 0; i < n - 1; i++) add(i * s.tread, (i + 1) * s.tread, 0, 0, (i + 1) * s.riser);
  add(run, run + land, 0, n * s.riser - 0.15, 0.15, true);
  for (let i = 0; i < n - 1; i++)
    add(run - (i + 1) * s.tread, run - i * s.tread, 1, (n + i + 1) * s.riser - 0.18, 0.18);
  return out;
}
