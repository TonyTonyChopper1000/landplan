// Edits on a plan. Every edit returns a new plan or a reason; nothing is changed in place.
import { mulberry32 } from '@/engine/prng';
import { STACKED } from './defaults';
import { clearBox, d, mm, openingLine, roomOf, sharedEdge, shell, sideEdge, w } from './geom';
import { ctxFor, nameRooms, vastuResults } from './generate';
import { placeOpenings } from './openings';
import { metrics, validatePlan } from './validate';
import type { Box, HouseBrief, HousePlan, HouseSite, Issue, Limits, Opening, Room } from './types';

export type EditCtx = { site: HouseSite; brief: HouseBrief; limits: Limits };
export type EditResult =
  | { ok: true; plan: HousePlan; issues: Issue[] }
  | { ok: false; reason: string; plan: HousePlan | null };

const same = (a: number, b: number) => Math.abs(a - b) < 1e-4;
export const clonePlan = (p: HousePlan): HousePlan => JSON.parse(JSON.stringify(p)) as HousePlan;
const errorsOf = (i: Issue[]) => i.filter((x) => x.level === 'error');

/** Rooms on both sides of one straight run of wall. Moving the wall resizes all of them together. */
function wallGroup(
  rooms: Room[],
  axis: 'h' | 'v',
  c: number,
  lo: number,
  hi: number,
): { room: Room; edge: keyof Box }[] {
  const v = axis === 'v';
  const range = (b: Box) => (v ? [b.y0, b.y1] : [b.x0, b.x1]);
  const found = new Map<string, { room: Room; edge: keyof Box }>();
  let a = lo;
  let b = hi;
  for (let grew = true; grew; ) {
    grew = false;
    for (const r of rooms) {
      if (found.has(r.id)) continue;
      const edge: keyof Box | null = v
        ? same(r.box.x0, c)
          ? 'x0'
          : same(r.box.x1, c)
            ? 'x1'
            : null
        : same(r.box.y0, c)
          ? 'y0'
          : same(r.box.y1, c)
            ? 'y1'
            : null;
      if (!edge) continue;
      const [p, q] = range(r.box);
      if (Math.min(b, q) - Math.max(a, p) <= 1e-4) continue;
      found.set(r.id, { room: r, edge });
      a = Math.min(a, p);
      b = Math.max(b, q);
      grew = true;
    }
  }
  return [...found.values()];
}

export type WallRef = { level: number; axis: 'h' | 'v'; c: number; lo: number; hi: number };

/** Move a shared wall. Rooms on both sides follow; stairs, lift and courtyard move on every floor together. */
export function moveWall(plan: HousePlan, ref: WallRef, to: number, ctx: EditCtx): EditResult {
  const s = shell(plan);
  const target = mm(to);
  if (ref.axis === 'v' ? same(ref.c, s.x0) || same(ref.c, s.x1) : same(ref.c, s.y0) || same(ref.c, s.y1))
    return {
      ok: false,
      reason: 'Outside walls follow the setbacks. Change the setbacks or generate again to move them.',
      plan: null,
    };
  const p = clonePlan(plan);
  const todo: WallRef[] = [ref];
  const done = new Set<string>();
  while (todo.length) {
    const t = todo.pop()!;
    const f = p.floors[t.level];
    const g = wallGroup(f.rooms, t.axis, t.c, t.lo, t.hi);
    const fresh = g.filter((x) => !done.has(`${t.level}:${x.room.id}:${x.edge}`));
    const locked = fresh.find((x) => x.room.locked);
    if (locked)
      return { ok: false, reason: `${locked.room.name} is locked. Unlock it to move this wall.`, plan: null };
    for (const x of fresh) {
      done.add(`${t.level}:${x.room.id}:${x.edge}`);
      const b = x.room.box;
      const span = t.axis === 'v' ? [b.y0, b.y1] : [b.x0, b.x1];
      x.room.box = { ...b, [x.edge]: target };
      if (STACKED.includes(x.room.kind))
        p.floors.forEach(
          (q) =>
            q.level !== t.level &&
            !done.has(`${q.level}:${x.room.id}:${x.edge}`) &&
            todo.push({ level: q.level, axis: t.axis, c: t.c, lo: span[0], hi: span[1] }),
        );
    }
  }
  if (p.floors.some((f) => f.rooms.some((r) => w(r.box) < 0.3 || d(r.box) < 0.3)))
    return { ok: false, reason: 'That would close up a room completely.', plan: null };
  refit(p, ctx);
  return check(p, ctx);
}

/** Slide openings back onto their wall after it changed, and replace only the ones that cannot stay. */
function refit(p: HousePlan, ctx: EditCtx) {
  const s = shell(p);
  for (const f of p.floors) {
    const keep: Opening[] = [];
    for (const o of f.openings) {
      const l = openingLine(f, o, s);
      if (!l) continue;
      const lim = 0.12 + o.width / 2;
      let width = o.width;
      if (l.hi - l.lo < width + 0.24) {
        if (o.kind === 'window' || o.kind === 'open') width = mm(Math.max(0.6, l.hi - l.lo - 0.24));
        else continue;
      }
      const half = width === o.width ? lim : 0.12 + width / 2;
      keep.push({ ...o, width, at: mm(Math.min(l.hi - half, Math.max(l.lo + half, o.at))) });
    }
    f.openings = placeOpenings(f, ctxFor(p, ctx.site, ctx.brief, ctx.limits), keep);
  }
}

function check(p: HousePlan, ctx: EditCtx): EditResult {
  const issues = validatePlan(p, ctx.site, ctx.brief, ctx.limits);
  const e = errorsOf(issues);
  return e.length ? { ok: false, reason: e[0].message, plan: p } : { ok: true, plan: p, issues };
}

/** Set a room's clear width or depth by moving one of its inside walls. */
export function resizeRoom(
  plan: HousePlan,
  level: number,
  id: string,
  dim: 'w' | 'd',
  value: number,
  ctx: EditCtx,
): EditResult {
  const r = roomOf(plan.floors[level], id);
  if (!r) return { ok: false, reason: 'That room no longer exists.', plan: null };
  if (r.locked)
    return { ok: false, reason: `${r.name} is locked. Unlock it to change its size.`, plan: null };
  const c = clearBox(r, plan);
  const delta = value - (dim === 'w' ? w(c) : d(c));
  if (Math.abs(delta) < 5e-4)
    return { ok: true, plan, issues: validatePlan(plan, ctx.site, ctx.brief, ctx.limits) };
  const s = shell(plan);
  const b = r.box;
  const tries: { ref: WallRef; to: number }[] =
    dim === 'w'
      ? [
          { ref: { level, axis: 'v', c: b.x1, lo: b.y0, hi: b.y1 }, to: b.x1 + delta },
          { ref: { level, axis: 'v', c: b.x0, lo: b.y0, hi: b.y1 }, to: b.x0 - delta },
        ]
      : [
          { ref: { level, axis: 'h', c: b.y1, lo: b.x0, hi: b.x1 }, to: b.y1 + delta },
          { ref: { level, axis: 'h', c: b.y0, lo: b.x0, hi: b.x1 }, to: b.y0 - delta },
        ];
  const inner = tries.filter((t) =>
    dim === 'w' ? !same(t.ref.c, s.x0) && !same(t.ref.c, s.x1) : !same(t.ref.c, s.y0) && !same(t.ref.c, s.y1),
  );
  if (!inner.length)
    return { ok: false, reason: `${r.name} already spans the whole building this way.`, plan: null };
  let first: EditResult | null = null;
  for (const t of inner) {
    const res = moveWall(plan, t.ref, t.to, ctx);
    if (res.ok) return res;
    first ??= res;
  }
  return first!;
}

export function moveOpening(
  plan: HousePlan,
  level: number,
  id: string,
  at: number,
  ctx: EditCtx,
): EditResult {
  const p = clonePlan(plan);
  const f = p.floors[level];
  const o = f.openings.find((x) => x.id === id);
  if (!o) return { ok: false, reason: 'That opening no longer exists.', plan: null };
  const locked = [o.a, ...(typeof o.b === 'string' ? [o.b] : [])]
    .map((x) => roomOf(f, x))
    .find((r) => r?.locked);
  if (locked)
    return { ok: false, reason: `${locked.name} is locked. Unlock it to move its openings.`, plan: null };
  const l = openingLine(f, o, shell(p));
  if (!l) return { ok: false, reason: 'That opening has no wall.', plan: null };
  const h = o.width / 2 + 0.06;
  o.at = mm(Math.min(l.hi - h, Math.max(l.lo + h, at)));
  if (o.hinge) o.hinge = o.at - l.lo <= l.hi - o.at ? 'lo' : 'hi';
  o.custom = true;
  return check(p, ctx);
}

export function renameRoom(plan: HousePlan, level: number, id: string, name: string): HousePlan {
  const p = clonePlan(plan);
  const r = roomOf(p.floors[level], id);
  if (r && name.trim()) r.name = name.trim().slice(0, 40);
  return p;
}

/** Lock a room, or a whole core: stairs, lift and courtyard lock on every floor at once. */
export function toggleLock(plan: HousePlan, level: number, id: string): HousePlan {
  const p = clonePlan(plan);
  const r = roomOf(p.floors[level], id);
  if (!r) return p;
  const next = !r.locked;
  if (STACKED.includes(r.kind))
    p.floors.forEach((f) => f.rooms.forEach((q) => q.id === id && (q.locked = next)));
  else r.locked = next;
  return p;
}

const SWAP = new Set([
  'bedroom',
  'kitchen',
  'living',
  'study',
  'bath',
  'puja',
  'utility',
  'store',
  'terrace',
  'balcony',
]);

/** Try a different arrangement of everything that is not locked. Locked rooms keep their exact walls. */
export function regenerateUnlocked(plan: HousePlan, ctx: EditCtx, seed: number, steps = 900): EditResult {
  const free = plan.floors.flatMap((f) => f.rooms.filter((r) => !r.locked));
  if (!free.length)
    return {
      ok: false,
      reason: 'Every room is locked. Unlock at least two rooms to rearrange them.',
      plan: null,
    };
  const r = mulberry32(seed);
  const sig = (p: HousePlan) =>
    p.floors
      .map((f) =>
        f.rooms
          .map((q) => `${q.id}@${q.box.x0.toFixed(1)},${q.box.y0.toFixed(1)}`)
          .sort()
          .join(';'),
      )
      .join('|');
  const start = sig(plan);
  const value = (p: HousePlan) => {
    const m = metrics(p);
    const target = p.floors
      .flatMap((f) => f.rooms)
      .reduce((s, q) => {
        const g =
          q.kind === 'living'
            ? ctx.brief.targets.living
            : q.kind === 'bedroom'
              ? ctx.brief.targets.bedroom
              : q.kind === 'kitchen'
                ? ctx.brief.targets.kitchen
                : 0;
        return g ? s - Math.abs(w(q.box) * d(q.box) - g) / g : s;
      }, 0);
    const v = vastuResults(p, ctx.site, ctx.brief);
    return (
      m.usable / 10 + target + m.wet + (m.kitchenByDining ? 0.5 : 0) + v.filter((x) => x.met).length * 0.8
    );
  };
  let cur = plan;
  let best: { p: HousePlan; v: number } | null = null;
  for (let i = 0; i < steps; i++) {
    const base = r() < 0.3 ? plan : cur;
    let next: HousePlan | null = null;
    if (r() < 0.45) {
      // Trade the places of two rooms on one floor.
      const p = clonePlan(base);
      const f = p.floors[Math.floor(r() * p.floors.length)];
      const c = f.rooms.filter((q) => !q.locked && SWAP.has(q.kind));
      if (c.length < 2) continue;
      const a = c[Math.floor(r() * c.length)];
      const b = c[Math.floor(r() * c.length)];
      if (a === b) continue;
      [a.box, b.box] = [b.box, a.box];
      const ids = new Set([a.id, b.id]);
      const lockedIds = new Set(f.rooms.filter((q) => q.locked).map((q) => q.id));
      f.openings = f.openings.filter(
        (o) =>
          lockedIds.has(o.a) &&
          !ids.has(o.a) &&
          (typeof o.b !== 'string' || !ids.has(o.b)) &&
          (typeof o.b !== 'string' || lockedIds.has(o.b)),
      );
      f.openings = placeOpenings(f, ctxFor(p, ctx.site, ctx.brief, ctx.limits), f.openings);
      const res = check(p, ctx);
      if (res.ok) next = res.plan;
    } else {
      const f = base.floors[Math.floor(r() * base.floors.length)];
      const q = f.rooms[Math.floor(r() * f.rooms.length)];
      if (q.locked) continue;
      const l = sideEdge(q.box, (['front', 'rear', 'left', 'right'] as const)[Math.floor(r() * 4)]);
      const res = moveWall(
        base,
        { level: f.level, ...l },
        l.c + (Math.round((r() - 0.5) * 24) || 1) * 0.05,
        ctx,
      );
      if (res.ok) next = res.plan;
    }
    if (!next) continue;
    cur = next;
    if (sig(next) === start) continue;
    const v = value(next);
    if (!best || v > best.v) best = { p: next, v };
  }
  if (!best)
    return {
      ok: false,
      reason: 'No other arrangement fits around the locked rooms. Unlock one more room and try again.',
      plan: null,
    };
  const p = clonePlan(best.p);
  const renamed = new Set(
    plan.floors
      .flatMap((f) => f.rooms)
      .filter((q) => !/^(Main bedroom|Bedroom \d+|Main bathroom|Bathroom)/.test(q.name))
      .map((q) => q.id),
  );
  const names = new Map(p.floors.flatMap((f) => f.rooms.map((q) => [`${f.level}${q.id}`, q.name] as const)));
  nameRooms(p);
  p.floors.forEach((f) =>
    f.rooms.forEach((q) => (renamed.has(q.id) || q.locked) && (q.name = names.get(`${f.level}${q.id}`)!)),
  );
  return check(p, ctx);
}

export { sharedEdge };
