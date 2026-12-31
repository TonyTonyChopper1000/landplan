// Places doors, openings and windows from room relationships. Deterministic for a given floor.
import { OUTDOOR } from './defaults';
import { outerSides, sharedEdge, sideEdge, w, d, mm, type WallLine } from './geom';
import type { Box, Floor, HouseBrief, HouseSite, Limits, Opening, Room, Side } from './types';

export const JAMB = 0.12;
export type Ctx = {
  site: HouseSite;
  brief: HouseBrief;
  limits: Limits;
  shell: Box;
  footprint: Box;
  wall: { ext: number; int: number };
  gaps: Record<Side, number>;
};

const doorW = (c: Ctx, k: Room['kind']) =>
  k === 'bath' || k === 'puja' || k === 'utility' || k === 'store'
    ? c.brief.accessible
      ? 0.9
      : 0.75
    : c.brief.accessible
      ? 1
      : 0.9;

type Span = { axis: 'h' | 'v'; c: number; lo: number; hi: number };
const clash = (used: Span[], l: WallLine, at: number, width: number) =>
  used.some(
    (u) =>
      u.axis === l.axis &&
      Math.abs(u.c - l.c) < 1e-4 &&
      at - width / 2 < u.hi + 0.08 &&
      at + width / 2 > u.lo - 0.08,
  );

/** Floor area a door leaf sweeps, as a box inside the room it opens into. */
export function swingBox(o: Opening, l: WallLine, into: Room): Box {
  const plus = l.axis === 'h' ? into.box.y0 >= l.c - 1e-4 : into.box.x0 >= l.c - 1e-4;
  const a = o.at - o.width / 2;
  const b = o.at + o.width / 2;
  const c0 = plus ? l.c : l.c - o.width;
  return l.axis === 'h'
    ? { x0: a, x1: b, y0: c0, y1: c0 + o.width }
    : { y0: a, y1: b, x0: c0, x1: c0 + o.width };
}
const hit = (a: Box, b: Box) =>
  Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > 0.05 && Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0) > 0.05;

export function placeOpenings(f: Floor, ctx: Ctx, keep: Opening[] = []): Opening[] {
  const out: Opening[] = [];
  const used: Span[] = [];
  const swings: Box[] = [];
  const room = (id: string) => f.rooms.find((r) => r.id === id);
  const lineOf = (o: Opening): WallLine | null => {
    const a = room(o.a);
    if (!a) return null;
    if (typeof o.b === 'object')
      return outerSides(a.box, ctx.shell).includes(o.b.side) ? sideEdge(a.box, o.b.side) : null;
    const b = room(o.b);
    return b ? sharedEdge(a.box, b.box) : null;
  };
  const push = (o: Opening, l: WallLine) => {
    out.push(o);
    used.push({ axis: l.axis, c: l.c, lo: o.at - o.width / 2, hi: o.at + o.width / 2 });
    if (o.swing) swings.push(swingBox(o, l, room(o.swing)!));
  };
  for (const o of keep) {
    const l = lineOf(o);
    if (l && o.at - o.width / 2 >= l.lo + 0.05 && o.at + o.width / 2 <= l.hi - 0.05) push({ ...o }, l);
  }
  const has = (a: string, b: string | Side) =>
    out.some((o) =>
      typeof o.b === 'string'
        ? (o.a === a && o.b === b) || (o.a === b && o.b === a)
        : o.a === a && o.b.side === b,
    );
  const id = (k: string, a: string, b: string) => `${k}-${f.level}-${a}-${b}`;

  const join = (a: Room, b: Room, kind: Opening['kind'], width: number, into?: Room): boolean => {
    if (has(a.id, b.id)) return true;
    const l = sharedEdge(a.box, b.box);
    if (!l) return false;
    const len = l.hi - l.lo;
    const wd = kind === 'open' ? Math.min(width, len - 2 * JAMB) : width;
    if (wd < (kind === 'open' ? 0.8 : width) || len < wd + 2 * JAMB) return false;
    const spots =
      kind === 'open'
        ? [(l.lo + l.hi) / 2, l.lo + JAMB + wd / 2, l.hi - JAMB - wd / 2]
        : [l.lo + JAMB + wd / 2, l.hi - JAMB - wd / 2, (l.lo + l.hi) / 2];
    const pass = [true, false];
    for (const strict of pass)
      for (const at0 of spots) {
        const at = mm(at0);
        if (clash(used, l, at, wd)) continue;
        const o: Opening = {
          id: id(kind, a.id, b.id),
          kind,
          a: a.id,
          b: b.id,
          at,
          width: mm(wd),
          height: 2.1,
          sill: 0,
        };
        if (into) {
          o.swing = into.id;
          o.hinge = at - l.lo <= l.hi - at ? 'lo' : 'hi';
          if (strict && swings.some((s) => hit(s, swingBox(o, l, into)))) continue;
        }
        push(o, l);
        return true;
      }
    return false;
  };

  const by = (k: Room['kind']) => f.rooms.filter((r) => r.kind === k);
  const hub = f.rooms.find((r) => r.kind === 'hall' || r.kind === 'dining');
  const living = by('living')[0];
  const kitchen = by('kitchen')[0];
  // Entrance: from the street into the living room, else through the car bay or a side wall into the hall.
  if (f.level === 0 && !out.some((o) => o.kind === 'main')) {
    const mainDoor = (r: Room | undefined, side: Side) => {
      if (!r || !outerSides(r.box, ctx.shell).includes(side)) return false;
      const l = sideEdge(r.box, side);
      const wd = 1.05;
      if (l.hi - l.lo < wd + 2 * JAMB) return false;
      const park = by('parking')[0];
      const nearLo = side === 'front' && park ? park.box.x0 < r.box.x0 : true;
      const at = mm(nearLo ? l.lo + JAMB + 0.1 + wd / 2 : l.hi - JAMB - 0.1 - wd / 2);
      push(
        {
          id: id('main', r.id, side),
          kind: 'main',
          a: r.id,
          b: { side },
          at,
          width: wd,
          height: 2.1,
          sill: 0,
          swing: r.id,
          hinge: nearLo ? 'lo' : 'hi',
        },
        l,
      );
      return true;
    };
    const viaCar = () => {
      for (const p of by('parking'))
        for (const r of [living, hub]) if (r && join(p, r, 'main', 1.05, r)) return true;
      return false;
    };
    void (
      mainDoor(living, 'front') ||
      viaCar() ||
      (ctx.gaps.left >= 0.9 && mainDoor(hub, 'left')) ||
      (ctx.gaps.right >= 0.9 && mainDoor(hub, 'right')) ||
      (ctx.gaps.left >= 0.9 && mainDoor(living, 'left')) ||
      (ctx.gaps.right >= 0.9 && mainDoor(living, 'right'))
    );
  }
  if (hub) {
    for (const s of by('stairs')) join(hub, s, 'open', 2.4);
    if (living) join(hub, living, 'open', 1.8);
    for (const l of by('lift')) join(hub, l, 'door', 0.9);
    for (const r of [...by('bedroom'), ...by('study')])
      if (!join(hub, r, 'door', doorW(ctx, r.kind), r) && living)
        join(living, r, 'door', doorW(ctx, r.kind), r);
    if (kitchen && !join(hub, kitchen, 'door', doorW(ctx, 'kitchen'), kitchen) && living)
      join(living, kitchen, 'door', doorW(ctx, 'kitchen'), kitchen);
    for (const r of [
      ...by('bath').filter((b) => !b.attachedTo),
      ...by('puja'),
      ...by('store').filter((b) => !b.attachedTo),
    ])
      if (!join(hub, r, 'door', doorW(ctx, r.kind), r) && living)
        join(living, r, 'door', doorW(ctx, r.kind), r);
    for (const r of by('courtyard')) join(hub, r, 'open', 1.8);
    for (const r of [...by('balcony'), ...by('terrace')]) {
      const bed = [...by('bedroom'), ...by('study')].find((b) => sharedEdge(b.box, r.box));
      if (!join(hub, r, 'door', 0.9, hub) && bed) join(bed, r, 'door', 0.9, bed);
      else if (bed) join(bed, r, 'door', 0.9, bed);
    }
  }
  for (const b of [...by('bath'), ...by('store')])
    if (b.attachedTo && room(b.attachedTo)) join(room(b.attachedTo)!, b, 'door', doorW(ctx, 'bath'), b);
  for (const u of by('utility'))
    if (!(kitchen && join(kitchen, u, 'door', doorW(ctx, 'utility'), u)) && hub)
      join(hub, u, 'door', doorW(ctx, 'utility'), u);

  // Windows: one per outside wall that has enough open space beyond it.
  for (const r of f.rooms) {
    if (OUTDOOR.includes(r.kind) || r.kind === 'lift') continue;
    const small = r.kind === 'bath' || r.kind === 'puja' || r.kind === 'utility' || r.kind === 'store';
    for (const side of outerSides(r.box, ctx.shell)) {
      if (ctx.gaps[side] < ctx.limits.windowGap || has(r.id, side)) {
        if (!(r.kind === 'living' && has(r.id, side))) continue;
        if (
          out.some((o) => o.kind === 'window' && o.a === r.id && typeof o.b === 'object' && o.b.side === side)
        )
          continue;
      }
      const l = sideEdge(r.box, side);
      const len = l.hi - l.lo;
      const wants = small
        ? [0.6]
        : r.kind === 'stairs'
          ? [0.9, 0.6]
          : r.kind === 'kitchen'
            ? [1.2, 0.9]
            : [Math.min(2.1, mm(len * 0.45)), 1.2, 0.9];
      done: for (const wd of wants) {
        if (len < wd + 0.4) continue;
        for (const at0 of [(l.lo + l.hi) / 2, l.hi - 0.3 - wd / 2, l.lo + 0.3 + wd / 2]) {
          const at = mm(at0);
          if (clash(used, l, at, wd)) continue;
          push(
            {
              id: id('win', r.id, side),
              kind: 'window',
              a: r.id,
              b: { side },
              at,
              width: mm(wd),
              height: small ? 0.6 : r.kind === 'kitchen' ? 1.05 : 1.2,
              sill: small ? 1.8 : r.kind === 'kitchen' ? 1.05 : 0.9,
            },
            l,
          );
          break done;
        }
      }
    }
    if (small) continue;
    for (const c of by('courtyard')) {
      const l = sharedEdge(r.box, c.box);
      if (l && l.hi - l.lo > 1.3 && !has(r.id, c.id)) {
        const at = mm((l.lo + l.hi) / 2);
        if (!clash(used, l, at, 0.9))
          push(
            {
              id: id('win', r.id, c.id),
              kind: 'window',
              a: r.id,
              b: c.id,
              at,
              width: 0.9,
              height: 1.2,
              sill: 0.9,
            },
            l,
          );
      }
    }
  }
  return out;
}

export const roomSizeOk = (r: Room, c: { w: number; d: number }, L: Limits): string | null => {
  const min = Math.min(c.w, c.d);
  const a = c.w * c.d;
  const e = 0.005;
  const need = (area: number, width: number) =>
    a < area - e
      ? `${r.name} is ${a.toFixed(1)} m²; the smallest you allow is ${area} m²`
      : min < width - e
        ? `${r.name} is ${min.toFixed(2)} m on its narrow side; the smallest you allow is ${width} m`
        : null;
  switch (r.kind) {
    case 'bedroom':
      return need(L.bedroomArea, L.bedroomWidth);
    case 'living':
      return need(L.livingArea, L.livingWidth);
    case 'kitchen':
      return need(L.kitchenArea, L.kitchenWidth);
    case 'bath':
      return need(L.bathArea, L.bathWidth);
    case 'study':
      return need(4.5, 1.9);
    case 'utility':
    case 'puja':
    case 'store':
      return need(1.2, L.smallWidth);
    case 'hall':
    case 'dining':
      return need(0, L.hallWidth);
    case 'balcony':
    case 'terrace':
      return need(0, L.balconyDepth - 0.15);
    case 'stairs':
      return min < L.stairWidth - 0.02 || Math.max(c.w, c.d) < L.stairLength - 0.02
        ? `Stairs need ${L.stairWidth} × ${L.stairLength} m`
        : null;
    case 'lift':
      return min < L.liftSize - 0.13 ? `Lift shaft needs ${L.liftSize} m` : null;
    case 'parking':
      return min < L.parkingWidth - 0.13 ? `Each car bay needs ${L.parkingWidth} m of width` : null;
    default:
      return null;
  }
};
export const dims = (b: Box) => ({ w: w(b), d: d(b) });
