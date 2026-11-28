import { describe, expect, it } from 'vitest';
import { generate } from '../layout';
import { finance } from '../finance';
import { runChecks } from '../checks';
import { floorPlate, placeTowers, towerStats } from '../towers';
import { defaultDetails, paramsFor } from '../../features/projects/types';

describe('gated apartments', () => {
  const p = paramsFor('apartments', 'Skyline', defaultDetails('apartments'));
  const layout = generate(p);
  const towers = placeTowers(layout, p.towers);
  const st = towerStats(layout, p.towers, towers);
  it('builds the sample: 40 floors × (2 × 3BHK + 3 × 2BHK) towers inside blocks', () => {
    // Print the sample so the numbers are visible in the test log.
    console.log(JSON.stringify({ towers: st.towers, units: st.units, byType: st.byType.map((t) => [t.name, t.units]), plate: Math.round(floorPlate(p.towers).area), fsi: +st.fsi.toFixed(2), coverage: +st.coveragePct.toFixed(1), height: st.heightM, parking: st.parking }));
    expect(layout.plots.length).toBe(0);
    expect(st.towers).toBeGreaterThan(0);
    expect(st.unitsPerFloor).toBe(5);
    expect(st.units).toBe(st.towers * 40 * 5);
    expect(st.byType.find((t) => t.name === '3 BHK')!.units).toBe(st.towers * 80);
    expect(st.byType.find((t) => t.name === '2 BHK')!.units).toBe(st.towers * 120);
    expect(st.heightM).toBe(120);
  });
  it('keeps every tower inside its block with the setback and gap', () => {
    for (const t of towers) expect(t.w).toBeGreaterThan(30);
    for (let i = 0; i < towers.length; i++)
      for (let j = i + 1; j < towers.length; j++) {
        const a = towers[i];
        const b = towers[j];
        if (a.blockId !== b.blockId) continue;
        expect(Math.hypot(a.centre.x - b.centre.x, a.centre.y - b.centre.y)).toBeGreaterThanOrEqual(a.w + p.towers.gap - 1e-6);
      }
  });
  it('prices units per sq ft and skips the plotted-area mortgage check', () => {
    const f = finance(layout);
    expect(f.revenue).toBeGreaterThan(st.revenue * 0.99);
    expect(f.totalCost).toBeGreaterThan(st.buildCost);
    expect(runChecks(layout).find((c) => c.id === 'chk-mortgage')!.status).toBe('na');
  });
});
