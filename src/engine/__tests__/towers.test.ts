import { describe, expect, it } from 'vitest';
import { generate } from '../layout';
import { finance } from '../finance';
import { runChecks } from '../checks';
import { floorPlate, placeTowers, towerStats, unitsOf } from '../towers';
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

describe('flat schedule', () => {
  const p = paramsFor('apartments', 'Skyline', defaultDetails('apartments'));
  it('numbers every flat A-101 … and prices the floor rise', () => {
    const layout = generate(p);
    const units = unitsOf(layout);
    const st = towerStats(layout, p.towers, placeTowers(layout, p.towers));
    expect(units.length).toBe(st.units);
    expect(units[0].id).toBe('A-101');
    expect(units.some((u) => u.id === 'A-4002')).toBe(true);
    expect(new Set(units.map((u) => u.id)).size).toBe(units.length);
    const top = units.find((u) => u.id === 'A-4001')!;
    const low = units.find((u) => u.id === 'A-501')!;
    expect(top.type).toBe(low.type);
    expect(top.price / top.saleableSqft - low.price / low.saleableSqft).toBeCloseTo(35 * p.towers.floorRise, 6);
    expect(units.filter((u) => u.floor === 7 && u.tower === 'A').map((u) => u.type).sort()).toEqual(['2 BHK', '2 BHK', '2 BHK', '3 BHK', '3 BHK']);
    expect(Math.abs(units.reduce((s, u) => s + u.price, 0) - st.revenue)).toBeLessThan(1);
  });
  it('keeps status and price overrides per flat, and sold flats count at launch', () => {
    const sold = { ...p, unitInventory: { 'A-4002': { status: 'Sold' as const }, 'A-101': { price: 1 } } };
    const layout = generate(sold);
    const units = unitsOf(layout);
    expect(units.find((u) => u.id === 'A-4002')!.status).toBe('Sold');
    expect(units.find((u) => u.id === 'A-101')!.price).toBe(1);
    expect(finance(layout).months[0].sales).toBeCloseTo(units.find((u) => u.id === 'A-4002')!.price, 0);
  });
});
