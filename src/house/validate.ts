import { CIRCULATION, HABITABLE, OUTDOOR, STACKED } from './defaults';
import {
  clearBox,
  containedIn,
  d,
  envelope,
  openingLine,
  outerSides,
  overlapArea,
  roomOf,
  sharedEdge,
  shell,
  w,
} from './geom';
import { roomSizeOk } from './openings';
import type { Floor, HouseBrief, HousePlan, HouseSite, Issue, Limits, Room } from './types';
import type { Region } from '@/engine/geometry';

/** Rooms you may walk through to reach somewhere else. */
const THROUGH = new Set(['living', 'dining', 'hall', 'stairs', 'lift', 'parking']);

/** Rooms reachable from the entrance without crossing a bedroom, bathroom or kitchen (their own bath, balcony or utility excepted). */
export function reachable(plan: HousePlan): Set<string> {
  const seen = new Set<string>();
  const key = (l: number, id: string) => `${l}:${id}`;
  const g = plan.floors[0];
  const main = g.openings.find((o) => o.kind === 'main');
  if (!main) return seen;
  const start = typeof main.b === 'string' && roomOf(g, main.a)?.kind === 'parking' ? main.b : main.a;
  const q: [number, string][] = [[0, start]];
  seen.add(key(0, start));
  while (q.length) {
    const [l, id] = q.shift()!;
    const f = plan.floors[l];
    const r = roomOf(f, id)!;
    const go = (lv: number, to: string) => {
      const k = key(lv, to);
      if (!seen.has(k)) {
        seen.add(k);
        q.push([lv, to]);
      }
    };
    if (r.kind === 'stairs' || r.kind === 'lift')
      for (const lv of [l - 1, l + 1]) if (plan.floors[lv] && roomOf(plan.floors[lv], id)) go(lv, id);
    for (const o of f.openings) {
      if (o.kind === 'window' || typeof o.b !== 'string') continue;
      const to = o.a === id ? o.b : o.b === id ? o.a : null;
      if (!to) continue;
      const t = roomOf(f, to)!;
      const ownExtra =
        t.attachedTo === id || t.kind === 'utility' || t.kind === 'balcony' || t.kind === 'terrace';
      if (THROUGH.has(r.kind) || ownExtra) go(l, to);
    }
  }
  return seen;
}

export function hasDaylight(f: Floor, r: Room): boolean {
  return f.openings.some((o) => {
    if (o.a !== r.id && o.b !== r.id) return false;
    if (o.kind === 'window') return true;
    const other = typeof o.b === 'string' ? roomOf(f, o.a === r.id ? o.b : o.a) : undefined;
    return !!other && ['balcony', 'terrace', 'courtyard'].includes(other.kind);
  });
}

export function validatePlan(
  plan: HousePlan,
  site: HouseSite,
  brief: HouseBrief,
  L: Limits,
  env: Region = envelope(site),
): Issue[] {
  const out: Issue[] = [];
  const err = (code: string, message: string, rooms?: string[], floor?: number) =>
    out.push({ code, level: 'error', message, rooms, floor });
  const warn = (code: string, message: string, rooms?: string[], floor?: number) =>
    out.push({ code, level: 'warn', message, rooms, floor });
  const s = shell(plan);
  if (!containedIn(plan.footprint, env))
    err('outside', 'The building crosses a setback, a no-build area or the site boundary.');
  const reach = reachable(plan);
  if (!reach.size) err('no-entrance', 'There is no way in from the street.', undefined, 0);
  for (const f of plan.floors) {
    let sum = 0;
    f.rooms.forEach((r, i) => {
      const b = r.box;
      sum += w(b) * d(b);
      if (
        b.x0 < s.x0 - 1e-4 ||
        b.y0 < s.y0 - 1e-4 ||
        b.x1 > s.x1 + 1e-4 ||
        b.y1 > s.y1 + 1e-4 ||
        w(b) <= 0 ||
        d(b) <= 0
      )
        err('out-of-bounds', `${r.name} extends beyond the building.`, [r.id], f.level);
      for (const q of f.rooms.slice(i + 1))
        if (overlapArea(b, q.box) > 1e-3)
          err('overlap', `${r.name} and ${q.name} overlap.`, [r.id, q.id], f.level);
      const c = clearBox(r, plan);
      const bad = roomSizeOk(r, { w: w(c), d: d(c) }, L);
      if (bad) err('size', `${bad}.`, [r.id], f.level);
      if (r.kind === 'parking') {
        const nose = brief.carInSetback ? Math.min(site.setbacks.front, 1.6) : 0;
        if (d(b) + nose < L.parkingLength - 0.02)
          err(
            'parking',
            `The car bay is ${(d(b) + nose).toFixed(2)} m long; a car needs ${L.parkingLength} m.`,
            [r.id],
            f.level,
          );
        if (!outerSides(b, s).includes('front'))
          err('parking', 'The car bay does not open to the street.', [r.id], f.level);
      } else if (!reach.has(`${f.level}:${r.id}`))
        err(
          'unreachable',
          `You cannot reach ${r.name} on the ${f.name.toLowerCase()} without crossing a private room.`,
          [r.id],
          f.level,
        );
      if (HABITABLE.includes(r.kind) && r.kind !== 'dining' && !hasDaylight(f, r))
        err('dark', `${r.name} has no window.`, [r.id], f.level);
    });
    if (
      Math.abs(sum - w(s) * d(s)) > 0.01 &&
      !out.some((i) => i.code === 'overlap' || i.code === 'out-of-bounds')
    )
      err('gap', `The ${f.name.toLowerCase()} has space that belongs to no room.`, undefined, f.level);
    // Openings must sit on their wall, clear of each other.
    const spans: { axis: string; c: number; lo: number; hi: number; name: string }[] = [];
    for (const o of f.openings) {
      const l = openingLine(f, o, s);
      const name = `${o.kind === 'window' ? 'Window' : o.kind === 'main' ? 'Main door' : 'Door'} of ${roomOf(f, typeof o.b === 'string' && o.kind !== 'main' && o.kind !== 'window' ? o.b : o.a)?.name ?? 'a removed room'}`;
      if (!l || o.at - o.width / 2 < l.lo + 0.04 || o.at + o.width / 2 > l.hi - 0.04) {
        err('opening', `${name} no longer fits its wall.`, [o.a], f.level);
        continue;
      }
      const sp = { axis: l.axis, c: l.c, lo: o.at - o.width / 2, hi: o.at + o.width / 2, name };
      const other = spans.find(
        (q) =>
          q.axis === sp.axis &&
          Math.abs(q.c - sp.c) < 1e-4 &&
          Math.min(q.hi, sp.hi) - Math.max(q.lo, sp.lo) > 1e-3,
      );
      if (other) err('opening', `${name} overlaps ${other.name.toLowerCase()}.`, [o.a], f.level);
      spans.push(sp);
    }
  }
  // Stacked cores line up on every floor.
  for (const k of STACKED) {
    const boxes = plan.floors.map((f) => f.rooms.find((r) => r.kind === k)?.box);
    const base = boxes[0];
    if (
      boxes.some((b) => !!b !== !!base) ||
      boxes.some(
        (b) =>
          b &&
          base &&
          (Math.abs(b.x0 - base.x0) > 1e-3 ||
            Math.abs(b.x1 - base.x1) > 1e-3 ||
            Math.abs(b.y0 - base.y0) > 1e-3 ||
            Math.abs(b.y1 - base.y1) > 1e-3),
      )
    )
      err(
        'stack',
        `The ${k} do not line up between floors.`,
        boxes.flatMap((b, i) => (b ? [plan.floors[i].rooms.find((r) => r.kind === k)!.id] : [])),
      );
  }
  if (plan.floors.length > 1 && !plan.floors[0].rooms.some((r) => r.kind === 'stairs'))
    err('stairs', 'There are no stairs between the floors.');
  // Counts asked for in the brief.
  const count = (k: Room['kind'], fl = plan.floors) =>
    fl.reduce((n, f) => n + f.rooms.filter((r) => r.kind === k).length, 0);
  const need = (have: number, want: number, what: string) =>
    have < want && err('missing', `${want - have} ${what} short of your brief.`);
  need(count('bedroom'), brief.bedrooms, 'bedroom(s)');
  need(count('bedroom', plan.floors.slice(0, 1)), brief.groundBedrooms, 'ground-floor bedroom(s)');
  need(count('bath'), brief.bathrooms, 'bathroom(s)');
  need(count('parking'), brief.parking, 'car bay(s)');
  need(count('kitchen'), 1, 'kitchen');
  need(count('living'), 1, 'living room');
  if (brief.lift) need(count('lift'), 1, 'lift');
  for (const k of ['utility', 'puja', 'study', 'balcony', 'courtyard'] as const)
    if (brief[k] && !count(k)) {
      if (brief.preferred.includes(k))
        warn('preference', `No ${k}: it did not fit with everything else you asked for.`);
      else err('missing', `The ${k} you marked as required is missing.`);
    }
  // Design advice.
  for (const f of plan.floors)
    for (const r of f.rooms) {
      if (
        r.kind === 'bedroom' &&
        !f.openings.some(
          (o) =>
            o.kind === 'door' &&
            (o.a === r.id || o.b === r.id) &&
            typeof o.b === 'string' &&
            ['hall', 'dining'].includes(roomOf(f, o.a === r.id ? o.b : o.a)!.kind),
        )
      )
        warn('privacy', `${r.name} opens straight off the living room.`, [r.id], f.level);
      if (r.kind === 'bath' && !f.openings.some((o) => o.kind === 'window' && o.a === r.id))
        warn('vent', `${r.name} has no outside wall and needs a duct or exhaust fan.`, [r.id], f.level);
    }
  return out;
}

export function metrics(plan: HousePlan) {
  const all = plan.floors.flatMap((f) => f.rooms.map((r) => ({ f, r, c: clearBox(r, plan) })));
  const area = (k: (r: Room) => boolean) =>
    all.filter((x) => k(x.r)).reduce((s, x) => s + w(x.c) * d(x.c), 0);
  const built =
    w(plan.footprint) * d(plan.footprint) * plan.floors.length -
    area((r) => r.kind === 'terrace' || r.kind === 'courtyard');
  const habit = all.filter((x) => HABITABLE.includes(x.r.kind));
  const baths = plan.floors.map((f) =>
    f.rooms.filter((r) => r.kind === 'bath' || r.kind === 'kitchen' || r.kind === 'utility'),
  );
  let wet = 1;
  if (baths.length > 1) {
    const up = baths
      .slice(1)
      .flatMap((b, i) => b.map((r) => baths[i].some((q) => overlapArea(r.box, q.box) > 0.4)));
    wet = up.length ? up.filter(Boolean).length / up.length : 1;
  }
  const beds = all.filter((x) => x.r.kind === 'bedroom').map((x) => w(x.c) * d(x.c));
  const k = plan.floors[0].rooms.find((r) => r.kind === 'kitchen');
  const hub = plan.floors[0].rooms.find((r) => r.kind === 'dining' || r.kind === 'hall');
  return {
    builtUp: built,
    usable: area((r) => !OUTDOOR.includes(r.kind) && !CIRCULATION.includes(r.kind)),
    circulation: area((r) => CIRCULATION.includes(r.kind)),
    outdoor: area((r) => ['balcony', 'terrace', 'courtyard'].includes(r.kind)),
    living: area((r) => r.kind === 'living'),
    smallestBedroom: beds.length ? Math.min(...beds) : 0,
    bedrooms: beds.length,
    groundBedrooms: plan.floors[0].rooms.filter((r) => r.kind === 'bedroom').length,
    daylight: habit.length ? habit.filter((x) => hasDaylight(x.f, x.r)).length / habit.length : 1,
    wet,
    kitchenByDining: !!(k && hub && sharedEdge(k.box, hub.box)),
    footprint: w(plan.footprint) * d(plan.footprint),
  };
}
