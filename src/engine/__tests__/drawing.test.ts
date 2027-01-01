import { describe, expect, it } from 'vitest';
import { defaultParams } from '../defaults';
import { drawingOf, labelSpot, numberFit, numbersAt, upright } from '../drawing';
import { pointInPoly, pointInRegion, regionArea } from '../geometry';
import { generate } from '../layout';

const layout = generate(defaultParams());
const d = drawingOf(layout);

describe('plan drawing', () => {
  it('keeps every block outline to the land its plots and open space cover', () => {
    const used = layout.plotted + layout.open.reduce((s, o) => s + o.area, 0);
    expect(regionArea(d.blocks) / used).toBeCloseTo(1, 2);
  });
  it('plants trees only inside parks, the same ones every time', () => {
    const parks = layout.open.filter((o) => o.use === 'park');
    expect(d.trees.length).toBeGreaterThan(0);
    for (const t of d.trees) expect(parks.some((o) => pointInRegion(t, o.region))).toBe(true);
    expect(drawingOf(generate(defaultParams())).trees).toEqual(d.trees);
  });
  it('writes each road width on its own road and each length outside its edge', () => {
    expect(d.roads.map((r) => r.width)).toEqual(
      layout.roadRuns.filter((r) => r.length > 1).map((r) => r.width),
    );
    for (const e of d.edges) {
      expect(parseFloat(e.text)).toBeCloseTo(e.room, 0);
      expect(pointInPoly({ x: e.at.x + e.out.x, y: e.at.y + e.out.y }, layout.parcel)).toBe(false);
    }
  });
  it('puts the label of an L-shaped area inside it', () => {
    const L = [
      [0, 0],
      [40, 0],
      [40, 8],
      [8, 8],
      [8, 40],
      [0, 40],
    ].map(([x, y]) => ({ x, y }));
    expect(pointInPoly(labelSpot([L])!.at, L)).toBe(true);
  });
  it('never turns text upside down', () => {
    for (const a of [0, 90, 135, 180, 270, -45, 400]) {
      expect(upright(a)).toBeGreaterThan(-90);
      expect(upright(a)).toBeLessThanOrEqual(90);
    }
  });
  it('numbers every plot when there is room, and the row ends when there is not', () => {
    const p = { no: 193, width: 8, depth: 18, area: 144 };
    expect(numberFit(p, 2)).toMatchObject({ turned: true });
    expect(numberFit(p, 6)).toMatchObject({ turned: false });
    expect(numberFit(p, 0.3)).toBeNull();
    expect(numbersAt(layout.plots, 8)).toHaveLength(layout.plots.length);
    const few = numbersAt(layout.plots, 1);
    const rows = new Set(layout.plots.map((q) => `${q.blockId}/${q.row}`)).size;
    expect(few.length).toBeLessThanOrEqual(rows * 2);
  });
});
