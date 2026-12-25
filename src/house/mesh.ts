// Turns a plan into plain boxes. The 3D views, the axonometric preview and the tests all read this one list,
// so a wall in 3D always has the measurements of the wall in the plan.
import { clearBox, d, mm, shell, w, wallsOf } from './geom';
import { itemOf } from './furniture/catalog';
import { footOf, furnitureOf, sizeOf } from './furniture/place';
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

/** Plain boxes standing in for the furniture, for drawings and small previews. Same pieces and places as everywhere else. */
function furnish(r: Room, c: Box, level: number, plan: HousePlan, top: boolean): MeshBox[] {
  const out: MeshBox[] = [];
  for (const p of furnitureOf(plan, level, r)) {
    const it = itemOf(p.k)!;
    if (it.z !== undefined) continue;
    const [pw, pd, ph] = sizeOf(p);
    // Part of the piece, in its own frame: x from the left, y from the back.
    const part = (
      kind: MeshKind,
      x: number,
      y: number,
      ww: number,
      dd: number,
      z: number,
      h: number,
      tone = 0,
    ) => {
      const u0 = x - pw / 2;
      const v1 = pd / 2 - y;
      const [a0, b0, a1, b1] = [u0, v1 - dd, u0 + ww, v1];
      const q = ((p.rot % 360) + 360) % 360;
      const [x0, y0, x1, y1] =
        q === 0
          ? [a0, b0, a1, b1]
          : q === 90
            ? [-b1, a0, -b0, a1]
            : q === 180
              ? [-a1, -b1, -a0, -b0]
              : [b0, -a1, b1, -a0];
      out.push({
        kind,
        level,
        x: p.x + x0,
        y: p.y + y0,
        z,
        w: x1 - x0,
        d: y1 - y0,
        h,
        room: r.id,
        roomKind: r.kind,
        tone,
      });
    };
    const id = p.k;
    if (id.startsWith('bed_')) {
      part('furniture', 0, 0, pw, 0.08, 0, 1);
      part('furniture', 0, 0.08, pw, pd - 0.08, 0, 0.28);
      part('soft', 0.04, 0.1, pw - 0.08, pd - 0.14, 0.28, 0.24);
      part('soft', 0.1, 0.16, pw - 0.2, 0.42, 0.52, 0.1, 1);
    } else if (id.startsWith('sofa') || id === 'armchair') {
      part('soft', 0, 0, pw, 0.22, 0.08, ph - 0.12, 1);
      part('soft', 0, 0.22, 0.17, pd - 0.22, 0.08, 0.54, 1);
      part('soft', pw - 0.17, 0.22, 0.17, pd - 0.22, 0.08, 0.54, 1);
      part('soft', 0.17, 0.22, pw - 0.34, pd - 0.22, 0.08, 0.38);
    } else if (id.startsWith('dining') || id === 'coffee_table' || id === 'garden_table' || id === 'desk') {
      const h = id === 'coffee_table' ? 0.4 : id === 'garden_table' ? 0.46 : 0.74;
      part('furniture', 0, 0, pw, pd, h - 0.05, 0.05);
      for (const [x, y] of [
        [0.05, 0.05],
        [pw - 0.1, 0.05],
        [0.05, pd - 0.1],
        [pw - 0.1, pd - 0.1],
      ])
        part('furniture', x, y, 0.05, 0.05, 0, h - 0.05);
    } else if (/chair/.test(id)) {
      part('soft', 0.04, 0.06, pw - 0.08, pd - 0.1, 0.38, 0.08);
      part('soft', 0.04, 0, pw - 0.08, 0.06, 0.2, ph - 0.2, 1);
    } else if (id === 'tv_unit') {
      part('furniture', 0, 0, pw, pd, 0, 0.46);
      part('glass', 0.18, 0.06, pw - 0.36, 0.04, 0.6, 0.84);
    } else if (id === 'car') {
      part('car', 0.13, 0.05, pw - 0.26, pd - 0.1, 0.28, 0.62);
      part('car', 0.25, 0.4, pw - 0.5, 1.9, 0.9, 0.5, 1);
    } else if (id === 'rug') {
      out.push({
        kind: 'floor',
        level,
        x: footOf(p).x0,
        y: footOf(p).y0,
        z: 0.002,
        w: w(footOf(p)),
        d: d(footOf(p)),
        h: 0.012,
        room: r.id,
        roomKind: r.kind,
        tone: 2,
      });
    } else if (/plant|planter|tree|palm|shrub/.test(id)) part('plant', 0, 0, pw, pd, 0, ph);
    else if (/^counter|vanity/.test(id)) part('furniture', 0, 0, pw, pd, 0, 0.87);
    else if (id === 'wc') {
      part('fixture', 0, 0, pw, 0.18, 0, 0.8);
      part('fixture', 0.02, 0.18, pw - 0.04, pd - 0.18, 0, 0.42);
    } else if (id === 'shower') part('fixture', 0, 0, pw, pd, 0, 0.04);
    else if (id === 'floor_lamp' || id === 'jhula') continue;
    else
      part(
        it.category === 'Bathroom' || it.category === 'Kitchen' || it.category === 'Utility'
          ? 'fixture'
          : 'furniture',
        0,
        0,
        pw,
        pd,
        0,
        ph,
      );
  }
  if (r.kind === 'stairs' && !top) out.push(...stairBoxes(r, c, level, plan));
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
