// The building itself: walls with a finish per room, frames, glass, curtains, slabs, ceilings, stairs, rails and roof.
// Everything is read from wallsOf() and the rooms, so it always has the measurements of the drawn plan.
import type { BufferGeometry } from 'three';
import {
  clearBox,
  d,
  openingLine,
  outerSides,
  roomOf,
  shell,
  w,
  wallsOf,
  type WallSegment,
} from '@/house/geom';
import { footOf, furnitureOf, isSolid, roomKey } from '@/house/furniture/place';
import type { FloorFinish, HouseStyle } from '@/house/furniture/catalog';
import { SLAB, stairRun } from '@/house/mesh';
import type { Box, HousePlan, Placed, Room, RoomKind, Side } from '@/house/types';
import { Mesher } from './mesher';

export const OPEN_AIR = new Set<RoomKind>(['balcony', 'terrace', 'courtyard', 'parking']);
const VOID = (r: Room, level: number) =>
  r.kind === 'courtyard' || (level > 0 && (r.kind === 'stairs' || r.kind === 'lift'));

/** The finish laid in a room: the owner's choice, else the style's for that kind of room. */
export function finishOf(plan: HousePlan, level: number, r: Room, s: HouseStyle): FloorFinish {
  const own = plan.decor?.floors?.[roomKey(level, r.id)];
  if (own) return own as FloorFinish;
  switch (r.kind) {
    case 'bedroom':
    case 'study':
      return s.bed;
    case 'bath':
    case 'utility':
      return 'antiskid';
    case 'balcony':
    case 'terrace':
      return 'terracotta';
    case 'parking':
    case 'courtyard':
      return 'pavers';
    case 'puja':
      return 'marble';
    case 'store':
      return 'grey';
    default:
      return s.living;
  }
}

/** Which walls a piece belongs to, so the ones between you and the rooms can be lowered. */
export type WallGroup = Side | 'in';
export type Built = { group: WallGroup; key: string; geometry: BufferGeometry }[];

const list = (m: Mesher): Built =>
  [...m.done()].map(([k, geometry]) => {
    const [group, key] = k.split('|');
    return { group: group as WallGroup, key, geometry };
  });

/** Walls of one floor up to height `H` above its floor. */
export function wallMesh(plan: HousePlan, level: number, H: number): Built {
  const m = new Mesher();
  const f = plan.floors[level];
  const S = shell(plan);
  const FP = plan.footprint;
  const full = H > plan.floorHeight - SLAB - 0.01;
  const accent = new Map<string, Side>();
  for (const r of f.rooms) {
    const lead = furnitureOf(plan, level, r).find((p) =>
      r.kind === 'bedroom' ? p.k.startsWith('bed_') : r.kind === 'living' ? p.k === 'tv_unit' : false,
    );
    if (lead) accent.set(r.id, (['rear', 'left', 'front', 'right'] as Side[])[(lead.rot / 90) % 4]);
  }
  const faceOf = (id: string | undefined, side: Side): string => {
    const r = id ? roomOf(f, id) : undefined;
    if (!r || OPEN_AIR.has(r.kind)) return 'facade';
    if (r.kind === 'bath') return 'walltile';
    return accent.get(r.id) === side ? 'wall_accent' : 'wall';
  };
  for (const s of wallsOf(plan, level)) {
    const h = s.axis === 'h';
    const t = s.thickness;
    const group: WallGroup = !s.exterior
      ? 'in'
      : h
        ? Math.abs(s.c - S.y0) < 1e-4
          ? 'front'
          : 'rear'
        : Math.abs(s.c - S.x0) < 1e-4
          ? 'left'
          : 'right';
    const g = (k: string) => `${group}|${k}`;
    // Along the wall, across it, up.
    const box = (
      k: string,
      a0: number,
      a1: number,
      c0: number,
      c1: number,
      z0: number,
      z1: number,
      keys: {
        lo?: string | null;
        hi?: string | null;
        minus?: string | null;
        plus?: string | null;
        t?: string | null;
        b?: string | null;
      } = {},
    ) => {
      const q = (v: string | null | undefined) => (v ? g(v) : v);
      const top = Math.min(z1, H);
      const cut = z1 > H + 1e-6 && !full;
      const T = cut ? 'cap' : keys.t;
      if (h)
        m.box(g(k), a0, a1, c0, c1, z0, top, {
          t: q(T),
          b: q(keys.b),
          f: q(keys.minus),
          r: q(keys.plus),
          l: q(keys.lo),
          x: q(keys.hi),
        });
      else
        m.box(g(k), c0, c1, a0, a1, z0, top, {
          t: q(T),
          b: q(keys.b),
          l: q(keys.minus),
          x: q(keys.plus),
          f: q(keys.lo),
          r: q(keys.hi),
        });
    };
    const near = (id: string) => {
      const r = roomOf(f, id)!;
      return (h ? (r.box.y0 + r.box.y1) / 2 : (r.box.x0 + r.box.x1) / 2) < s.c;
    };
    const minus = s.rooms.find(near);
    const plus = s.rooms.find((id) => !near(id));
    const kM = faceOf(minus, h ? 'rear' : 'right');
    const kP = faceOf(plus, h ? 'front' : 'left');
    const [L0, L1] = h ? [S.x0, S.x1] : [S.y0, S.y1];
    const lo = Math.abs(s.lo - L0) < 1e-4 ? s.lo - plan.wall.ext / 2 : s.lo;
    const hi = Math.abs(s.hi - L1) < 1e-4 ? s.hi + plan.wall.ext / 2 : s.hi;
    if (s.build === 'none') {
      // The car bay's opening keeps a beam over it.
      if (full) box('facade', lo, hi, s.c - t / 2, s.c + t / 2, 2.4, H);
      continue;
    }
    if (s.build === 'rail') {
      const at = s.c + (group === 'front' || group === 'left' ? -0.05 : 0.05);
      box('facade', lo, hi, at - 0.06, at + 0.06, 0, 0.12);
      box('railglass', lo + 0.02, hi - 0.02, at - 0.006, at + 0.006, 0.12, 0.98);
      box('metal_dark', lo, hi, at - 0.025, at + 0.025, 0.98, 1.03);
      const n = Math.max(1, Math.round((hi - lo) / 1.1));
      for (let i = 0; i <= n; i++) {
        const x = lo + 0.03 + ((hi - lo - 0.06) * i) / n;
        box('metal_dark', x - 0.018, x + 0.018, at - 0.018, at + 0.018, 0.12, 0.98);
      }
      continue;
    }
    const wall = (a: number, b: number, z0: number, z1: number, hole = '') => {
      if (z0 >= H) return;
      box('cap', a, b, s.c - t / 2, s.c + t / 2, z0, z1, {
        minus: kM,
        plus: kP,
        lo: hole ? null : 'wall',
        hi: hole ? null : 'wall',
        t: hole === 'under' ? null : 'cap',
        b: hole === 'over' ? 'wall' : null,
      });
      // Skirting along every painted room.
      if (z0 > 0) return;
      for (const [key, sg] of [
        [kM, -1],
        [kP, 1],
      ] as const)
        if (key === 'wall' || key === 'wall_accent') {
          const q = s.c + (sg * t) / 2;
          box('skirting', a, b, Math.min(q, q + sg * 0.012), Math.max(q, q + sg * 0.012), 0, 0.09, {
            [sg < 0 ? 'plus' : 'minus']: null,
          });
        }
    };
    let at = lo;
    const outward = group === 'front' || group === 'left' ? -1 : 1;
    for (const q of [...s.openings].sort((a, b) => a.lo - b.lo)) {
      wall(at, q.lo, 0, plan.floorHeight);
      at = q.hi;
      const { o } = q;
      const head = o.sill + o.height;
      if (o.sill > 0) wall(q.lo, q.hi, 0, o.sill, 'under');
      if (head < H) wall(q.lo, q.hi, head, plan.floorHeight, 'over');
      if (o.kind === 'window') {
        if (o.sill >= H) continue;
        const F = 0.045;
        const y0 = s.c - 0.035;
        const y1 = s.c + 0.035;
        box(
          'granite',
          q.lo - 0.03,
          q.hi + 0.03,
          s.c - t / 2 - 0.03,
          s.c + t / 2 + 0.03,
          o.sill - 0.03,
          o.sill,
        );
        box('frame', q.lo, q.lo + F, y0, y1, o.sill, head);
        box('frame', q.hi - F, q.hi, y0, y1, o.sill, head);
        box('frame', q.lo, q.hi, y0, y1, o.sill, o.sill + F);
        if (head <= H) box('frame', q.lo, q.hi, y0, y1, head - F, head);
        const lights = Math.max(1, Math.round((q.hi - q.lo) / 0.75));
        for (let i = 1; i < lights; i++) {
          const x = q.lo + ((q.hi - q.lo) * i) / lights;
          box('frame', x - 0.022, x + 0.022, y0 + 0.01, y1 - 0.01, o.sill, head);
        }
        box('glass', q.lo + F, q.hi - F, s.c - 0.004, s.c + 0.004, o.sill + F, head - F);
        if (!full) continue;
        if (s.exterior) {
          // Sunshade over the window.
          const e = s.c + (outward * t) / 2;
          const z = outward * 0.42;
          box(
            'trim',
            q.lo - 0.15,
            q.hi + 0.15,
            Math.min(e, e + z),
            Math.max(e, e + z),
            head + 0.08,
            head + 0.15,
          );
        }
        const r = roomOf(f, o.a)!;
        if (['bedroom', 'living', 'study', 'dining'].includes(r.kind)) {
          const side = near(r.id) ? -1 : 1;
          curtains(m, g, plan, level, r, s, q.lo, q.hi, head, s.c + (side * t) / 2 + side * 0.075);
        }
      } else if (o.kind !== 'open') {
        const J = 0.045;
        const a = s.c - t / 2 - 0.012;
        const b = s.c + t / 2 + 0.012;
        box('wood_dark', q.lo, q.lo + J, a, b, 0, head);
        box('wood_dark', q.hi - J, q.hi, a, b, 0, head);
        if (head <= H) box('wood_dark', q.lo, q.hi, a, b, head - J, head);
      }
    }
    wall(at, hi, 0, plan.floorHeight);
    // Timber cladding round the entrance and up the stairs gives the street side a second material.
    const clad =
      s.rooms.some((id) => roomOf(f, id)?.kind === 'stairs') || s.openings.some((q) => q.o.kind === 'main');
    if (full && s.exterior && clad) {
      const e = outward < 0 ? (h ? FP.y0 : FP.x0) : h ? FP.y1 : FP.x1;
      let from = lo;
      for (const q of [...s.openings, { lo: hi, hi, o: null }]) {
        box(
          'feature',
          from,
          q.lo,
          Math.min(e, e + outward * 0.025),
          Math.max(e, e + outward * 0.025),
          -SLAB,
          H,
        );
        if (q.o) {
          box(
            'feature',
            q.lo,
            q.hi,
            Math.min(e, e + outward * 0.025),
            Math.max(e, e + outward * 0.025),
            -SLAB,
            q.o.sill,
          );
          box(
            'feature',
            q.lo,
            q.hi,
            Math.min(e, e + outward * 0.025),
            Math.max(e, e + outward * 0.025),
            q.o.sill + q.o.height,
            H,
          );
        }
        from = q.hi;
      }
    }
  }
  return list(m);
}

function curtains(
  m: Mesher,
  g: (k: string) => string,
  plan: HousePlan,
  level: number,
  r: Room,
  s: WallSegment,
  lo: number,
  hi: number,
  head: number,
  c: number,
) {
  const top = head + 0.14;
  const h = s.axis === 'h';
  const wide = Math.min(0.42, (hi - lo) * 0.24);
  const [a, b] = h
    ? [clearBox(r, plan).x0 + 0.02, clearBox(r, plan).x1 - 0.02]
    : [clearBox(r, plan).y0 + 0.02, clearBox(r, plan).y1 - 0.02];
  const P = (u: number, v: number, z: number): [number, number, number] => (h ? [u, v, z] : [v, u, z]);
  for (const [from, to] of [
    [Math.max(a, lo - 0.14), lo - 0.14 + wide],
    [hi + 0.14 - wide, Math.min(b, hi + 0.14)],
  ]) {
    // Floor length unless something stands under the window.
    const blocked = furnitureOf(plan, level, r).some((p) => {
      if (!isSolid(p.k)) return false;
      const q = footOf(p);
      const [u0, u1, v0, v1] = h ? [q.x0, q.x1, q.y0, q.y1] : [q.y0, q.y1, q.x0, q.x1];
      return u0 < to && u1 > from && v0 < c + 0.08 && v1 > c - 0.08;
    });
    const z0 = blocked ? 0.78 : 0.03;
    const n = Math.max(6, Math.round((to - from) / 0.028));
    const wave = (i: number) => c + Math.sin((i / n) * Math.PI * 2 * Math.round((to - from) / 0.09)) * 0.026;
    for (let i = 0; i < n; i++) {
      const u0 = from + ((to - from) * i) / n;
      const u1 = from + ((to - from) * (i + 1)) / n;
      m.quad(
        g('curtain'),
        P(u0, wave(i), z0),
        P(u1, wave(i + 1), z0),
        P(u1, wave(i + 1), top),
        P(u0, wave(i), top),
      );
    }
  }
  m.bar(
    g('metal_dark'),
    P(Math.max(a, lo - 0.22), c, top + 0.01),
    P(Math.min(b, hi + 0.22), c, top + 0.01),
    0.022,
  );
}

const grown = (r: Room, plan: HousePlan): Box => {
  const o = outerSides(r.box, shell(plan));
  const t = plan.wall.ext / 2;
  return {
    x0: r.box.x0 - (o.includes('left') ? t : 0),
    x1: r.box.x1 + (o.includes('right') ? t : 0),
    y0: r.box.y0 - (o.includes('front') ? t : 0),
    y1: r.box.y1 + (o.includes('rear') ? t : 0),
  };
};

/** Slab, floor finishes, stairs and the ceiling hung under the slab. `room` geometry is kept apart for picking. */
export function floorMesh(
  plan: HousePlan,
  level: number,
  style: HouseStyle,
): { base: Built; rooms: { id: string; key: string; geometry: BufferGeometry }[] } {
  const m = new Mesher();
  const f = plan.floors[level];
  const S = shell(plan);
  const rooms: { id: string; key: string; geometry: BufferGeometry }[] = [];
  for (const r of f.rooms) {
    if (VOID(r, level)) continue;
    const b = grown(r, plan);
    const o = outerSides(r.box, S);
    const under =
      level > 0
        ? plan.floors[level - 1].rooms.find((q) => OPEN_AIR.has(q.kind) && q.kind !== 'parking')
        : null;
    m.box('in|granite', b.x0, b.x1, b.y0, b.y1, -SLAB, -0.004, {
      b: level > 0 ? (under ? 'in|ceiling' : 'in|ceiling') : null,
      f: o.includes('front') ? 'in|trim' : 'in|trim',
      r: 'in|trim',
      l: 'in|trim',
      x: 'in|trim',
    });
    const c = clearBox(r, plan);
    const one = new Mesher();
    one.quad('floor', [c.x0, c.y0, 0], [c.x1, c.y0, 0], [c.x1, c.y1, 0], [c.x0, c.y1, 0]);
    rooms.push({
      id: r.id,
      key: `finish_${finishOf(plan, level, r, style)}`,
      geometry: one.done().get('floor')!,
    });
  }
  const st = f.rooms.find((r) => r.kind === 'stairs');
  if (st) stairs(m, plan, level, st);
  const lift = f.rooms.find((r) => r.kind === 'lift');
  if (lift) {
    const c = clearBox(lift, plan);
    if (level === 0) m.box('in|metal', c.x0 + 0.06, c.x1 - 0.06, c.y0 + 0.06, c.y1 - 0.06, 0.02, 2.2);
  }
  return { base: list(m), rooms };
}

function stairs(m: Mesher, plan: HousePlan, level: number, r: Room) {
  const c = clearBox(r, plan);
  const s = stairRun(r, plan, level);
  const len = s.along === 'x' ? w(c) : d(c);
  const wide = s.along === 'x' ? d(c) : w(c);
  const fw = (wide - 0.08) / 2;
  const n = s.risers / 2;
  const run = (n - 1) * s.tread;
  /** Along the flight from the hall, across it, up. */
  const P = (a: number, b: number, z: number): [number, number, number] => {
    const q = s.fromLo ? a : len - a;
    return s.along === 'x' ? [c.x0 + q, c.y0 + b, z] : [c.x0 + b, c.y0 + q, z];
  };
  const box = (
    k: string,
    a0: number,
    a1: number,
    b0: number,
    b1: number,
    z0: number,
    z1: number,
    keys = {},
  ) => {
    const p = P(a0, b0, 0);
    const q = P(a1, b1, 0);
    m.box(
      `in|${k}`,
      Math.min(p[0], q[0]),
      Math.max(p[0], q[0]),
      Math.min(p[1], q[1]),
      Math.max(p[1], q[1]),
      z0,
      z1,
      keys,
    );
  };
  const top = level === plan.floors.length - 1;
  const post = 0.9;
  if (top) {
    // The stairwell is open here: a rail keeps people off the drop.
    if (level > 0) {
      for (let i = 0; i <= 4; i++)
        m.bar('in|metal_dark', P(-0.03, (fw * i) / 4, 0), P(-0.03, (fw * i) / 4, 1), 0.028);
      m.bar('in|wood', P(-0.03, 0, 1.02), P(-0.03, fw + 0.04, 1.02), 0.06, 0.045);
    }
    return;
  }
  for (let i = 0; i < n - 1; i++) {
    const z = (i + 1) * s.riser;
    box('wall', i * s.tread, (i + 1) * s.tread, 0, fw, 0, z - 0.03, { b: null });
    box('granite', i * s.tread - 0.02, (i + 1) * s.tread, 0, fw, z - 0.03, z);
  }
  const mid = n * s.riser;
  box('wall', run, len, 0, wide, mid - 0.15, mid - 0.03);
  box('granite', run - 0.02, len, 0, wide, mid - 0.03, mid);
  for (let i = 0; i < n - 1; i++) {
    const z = (n + i + 1) * s.riser;
    box('wall', run - (i + 1) * s.tread, run - i * s.tread, wide - fw, wide, z - 0.2, z - 0.03);
    box('granite', run - (i + 1) * s.tread, run - i * s.tread + 0.02, wide - fw, wide, z - 0.03, z);
  }
  // Balusters and handrails on the inner edges.
  const slope = s.riser / s.tread;
  for (const [b, z0, dir] of [
    [fw - 0.03, 0, 1],
    [wide - fw + 0.03, mid, -1],
  ] as const) {
    const at = (a: number) => z0 + (dir > 0 ? a : run - a) * slope + s.riser;
    for (let i = 0; i < n - 1; i += 1) {
      const a = (i + 0.5) * s.tread;
      m.bar('in|metal_dark', P(a, b, at(a) - s.riser * 0.5), P(a, b, at(a) + post - s.riser * 0.5), 0.018);
    }
    m.bar(
      'in|wood',
      P(0, b, at(0) + post - s.riser * 0.5),
      P(run, b, at(run) + post - s.riser * 0.5),
      0.05,
      0.05,
    );
  }
  m.bar(
    'in|wood',
    P(run, fw - 0.03, mid + post + s.riser * 0.5),
    P(run, wide - fw + 0.03, mid + post + s.riser * 0.5),
    0.05,
    0.05,
  );
}

/** Roof slab with its ceiling, parapet, coping and water tank, on the top floor's covered rooms. */
export function roofMesh(plan: HousePlan): Built {
  const m = new Mesher();
  const level = plan.floors.length - 1;
  const f = plan.floors[level];
  const H = plan.floorHeight;
  const roofed = (r: Room) => r.kind !== 'terrace' && r.kind !== 'courtyard';
  for (const r of f.rooms.filter(roofed)) {
    const b = grown(r, plan);
    m.box('in|trim', b.x0, b.x1, b.y0, b.y1, H - SLAB, H, { b: 'in|ceiling', t: 'in|finish_concrete' });
  }
  const S = shell(plan);
  for (const s of wallsOf(plan, level)) {
    const rs = s.rooms.map((id) => roomOf(f, id)!);
    const cover = rs.filter(roofed).length;
    if (!(s.exterior ? cover : cover === 1)) continue;
    const t = 0.075;
    const inset = s.exterior ? plan.wall.ext / 2 - t : 0;
    const sg = s.exterior
      ? s.axis === 'h'
        ? Math.abs(s.c - S.y0) < 1e-4
          ? -1
          : 1
        : Math.abs(s.c - S.x0) < 1e-4
          ? -1
          : 1
      : 0;
    const c = s.c + sg * inset;
    const [L0, L1] = s.axis === 'h' ? [S.x0, S.x1] : [S.y0, S.y1];
    const lo = s.lo - (Math.abs(s.lo - L0) < 1e-4 ? plan.wall.ext / 2 : t);
    const hi = s.hi + (Math.abs(s.hi - L1) < 1e-4 ? plan.wall.ext / 2 : t);
    const put = (k: string, e: number, z0: number, z1: number) =>
      s.axis === 'h'
        ? m.box(`in|${k}`, lo, hi, c - t - e, c + t + e, z0, z1)
        : m.box(`in|${k}`, c - t - e, c + t + e, lo, hi, z0, z1);
    put('facade', 0, H, H + 0.85);
    put('granite', 0.025, H + 0.85, H + 0.89);
  }
  const st = f.rooms.find((r) => r.kind === 'stairs') ?? f.rooms.filter(roofed)[0];
  if (st && w(st.box) > 1.4 && d(st.box) > 1.4) {
    const x = (st.box.x0 + st.box.x1) / 2;
    const y = (st.box.y0 + st.box.y1) / 2;
    m.box('in|facade', x - 0.65, x + 0.65, y - 0.65, y + 0.65, H, H + 0.4);
    m.drum('in|tank', x, y, 0.55, H + 0.4, H + 1.5, 28);
    m.drum('in|tank', x, y, 0.22, H + 1.5, H + 1.6, 20);
  }
  return list(m);
}

/** Door leaves, hinged and swung the way the plan draws them. */
export function doorLeaves(plan: HousePlan, level: number, open = true): Placed[] {
  const f = plan.floors[level];
  const S = shell(plan);
  return f.openings.flatMap((o): Placed[] => {
    if (o.kind !== 'door' && o.kind !== 'main') return [];
    const l = openingLine(f, o, S);
    const into = roomOf(f, o.swing ?? (typeof o.b === 'string' ? o.b : o.a));
    if (!l || !into) return [];
    const k = o.kind === 'main' ? 'door_main' : 'door';
    const hi = o.hinge === 'hi';
    const at = hi ? o.at + o.width / 2 - 0.05 : o.at - o.width / 2 + 0.05;
    const plus = l.axis === 'h' ? into.box.y0 > l.c - 1e-3 : into.box.x0 > l.c - 1e-3;
    const swung = open ? 84 : 0;
    // Shut, the leaf points along the wall from its hinge; open, it has turned into the room.
    const shut = l.axis === 'h' ? (hi ? 180 : 0) : hi ? 270 : 90;
    const inward = l.axis === 'h' ? (plus ? 90 : 270) : plus ? 0 : 180;
    const turn = ((inward - shut + 540) % 360) - 180;
    return [
      {
        k,
        x: l.axis === 'h' ? at : l.c,
        y: l.axis === 'h' ? l.c : at,
        rot: (shut + Math.sign(turn) * swung + 360) % 360,
        w: o.width - 0.1,
      },
    ];
  });
}
