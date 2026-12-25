import { describe, expect, it } from 'vitest';
import { FT } from '@/engine/geometry';
import { DEFAULT_LIMITS, defaultBrief, exampleSite, rectSite } from '../defaults';
import { resizeRoom } from '../edit';
import { CATALOG, itemOf, THUMB } from '../furniture/catalog';
import { clash, dropIn, footOf, furnitureOf, isSolid, withRoom } from '../furniture/place';
import { generateHouse } from '../generate';
import { clearBox } from '../geom';
import { HouseSchema } from '../pack';
import type { HouseBrief, HousePlan, RoomKind } from '../types';

const sites: [string, ReturnType<typeof rectSite>, Partial<HouseBrief>][] = [
  ['30 x 40, two floors', exampleSite(), {}],
  [
    '40 x 60, three floors',
    rectSite(40 * FT, 60 * FT, 'S', { front: 3, rear: 1.5, left: 1.5, right: 1.5 }),
    { floors: 3, bedrooms: 5, groundBedrooms: 1, bathrooms: 5, sharedBaths: 1, study: true, puja: true },
  ],
  [
    '50 x 80, one floor',
    rectSite(50 * FT, 80 * FT, 'N', { front: 3, rear: 2, left: 2, right: 2 }),
    { floors: 1, bedrooms: 3, groundBedrooms: 3, bathrooms: 2, sharedBaths: 1 },
  ],
];
const plans: [string, HousePlan][] = sites.flatMap(([n, s, b]) =>
  [1, 5].flatMap((seed) =>
    generateHouse(s, { ...defaultBrief(), ...b }, DEFAULT_LIMITS, seed).options.map(
      (p): [string, HousePlan] => [`${n} #${seed} ${p.title}`, p],
    ),
  ),
);

describe('furnishing rules', () => {
  it('has houses to furnish', () => expect(plans.length).toBeGreaterThan(5));
  it.each(plans)('%s: nothing leaves its room, blocks a door or overlaps', (_, plan) => {
    plan.floors.forEach((f, l) =>
      f.rooms.forEach((r) => {
        const c = clearBox(r, plan);
        const list = furnitureOf(plan, l, r);
        list.forEach((p, i) => {
          expect(itemOf(p.k), p.k).toBeTruthy();
          if (r.kind !== 'parking' && isSolid(p.k)) {
            const b = footOf(p);
            expect(
              b.x0 >= c.x0 - 0.011 && b.x1 <= c.x1 + 0.011 && b.y0 >= c.y0 - 0.011 && b.y1 <= c.y1 + 0.011,
              `${r.name} ${p.k}`,
            ).toBe(true);
            expect(clash(plan, l, r, list, i), `${r.name} ${p.k}`).toBeNull();
          }
        });
      }),
    );
  });
  it.each(plans)('%s: every room can be used for what it is', (_, plan) => {
    const must: Partial<Record<RoomKind, RegExp>> = {
      bedroom: /^bed_/,
      living: /^sofa/,
      dining: /^dining/,
      kitchen: /^counter_sink/,
      bath: /^wc/,
      puja: /^mandir/,
      study: /^desk/,
    };
    plan.floors.forEach((f, l) =>
      f.rooms.forEach((r) => {
        const m = must[r.kind];
        if (m)
          expect(
            furnitureOf(plan, l, r).some((p) => m.test(p.k)),
            `${r.name} ${JSON.stringify(clearBox(r, plan))}`,
          ).toBe(true);
      }),
    );
  });
});

describe('arranged rooms', () => {
  const site = exampleSite();
  const plan = plans[0][1];
  const l = 1;
  const room = plan.floors[l].rooms.find((r) => r.kind === 'bedroom')!;
  const list = furnitureOf(plan, l, room);
  const own = withRoom(plan, l, room, [...list, dropIn(plan, l, room, list, 'armchair')]);
  it('keeps the arrangement exactly, and gives it back to the rules on request', () => {
    expect(furnitureOf(own, l, room).slice(0, list.length)).toEqual(list);
    expect(furnitureOf(withRoom(own, l, room, null), l, room)).toEqual(list);
  });
  it('is saved with the house', () => {
    const p = HouseSchema.shape.plan.parse(JSON.parse(JSON.stringify(own)));
    expect(p!.decor).toEqual(own.decor);
  });
  it('stays inside the room when a wall moves', () => {
    const c = clearBox(room, own);
    for (const by of [-0.1, 0.1, -0.2]) {
      const e = resizeRoom(own, l, room.id, 'w', c.x1 - c.x0 + by, {
        site,
        brief: defaultBrief(),
        limits: DEFAULT_LIMITS,
      });
      if (!e.ok) continue;
      const r = e.plan.floors[l].rooms.find((q) => q.id === room.id)!;
      const n = clearBox(r, e.plan);
      for (const p of furnitureOf(e.plan, l, r))
        expect(footOf(p).x0 >= n.x0 - 0.011 && footOf(p).x1 <= n.x1 + 0.011).toBe(true);
      return;
    }
  });
  it('has a picture for every catalogue piece', () => {
    for (const i of CATALOG)
      if (i.category !== 'Hidden' && !i.file) expect(THUMB.index(i.id)).toBeGreaterThanOrEqual(0);
  });
});
