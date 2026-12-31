// Vastu preferences for a site layout. Custom, not law: these are reported apart from the rule checks and never
// change a pass, a fail or a "checked" count.
import { compassFrame, ninth } from '@/engine/compass';
import { intersect } from '@/engine/clip';
import {
  centroid,
  pointInRegion,
  rectPoly,
  regionArea,
  regionCentroid,
  rotate,
  rotatePoly,
  type Pt,
} from '@/engine/geometry';
import type { Layout } from '@/engine/types';

export type VastuSource = { name: string; url: string; says: string; local: boolean };
/** Read through search results; the pages themselves could not be opened when this was written. Confirm before quoting. */
export const VASTU_SOURCES: VastuSource[] = [
  {
    name: 'TV9 Telugu, choosing a plot',
    url: 'https://tv9telugu.com/lifestyle/planning-to-buy-a-plot-essential-vastu-tips-you-should-know-before-investing-1873653.html',
    says: 'Buying a site: directions, corners and levels',
    local: true,
  },
  {
    name: 'V6 Velugu, pond in the south-west',
    url: 'https://www.v6velugu.com/vastu-tips-of-kasinadhuni-srinivas-house-site-niruthi-place-pond-loss-or-profit',
    says: 'Sites with a pond or pit to the south-west, and road-hit plots',
    local: true,
  },
  {
    name: 'Telugu13, choosing a plot in a layout',
    url: 'https://www.telugu13.com/2026/07/vastu-precautions-for-layout-plot-selection-in-telugu.html',
    says: 'What to look for when picking a plot in a layout',
    local: true,
  },
  {
    name: 'Oneindia Telugu, open space',
    url: 'https://telugu.oneindia.com/jyotishyam/feature/vastu-tips-are-you-using-the-space-simply-because-it-is-vacant-there-are-rules-to-follow-477773.html',
    says: 'Open space by direction',
    local: true,
  },
  {
    name: 'Vasudhaa Vision, township Vastu',
    url: 'https://vasudhaavision.com/building-township-vastu/',
    says: 'Vastu for buildings and townships',
    local: false,
  },
  {
    name: 'VastuPlus, housing societies',
    url: 'https://vastuplus.com/vastu-for-society.html',
    says: 'Parks, clubhouse and utilities in a society',
    local: false,
  },
  {
    name: 'Practical approach of Vastu in architecture',
    url: 'https://thearchiblog.wordpress.com/2011/04/27/practical-approach-of-vastu-shastra-in-architecture/',
    says: 'North-east zone of a layout as park or playground',
    local: false,
  },
  {
    name: 'Aparna Enterprises, house Vastu',
    url: 'https://www.aparnaenterprisesltd.com/blog/vastu/east-facing-house-vastu-plan/',
    says: 'Rooms by direction in a house',
    local: false,
  },
];

export type VastuItem = {
  id: string;
  title: string;
  why: string;
  status: 'met' | 'not-met' | 'na';
  actual: string;
  plots?: number[];
  open?: string[];
  /** Placing parks by Vastu would settle it. */
  fix?: boolean;
};

const deg = (a: number) => ((a % 360) + 360) % 360;
const pct = (x: number) => `${Math.round(x * 100)}%`;

export function vastuSite(layout: Layout): VastuItem[] {
  const { parcel, plots, open } = layout;
  const off = layout.params.site.northOffset;
  const at = compassFrame(parcel, off);
  const bearing = (from: Pt, to: Pt) => deg((Math.atan2(to.x - from.x, to.y - from.y) * 180) / Math.PI + off);
  const sw = [ninth(parcel, off, -1, -1)];
  const ne = [ninth(parcel, off, 1, 1)];
  const parks = open.filter((o) => o.use === 'park');
  const parkArea = parks.reduce((s, o) => s + o.area, 0);
  const placed = layout.params.open.placement === 'vastu';
  const out: VastuItem[] = [];

  const share = regionArea(intersect([parcel], ne)) / regionArea(ne);
  out.push({
    id: 'site-ne',
    title: 'The land keeps its north-east corner',
    why: 'Land with a cut north-east is avoided. An extended north-east is welcome.',
    status: share >= 0.6 ? 'met' : 'not-met',
    actual: `${pct(share)} of the north-east corner is inside the boundary`,
  });

  const inSW = parks.map((o) => ({ o, a: regionArea(intersect(o.region, sw)) })).filter((x) => x.a > 1);
  out.push({
    id: 'park-sw',
    title: 'No park in the south-west',
    why: 'The south-west is kept built up and heavy.',
    status: !parks.length ? 'na' : inSW.length ? 'not-met' : 'met',
    actual: !parks.length
      ? 'No parks'
      : inSW.length
        ? `${pct(inSW.reduce((s, x) => s + x.a, 0) / parkArea)} of park area is in the south-west`
        : 'None there',
    open: inSW.map((x) => x.o.id),
    fix: !placed,
  });

  const c = parks.reduce(
    (s, o) => {
      const q = at(regionCentroid(o.region));
      return { x: s.x + (q.x * o.area) / (parkArea || 1), y: s.y + (q.y * o.area) / (parkArea || 1) };
    },
    { x: 0, y: 0 },
  );
  const toNE = c.x + c.y > 0.1 && c.x > -0.1 && c.y > -0.1;
  const names =
    `${c.y > 0.1 ? 'north' : c.y < -0.1 ? 'south' : ''}${Math.abs(c.y) > 0.1 && Math.abs(c.x) > 0.1 ? '-' : ''}${c.x > 0.1 ? 'east' : c.x < -0.1 ? 'west' : ''}` ||
    'centre';
  out.push({
    id: 'park-ne',
    title: 'Open space weighted to the north and east',
    why: 'The north-east is kept light and open.',
    status: !parks.length ? 'na' : toNE ? 'met' : 'not-met',
    actual: !parks.length ? 'No parks' : `Parks balance toward the ${names}`,
    open: toNE ? [] : parks.map((o) => o.id),
    fix: !placed,
  });

  const water = layout.params.constraints.filter((k) => k.kind === 'lake' || k.kind === 'nala');
  const wet = water.filter((k) =>
    k.kind === 'lake' ? regionArea(intersect([k.pts], sw)) > 1 : k.pts.some((p) => pointInRegion(p, sw)),
  );
  out.push({
    id: 'water-sw',
    title: 'No lake or tank in the south-west',
    why: 'A pond or pit to the south-west is avoided when buying land.',
    status: !water.length ? 'na' : wet.length ? 'not-met' : 'met',
    actual: !water.length
      ? 'No water marked on the site'
      : wet.length
        ? `${wet.length} marked in the south-west`
        : 'None there',
  });

  const heavy = open.filter((o) => o.use !== 'park');
  const badHeavy = heavy.filter((o) => regionArea(intersect(o.region, ne)) > o.area * 0.05);
  out.push({
    id: 'heavy-ne',
    title: 'Utilities and clubhouse clear of the north-east',
    why: 'Overhead tanks, transformers and large buildings are kept out of the north-east.',
    status: !heavy.length ? 'na' : badHeavy.length ? 'not-met' : 'met',
    actual: !heavy.length
      ? 'No utility or clubhouse land'
      : badHeavy.length
        ? `${badHeavy.length} of ${heavy.length} parcels in the north-east`
        : `${heavy.length} ${heavy.length === 1 ? 'parcel' : 'parcels'}, none there`,
    open: badHeavy.map((o) => o.id),
    fix: !placed,
  });

  const mid = centroid(ninth(parcel, off, 0, 0));
  const midPlot = plots.find((p) => pointInRegion(mid, p.region));
  const inside = pointInRegion(mid, [parcel]);
  out.push({
    id: 'centre',
    title: 'Centre of the site left as road or park',
    why: 'The centre point, Brahmasthan, should not fall inside a plot.',
    status: !inside || !plots.length ? 'na' : midPlot ? 'not-met' : 'met',
    actual: !inside
      ? 'The centre is outside this boundary'
      : midPlot
        ? `Falls in plot ${midPlot.no}`
        : 'Road or open space',
    plots: midPlot ? [midPlot.no] : [],
  });

  // Plot shape: which corner of an irregular plot is missing.
  const o = centroid(parcel);
  const th = (layout.theta * Math.PI) / 180;
  const cut = plots.filter((p) => {
    if (!p.irregular) return false;
    const r = p.rect;
    const m = rotate({ x: (r.x0 + r.x1) / 2, y: (r.y0 + r.y1) / 2 }, th, o);
    const w = (r.x1 - r.x0) / 3;
    const h = (r.y1 - r.y0) / 3;
    const corners = [
      [r.x0, r.y0],
      [r.x1 - w, r.y0],
      [r.x1 - w, r.y1 - h],
      [r.x0, r.y1 - h],
    ].map(([x, y]) => {
      const cell = rotatePoly(rectPoly({ x0: x, y0: y, x1: x + w, y1: y + h }), th, o);
      // Judged by the diagonal of a square, so deep plots do not skew the direction.
      const k = centroid(cell);
      const local = rotate({ x: k.x - m.x, y: k.y - m.y }, -th);
      const d = rotate({ x: Math.sign(local.x), y: Math.sign(local.y) }, th);
      const away = Math.abs(((bearing({ x: 0, y: 0 }, d) - 45 + 540) % 360) - 180);
      return { away, missing: 1 - regionArea(intersect(p.region, [cell])) / (w * h) };
    });
    return corners.sort((a, b) => a.away - b.away)[0].missing > 0.35;
  });
  out.push({
    id: 'cut-ne',
    title: 'No plot with its north-east corner cut',
    why: 'A cut north-east corner is the shape buyers avoid most.',
    status: !plots.length ? 'na' : cut.length ? 'not-met' : 'met',
    actual: cut.length ? `${cut.length} of ${plots.length} plots` : 'None',
    plots: cut.map((p) => p.no),
  });

  // A road that ends facing a plot, veedhi potu. Roads from the north, north-east and east are accepted.
  const hits: number[] = [];
  for (const r of layout.roadRuns)
    for (const [from, to] of [
      [r.a, r.b],
      [r.b, r.a],
    ]) {
      const len = Math.hypot(to.x - from.x, to.y - from.y) || 1;
      const u = { x: (to.x - from.x) / len, y: (to.y - from.y) / len };
      for (let s = 1; s <= Math.max(layout.frontage, layout.spine) + 6; s += 1) {
        const q = { x: to.x + u.x * s, y: to.y + u.y * s };
        const p = plots.find((x) => pointInRegion(q, x.region));
        if (!p) continue;
        const b = bearing({ x: 0, y: 0 }, { x: -u.x, y: -u.y });
        if (b > 90.5 && b < 359.5) hits.push(p.no);
        break;
      }
    }
  const hit = [...new Set(hits)];
  out.push({
    id: 'road-hit',
    title: 'No plot facing a road end from the south or west',
    why: 'Known as veedhi potu or veedhi shoola. A south-west road hit is avoided most.',
    status: !plots.length ? 'na' : hit.length ? 'not-met' : 'met',
    actual: hit.length ? `${hit.length} ${hit.length === 1 ? 'plot' : 'plots'}` : 'None inside the site',
    plots: hit,
  });
  return out;
}
/** Share of plots facing north, north-east or east, the facings buyers ask for first. A fact, not a check. */
export const favouredFacing = (l: Layout) =>
  l.plots.length
    ? l.plots.filter((p) => p.facing === 'N' || p.facing === 'NE' || p.facing === 'E').length / l.plots.length
    : 0;
