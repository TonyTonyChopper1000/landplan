// Frozen before the redesign: the same inputs must keep giving the same geometry, plot identities, money, checks and files.
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { runChecks, tally } from '@/engine/checks';
import { finance } from '@/engine/finance';
import { generate } from '@/engine/layout';
import { toDxf } from '@/features/reports/dxf';
import { toCsv, toGeoJson } from '@/features/reports/exports';
import { defaultDetails, paramsFor, summarize, type ProjectType } from '@/features/projects/types';
import { decodeParams, encodeParams } from '@/lib/share';

const sha = (s: string) => createHash('sha256').update(s).digest('hex').slice(0, 16);
const round = (v: unknown): unknown =>
  typeof v === 'number'
    ? Math.round(v * 1e4) / 1e4
    : Array.isArray(v)
      ? v.map(round)
      : v && typeof v === 'object'
        ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, round(x)]))
        : v;

describe.each(['plots', 'villas', 'farm', 'apartments'] as ProjectType[])('%s baseline', (type) => {
  const params = paramsFor(type, 'Baseline', defaultDetails(type));
  const layout = generate(params);
  const checks = runChecks(layout);
  const fin = finance(layout);
  it('keeps geometry, identities, money, checks and export contents', async () => {
    const out = {
      areas: layout.areaLines,
      gross: layout.gross,
      plotted: layout.plotted,
      open: layout.openArea,
      plots: layout.plots.map((p) => [
        p.no,
        p.centroid.x,
        p.centroid.y,
        p.area,
        p.width,
        p.depth,
        p.facing,
        p.corner,
        p.mortgaged,
        p.multiplier,
      ]),
      plotGeometry: sha(JSON.stringify(round(layout.plots.map((p) => p.region)))),
      roads: sha(JSON.stringify(round(layout.roadRuns))),
      finance: fin,
      tally: tally(checks),
      checks: checks.map((c) => [c.id, c.status]),
      summary: summarize(layout, fin, tally(checks).failing, 'fixed'),
      files: { csv: sha(toCsv(layout)), geojson: sha(toGeoJson(layout)), dxf: sha(toDxf(layout)) },
    };
    await expect(JSON.stringify(round(out), null, 1)).toMatchFileSnapshot(`./fixtures/baseline-${type}.json`);
  });
  it('survives the stored form unchanged', () => {
    expect(decodeParams(encodeParams(params))).toEqual(params);
  });
});
