import { describe, expect, it } from 'vitest';
import { FT } from '@/engine/geometry';
import { DEFAULT_LIMITS, defaultBrief, exampleSite, rectSite } from '../defaults';
import { generateHouse } from '../generate';
import { clearBox } from '../geom';
import { Nav, Sight, type Spot } from '../nav';
import { HZ, planTour } from '../tour';
import type { HouseBrief, HousePlan, HouseSite } from '../types';

const cases: [string, HouseSite, Partial<HouseBrief>][] = [
  ['two floors', exampleSite(), {}],
  [
    'three floors',
    rectSite(40 * FT, 50 * FT, 'E', { front: 1.5, rear: 1, left: 1, right: 1 }),
    { floors: 3, bedrooms: 5, groundBedrooms: 1, bathrooms: 4, sharedBaths: 1 },
  ],
  [
    'one floor',
    rectSite(50 * FT, 80 * FT, 'N', { front: 3, rear: 2, left: 2, right: 2 }),
    { floors: 1, bedrooms: 3, groundBedrooms: 3, bathrooms: 2, sharedBaths: 1 },
  ],
];
const plans: [string, HousePlan, HouseSite][] = cases.flatMap(([n, s, b]) =>
  [2, 4].flatMap((seed) =>
    generateHouse(s, { ...defaultBrief(), ...b }, DEFAULT_LIMITS, seed).options.map(
      (p): [string, HousePlan, HouseSite] => [`${n} #${seed} ${p.title}`, p, s],
    ),
  ),
);

describe('guided tour', () => {
  it.each(plans)('%s: goes into every room, on every floor', (_, plan, site) => {
    const nav = new Nav(plan, site);
    const t = planTour(plan, site, nav);
    for (const f of plan.floors)
      for (const r of f.rooms) {
        if (['stairs', 'lift', 'parking'].includes(r.kind) || (r.kind === 'courtyard' && f.level)) continue;
        expect(
          t.stops.some((s) => s.id === r.id && s.level === f.level),
          `${f.name} ${r.name}`,
        ).toBe(true);
      }
    expect(t.seconds).toBeLessThan(260);
  });
  it.each(plans)('%s: never jumps, and never walks through a wall', (_, plan, site) => {
    const nav = new Nav(plan, site);
    const { frames } = planTour(plan, site, nav);
    const rooms = plan.floors.map((f) => f.rooms.map((r) => clearBox(r, plan)));
    let bad = 0;
    frames.forEach((f, i) => {
      if (!i) return;
      const p = frames[i - 1];
      expect(Math.hypot(f.x - p.x, f.y - p.y), `frame ${i}`).toBeLessThan((2.2 / HZ) * 1.6);
      expect(Math.abs(f.z - p.z), `height at ${i}`).toBeLessThan(0.12);
      // Between rooms only in a doorway, so all but a few frames are inside some room.
      const o = plan.footprint;
      const inside = f.x > o.x0 && f.x < o.x1 && f.y > o.y0 && f.y < o.y1;
      if (inside && !rooms[f.level].some((c) => f.x > c.x0 && f.x < c.x1 && f.y > c.y0 && f.y < c.y1)) {
        const door = plan.floors[f.level].openings.some(
          (q) =>
            q.kind !== 'window' && (Math.abs(q.at - f.x) < q.width / 2 || Math.abs(q.at - f.y) < q.width / 2),
        );
        if (!door) bad++;
      }
    });
    expect(bad).toBe(0);
  });
});

describe('walking', () => {
  const [, plan, site] = plans.find((p) => p[0].startsWith('three'))!;
  const nav = new Nav(plan, site);
  it('climbs from the ground to the top floor on foot', () => {
    let s: Spot = { ...nav.climb(0)[0], level: 0, stair: null };
    for (let k = 0; k < plan.floors.length - 1; k++) {
      const way = nav.climb(k);
      const field = nav.grid(k).field(s).to(way[0]);
      for (const to of [...field, ...way]) {
        for (let i = 0; i < 400 && Math.hypot(to.x - s.x, to.y - s.y) > 0.03; i++) {
          const l = Math.hypot(to.x - s.x, to.y - s.y);
          const n = Math.min(0.05, l);
          s = nav.walk(s, ((to.x - s.x) / l) * n, ((to.y - s.y) / l) * n);
        }
      }
      expect(s.level).toBe(k + 1);
      expect(nav.height(s)).toBeCloseTo((k + 1) * plan.floorHeight, 1);
    }
  });
  it('is stopped by walls', () => {
    const r = plan.floors[0].rooms.find((q) => q.kind === 'living')!;
    const c = clearBox(r, plan);
    let s: Spot = { ...nav.stand(0, r)!.at, level: 0, stair: null };
    for (let i = 0; i < 400; i++) s = nav.walk(s, 0.05, 0.05);
    const q = nav.roomAt(s);
    expect(q).toBeTruthy();
    expect(s.x < plan.footprint.x1 && s.y < plan.footprint.y1).toBe(true);
    void c;
  });
  it('sees to the wall and no further', () => {
    const r = plan.floors[1].rooms.find((q) => q.kind === 'bedroom')!;
    const c = clearBox(r, plan);
    const p = { x: (c.x0 + c.x1) / 2, y: (c.y0 + c.y1) / 2 };
    const cone = new Sight(plan).cone(1, p.x, p.y, Math.PI / 2, 0.02);
    const door = plan.floors[1].openings.some((o) => Math.abs(o.at - p.x) < o.width);
    if (!door) expect(cone[1].y).toBeLessThan(c.y1 + 0.3);
    expect(cone.length).toBeGreaterThan(10);
  });
});
