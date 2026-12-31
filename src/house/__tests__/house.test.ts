import { describe, expect, it } from 'vitest';
import { area as polyArea, FT } from '@/engine/geometry';
import { generate } from '@/engine/layout';
import { defaultDetails, paramsFor } from '@/features/projects/types';
import { decodeParams, encodeParams } from '@/lib/share';
import { DEFAULT_LIMITS, defaultBrief, exampleSite, rectSite, STACKED } from '../defaults';
import { areaSchedule, floorDrawing, ftIn, len } from '../drawing';
import { moveOpening, moveWall, regenerateUnlocked, renameRoom, resizeRoom, toggleLock } from '../edit';
import { houseDxf, houseSheet } from '../exports';
import { generateHouse } from '../generate';
import { clearBox, containedIn, d, envelope, overlapArea, toLocal, toWorld, w } from '../geom';
import { houseBlocked, newHouse, plotKey, plotSite, reconcileHouses, remapHouse } from '../link';
import { houseBoxes } from '../mesh';
import { publicHouses, readHouses, withHouses } from '../pack';
import { reachable, validatePlan } from '../validate';
import type { HousePlan, HouseSite } from '../types';

const site = exampleSite();
const brief = defaultBrief();
const ctx = { site, brief, limits: DEFAULT_LIMITS };
const gen = generateHouse(site, brief, DEFAULT_LIMITS, 1);
const plan = gen.options[0];
const round = (n: number) => Math.round(n * 1000) / 1000;
const errors = (p: HousePlan, s: HouseSite = site, b = brief) =>
  validatePlan(p, s, b, DEFAULT_LIMITS).filter((i) => i.level === 'error');

function sound(p: HousePlan, s: HouseSite) {
  const env = envelope(s);
  expect(containedIn(p.footprint, env)).toBe(true);
  for (const f of p.floors) {
    for (let i = 0; i < f.rooms.length; i++)
      for (let j = i + 1; j < f.rooms.length; j++)
        expect(overlapArea(f.rooms[i].box, f.rooms[j].box), `${f.rooms[i].id}/${f.rooms[j].id}`).toBeLessThan(
          1e-3,
        );
  }
  // Parking opens straight to the street, so it needs no door from the hall.
  const seen = reachable(p);
  for (const f of p.floors)
    for (const r of f.rooms)
      if (!['courtyard', 'parking'].includes(r.kind))
        expect(
          [...seen].some((k) => k.includes(r.id)),
          r.id,
        ).toBe(true);
  for (const k of STACKED) {
    const boxes = p.floors.flatMap((f) =>
      f.rooms.filter((r) => r.kind === k).map((r) => JSON.stringify(r.box)),
    );
    expect(new Set(boxes).size).toBeLessThanOrEqual(1);
  }
}

describe('house generator', () => {
  it('solves the 30 x 40 ft east-road example', () => {
    expect(gen.error).toBeNull();
    expect(gen.options).toHaveLength(3);
    expect(new Set(gen.options.map((o) => o.topology)).size).toBe(3);
    for (const p of gen.options) {
      sound(p, site);
      expect(errors(p)).toEqual([]);
      const count = (k: string, l?: number) =>
        p.floors
          .filter((f) => l === undefined || f.level === l)
          .flatMap((f) => f.rooms)
          .filter((r) => r.kind === k).length;
      expect([
        count('bedroom'),
        count('bedroom', 0),
        count('bath'),
        count('parking'),
        count('kitchen'),
        count('living'),
      ]).toEqual([3, 1, 2, 1, 1, 1]);
      expect(p.floors).toHaveLength(2);
    }
  });
  it('is repeatable from its seed', () => {
    expect(generateHouse(site, brief, DEFAULT_LIMITS, 1).options).toEqual(gen.options);
  });
  it('explains an impossible brief and every remedy it offers works', () => {
    const small = rectSite(6, 9, 'S', { front: 1, rear: 0.6, left: 0.5, right: 0.5 });
    const b = { ...brief, floors: 1 as const, bedrooms: 5, groundBedrooms: 5, bathrooms: 4 };
    const r = generateHouse(small, b, DEFAULT_LIMITS, 1, 800);
    expect(r.options).toEqual([]);
    expect(r.error).toMatch(/do not fit|bedroom/i);
    for (const m of r.remedies)
      expect(generateHouse(small, { ...b, ...m.patch }, DEFAULT_LIMITS, 1).options.length).toBeGreaterThan(0);
  });
  it('drops only preferred rooms and says so', () => {
    const b = { ...brief, courtyard: true, study: true, puja: true, utility: true };
    const r = generateHouse(site, b, DEFAULT_LIMITS, 1, 1500);
    if (r.options.length)
      for (const k of ['courtyard', 'study', 'puja', 'utility'] as const)
        expect(r.left.includes(k) || r.options[0].floors.some((f) => f.rooms.some((q) => q.kind === k))).toBe(
          true,
        );
    const strict = generateHouse(site, { ...b, preferred: [] }, DEFAULT_LIMITS, 1, 800);
    if (!strict.options.length) expect(strict.error).toBeTruthy();
    else expect(strict.left).toEqual([]);
  });
  it('stays inside an irregular parcel', () => {
    const s: HouseSite = {
      ...rectSite(12, 16, 'N', { front: 2, rear: 1, left: 1, right: 1 }),
      polygon: [
        { x: 0, y: 0 },
        { x: 12, y: 0 },
        { x: 13, y: 16 },
        { x: 3, y: 14.5 },
        { x: 1, y: 7 },
      ],
    };
    const r = generateHouse(s, brief, DEFAULT_LIMITS, 2);
    expect(r.error).toBeNull();
    sound(r.options[0], s);
  });
});

describe('editing', () => {
  const locked = toggleLock(plan, 0, plan.floors[0].rooms.find((r) => r.kind === 'stairs')!.id);
  const stairs = locked.floors.map((f) => f.rooms.find((r) => r.kind === 'stairs')!);
  const resized = (() => {
    for (const f of locked.floors)
      for (const r of f.rooms.filter((q) => q.kind === 'bedroom'))
        for (const dim of ['w', 'd'] as const)
          for (const by of [-0.1, 0.1, -0.2, 0.05]) {
            const c = clearBox(r, locked);
            const v = round((dim === 'w' ? w(c) : d(c)) + by);
            const res = resizeRoom(locked, f.level, r.id, dim, v, ctx);
            if (res.ok) return { p: res.plan, level: f.level, id: r.id, dim, v };
          }
    throw new Error('no bedroom could be resized');
  })();
  it('locks the stairs on both floors', () => expect(stairs.every((s) => s.locked)).toBe(true));
  it('resizes a bedroom to the typed size and leaves the stairs alone', () => {
    const r = resized.p.floors[resized.level].rooms.find((q) => q.id === resized.id)!;
    const c = clearBox(r, resized.p);
    expect(resized.dim === 'w' ? w(c) : d(c)).toBeCloseTo(resized.v, 3);
    expect(resized.p.floors.map((f) => f.rooms.find((q) => q.kind === 'stairs')!.box)).toEqual(
      stairs.map((s) => s.box),
    );
    sound(resized.p, site);
    expect(errors(resized.p)).toEqual([]);
  });
  it('shows the same measured size in the drawing, the schedule, the sheet, the DXF and the 3D floor', () => {
    const { p, level, id } = resized;
    const r = p.floors[level].rooms.find((q) => q.id === id)!;
    const c = clearBox(r, p);
    const label = `${len(w(c), 'm')} × ${len(d(c), 'm')}`;
    const h = { ...newHouse('Example', site), plan: p, revision: 4 };
    const texts = floorDrawing(p, site, level, { units: 'm' }).flatMap((i) => (i.t === 'text' ? [i.s] : []));
    expect(texts.some((t) => t.includes(w(c).toFixed(2)) && t.includes(d(c).toFixed(2)))).toBe(true);
    const row = areaSchedule(p).rows.find((q) => q.room === r.name && q.floor === p.floors[level].name)!;
    expect([row.width, row.depth]).toEqual([w(c), d(c)]);
    const svg = houseSheet(h, p, level, 'm');
    expect(svg).toContain(label);
    expect(svg).toMatch(/Not approved and not for construction/);
    expect(svg).toMatch(/1:(50|75|100)\b/);
    const dxf = houseDxf(h, p);
    expect(dxf).toContain(`${len(w(c), 'm')} x ${len(d(c), 'm')}`);
    expect(dxf).toContain(`F${level}-WALLS`);
    const floor = houseBoxes(p).filter((b) => b.kind === 'floor' && b.level === level && b.room === id);
    expect(floor.length).toBeGreaterThan(0);
    expect(Math.max(...floor.map((b) => b.x + b.w)) - Math.min(...floor.map((b) => b.x))).toBeCloseTo(
      w(c),
      2,
    );
    expect(Math.max(...floor.map((b) => b.y + b.d)) - Math.min(...floor.map((b) => b.y))).toBeCloseTo(
      d(c),
      2,
    );
  });
  it('refuses to move a locked core and says which room is locked', () => {
    const s = stairs[0].box;
    const res = moveWall(locked, { level: 0, axis: 'v', c: s.x0, lo: s.y0, hi: s.y1 }, s.x0 + 0.1, ctx);
    if (!res.ok) expect(res.reason).toMatch(/locked|Outside walls/);
    else throw new Error('moved a locked core');
  });
  it('returns the invalid plan with a reason so it can be previewed', () => {
    const b = plan.floors[0].rooms.find((r) => r.kind === 'bedroom')!;
    const res = resizeRoom(plan, 0, b.id, 'w', 1.2, ctx);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.reason.length).toBeGreaterThan(8);
  });
  it('rearranges only what is not locked', () => {
    const res = regenerateUnlocked(locked, ctx, 7, 500);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.plan.floors.map((f) => f.rooms.find((q) => q.kind === 'stairs')!.box)).toEqual(
      stairs.map((s) => s.box),
    );
    sound(res.plan, site);
  });
  it('moves an opening along its wall and renames a room', () => {
    const o = plan.floors[0].openings.find((q) => q.kind === 'window')!;
    const res = moveOpening(plan, 0, o.id, o.at + 0.1, ctx);
    if (res.ok) expect(res.plan.floors[0].openings.find((q) => q.id === o.id)!.custom).toBe(true);
    const r = plan.floors[0].rooms[0];
    expect(renameRoom(plan, 0, r.id, '  Guest  ').floors[0].rooms[0].name).toBe('Guest');
  });
});

describe('linked plots', () => {
  const params = paramsFor('villas', 'Villas', defaultDetails('villas'));
  const layout = generate(params);
  const plot = layout.plots.find((p) => !p.irregular)!;
  const s = plotSite(layout, plot);
  it('keeps size, street side and position', () => {
    expect(polyArea(s.polygon)).toBeCloseTo(plot.area, 1);
    expect(s.width).toBeCloseTo(plot.width, 2);
    expect(s.road).toBe(plot.facing);
    const back = s.polygon.map((q) => toWorld(q, s.transform));
    for (const q of plot.region[0])
      expect(Math.min(...back.map((b) => Math.hypot(b.x - q.x, b.y - q.y)))).toBeLessThan(0.005);
    const q = { x: 1.2, y: 3.4 };
    const r = toLocal(toWorld(q, s.transform), s.transform);
    expect([r.x, r.y].map(round)).toEqual([1.2, 3.4]);
  });
  it('generates a house on every row direction and facing it is asked for', () => {
    for (const row of [-1, 1] as const) {
      const p = layout.plots.find((x) => x.row === row && !x.irregular && !houseBlocked(layout, x))!;
      const r = generateHouse(plotSite(layout, p), brief, DEFAULT_LIMITS, 3, 2500);
      expect(r.error).toBeNull();
      sound(r.options[0], plotSite(layout, p));
    }
  });
  it('explains why farm plots and apartments cannot take a house', () => {
    for (const t of ['farm', 'apartments'] as const) {
      const l = generate(paramsFor(t, 'x', defaultDetails(t)));
      if (l.plots[0]) expect(houseBlocked(l, l.plots[0])).toMatch(/Farm|Apartment/);
    }
  });
  it('marks a house for review when its plot moves, never reattaches by number, and remaps only on request', () => {
    const h = {
      ...newHouse('Plot house', s, { plotKey: plotKey(plot), plotNo: plot.no, scenarioId: 'base' }),
      plan: generateHouse(s, brief, DEFAULT_LIMITS, 3, 2500).options[0],
    };
    expect(reconcileHouses([h], layout)[0]).toBe(h);
    const moved = generate({ ...params, site: { ...params.site, acres: params.site.acres * 1.13 } });
    expect(moved.plots.some((p) => p.no === plot.no)).toBe(true);
    const [r] = reconcileHouses([h], moved);
    expect(r.review?.reason).toMatch(/layout changed/);
    expect(r.plan).toBe(h.plan);
    const target = moved.plots.find((p) => !p.irregular && !houseBlocked(moved, p))!;
    const m = remapHouse(r, moved, target, 'base');
    expect(m.review).toBeNull();
    expect(m.link!.plotKey).toBe(plotKey(target));
    expect(m.history[0].plan).toBe(h.plan);
    expect(reconcileHouses([r], layout)[0].review).toBeNull();
  });
});

describe('storage', () => {
  const h = { ...newHouse('House', site), plan };
  it('round-trips through JSON beside the land parameters', () => {
    const params = paramsFor('villas', 'x', defaultDetails('villas'));
    const stored = JSON.parse(JSON.stringify(withHouses(params, [h])));
    expect(readHouses(stored).houses[0]).toEqual(h);
    expect(decodeParams(encodeParams(stored))).toEqual(params);
  });
  it('loads a project saved before houses existed, and keeps records it cannot read', () => {
    expect(readHouses(paramsFor('plots', 'x', defaultDetails('plots')))).toEqual({
      houses: [],
      unreadable: [],
    });
    const odd = { schema: 9, id: 'future' };
    const r = readHouses({ houses: [odd, h] });
    expect(r.unreadable).toEqual([odd]);
    expect((withHouses({}, r.houses, r.unreadable) as { houses: unknown[] }).houses).toHaveLength(2);
  });
  it('publishes no interior unless it was chosen', () => {
    expect(publicHouses([h])).toEqual([]);
    expect(publicHouses([{ ...h, shared: true, options: [plan] }])).toHaveLength(1);
    expect((publicHouses([{ ...h, shared: true, options: [plan] }])[0] as typeof h).options).toEqual([]);
  });
  it('writes feet and inches without 12-inch carries', () => {
    expect(ftIn(30 * FT)).toBe('30′0″');
    expect(ftIn(2.4383)).not.toMatch(/12″/);
  });
});
