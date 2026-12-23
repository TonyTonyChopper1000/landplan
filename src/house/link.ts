// Links a house to a plot in a development, by geometry rather than by displayed plot number.
import { centroid, ensureCCW, rotate } from '@/engine/geometry';
import { setbacksFor } from '@/engine/massing';
import type { Layout, Plot } from '@/engine/types';
import { DEFAULT_LIMITS, defaultBrief } from './defaults';
import { bboxOf, envelope, largestRect, mm, toLocal, w, d } from './geom';
import type { HouseRecord, HouseSite } from './types';

/** Position, size and outline. Two plots never share it, and it changes when regeneration moves the plot. */
export const plotKey = (p: Plot) =>
  [p.centroid.x, p.centroid.y, p.area, ...(p.region[0] ?? []).flatMap((q) => [q.x, q.y])]
    .map((n) => n.toFixed(2))
    .join('_');

export function plotSite(layout: Layout, p: Plot): HouseSite {
  const o = centroid(layout.parcel);
  const th = (layout.theta * Math.PI) / 180;
  const r = p.rect;
  const corner = p.row === -1 ? { x: r.x0, y: r.y0 } : { x: r.x1, y: r.y1 };
  const c = rotate(corner, th, o);
  const transform = { x: c.x, y: c.y, rot: p.row === -1 ? th : th + Math.PI };
  const polygon = ensureCCW(
    p.region[0].map((q) => toLocal(q, transform)).map((q) => ({ x: mm(q.x), y: mm(q.y) })),
  );
  const b = bboxOf(polygon);
  const sb = setbacksFor(p.area);
  return {
    polygon,
    width: mm(w(b)),
    depth: mm(d(b)),
    road: p.facing,
    setbacks: { front: sb.front, rear: sb.rear, left: sb.side, right: sb.side },
    restricted: [],
    transform,
    northOffset: layout.params.site.northOffset,
  };
}

/** Why a plot cannot take a house here, or null when it can. */
export function houseBlocked(layout: Layout, p: Plot): string | null {
  const type = layout.params.site.projectType ?? 'plots';
  if (type === 'farm')
    return 'Farm plots do not carry a house plan. House plans work on residential plots and villas.';
  if (type === 'apartments') return 'Apartment projects use towers, not individual houses.';
  if (!p.region[0]) return 'This plot has no usable outline.';
  const s = plotSite(layout, p);
  const b = largestRect(envelope(s), 3);
  if (!b || w(b) < 4 || d(b) < 6)
    return `After setbacks this plot leaves ${b ? `${w(b).toFixed(1)} × ${d(b).toFixed(1)} m` : 'no straight-sided space'} to build on. The planner needs at least 4 × 6 m.`;
  return null;
}

let n = 0;
export const houseId = () =>
  `hse_${Date.now().toString(36)}${(n++).toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`;

export function newHouse(name: string, site: HouseSite, link: HouseRecord['link'] = null): HouseRecord {
  const at = new Date().toISOString();
  return {
    schema: 1,
    id: houseId(),
    name,
    revision: 0,
    link,
    site,
    brief: defaultBrief(),
    limits: { ...DEFAULT_LIMITS },
    plan: null,
    options: [],
    review: null,
    history: [],
    shared: false,
    createdAt: at,
    updatedAt: at,
  };
}

/**
 * After the parent layout changes: a house whose plot no longer exists exactly is marked for review.
 * Its plan and transform stay as they were until someone remaps it.
 */
export function reconcileHouses(houses: HouseRecord[], layout: Layout): HouseRecord[] {
  const keys = new Map(layout.plots.map((p) => [plotKey(p), p.no]));
  let changed = false;
  const next = houses.map((h) => {
    if (!h.link) return h;
    const no = keys.get(h.link.plotKey);
    if (no !== undefined) {
      if (!h.review && no === h.link.plotNo) return h;
      changed = true;
      return { ...h, review: null, link: { ...h.link, plotNo: no } };
    }
    if (h.review) return h;
    changed = true;
    return {
      ...h,
      review: {
        reason: `The layout changed and plot ${h.link.plotNo} is no longer the plot this house was drawn for.`,
        at: new Date().toISOString(),
      },
    };
  });
  return changed ? next : houses;
}

/** Attach a house to another plot on purpose. The old version goes to history; the plan must be generated again if the plot differs. */
export function remapHouse(h: HouseRecord, layout: Layout, p: Plot, scenarioId: string): HouseRecord {
  const site = plotSite(layout, p);
  const at = new Date().toISOString();
  const sameShape =
    JSON.stringify(site.polygon) === JSON.stringify(h.site.polygon) &&
    JSON.stringify(site.setbacks) === JSON.stringify(h.site.setbacks);
  return {
    ...h,
    revision: h.revision + 1,
    history: [
      ...h.history,
      {
        revision: h.revision,
        at,
        note: `Before moving to plot ${p.no}`,
        site: h.site,
        plan: h.plan,
        link: h.link,
      },
    ].slice(-12),
    site: { ...site, setbacks: sameShape ? h.site.setbacks : site.setbacks },
    link: { plotKey: plotKey(p), plotNo: p.no, scenarioId },
    plan: sameShape ? h.plan : null,
    options: [],
    review: null,
    updatedAt: at,
  };
}
