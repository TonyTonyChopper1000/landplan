import { describe, expect, it } from 'vitest';
import { compassFrame, ninth } from '@/engine/compass';
import { intersect } from '@/engine/clip';
import { regionArea } from '@/engine/geometry';
import { runChecks, tally } from '@/engine/checks';
import { generate } from '@/engine/layout';
import { search } from '@/engine/search';
import type { PresetId, ProjectType } from '@/engine/types';
import { defaultDetails, paramsFor } from '@/features/projects/types';
import { defaultBrief, DEFAULT_LIMITS, rectSite } from '@/house/defaults';
import { bearingInHouse, generateHouse, vastuResults } from '@/house/generate';
import { sampleParams } from '@/state/sample';
import { vastuSite } from '../vastu';

const TYPES: ProjectType[] = ['plots', 'villas', 'apartments', 'farm'];
const make = (t: ProjectType, extra = {}) =>
  paramsFor(t, 'V', { ...defaultDetails(t), vastu: true, ...extra });
const find = (l: ReturnType<typeof generate>, id: string) => vastuSite(l).find((v) => v.id === id)!;

describe('Vastu on the site', () => {
  it('reads the compass after north is turned', () => {
    const sq = [
      { x: 0, y: 0 },
      { x: 90, y: 0 },
      { x: 90, y: 90 },
      { x: 0, y: 90 },
    ];
    expect(compassFrame(sq, 0)({ x: 90, y: 90 })).toEqual({ x: 1, y: 1 });
    // North offset 90: a point at world bearing 0 lies at true bearing 90, east.
    const p = compassFrame(sq, 90)({ x: 45, y: 90 });
    expect(p.x).toBeCloseTo(1);
    expect(p.y).toBeCloseTo(0);
    expect(regionArea(intersect([sq], [ninth(sq, 90, -1, -1)]))).toBeCloseTo(900);
  });

  for (const t of TYPES)
    for (const shape of ['rect', 'L', 'trap', 'tri', 'irr'] as PresetId[])
      it(`keeps parks out of the south-west: ${t}, ${shape}`, () => {
        for (const [northOffset, theta] of [
          [0, 0],
          [90, 0],
          [200, 0],
          [35, 30],
        ]) {
          const p = make(t, { shape });
          const l = generate({ ...p, site: { ...p.site, northOffset }, grid: { ...p.grid, theta } });
          if (l.open.length) expect(find(l, 'park-sw').status).toBe('met');
        }
      });

  it('does not lower the amount of open space or add failures', () => {
    for (const t of TYPES) {
      const a = generate(paramsFor(t, 'A', defaultDetails(t)));
      const b = generate(make(t));
      expect(tally(runChecks(b)).failing).toBeLessThanOrEqual(tally(runChecks(a)).failing);
      expect(runChecks(b).find((c) => c.id === 'chk-os-total')?.status).toBe(
        runChecks(a).find((c) => c.id === 'chk-os-total')?.status,
      );
    }
  });

  it('reports a pond in the south-west and a cut north-east', () => {
    const p = make('plots', { shape: 'rect' });
    const sw = ninth(generate(p).parcel, 0, -1, -1);
    const l = generate({
      ...p,
      constraints: [{ id: 'k', kind: 'lake', pts: sw.map((q) => ({ x: q.x * 0.9, y: q.y * 0.9 })) }],
    });
    expect(find(l, 'water-sw').status).toBe('not-met');
    expect(find(generate(make('plots', { shape: 'L' })), 'site-ne').status).toBe('not-met');
    expect(find(generate(make('plots', { shape: 'rect' })), 'site-ne').status).toBe('met');
  });

  it('holds when the search looks for a better layout', async () => {
    const r = await search(make('plots', { acres: 8 }), { maxCandidates: 60, budgetMs: 4000 });
    for (const x of r.top) expect(find(x.layout, 'park-sw').status).toBe('met');
  });

  it('is met on the homepage sample', () => {
    const l = generate(sampleParams());
    expect([find(l, 'park-sw').status, find(l, 'park-ne').status]).toEqual(['met', 'met']);
    expect(tally(runChecks(l)).failing).toBe(0);
  });
});

describe('Vastu in a house', () => {
  it('ranks by the preferences and reports each one truthfully', () => {
    const brief = { ...defaultBrief(), puja: true };
    const site = rectSite(12.19, 18.29, 'N', { front: 3, rear: 1.5, left: 1.5, right: 1.5 });
    const r = generateHouse(site, brief, DEFAULT_LIMITS, 7, 2500);
    const met = vastuResults(r.options[0], site, brief);
    expect(met.map((v) => v.label)).toHaveLength(5);
    expect(met.filter((v) => v.met).length).toBeGreaterThanOrEqual(4);
    const kitchen = r.options[0].floors[0].rooms.find((q) => q.kind === 'kitchen')!;
    const b = bearingInHouse(r.options[0], site, kitchen);
    expect(met[0].met).toBe(b >= 90 && b <= 180);
  });
});
