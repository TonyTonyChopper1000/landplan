// The sample development shown on the homepage. It is an ordinary project run through the ordinary engine.
import { defaultDetails, paramsFor } from '@/features/projects/types';
import type { Params } from '@/engine/types';
import type { HouseRecord } from '@/house/types';

export function sampleParams(): Params {
  const d = {
    ...defaultDetails('villas'),
    acres: 3.5,
    shape: 'trap' as const,
    village: 'Sample site',
    vastu: true,
  };
  const p = paramsFor('villas', 'Sample villa layout', d);
  return {
    ...p,
    plots: {
      ...p.plots,
      sizes: p.plots.sizes.map((s) => ({ ...s, on: s.sqyd <= 300 })),
      blockLen: 90,
      depthFt: 60,
    },
    roads: { ...p.roads, frontage: 12.2, spine: 12 },
  };
}

export type HouseSummary = {
  floors: number;
  bedrooms: number;
  width: number;
  depth: number;
  road: string;
  builtUp: number | null;
  revision: number;
};

export function houseSummary(h: HouseRecord | undefined): HouseSummary | null {
  if (!h) return null;
  const f = h.plan?.footprint;
  return {
    floors: h.brief.floors,
    bedrooms: h.brief.bedrooms,
    width: h.site.width,
    depth: h.site.depth,
    road: h.site.road,
    builtUp: f && h.plan ? (f.x1 - f.x0) * (f.y1 - f.y0) * h.plan.floors.length : null,
    revision: h.revision,
  };
}
