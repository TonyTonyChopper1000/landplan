// Moving furniture by hand. Every function takes a plan and returns a new one, so each gesture is one undo step.
import type { Pt } from '@/engine/geometry';
import { clearBox, d, roomOf, w } from '../geom';
import type { Box, HousePlan, Placed, Room } from '../types';
import { itemOf, type FloorFinish, type StyleId } from './catalog';
import { clash, dropIn, footOf, furnitureOf, keepIn, ROT, roomKey, sizeOf, withRoom } from './place';

/** One piece, by its place in its room's list. */
export type Piece = { level: number; room: string; index: number };
export type Arranged = { plan: HousePlan; piece: Piece | null };

export const pieceAt = (plan: HousePlan, q: Piece): Placed | undefined => {
  const r = plan.floors[q.level] && roomOf(plan.floors[q.level], q.room);
  return r && furnitureOf(plan, q.level, r)[q.index];
};
export const problemOf = (plan: HousePlan, q: Piece): string | null => {
  const r = roomOf(plan.floors[q.level], q.room);
  return r ? clash(plan, q.level, r, furnitureOf(plan, q.level, r), q.index) : null;
};
/** Rooms that can be furnished. */
export const furnishable = (r: Room) => r.kind !== 'stairs' && r.kind !== 'lift';

const NEAR = 0.22;
/** Pull a piece flush to a wall it is close to. Pieces that hang on a wall also turn to face the room. */
export function toWall(p: Placed, c: Box): Placed {
  const z = itemOf(p.k)?.z;
  if (typeof z === 'number') {
    const gaps = [
      ['rear', c.y1 - p.y],
      ['front', p.y - c.y0],
      ['left', p.x - c.x0],
      ['right', c.x1 - p.x],
    ] as const;
    const [side] = [...gaps].sort((a, b) => a[1] - b[1])[0];
    const q = { ...p, rot: ROT[side] };
    const half = sizeOf(q)[1] / 2;
    return keepIn(
      side === 'rear'
        ? { ...q, y: c.y1 - half }
        : side === 'front'
          ? { ...q, y: c.y0 + half }
          : side === 'left'
            ? { ...q, x: c.x0 + half }
            : { ...q, x: c.x1 - half },
      c,
    );
  }
  if (z === 'ceiling') return keepIn(p, c);
  const b = footOf(p);
  let { x, y } = p;
  if (Math.abs(b.x0 - c.x0) < NEAR) x += c.x0 - b.x0;
  else if (Math.abs(c.x1 - b.x1) < NEAR) x += c.x1 - b.x1;
  if (Math.abs(b.y0 - c.y0) < NEAR) y += c.y0 - b.y0;
  else if (Math.abs(c.y1 - b.y1) < NEAR) y += c.y1 - b.y1;
  return keepIn({ ...p, x, y }, c);
}

const swap = (plan: HousePlan, q: Piece, p: Placed): Arranged => {
  const r = roomOf(plan.floors[q.level], q.room)!;
  const items = furnitureOf(plan, q.level, r).map((o, i) => (i === q.index ? p : o));
  return { plan: withRoom(plan, q.level, r, items), piece: q };
};

/** Put a piece somewhere on its floor. Carried into another room, it belongs to that room. */
export function movePiece(plan: HousePlan, q: Piece, to: Pt, snap = true): Arranged {
  const p = pieceAt(plan, q);
  if (!p) return { plan, piece: null };
  const rooms = plan.floors[q.level].rooms;
  const from = roomOf(plan.floors[q.level], q.room)!;
  const over =
    rooms.find(
      (r) => furnishable(r) && to.x > r.box.x0 && to.x < r.box.x1 && to.y > r.box.y0 && to.y < r.box.y1,
    ) ?? from;
  const c = clearBox(over, plan);
  const put = snap ? toWall({ ...p, ...to }, c) : keepIn({ ...p, ...to }, c);
  if (over.id === from.id) return swap(plan, q, put);
  const left = withRoom(
    plan,
    q.level,
    from,
    furnitureOf(plan, q.level, from).filter((_, i) => i !== q.index),
  );
  const there = [...furnitureOf(plan, q.level, over), put];
  return {
    plan: withRoom(left, q.level, over, there),
    piece: { level: q.level, room: over.id, index: there.length - 1 },
  };
}
export function turnPiece(plan: HousePlan, q: Piece, by = 90): Arranged {
  const p = pieceAt(plan, q);
  if (!p) return { plan, piece: null };
  const c = clearBox(roomOf(plan.floors[q.level], q.room)!, plan);
  return swap(plan, q, keepIn({ ...p, rot: (((p.rot + by) % 360) + 360) % 360 }, c));
}
export function widenPiece(plan: HousePlan, q: Piece, width: number): Arranged {
  const p = pieceAt(plan, q);
  if (!p) return { plan, piece: null };
  const c = clearBox(roomOf(plan.floors[q.level], q.room)!, plan);
  const most = p.rot % 180 ? d(c) : w(c);
  return swap(plan, q, keepIn({ ...p, w: Math.min(most, Math.max(0.3, width)) }, c));
}
export function removePiece(plan: HousePlan, q: Piece): Arranged {
  const r = roomOf(plan.floors[q.level], q.room)!;
  return {
    plan: withRoom(
      plan,
      q.level,
      r,
      furnitureOf(plan, q.level, r).filter((_, i) => i !== q.index),
    ),
    piece: null,
  };
}
export function addPiece(plan: HousePlan, level: number, room: Room, k: string): Arranged {
  const items = furnitureOf(plan, level, room);
  return {
    plan: withRoom(plan, level, room, [...items, dropIn(plan, level, room, items, k)]),
    piece: { level, room: room.id, index: items.length },
  };
}
export function copyPiece(plan: HousePlan, q: Piece): Arranged {
  const p = pieceAt(plan, q);
  if (!p) return { plan, piece: null };
  const r = roomOf(plan.floors[q.level], q.room)!;
  const items = furnitureOf(plan, q.level, r);
  const at = dropIn(plan, q.level, r, items, p.k);
  return {
    plan: withRoom(plan, q.level, r, [...items, { ...p, x: at.x, y: at.y, rot: at.rot }]),
    piece: { ...q, index: items.length },
  };
}
export const withStyle = (plan: HousePlan, style: StyleId): HousePlan => ({
  ...plan,
  decor: { ...plan.decor, style },
});
export function withFloor(plan: HousePlan, level: number, room: Room, finish: FloorFinish | null): HousePlan {
  const floors = { ...plan.decor?.floors };
  if (finish) floors[roomKey(level, room.id)] = finish;
  else delete floors[roomKey(level, room.id)];
  return { ...plan, decor: { ...plan.decor, floors } };
}
/** A new plan keeps the look that was chosen, and any room that came through the same size keeps its furniture. */
export function carryDecor(from: HousePlan | null | undefined, to: HousePlan, rooms = false): HousePlan {
  if (!from?.decor) return to;
  const next: HousePlan = { ...to, decor: { ...to.decor, style: from.decor.style } };
  if (!rooms) return next;
  const same = new Set(
    to.floors.flatMap((f) =>
      f.rooms.flatMap((r) => {
        const old = from.floors[f.level] && roomOf(from.floors[f.level], r.id);
        if (!old) return [];
        const [a, b] = [clearBox(old, from), clearBox(r, to)];
        return Math.abs(w(a) - w(b)) < 0.02 && Math.abs(d(a) - d(b)) < 0.02 ? [roomKey(f.level, r.id)] : [];
      }),
    ),
  );
  const pick = <T>(o?: Record<string, T>) =>
    o && Object.fromEntries(Object.entries(o).filter(([k]) => same.has(k)));
  next.decor = { ...next.decor, rooms: pick(from.decor.rooms), floors: pick(from.decor.floors) };
  return next;
}
