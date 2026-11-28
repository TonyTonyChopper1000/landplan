// High-rise gated apartments: towers placed inside the layout's blocks.
// The layout engine still lays out roads, blocks and open space; each plotted block then takes as
// many towers as fit after setbacks and the gap between towers. A tower's floor plate comes from
// the flat mix per floor (carpet area × loading for walls, corridor, lifts and stairs).
//
// Setbacks and the tower gap are project inputs, not rules: verify them against the building rules
// (Telangana GO Ms 168 / Andhra Pradesh building rules) for the tower height before relying on them.

import { FT, pointInRegion, rotate, type Pt } from './geometry';
import type { Layout, PlotStatus } from './types';

export type FlatType = { name: string; perFloor: number; carpetSqft: number };
export type TowerSpec = {
  floors: number;
  floorHeight: number;
  /** Flats on every floor. */
  mix: FlatType[];
  /** Super built-up ÷ carpet (walls, corridor, lifts, stairs, shafts). */
  loading: number;
  /** Floor-plate depth across the corridor (m). */
  depth: number;
  /** Open space kept between a tower and its block edge (m). */
  setback: number;
  /** Clear distance between neighbouring towers in a block (m). */
  gap: number;
  /** Selling rate per sq ft of super built-up area (₹). */
  ratePerSqft: number;
  /** Floor-rise premium: ₹ per sq ft added for every floor above `floorRiseFrom`. */
  floorRise: number;
  floorRiseFrom: number;
  /** Construction cost per sq ft of built-up area (₹). */
  buildCostPerSqft: number;
  /** Units sold per month. */
  unitsPerMonth: number;
  /** Months from start to handover. */
  buildMonths: number;
};

export const DEFAULT_TOWERS: TowerSpec = {
  floors: 40,
  floorHeight: 3.0,
  mix: [
    { name: '3 BHK', perFloor: 2, carpetSqft: 1850 },
    { name: '2 BHK', perFloor: 3, carpetSqft: 1250 },
  ],
  loading: 1.35,
  depth: 24,
  setback: 16,
  gap: 16,
  ratePerSqft: 9500,
  floorRise: 30,
  floorRiseFrom: 5,
  buildCostPerSqft: 4200,
  unitsPerMonth: 25,
  buildMonths: 54,
};

const SQFT = FT * FT;

export type Tower = {
  id: string;
  name: string;
  blockId: number;
  /** World centre and size along / across the layout grid. */
  centre: Pt;
  w: number;
  d: number;
  /** Rotation of the tower's long side, degrees (the layout grid angle). */
  theta: number;
  floors: number;
  height: number;
  /** Flat bays along the long side, in order, for drawing and unit numbering. */
  bays: { type: string; width: number }[];
};

/** Floor-plate area (m²) and width (m) for a spec. */
export function floorPlate(spec: TowerSpec): { area: number; width: number } {
  const carpet = spec.mix.reduce((s, f) => s + f.perFloor * f.carpetSqft, 0) * SQFT;
  const area = carpet * spec.loading;
  return { area, width: area / Math.max(8, spec.depth) };
}

export const towerName = (i: number) => {
  let s = '';
  let n = i;
  do {
    s = String.fromCharCode(65 + (n % 26)) + s;
    n = Math.floor(n / 26) - 1;
  } while (n >= 0);
  return `Tower ${s}`;
};

/** Flat bays along a floor: big units at the ends (corner flats), smaller ones between. */
function bays(spec: TowerSpec, width: number): Tower['bays'] {
  const units: { type: string; area: number }[] = [];
  for (const f of spec.mix) for (let k = 0; k < f.perFloor; k++) units.push({ type: f.name, area: f.carpetSqft });
  units.sort((a, b) => b.area - a.area);
  const ordered: typeof units = [];
  units.forEach((u, i) => (i % 2 ? ordered.push(u) : ordered.unshift(u)));
  // Corner flats first: largest at both ends.
  const big = units.slice(0, 2);
  const rest = units.slice(2);
  const seq = big.length === 2 ? [big[0], ...rest, big[1]] : ordered;
  const total = seq.reduce((s, u) => s + u.area, 0) || 1;
  return seq.map((u) => ({ type: u.type, width: (u.area / total) * width }));
}

/**
 * Place towers in every plotted block. Works in the layout's rotated frame so towers line up with
 * the roads, and keeps a tower only if all four corners fall inside the (clipped) block.
 */
export function placeTowers(layout: Layout, spec: TowerSpec): Tower[] {
  const { width } = floorPlate(spec);
  const th = (layout.theta * Math.PI) / 180;
  const p = layout.parcel;
  // Same origin as the engine (parcel area centroid).
  let a = 0;
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < p.length; i++) {
    const q = p[i];
    const r = p[(i + 1) % p.length];
    const f = q.x * r.y - r.x * q.y;
    a += f;
    cx += (q.x + r.x) * f;
    cy += (q.y + r.y) * f;
  }
  const origin = { x: cx / (3 * a), y: cy / (3 * a) };
  const toWorld = (q: Pt) => rotate(q, th, origin);
  const out: Tower[] = [];
  const w = width;
  const d = spec.depth;
  for (const b of layout.blocks) {
    if (b.use !== 'plots') continue;
    const r = b.rect;
    const x0 = r.x0 + spec.setback;
    const x1 = r.x1 - spec.setback;
    const y0 = r.y0 + spec.setback;
    const y1 = r.y1 - spec.setback;
    if (y1 - y0 < d - 1e-6 || x1 - x0 < w - 1e-6) continue;
    const n = Math.max(0, Math.floor((x1 - x0 + spec.gap) / (w + spec.gap)));
    if (!n) continue;
    // Centre the row of towers in the block.
    const used = n * w + (n - 1) * spec.gap;
    const start = x0 + (x1 - x0 - used) / 2;
    const yc = (y0 + y1) / 2;
    for (let k = 0; k < n; k++) {
      const xc = start + w / 2 + k * (w + spec.gap);
      const corners = [
        { x: xc - w / 2, y: yc - d / 2 },
        { x: xc + w / 2, y: yc - d / 2 },
        { x: xc + w / 2, y: yc + d / 2 },
        { x: xc - w / 2, y: yc + d / 2 },
      ].map(toWorld);
      if (!corners.every((q) => pointInRegion(q, b.region))) continue;
      const i = out.length;
      out.push({ id: `t${i}`, name: towerName(i), blockId: b.id, centre: toWorld({ x: xc, y: yc }), w, d, theta: layout.theta, floors: spec.floors, height: spec.floors * spec.floorHeight, bays: bays(spec, w) });
    }
  }
  return out;
}

export type TowerStats = {
  towers: number;
  floors: number;
  unitsPerFloor: number;
  units: number;
  byType: { name: string; units: number; carpetSqft: number; saleableSqft: number }[];
  carpetSqft: number;
  saleableSqft: number;
  builtUpM2: number;
  /** Built-up ÷ site area. */
  fsi: number;
  coveragePct: number;
  heightM: number;
  /** Estimate: 1 car per flat under 1,500 sq ft carpet, 2 above. */
  parking: number;
  population: number;
  revenue: number;
  buildCost: number;
};

export function towerStats(layout: Layout, spec: TowerSpec, towers: Tower[]): TowerStats {
  const n = towers.length;
  const plate = floorPlate(spec);
  const byType = spec.mix.map((f) => {
    const units = f.perFloor * spec.floors * n;
    return { name: f.name, units, carpetSqft: units * f.carpetSqft, saleableSqft: units * f.carpetSqft * spec.loading };
  });
  const units = byType.reduce((s, t) => s + t.units, 0);
  const carpetSqft = byType.reduce((s, t) => s + t.carpetSqft, 0);
  const saleableSqft = carpetSqft * spec.loading;
  const builtUpM2 = plate.area * spec.floors * n;
  const footprint = towers.reduce((s, t) => s + t.w * t.d, 0);
  const site = layout.gross || 1;
  return {
    towers: n,
    floors: spec.floors,
    unitsPerFloor: spec.mix.reduce((s, f) => s + f.perFloor, 0),
    units,
    byType,
    carpetSqft,
    saleableSqft,
    builtUpM2,
    fsi: builtUpM2 / site,
    coveragePct: (footprint / site) * 100,
    heightM: spec.floors * spec.floorHeight,
    parking: spec.mix.reduce((s, f) => s + f.perFloor * spec.floors * n * (f.carpetSqft > 1500 ? 2 : 1), 0),
    population: Math.round(units * 4.5),
    revenue: towers.reduce((s, t) => s + towerUnits(t, spec).reduce((a, u) => a + u.basePrice, 0), 0),
    buildCost: (builtUpM2 / SQFT) * spec.buildCostPerSqft,
  };
}

/** Tower numbers for an apartments layout, or null for other project types. */
export function apartmentKpis(layout: Layout): (TowerStats & { list: Tower[] }) | null {
  if (layout.params.site.projectType !== 'apartments') return null;
  const list = placeTowers(layout, layout.params.towers);
  return { ...towerStats(layout, layout.params.towers, list), list };
}

// --- Flat-by-flat schedule ----------------------------------------------------------------
export type Unit = {
  /** e.g. "A-4002": tower A, floor 40, flat 02 on that floor. */
  id: string;
  tower: string;
  floor: number;
  /** Position on the floor, 1 = first bay along the tower. */
  flat: number;
  type: string;
  carpetSqft: number;
  saleableSqft: number;
  /** End-of-floor flat (windows on three sides). */
  corner: boolean;
  /** Rate × saleable area with the floor rise, before any override. */
  basePrice: number;
  price: number;
  override: boolean;
  status: PlotStatus;
};

const towerLetter = (t: Tower) => t.name.replace(/^Tower /, '');

/** Units of one tower, floor 1 to the top; flats numbered along the bays as drawn. */
export function towerUnits(t: Tower, spec: TowerSpec, inv: Record<string, { status?: PlotStatus; price?: number }> = {}): Unit[] {
  const carpetOf = new Map(spec.mix.map((m) => [m.name, m.carpetSqft]));
  const L = towerLetter(t);
  const out: Unit[] = [];
  for (let f = 1; f <= t.floors; f++) {
    const rate = spec.ratePerSqft + Math.max(0, f - spec.floorRiseFrom) * (spec.floorRise ?? 0);
    t.bays.forEach((b, i) => {
      const carpet = carpetOf.get(b.type) ?? 0;
      const saleable = carpet * spec.loading;
      const id = `${L}-${f}${String(i + 1).padStart(2, '0')}`;
      const base = saleable * rate;
      const o = inv[id];
      out.push({
        id,
        tower: L,
        floor: f,
        flat: i + 1,
        type: b.type,
        carpetSqft: carpet,
        saleableSqft: saleable,
        corner: i === 0 || i === t.bays.length - 1,
        basePrice: base,
        price: o?.price && o.price > 0 ? o.price : base,
        override: !!(o?.price && o.price > 0),
        status: o?.status ?? 'Available',
      });
    });
  }
  return out;
}

/** Every flat in an apartments layout (empty for other project types). */
export function unitsOf(layout: Layout): Unit[] {
  if (layout.params.site.projectType !== 'apartments') return [];
  const spec = layout.params.towers;
  const inv = layout.params.unitInventory ?? {};
  return placeTowers(layout, spec).flatMap((t) => towerUnits(t, spec, inv));
}

/** Plot depth and block length so a block holds one row of two towers with setbacks all round. */
export function blocksForTowers(spec: TowerSpec): { depthFt: number; blockLen: number } {
  const w = floorPlate(spec).width;
  return { depthFt: (spec.depth + 2 * spec.setback) / 2 / FT, blockLen: 2 * w + spec.gap + 2 * spec.setback + 1 };
}
