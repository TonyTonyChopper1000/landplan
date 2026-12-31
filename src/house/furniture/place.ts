// Furnishes a room by rules: walls, doors, windows and people come first, furniture second. The plan drawing, the
// exports, the 3D views and the walkthrough all read this one list, so a sofa in 3D is where the plan shows it.
//
// The approach (free wall runs, door keep-outs, tall pieces never in front of a window, wet rooms in door-basin-WC-
// shower order) follows furnish.py in planTo3D (MIT, see THIRD_PARTY.md), rewritten for this planner's rooms.
import { clearBox, d, mm, openingLine, outerSides, shell, w } from '../geom';
import type { Box, HousePlan, Placed, Room, RoomItems, Side } from '../types';
import { itemOf } from './catalog';

/** Turn that puts an item's back on a wall. */
export const ROT: Record<Side, number> = { rear: 0, left: 90, front: 180, right: 270 };
const SIDES: Side[] = ['rear', 'front', 'left', 'right'];
const OPP: Record<Side, Side> = { rear: 'front', front: 'rear', left: 'right', right: 'left' };
const NEXT: Record<Side, Side[]> = {
  rear: ['left', 'right'],
  front: ['left', 'right'],
  left: ['rear', 'front'],
  right: ['rear', 'front'],
};
const across = (s: Side) => s === 'rear' || s === 'front';
type Iv = [number, number];

export const roomKey = (level: number, id: string) => `${level}:${id}`;
export const sizeOf = (p: Placed): [number, number, number] => {
  const i = itemOf(p.k);
  return i ? [p.w ?? i.size[0], p.d ?? i.size[1], i.size[2]] : [0.5, 0.5, 0.5];
};
/** Footprint on the plan. */
export function footOf(p: Placed): Box {
  const [a, b] = sizeOf(p);
  const [ww, dd] = p.rot % 180 ? [b, a] : [a, b];
  return { x0: p.x - ww / 2, x1: p.x + ww / 2, y0: p.y - dd / 2, y1: p.y + dd / 2 };
}
export const isSolid = (k: string) => itemOf(k)?.solid !== false;
const hits = (a: Box, b: Box, m = 0.01) =>
  a.x0 < b.x1 - m && b.x0 < a.x1 - m && a.y0 < b.y1 - m && b.y0 < a.y1 - m;
const within = (a: Box, b: Box, m = 0.005) =>
  a.x0 >= b.x0 - m && a.x1 <= b.x1 + m && a.y0 >= b.y0 - m && a.y1 <= b.y1 + m;

/** Floor that must stay clear in a room: door swings, the step through each door, and wide openings. */
export function doorZones(
  plan: HousePlan,
  level: number,
  room: Room,
): { side: Side; at: number; w: number; box: Box; kind: string }[] {
  const f = plan.floors[level];
  const S = shell(plan);
  const c = clearBox(room, plan);
  const out: { side: Side; at: number; w: number; box: Box; kind: string }[] = [];
  for (const o of f.openings) {
    if (o.kind === 'window' || (o.a !== room.id && o.b !== room.id)) continue;
    const l = openingLine(f, o, S);
    if (!l) continue;
    const side: Side =
      l.axis === 'h'
        ? Math.abs(l.c - room.box.y0) < Math.abs(l.c - room.box.y1)
          ? 'front'
          : 'rear'
        : Math.abs(l.c - room.box.x0) < Math.abs(l.c - room.box.x1)
          ? 'left'
          : 'right';
    // A dining space is often the way through as well: people pass beside the table.
    const deep =
      o.kind === 'open' ? (room.kind === 'dining' ? 0.3 : 0.75) : o.swing === room.id ? o.width + 0.05 : 0.7;
    const a = o.at - o.width / 2 - 0.05;
    const b = o.at + o.width / 2 + 0.05;
    out.push({
      side,
      at: o.at,
      w: o.width,
      kind: o.kind,
      box: {
        front: { x0: a, x1: b, y0: c.y0, y1: c.y0 + deep },
        rear: { x0: a, x1: b, y0: c.y1 - deep, y1: c.y1 },
        left: { x0: c.x0, x1: c.x0 + deep, y0: a, y1: b },
        right: { x0: c.x1 - deep, x1: c.x1, y0: a, y1: b },
      }[side],
    });
  }
  return out;
}

class Space {
  c: Box;
  W: number;
  D: number;
  items: Placed[] = [];
  doors: ReturnType<typeof doorZones>;
  wins: { side: Side; lo: number; hi: number; sill: number }[] = [];
  outer: Side[];
  constructor(
    readonly plan: HousePlan,
    readonly level: number,
    readonly room: Room,
  ) {
    this.c = clearBox(room, plan);
    this.W = w(this.c);
    this.D = d(this.c);
    this.doors = doorZones(plan, level, room);
    this.outer = outerSides(room.box, shell(plan));
    for (const o of plan.floors[level].openings)
      if (o.kind === 'window' && o.a === room.id && typeof o.b === 'object')
        this.wins.push({ side: o.b.side, lo: o.at - o.width / 2, hi: o.at + o.width / 2, sill: o.sill });
  }
  span(s: Side): Iv {
    return across(s) ? [this.c.x0, this.c.x1] : [this.c.y0, this.c.y1];
  }
  long(s: Side) {
    const [a, b] = this.span(s);
    return b - a;
  }
  deep(s: Side) {
    return across(s) ? this.D : this.W;
  }
  at(k: string, s: Side, along: number, off = 0, size?: { w?: number; d?: number }): Placed {
    const p: Placed = { k, x: 0, y: 0, rot: ROT[s], ...size };
    const dd = sizeOf(p)[1] / 2 + off;
    if (across(s)) [p.x, p.y] = [along, s === 'rear' ? this.c.y1 - dd : this.c.y0 + dd];
    else [p.x, p.y] = [s === 'left' ? this.c.x0 + dd : this.c.x1 - dd, along];
    return p;
  }
  /** Room in front of an item, `n` metres deep. */
  front(p: Placed, n: number): Box {
    const b = footOf(p);
    const r = ((p.rot % 360) + 360) % 360;
    if (r === 0) return { ...b, y0: b.y0 - n, y1: b.y0 };
    if (r === 180) return { ...b, y0: b.y1, y1: b.y1 + n };
    if (r === 90) return { ...b, x0: b.x1, x1: b.x1 + n };
    return { ...b, x0: b.x0 - n, x1: b.x0 };
  }
  free(b: Box, doors = true) {
    return (
      within(b, this.c) &&
      !this.items.some((i) => isSolid(i.k) && hits(b, footOf(i))) &&
      !(doors && this.doors.some((z) => hits(b, z.box)))
    );
  }
  windowAt(s: Side, lo: number, hi: number, above = 0) {
    return this.wins.some((q) => q.side === s && q.lo < hi - 0.02 && q.hi > lo + 0.02 && above > q.sill);
  }
  /** Every place an item can stand along one wall, 5 cm apart. */
  spots(
    k: string,
    s: Side,
    o: { clear?: number; tall?: boolean; size?: { w?: number; d?: number }; pad?: number } = {},
  ): Placed[] {
    const it = itemOf(k);
    if (!it) return [];
    const ww = o.size?.w ?? it.size[0];
    const [a, b] = this.span(s);
    const out: Placed[] = [];
    const tall = o.tall ?? it.size[2] > 1.05;
    const n = Math.floor((b - a - ww) / 0.05 + 1e-6);
    for (let i = 0; i <= n; i++) {
      const at = i === n ? b - ww / 2 : a + ww / 2 + i * 0.05;
      if (tall && this.windowAt(s, at - ww / 2, at + ww / 2, it.size[2])) continue;
      const p = this.at(k, s, at, 0, o.size);
      if (!this.free(footOf(p))) continue;
      if (o.clear) {
        const z = this.front(p, o.clear);
        if (!within(z, this.c) || this.items.some((q) => isSolid(q.k) && hits(z, footOf(q)))) continue;
      }
      out.push(p);
    }
    return out;
  }
  along(s: Side, p: Placed) {
    return across(s) ? p.x : p.y;
  }
  /** Best spot on any of these walls. A higher score wins. */
  best(
    k: string,
    sides: Side[],
    score: (p: Placed, s: Side) => number,
    o: Parameters<Space['spots']>[2] = {},
  ): { p: Placed; s: Side } | null {
    let top: { p: Placed; s: Side; v: number } | null = null;
    for (const s of sides)
      for (const p of this.spots(k, s, o)) {
        const v = score(p, s);
        if (!top || v > top.v + 1e-9) top = { p, s, v };
      }
    return top;
  }
  put(p: Placed) {
    this.items.push(p);
    return p;
  }
  /** Distance from the middle of a wall, and from its nearer end. */
  mid = (p: Placed, s: Side) => Math.abs(this.along(s, p) - (this.span(s)[0] + this.span(s)[1]) / 2);
  end = (p: Placed, s: Side) => {
    const b = footOf(p);
    const [a, z] = this.span(s);
    return across(s) ? Math.min(b.x0 - a, z - b.x1) : Math.min(b.y0 - a, z - b.y1);
  };
  doorGap(p: Placed) {
    return Math.min(
      9,
      ...this.doors.map((q) => Math.hypot(p.x - (q.box.x0 + q.box.x1) / 2, p.y - (q.box.y0 + q.box.y1) / 2)),
    );
  }
  doorOn = (s: Side) => this.doors.some((q) => q.side === s);
  winOn = (s: Side) => this.wins.some((q) => q.side === s);
  ceiling(k: string, x = (this.c.x0 + this.c.x1) / 2, y = (this.c.y0 + this.c.y1) / 2) {
    this.put({ k, x, y, rot: 0 });
  }
  /** Hang something flat on a wall, off windows and doors. */
  hang(k: string, s: Side, along: number) {
    const it = itemOf(k)!;
    const z = it.z as number;
    const [a, b] = this.span(s);
    const [lo, hi] = [along - it.size[0] / 2, along + it.size[0] / 2];
    if (lo < a + 0.05 || hi > b - 0.05 || this.windowAt(s, lo - 0.1, hi + 0.1, z + it.size[2])) return;
    if (this.doors.some((q) => q.side === s && q.at + q.w / 2 > lo - 0.1 && q.at - q.w / 2 < hi + 0.1))
      return;
    const p = this.at(k, s, along);
    if (
      this.items.some(
        (i) => i.k !== 'rug' && itemOf(i.k)!.size[2] > z && isSolid(i.k) && hits(footOf(i), footOf(p)),
      )
    )
      return;
    this.put(p);
  }
  corner(k: string, avoid = 0.3) {
    const b = this.best(k, SIDES, (p, s) => (this.end(p, s) < 0.06 ? 5 : 0) + Math.min(2, this.doorGap(p)), {
      tall: false,
    });
    if (b && this.end(b.p, b.s) < 0.06 && this.free(grow(footOf(b.p), -avoid))) this.put(b.p);
  }
}
const grow = (b: Box, n: number): Box => ({ x0: b.x0 - n, x1: b.x1 + n, y0: b.y0 - n, y1: b.y1 + n });

function bedroom(r: Space) {
  const area = r.W * r.D;
  const sizes =
    area > 11.5
      ? ['bed_king', 'bed_queen', 'bed_single']
      : area > 8
        ? ['bed_queen', 'bed_single']
        : ['bed_single'];
  let bed: { p: Placed; s: Side } | null = null;
  for (const k of sizes) {
    const bw = itemOf(k)!.size[0];
    bed = r.best(
      k,
      SIDES,
      (p, s) => {
        const [a, b] = r.span(s);
        const at = r.along(s, p);
        const left = at - bw / 2 - a;
        const right = b - at - bw / 2;
        const both = Math.min(left, right);
        const foot = r.deep(s) - 2.05;
        return (
          (both > 0.5 ? 3 : both < 0.05 && Math.max(left, right) > 0.6 ? 1 : -1) +
          (r.doorOn(s) ? -1.5 : 0) +
          (r.windowAt(s, at - bw / 2, at + bw / 2, 1.05) ? -2 : 0) +
          Math.min(1.5, foot) * 0.8 -
          r.mid(p, s) * 0.6 +
          Math.min(2, r.doorGap(p)) * 0.3
        );
      },
      { tall: false, clear: 0.6 },
    );
    if (bed) break;
  }
  if (bed) {
    r.put(bed.p);
    const at = r.along(bed.s, bed.p);
    const half = sizeOf(bed.p)[0] / 2 + 0.24;
    for (const q of [-1, 1]) {
      const n = r.at('nightstand', bed.s, at + q * half);
      if (r.free(footOf(n))) r.put(n);
    }
    r.hang('art_wide', bed.s, at);
  }
  const rest = SIDES.filter((s) => s !== bed?.s);
  for (const k of ['wardrobe4', 'wardrobe2']) {
    const q = r.best(
      k,
      [...rest, ...(bed ? [bed.s] : [])],
      (p, s) =>
        (r.end(p, s) < 0.06 ? 2 : 0) -
        (r.winOn(s) ? 0.8 : 0) -
        (s === bed?.s ? 2 : 0) +
        Math.min(1.5, r.doorGap(p)) * 0.2,
      { clear: 0.65 },
    );
    if (q) {
      r.put(q.p);
      break;
    }
  }
  if (area > 13) {
    const k = area > 17 && r.room.attachedTo === undefined ? 'desk' : 'dresser';
    const q = r.best(k, rest, (p, s) => (r.winOn(s) === (k === 'desk') ? 1 : 0) - r.end(p, s) * 0.2, {
      clear: 0.7,
      tall: k === 'dresser',
    });
    if (q) {
      r.put(q.p);
      if (k === 'desk') chairAt(r, q.p);
    }
  }
  if (area > 12) r.corner('plant_tall');
  r.ceiling('fan');
}
function chairAt(r: Space, desk: Placed) {
  const f = r.front(desk, 0.55);
  const p: Placed = {
    k: 'office_chair',
    x: (f.x0 + f.x1) / 2,
    y: (f.y0 + f.y1) / 2,
    rot: (desk.rot + 180) % 360,
  };
  if (within(footOf(p), r.c)) r.put(p);
}

function lounge(r: Space, small = false) {
  type Try = { sofa: Placed; tv: Placed; s: Side; v: number; gap: number };
  let top: Try | null = null;
  for (const s of SIDES) {
    const room = r.deep(s) - 0.92 - 0.4;
    if (room < 1.45) continue;
    const gap = Math.min(room, 3.1);
    for (const k of small ? ['sofa2'] : ['sofa3', 'sofa2']) {
      const tvs = r.spots('tv_unit', OPP[s], { tall: true, clear: 0.5 });
      if (!tvs.length) continue;
      const it = itemOf(k)!;
      const [a, b] = r.span(s);
      for (const tv of tvs) {
        const at = r.along(s, tv);
        if (at - it.size[0] / 2 < a - 1e-6 || at + it.size[0] / 2 > b + 1e-6) continue;
        // In a deep room the sofa stands off the wall at a comfortable viewing distance.
        const sofa = r.at(k, s, at, room - gap);
        if (!r.free(footOf(sofa))) continue;
        const v =
          (k === 'sofa3' ? 1 : 0) +
          (r.winOn(OPP[s]) ? -0.4 : 0) +
          (r.doorOn(s) ? -0.6 : 0) +
          (room - gap > 0.05 ? -0.7 : 0.4) -
          r.mid(tv, s) * 0.35 +
          Math.min(1, gap - 1.4) * 0.5;
        if (!top || v > top.v) top = { sofa, tv, s, v, gap };
      }
    }
  }
  if (!top) {
    // No wall for a television: a sofa and a table are still a living room.
    const q =
      r.best('sofa3', SIDES, (p, s) => -r.mid(p, s) - (r.doorOn(s) ? 1 : 0), { clear: 0.5, tall: false }) ??
      r.best('sofa2', SIDES, (p, s) => -r.mid(p, s), { clear: 0.4, tall: false });
    if (q) {
      r.put(q.p);
      r.hang('art_wide', q.s, r.along(q.s, q.p));
      const f = r.front(q.p, 1.1);
      const t: Placed = { k: 'coffee_table', x: (f.x0 + f.x1) / 2, y: (f.y0 + f.y1) / 2, rot: q.p.rot };
      if (r.free(footOf(t))) r.put(t);
    }
    r.corner('plant_tall');
    r.ceiling('fan');
    return;
  }
  const { sofa, tv, s, gap } = top;
  r.put(sofa);
  r.put(tv);
  const f = r.front(sofa, Math.min(gap, 1.5));
  const cx = (f.x0 + f.x1) / 2;
  const cy = (f.y0 + f.y1) / 2;
  const rug: Placed = { k: 'rug', x: cx, y: cy, rot: sofa.rot };
  if (within(footOf(rug), r.c, 0.02)) r.items.unshift(rug);
  const back = r.front(sofa, 0);
  const t: Placed = { k: 'coffee_table', x: cx, y: cy, rot: sofa.rot };
  const off = 0.75;
  if (across(s)) t.y = s === 'rear' ? back.y0 - off : back.y1 + off;
  else t.x = s === 'left' ? back.x1 + off : back.x0 - off;
  if (gap > 1.7 && r.free(footOf(t), false)) r.put(t);
  // An armchair at the open end, facing across the rug.
  const [sw] = sizeOf(sofa);
  if (gap > 2 && !small)
    for (const q of [-1, 1]) {
      const at = r.along(s, sofa) + q * (sw / 2 + 0.12);
      const p: Placed = across(s)
        ? { k: 'armchair', x: at, y: t.y + (s === 'rear' ? -0.15 : 0.15), rot: q > 0 ? 270 : 90 }
        : { k: 'armchair', x: t.x + (s === 'left' ? 0.15 : -0.15), y: at, rot: q > 0 ? 0 : 180 };
      if (r.free(footOf(p))) {
        r.put(p);
        break;
      }
    }
  for (const q of [-1, 1]) {
    const p = r.at(
      'floor_lamp',
      s,
      r.along(s, sofa) + q * (sw / 2 + 0.24),
      Math.max(0, r.deep(s) - 0.92 - 0.4 - gap) + 0.05,
    );
    if (r.free(footOf(p))) {
      r.put(p);
      break;
    }
  }
  if (r.deep(s) - 0.92 - 0.4 - gap < 0.05) r.hang('art_wide', s, r.along(s, sofa));
  r.corner('plant_tall');
  r.ceiling('fan');
}

function dining(r: Space) {
  const big = Math.max(r.W, r.D);
  const small = Math.min(r.W, r.D);
  const long = r.W >= r.D ? 0 : 90;
  const seats = (p: Placed): Placed[] => {
    const [tw, td] = sizeOf(p);
    const six = p.k === 'dining6';
    const n = six ? [-0.5, 0.5] : tw < 1 ? [0] : [-0.3, 0.3];
    const list: Placed[] = n.flatMap((a) => [
      { k: 'chair', x: a, y: td / 2 + 0.13, rot: 0 },
      { k: 'chair', x: a, y: -td / 2 - 0.13, rot: 180 },
    ]);
    if (six || tw < 1)
      list.push(
        { k: 'chair', x: tw / 2 + 0.13, y: 0, rot: 270 },
        { k: 'chair', x: -tw / 2 - 0.13, y: 0, rot: 90 },
      );
    return list.map((q) =>
      p.rot
        ? { ...q, x: p.x - q.y, y: p.y + q.x, rot: (q.rot + 90) % 360 }
        : { ...q, x: p.x + q.x, y: p.y + q.y },
    );
  };
  // Six seats where they fit, then four, then a small table: the first size that seats enough people wins.
  type Table = { p: Placed; v: number; seats: Placed[] };
  const tables: { k: string; w?: number; d?: number; enough: number }[] = [
    ...(big > 3 && small > 2.3 ? [{ k: 'dining6', enough: 5 }] : []),
    { k: 'dining4', enough: 4 },
    { k: 'dining4', w: 0.8, d: 0.75, enough: 2 },
  ];
  let top: Table | null = null;
  for (const { enough, ...t } of tables) {
    let here: Table | null = null;
    for (const rot of [long, 90 - long])
      for (let x = r.c.x0 + 0.38; x <= r.c.x1 - 0.38; x += 0.1)
        for (let y = r.c.y0 + 0.38; y <= r.c.y1 - 0.38; y += 0.1) {
          const p: Placed = { ...t, x, y, rot };
          if (!r.free(footOf(p))) continue;
          const ok = seats(p).filter((q) => r.free(footOf(q)));
          // Where doors open off the dining space, the table keeps to one side of the walk.
          const edge = small < 2.6 ? Math.min(y - r.c.y0, r.c.y1 - y, x - r.c.x0, r.c.x1 - x) * 1.5 : 0;
          const v =
            ok.length * 2 -
            edge -
            (rot === long ? 0 : 0.5) -
            Math.hypot(x - (r.c.x0 + r.c.x1) / 2, y - (r.c.y0 + r.c.y1) / 2);
          if (!here || v > here.v) here = { p, v, seats: ok };
        }
    if (here && (!top || here.seats.length > top.seats.length)) top = here;
    if (top && top.seats.length >= enough) break;
  }
  if (top) {
    r.put(top.p);
    top.seats.forEach((q) => r.put(q));
    r.ceiling('pendant', top.p.x, top.p.y);
  } else r.ceiling('ceiling_light');
  const q = r.best('sideboard', SIDES, (p, s) => -r.mid(p, s), { clear: 0.6, tall: false });
  if (q) {
    r.put(q.p);
    r.hang('art_wide', q.s, r.along(q.s, q.p));
  }
}

function kitchen(r: Space) {
  const depth = 0.62;
  // Longest stretch of wall without a door, for each side.
  const runs = SIDES.map((s) => {
    const [a, b] = r.span(s);
    let best: Iv = [a, a];
    let from = a;
    for (let q = a; q <= b + 1e-6; q += 0.05) {
      const p = across(s)
        ? {
            x0: q,
            x1: q + 0.05,
            y0: s === 'rear' ? r.c.y1 - depth : r.c.y0,
            y1: s === 'rear' ? r.c.y1 : r.c.y0 + depth,
          }
        : {
            y0: q,
            y1: q + 0.05,
            x0: s === 'right' ? r.c.x1 - depth : r.c.x0,
            x1: s === 'right' ? r.c.x1 : r.c.x0 + depth,
          };
      if (q + 0.05 > b + 1e-6 || r.doors.some((z) => hits(p, z.box, 0.001))) {
        const end = Math.min(q, b);
        if (end - from > best[1] - best[0]) best = [from, end];
        from = q + 0.05;
      }
    }
    if (b - best[1] < 0.06) best = [best[0], b];
    return { s, lo: best[0], hi: best[1], n: best[1] - best[0] };
  });
  const main = runs
    .filter((q) => r.deep(q.s) > 1.45)
    .sort((p, q) => q.n + (r.winOn(q.s) ? 0.8 : 0) - p.n - (r.winOn(p.s) ? 0.8 : 0))[0];
  if (!main || main.n < 1.2) return void r.ceiling('ceiling_light');
  const second = runs
    .filter((q) => NEXT[main.s].includes(q.s) && q.n > 1.5 && r.long(main.s) > 1.9)
    // The return has to touch the corner the main run reaches.
    .filter((q) => {
      const near =
        main.s === 'rear' || main.s === 'right' ? q.hi > r.span(q.s)[1] - 0.02 : q.lo < r.span(q.s)[0] + 0.02;
      const mine =
        q.s === 'left' || q.s === 'front'
          ? main.lo < r.span(main.s)[0] + 0.02
          : main.hi > r.span(main.s)[1] - 0.02;
      return near && mine;
    })
    .sort((p, q) => q.n - p.n)[0];
  const fill = (s: Side, lo: number, hi: number, fixed: { k: string; at: number }[]) => {
    const cut = fixed.map((f) => ({ ...f, w: itemOf(f.k)!.size[0] })).sort((a, b) => a.at - b.at);
    let from = lo;
    const gap = (a: number, b: number) => {
      if (b - a < 0.12) return;
      const n = Math.max(1, Math.round((b - a) / 0.55));
      for (let i = 0; i < n; i++)
        r.put(
          r.at(i % 2 ? 'counter' : 'counter_drawers', s, a + ((b - a) * (i + 0.5)) / n, 0, {
            w: mm((b - a) / n),
          }),
        );
    };
    for (const f of cut) {
      gap(from, f.at - f.w / 2);
      r.put(r.at(f.k, s, f.at));
      from = f.at + f.w / 2;
    }
    gap(from, hi);
  };
  const upper = (s: Side, lo: number, hi: number, hob: number | null) => {
    let a = lo;
    const stops: Iv[] = [
      ...r.wins.filter((q) => q.side === s).map((q): Iv => [q.lo - 0.05, q.hi + 0.05]),
      ...(hob === null ? [] : [[hob - 0.35, hob + 0.35] as Iv]),
    ].sort((p, q) => p[0] - q[0]);
    for (const [p, q] of [...stops, [hi, hi] as Iv]) {
      const n = Math.floor((Math.min(p, hi) - a) / 0.45);
      if (n > 0) {
        const ww = Math.min(0.7, (Math.min(p, hi) - a) / n);
        for (let i = 0; i < n; i++) r.put(r.at('wall_cupboard', s, a + ww * (i + 0.5), 0, { w: mm(ww) }));
      }
      a = Math.max(a, q);
    }
  };
  let { lo, hi } = main;
  // The fridge ends the main run, or stands on the return, never in front of a window.
  const fw = 0.72;
  const corner = second && (second.s === 'left' || second.s === 'front') ? 'lo' : second ? 'hi' : null;
  let fridge: Placed | null = null;
  for (const e of corner === 'lo' ? ['hi'] : corner === 'hi' ? ['lo'] : ['hi', 'lo']) {
    if (hi - lo < 2.3) break;
    const at = e === 'hi' ? hi - fw / 2 : lo + fw / 2;
    if (r.windowAt(main.s, at - fw / 2, at + fw / 2, 1.8)) continue;
    fridge = r.at('fridge', main.s, at);
    if (e === 'hi') hi -= fw;
    else lo += fw;
    break;
  }
  const win = r.wins.find((q) => q.side === main.s);
  const clampTo = (v: number, half: number, a: number, b: number) =>
    Math.min(b - half, Math.max(a + half, v));
  const inner: Iv = [corner === 'lo' ? lo + depth : lo, corner === 'hi' ? hi - depth : hi];
  const both = !second || second.n < 1.5;
  if (both) {
    const sink = clampTo(win ? (win.lo + win.hi) / 2 : lo + 0.55, 0.4, lo, hi);
    const left = sink - 0.4 - lo;
    const right = hi - sink - 0.4;
    const hob = left > right ? lo + Math.max(0.35, left / 2) : hi - Math.max(0.35, right / 2);
    const okHob = Math.max(left, right) >= 0.7;
    fill(main.s, lo, hi, [
      { k: 'counter_sink', at: mm(sink) },
      ...(okHob ? [{ k: 'counter_hob', at: mm(hob) }] : []),
    ]);
    if (okHob && !r.windowAt(main.s, hob - 0.3, hob + 0.3, 1.6)) r.hang('hood', main.s, hob);
    upper(main.s, lo, hi, okHob ? hob : null);
  } else {
    const sink = clampTo(
      win ? (win.lo + win.hi) / 2 : (inner[0] + inner[1]) / 2,
      0.4,
      inner[0],
      Math.max(inner[1], inner[0] + 0.8),
    );
    fill(main.s, lo, hi, inner[1] - inner[0] >= 0.8 ? [{ k: 'counter_sink', at: mm(sink) }] : []);
    upper(main.s, inner[0], inner[1], null);
    const atHi = main.s === 'rear' || main.s === 'right';
    let [a, b]: Iv = atHi ? [second.lo, second.hi - depth] : [second.lo + depth, second.hi];
    if (!fridge && b - a > 1.7) {
      const at = atHi ? a + fw / 2 : b - fw / 2;
      if (!r.windowAt(second.s, at - fw / 2, at + fw / 2, 1.8)) {
        fridge = r.at('fridge', second.s, at);
        if (atHi) a += fw;
        else b -= fw;
      }
    }
    b = Math.min(b, a + 2.6);
    const hob = (a + b) / 2;
    const okHob = b - a >= 0.7;
    fill(second.s, a, b, okHob ? [{ k: 'counter_hob', at: mm(hob) }] : []);
    if (okHob) r.hang('hood', second.s, hob);
    upper(second.s, a, b, okHob ? hob : null);
  }
  if (fridge) r.put(fridge);
  r.ceiling('ceiling_light');
}

function bath(r: Space) {
  const near = (p: Placed) => r.doorGap(p);
  const area = r.W * r.D;
  // The shower takes a far corner, wall to wall when the room is narrow.
  const narrow = Math.min(r.W, r.D);
  const sizes = [0.95, 0.9, 0.8, 0.7].filter((n) => n <= narrow + 1e-6);
  const wide = area > 6.5 && Math.max(r.W, r.D) > 3.2 && narrow > 1.7;
  if (wide) {
    const t = r.best(
      'bathtub',
      SIDES,
      (p, s) => (r.end(p, s) < 0.06 ? 1 : 0) + near(p) * 0.3 - (r.doorOn(s) ? 1 : 0),
      { clear: 0.5, tall: false },
    );
    if (t) r.put(t.p);
  }
  const before = r.items.length;
  const fixtures = (n: number | null, tight: boolean) => {
    r.items.length = before;
    if (n) {
      const q = r.best(
        'shower',
        SIDES,
        (p, s) => (r.end(p, s) < 0.06 ? 3 : 0) + near(p) - (r.winOn(s) ? 0.3 : 0) - (r.doorOn(s) ? 0.5 : 0),
        { size: { w: n, d: n }, tall: false },
      );
      if (!q || r.end(q.p, q.s) >= 0.06) return false;
      r.put(q.p);
      const at = r.along(q.s, q.p);
      if (!r.windowAt(q.s, at - 0.2, at + 0.2, 2.4)) r.put(r.at('geyser', q.s, at));
    }
    const wc = r.best(
      'wc',
      SIDES,
      (p, s) => near(p) * 0.5 - (r.doorOn(s) ? 0.8 : 0) - Math.abs(r.end(p, s) - 0.25),
      { clear: tight ? 0.2 : 0.45, tall: false },
    );
    if (wc) r.put(wc.p);
    const v =
      r.best('vanity', SIDES, (p, s) => -near(p) - (r.winOn(s) ? 1 : 0), { clear: 0.5, tall: true }) ??
      r.best('vanity', SIDES, (p) => -near(p), {
        clear: tight ? 0.2 : 0.4,
        tall: false,
        size: { w: 0.5, d: 0.38 },
      });
    if (v) r.put(v.p);
    return !!wc && !!v;
  };
  // The largest shower that still leaves room for the WC and the basin.
  const done = [false, true].some((tight) => sizes.some((n) => fixtures(n, tight)));
  if (!done && !fixtures(null, false)) fixtures(null, true);
  r.ceiling('ceiling_light');
}

function outdoor(r: Space, open: boolean) {
  // Railings are the outside edges; seats look out, planters line the rail.
  const area = r.W * r.D;
  if (area > 9 && open && Math.min(r.W, r.D) > 2.1) {
    const q = r.best('jhula', SIDES, (p, s) => (r.outer.includes(s) ? 0 : 1) - r.mid(p, s), {
      clear: 0.6,
      tall: false,
    });
    if (q) r.put(q.p);
  }
  if (Math.min(r.W, r.D) > 1.15 && area > 3.4) {
    const s = SIDES.filter((q) => !r.outer.includes(q)).sort((a, b) => r.long(b) - r.long(a))[0] ?? 'rear';
    const chairs = r.spots('garden_chair', s, { tall: false, clear: 0.3 });
    if (chairs.length) {
      const a = chairs.reduce((p, q) => (r.mid(q, s) < r.mid(p, s) ? q : p));
      const at = r.along(s, a);
      const set = [
        r.at('garden_chair', s, at - 0.62),
        r.at('garden_table', s, at, 0.05),
        r.at('garden_chair', s, at + 0.62),
      ];
      if (set.every((p) => r.free(footOf(p)))) set.forEach((p) => r.put(p));
      else r.put(a);
    }
  }
  for (const s of r.outer) {
    const [a, b] = r.span(s);
    const n = Math.floor((b - a - 0.3) / 1.25);
    for (let i = 0; i < Math.min(3, n); i++) {
      const p = r.at('planter', s, a + ((b - a) * (i + 0.5)) / n, 0.03, { w: 0.95, d: 0.32 });
      if (r.free(footOf(p))) r.put(p);
    }
  }
  r.corner('plant_small', 0.05);
}

/** The rules' choice for one room. */
export function autoFurnish(plan: HousePlan, level: number, room: Room): Placed[] {
  const r = new Space(plan, level, room);
  if (r.W < 0.7 || r.D < 0.7) return [];
  switch (room.kind) {
    case 'bedroom':
      bedroom(r);
      break;
    case 'living':
      lounge(r);
      break;
    case 'dining':
      dining(r);
      break;
    case 'kitchen':
      kitchen(r);
      break;
    case 'bath':
      bath(r);
      break;
    case 'hall':
      if (level > 0 && r.W * r.D > 10 && Math.min(r.W, r.D) > 2.7) lounge(r, true);
      else {
        const s = SIDES.filter((q) => r.long(q) > 1.6).sort((a, b) => r.long(b) - r.long(a))[0];
        if (s) r.hang('art_tall', s, (r.span(s)[0] + r.span(s)[1]) / 2);
        if (Math.min(r.W, r.D) > 1.5) r.corner('plant_tall', 0.02);
        r.ceiling('ceiling_light');
      }
      break;
    case 'study': {
      const q = r.best(
        'desk',
        SIDES,
        (p, s) => (r.winOn(s) ? 1.5 : 0) - r.mid(p, s) - (r.doorOn(s) ? 1 : 0),
        { clear: 0.7, tall: false },
      );
      if (q) {
        r.put(q.p);
        chairAt(r, q.p);
      }
      for (let i = 0; i < 2; i++) {
        const b = r.best(
          'bookshelf',
          SIDES,
          (p, s) => (r.end(p, s) < 0.06 ? 1 : 0) - (s === q?.s ? 0.5 : 0) + near(r, p, 'bookshelf'),
          { clear: 0.6 },
        );
        if (b) r.put(b.p);
      }
      r.ceiling('fan');
      break;
    }
    case 'puja': {
      const q =
        r.best(
          'mandir',
          SIDES,
          (p, s) => -r.mid(p, s) * 2 - (r.doorOn(s) ? 2 : 0) + (r.doorOn(OPP[s]) ? 0.6 : 0),
          { clear: 0.4, tall: true },
        ) ?? r.best('mandir', SIDES, (p, s) => -r.mid(p, s), { tall: false });
      if (q) r.put(q.p);
      r.ceiling('ceiling_light');
      break;
    }
    case 'store':
      for (let i = 0; i < 3; i++) {
        const own = room.attachedTo?.startsWith('bed');
        const wide = own && r.best('wardrobe4', SIDES, (p, s) => -r.end(p, s), { clear: 0.5 });
        if (wide) {
          r.put(wide.p);
          continue;
        }
        const q = r.best(
          own ? 'wardrobe2' : 'rack',
          SIDES,
          (p, s) => -r.end(p, s) - (r.doorOn(s) ? 0.5 : 0),
          { clear: 0.5 },
        );
        if (q) r.put(q.p);
      }
      r.ceiling('ceiling_light');
      break;
    case 'utility': {
      const q = r.best('washer', SIDES, (p, s) => (r.end(p, s) < 0.06 ? 1 : 0) + r.doorGap(p) * 0.2, {
        clear: 0.4,
        tall: false,
      });
      if (q) {
        r.put(q.p);
        const k = r.best(
          'counter_sink',
          SIDES,
          (p, s) => (s === q.s ? 0.5 : 0) - Math.hypot(p.x - q.p.x, p.y - q.p.y) * 0.3,
          { clear: 0.4, tall: false },
        );
        if (k) r.put(k.p);
      }
      r.ceiling('ceiling_light');
      break;
    }
    case 'balcony':
      outdoor(r, false);
      break;
    case 'terrace':
      outdoor(r, true);
      break;
    case 'parking': {
      const n = Math.max(1, Math.min(2, Math.floor((r.W + 0.2) / 2.3)));
      for (let i = 0; i < n; i++)
        r.put({
          k: 'car',
          x: r.c.x0 + (r.W * (i + 0.5)) / n,
          y: r.c.y1 - Math.max(2.2, Math.min(r.D / 2, 2.6)),
          rot: 0,
        });
      r.ceiling('ceiling_light');
      break;
    }
    case 'courtyard':
      if (level === 0) {
        r.put({
          k: Math.min(r.W, r.D) > 2.4 ? 'tree2' : 'palm',
          x: (r.c.x0 + r.c.x1) / 2,
          y: (r.c.y0 + r.c.y1) / 2,
          rot: 0,
        });
        r.corner('plant_small', 0.02);
      }
      break;
  }
  return r.items.map((p) => ({ ...p, x: mm(p.x), y: mm(p.y) }));
}
/** Keep like pieces side by side. */
const near = (r: Space, p: Placed, k: string) => {
  const q = r.items.find((i) => i.k === k);
  return q ? -Math.hypot(p.x - q.x, p.y - q.y) * 0.4 : 0;
};

const memo = new WeakMap<HousePlan, Map<string, Placed[]>>();
/** What stands in a room: the owner's arrangement when there is one, else the rules'. Positions are in house metres. */
export function furnitureOf(plan: HousePlan, level: number, room: Room): Placed[] {
  let m = memo.get(plan);
  if (!m) memo.set(plan, (m = new Map()));
  const key = roomKey(level, room.id);
  let v = m.get(key);
  if (!v) {
    const own = plan.decor?.rooms?.[key];
    m.set(key, (v = own ? resolve(own, clearBox(room, plan)) : autoFurnish(plan, level, room)));
  }
  return v;
}
/** A wall moved after the room was arranged: pieces follow the wall they stood nearest to. */
function resolve(own: RoomItems, c: Box): Placed[] {
  const shift = (v: number, was: number, now: number) =>
    v < was * 0.4 ? v : v > was * 0.6 ? v + now - was : (v * now) / was;
  return own.items
    .filter((i) => itemOf(i.k))
    .map((i) => {
      const p = { ...i, x: c.x0 + shift(i.x, own.w, w(c)), y: c.y0 + shift(i.y, own.d, d(c)) };
      return keepIn(p, c);
    });
}
export function keepIn(p: Placed, c: Box): Placed {
  const b = footOf(p);
  const hw = Math.min(w(b), w(c)) / 2;
  const hd = Math.min(d(b), d(c)) / 2;
  return {
    ...p,
    x: mm(Math.min(c.x1 - hw, Math.max(c.x0 + hw, p.x))),
    y: mm(Math.min(c.y1 - hd, Math.max(c.y0 + hd, p.y))),
  };
}
export const allFurniture = (plan: HousePlan, level: number) =>
  plan.floors[level].rooms.flatMap((r) => furnitureOf(plan, level, r).map((p) => ({ room: r, p })));

/** Store a room's arrangement on the plan. */
export function withRoom(plan: HousePlan, level: number, room: Room, items: Placed[] | null): HousePlan {
  const rooms = { ...plan.decor?.rooms };
  const key = roomKey(level, room.id);
  if (!items) delete rooms[key];
  else {
    const c = clearBox(room, plan);
    rooms[key] = {
      w: mm(w(c)),
      d: mm(d(c)),
      items: items.map((p) => ({ ...p, x: mm(p.x - c.x0), y: mm(p.y - c.y0) })),
    };
  }
  return { ...plan, decor: { ...plan.decor, rooms } };
}
/** Is a piece in the way of a door or another piece? */
export function clash(plan: HousePlan, level: number, room: Room, items: Placed[], i: number): string | null {
  const p = items[i];
  if (!p || !isSolid(p.k)) return null;
  const b = footOf(p);
  if (doorZones(plan, level, room).some((z) => hits(b, z.box, 0.06))) return 'In the way of a door';
  const o = items.find(
    (q, j) =>
      j !== i &&
      isSolid(q.k) &&
      hits(b, footOf(q), 0.06) &&
      !(tucks(p.k) && tucks(q.k) === false && isTable(q.k)) &&
      !(tucks(q.k) && isTable(p.k)),
  );
  return o ? `Overlaps the ${itemOf(o.k)!.name.replace(/^[A-Z](?=[a-z])/, (c) => c.toLowerCase())}` : null;
}
const tucks = (k: string) => k === 'chair' || k === 'office_chair' || k === 'garden_chair';
const isTable = (k: string) =>
  k.startsWith('dining') || k === 'desk' || k === 'garden_table' || k === 'dresser';
/** First free place for a new piece in a room. */
export function dropIn(plan: HousePlan, level: number, room: Room, items: Placed[], k: string): Placed {
  const r = new Space(plan, level, room);
  r.items = items;
  const it = itemOf(k)!;
  const cx = (r.c.x0 + r.c.x1) / 2;
  const cy = (r.c.y0 + r.c.y1) / 2;
  if (it.z === 'ceiling' || it.solid === false) {
    if (typeof it.z !== 'number') return { k, x: mm(cx), y: mm(cy), rot: 0 };
    const s = SIDES.find((q) => !r.winOn(q) && !r.doorOn(q)) ?? 'rear';
    return keepIn(r.at(k, s, (r.span(s)[0] + r.span(s)[1]) / 2), r.c);
  }
  const b =
    r.best(k, SIDES, (p, s) => (r.doorOn(s) ? -1 : 0) - r.mid(p, s) * 0.2, { clear: 0.4 }) ??
    r.best(k, SIDES, (p) => r.doorGap(p), { tall: false });
  return b?.p ?? keepIn({ k, x: cx, y: cy, rot: 0 }, r.c);
}
