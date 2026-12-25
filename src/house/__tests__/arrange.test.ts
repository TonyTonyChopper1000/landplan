import { describe, expect, it } from 'vitest';
import { FT } from '@/engine/geometry';
import { DEFAULT_LIMITS, defaultBrief, rectSite } from '../defaults';
import { moveWall } from '../edit';
import {
  addPiece,
  carryDecor,
  copyPiece,
  movePiece,
  pieceAt,
  removePiece,
  turnPiece,
  widenPiece,
  withFloor,
  withStyle,
} from '../furniture/arrange';
import { CATALOG, itemOf } from '../furniture/catalog';
import { footOf, furnitureOf } from '../furniture/place';
import { generateHouse } from '../generate';
import { clearBox } from '../geom';

const site = rectSite(40 * FT, 50 * FT, 'E', { front: 1.5, rear: 1, left: 1, right: 1 });
const brief = {
  ...defaultBrief(),
  floors: 3 as const,
  bedrooms: 5,
  groundBedrooms: 1,
  bathrooms: 4,
  sharedBaths: 1,
};
const plans = generateHouse(site, brief, DEFAULT_LIMITS, 3).options;
const plan = plans[0];
const bed = plan.floors[1].rooms.find((r) => r.kind === 'bedroom')!;
const items = (p = plan, level = 1, id = bed.id) =>
  furnitureOf(p, level, p.floors[level].rooms.find((r) => r.id === id)!);
const q = { level: 1, room: bed.id, index: 0 };

describe('arranging furniture by hand', () => {
  it('leaves the plan it was given alone, and every other room as it was', () => {
    const was = JSON.stringify(plan);
    const r = movePiece(plan, q, { x: bed.box.x0 + 1.5, y: bed.box.y0 + 1.5 });
    expect(JSON.stringify(plan)).toBe(was);
    for (const f of plan.floors)
      for (const o of f.rooms)
        if (o.id !== bed.id || f.level !== 1)
          expect(items(r.plan, f.level, o.id)).toEqual(items(plan, f.level, o.id));
  });
  it('keeps a piece inside the walls wherever it is dropped', () => {
    const c = clearBox(bed, plan);
    for (const to of [
      { x: bed.box.x0 + 0.01, y: bed.box.y0 + 0.01 },
      { x: -50, y: -50 },
      { x: bed.box.x1 - 0.01, y: bed.box.y1 - 0.01 },
    ]) {
      const b = footOf(pieceAt(movePiece(plan, q, to).plan, q)!);
      expect(b.x0).toBeGreaterThan(c.x0 - 0.01);
      expect(b.x1).toBeLessThan(c.x1 + 0.01);
      expect(b.y0).toBeGreaterThan(c.y0 - 0.01);
      expect(b.y1).toBeLessThan(c.y1 + 0.01);
    }
  });
  it('gives a piece carried next door to that room', () => {
    const hall = plan.floors[1].rooms.find((r) => r.kind === 'hall')!;
    const m = { x: (hall.box.x0 + hall.box.x1) / 2, y: (hall.box.y0 + hall.box.y1) / 2 };
    const r = movePiece(plan, q, m);
    expect(r.piece!.room).toBe(hall.id);
    expect(items(r.plan).length).toBe(items().length - 1);
    expect(pieceAt(r.plan, r.piece!)!.k).toBe(items()[0].k);
  });
  it('turns, copies, widens and removes', () => {
    expect(pieceAt(turnPiece(plan, q).plan, q)!.rot).toBe((items()[0].rot + 90) % 360);
    expect(items(copyPiece(plan, q).plan).length).toBe(items().length + 1);
    expect(items(removePiece(plan, q).plan).length).toBe(items().length - 1);
    expect(pieceAt(widenPiece(plan, q, 99).plan, q)!.w).toBeLessThan(20);
  });
  it('can add every piece in the catalogue', () => {
    const c = clearBox(bed, plan);
    for (const i of CATALOG.filter((k) => k.category !== 'Hidden')) {
      const r = addPiece(plan, 1, bed, i.id);
      const p = pieceAt(r.plan, r.piece!)!;
      expect(p.k).toBe(i.id);
      expect(p.x > c.x0 && p.x < c.x1 && p.y > c.y0 && p.y < c.y1, i.id).toBe(true);
    }
  });
  it('hangs wall pieces on the nearest wall, facing the room', () => {
    const k = CATALOG.find((i) => typeof i.z === 'number' && i.category !== 'Hidden')!;
    const r = addPiece(plan, 1, bed, k.id);
    const c = clearBox(bed, plan);
    const put = pieceAt(movePiece(r.plan, r.piece!, { x: c.x0 + 0.2, y: (c.y0 + c.y1) / 2 }).plan, r.piece!)!;
    expect(put.rot).toBe(90);
    expect(put.x - itemOf(k.id)!.size[1] / 2).toBeCloseTo(c.x0, 1);
  });
  it('keeps the arrangement when a wall moves', () => {
    const r = addPiece(plan, 1, bed, 'armchair');
    const S = plan.floors[1].rooms;
    const other = S.find(
      (o) => Math.abs(o.box.y1 - bed.box.y0) < 0.01 || Math.abs(o.box.y0 - bed.box.y1) < 0.01,
    )!;
    const c = Math.abs(other.box.y1 - bed.box.y0) < 0.01 ? bed.box.y0 : bed.box.y1;
    const m = moveWall(
      r.plan,
      {
        level: 1,
        axis: 'h',
        c,
        lo: Math.max(bed.box.x0, other.box.x0),
        hi: Math.min(bed.box.x1, other.box.x1),
      },
      c + 0.1,
      { site, brief, limits: DEFAULT_LIMITS } as never,
    );
    if (m.plan) expect(items(m.plan).map((p) => p.k)).toEqual(items(r.plan).map((p) => p.k));
  });
  it('carries the look, not the furniture, to a new plan', () => {
    const mine = withFloor(withStyle(addPiece(plan, 1, bed, 'armchair').plan, 'warm'), 1, bed, 'walnut');
    const next = carryDecor(mine, plans[1]);
    expect(next.decor).toEqual({ style: 'warm' });
    const same = carryDecor(mine, plan, true);
    expect(same.decor).toEqual(mine.decor);
  });
});
