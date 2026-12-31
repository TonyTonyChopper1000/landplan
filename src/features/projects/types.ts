import { applyGo105, defaultParams } from '@/engine/defaults';
import type { Authority, Params, PlotSize, PresetId } from '@/engine/types';

export type { ProjectType } from '@/engine/types';
import type { HouseSummary } from '@/state/sample';
/** Everything a project can be: the four developments, or one house on its own site. */
export type ProjectKind = ProjectType | 'house';
import type { ProjectType } from '@/engine/types';
import { DEFAULT_TOWERS, apartmentKpis, blocksForTowers, type TowerSpec } from '@/engine/towers';

/** Real land boundary chosen in the wizard: local metres centred on `anchor`. */
export type Boundary = {
  polygon: { x: number; y: number }[];
  anchor: { lat: number; lon: number };
  source: 'drawn' | 'import';
  located?: boolean;
  /** Index of the polygon edge (i → i+1, counter-clockwise ring) that faces the approach road. */
  approachEdge?: number;
};

export type ProjectDetails = {
  location: string;
  village: string;
  surveyNos: string;
  authority: Authority;
  acres: number;
  guntas: number;
  shape: PresetId;
  approachExisting: number;
  approachMP: number;
  baseRate: number;
  devCost: number;
  landCostPerAcre: number;
  ruleAware: boolean;
  /** Parks start at the north-east and stay out of the south-west. */
  vastu?: boolean;
  // type-specific
  floors?: number;
  clubhouse?: boolean;
  plantation?: string;
  /** Gated apartments: floors, flat mix per floor and tower placement. */
  towers?: Partial<TowerSpec>;
  // sales viewer (optional)
  /** Accent colour for the public viewer, e.g. #C8102E. */
  brandColour?: string;
  /** Traced or imported land boundary; absent = standard shape. */
  boundary?: Boundary;
  /** Road names shown on the 3D render, keyed by road-run id. */
  roadNames?: Record<string, string>;
  /** House projects: headline facts for the project card. */
  house?: HouseSummary | null;
  /** HMDA / DTCP layout permission number once approved; stamped on exports. */
  lpNumber?: string;
};

export type ProjectSummary = {
  plots: number;
  /** Apartments only. */
  towers?: number;
  units?: number;
  fsi?: number;
  saleablePct: number;
  revenue: number;
  marginPct: number;
  failing: number;
  /** Absent on summaries saved before checks were reported in full. */
  checks?: { conflict: number; notChecked: number; total: number };
  gross: number;
  generatedAt: string;
};

export type ProjectMeta = {
  id: string;
  name: string;
  type: ProjectKind;
  details: ProjectDetails;
  summary: ProjectSummary | null;
  activeScenario: string | null;
  createdAt: string;
  updatedAt: string;
};

export type KindInfo = { title: string; short: string; blurb: string; bullets: string[] };
/** The one list of project types. The homepage, the wizard, project cards, the guide and reports all read it. */
export const TYPE_INFO: Record<ProjectType, KindInfo> = {
  plots: {
    title: 'Residential plots',
    short: 'Plots',
    blurb: 'An open layout of house plots with internal roads, a park and utility space.',
    bullets: [
      'Plot sizes, mix and facing premiums',
      'Mortgage plots and sellable-now inventory',
      'House plans on regular plots',
    ],
  },
  villas: {
    title: 'Gated villas',
    short: 'Villas',
    blurb: 'Larger plots sold with a house on each, plus a clubhouse and shared open space.',
    bullets: [
      'Built-up area and ground coverage',
      'Massing with sun and shadow',
      'House plans on every regular plot',
    ],
  },
  apartments: {
    title: 'Gated apartments',
    short: 'Apartments',
    blurb: 'Towers placed in the layout blocks, with floors, flats per floor and a flat mix you set.',
    bullets: [
      'Towers, floors and flat mix',
      'Flats, saleable area, FSI and parking',
      'Construction cost and sales schedule',
    ],
  },
  farm: {
    title: 'Farm plots',
    short: 'Farm plots',
    blurb: 'Large plots in acres and guntas on farm roads, with planted green cover.',
    bullets: ['Sizes in acres and guntas', 'Price per acre', 'Plantation shown in 3D'],
  },
};
export const HOUSE_INFO: KindInfo = {
  title: 'One house',
  short: 'House',
  blurb: 'A floor plan for a single site. Start from its dimensions, the road side and the rooms you need.',
  bullets: ['Three plan options to compare', 'Edit walls, doors and windows', 'Walk through it in 3D'],
};
export const kindInfo = (k: string): KindInfo =>
  k === 'house' ? HOUSE_INFO : (TYPE_INFO[k as ProjectType] ?? TYPE_INFO.plots);
export const DEV_TYPES = Object.keys(TYPE_INFO) as ProjectType[];

export function defaultDetails(type: ProjectType): ProjectDetails {
  const base: ProjectDetails = {
    location: '',
    village: '',
    surveyNos: '',
    authority: type === 'farm' ? 'DTCP' : 'HMDA',
    acres: type === 'farm' ? 40 : type === 'villas' ? 15 : type === 'apartments' ? 10 : 17,
    guntas: 0,
    shape: type === 'farm' ? 'irr' : type === 'apartments' ? 'rect' : 'L',
    approachExisting: type === 'farm' ? 9 : type === 'apartments' ? 24 : 18,
    approachMP: type === 'farm' ? 12 : type === 'apartments' ? 30 : 18,
    baseRate: type === 'farm' ? 3500 : type === 'villas' ? 45000 : 32000,
    devCost: type === 'farm' ? 900 : type === 'villas' ? 9000 : 6500,
    landCostPerAcre: 0,
    ruleAware: type !== 'farm',
  };
  if (type === 'villas') return { ...base, floors: 1, clubhouse: true };
  if (type === 'apartments')
    return { ...base, towers: { ...DEFAULT_TOWERS, mix: DEFAULT_TOWERS.mix.map((m) => ({ ...m })) } };
  if (type === 'farm') return { ...base, plantation: 'Mango / red sanders' };
  return base;
}

const VILLA_MIX: PlotSize[] = [
  { sqyd: 240, on: true, weight: 2 },
  { sqyd: 300, on: true, weight: 3 },
  { sqyd: 360, on: true, weight: 2 },
  { sqyd: 400, on: true, weight: 2 },
  { sqyd: 500, on: true, weight: 1 },
];
// Farm plots in guntas: 1 gunta = 121 sq yd
const FARM_MIX: PlotSize[] = [
  { sqyd: 1210, on: true, weight: 3 },
  { sqyd: 1815, on: true, weight: 2 },
  { sqyd: 2420, on: true, weight: 2 },
  { sqyd: 4840, on: true, weight: 1 },
];

/** Build engine parameters from the wizard. */
export function paramsFor(type: ProjectType, name: string, d: ProjectDetails): Params {
  let p = defaultParams();
  if (d.ruleAware) p = applyGo105(p);
  const acres = d.acres + d.guntas / 40;
  p = {
    ...p,
    site: {
      ...p.site,
      projectName: name,
      projectType: type,
      surveyNos: d.surveyNos,
      authority: d.authority,
      acres: Math.max(0.5, acres),
      preset: d.shape,
      approachExisting: d.approachExisting,
      approachMP: d.approachMP,
      recordAcres: d.acres,
      recordGuntas: d.guntas,
      ...(d.boundary
        ? {
            source: d.boundary.source,
            polygon: d.boundary.polygon,
            anchor: d.boundary.anchor,
            bearings: [],
            approachEdge: d.boundary.approachEdge ?? null,
          }
        : {}),
    },
    money: { ...p.money, baseRate: d.baseRate, devCost: d.devCost, landCost: d.landCostPerAcre },
  };
  if (type === 'villas') {
    p = {
      ...p,
      plots: { ...p.plots, depthFt: 70, blockLen: 160, sizes: VILLA_MIX.map((s) => ({ ...s })) },
      roads: { ...p.roads, frontage: 12.2, spine: 18 },
      built: { ...p.built, floors: d.floors ?? 1, setbacks: true },
      open: d.clubhouse ? { ...p.open, total: 11, park: 9, util: 1, social: 1 } : p.open,
      money: { ...p.money, corner: 0.15, premiums: { ...p.money.premiums, E: 0.1, NE: 0.12 } },
    };
  }
  if (type === 'apartments') {
    const spec: TowerSpec = {
      ...DEFAULT_TOWERS,
      ...d.towers,
      mix: (d.towers?.mix ?? DEFAULT_TOWERS.mix).map((m) => ({ ...m })),
    };
    // Blocks sized for a row of two towers with setbacks all round: depth = tower + 2 × setback.
    p = {
      ...p,
      towers: spec,
      plots: {
        ...p.plots,
        ...blocksForTowers(spec),
        sizes: p.plots.sizes.map((s) => ({ ...s, on: false })),
        mixedDepths: false,
      },
      roads: { ...p.roads, frontage: 12, spine: 18 },
      built: { ...p.built, floors: spec.floors - 1, floorHeight: spec.floorHeight, setbacks: true },
      money: { ...p.money, mortPct: 0, velocity: spec.unitsPerMonth },
    };
  }
  if (type === 'farm') {
    p = {
      ...p,
      plots: {
        ...p.plots,
        depthFt: 220,
        blockLen: 260,
        sizes: FARM_MIX.map((s) => ({ ...s })),
        minPlotM2: 500,
      },
      roads: { ...p.roads, frontage: 9, spine: 12 },
      open: { ...p.open, placement: 'distributed' },
      built: { ...p.built, floors: 0 },
      money: { ...p.money, mortPct: d.ruleAware ? p.money.mortPct : 0, velocity: 4 },
    };
  }
  if (d.vastu) p = { ...p, open: { ...p.open, placement: 'vastu' } };
  return p;
}

/** The card / list summary of a generated layout; apartments record towers, flats and FSI. */
export function summarize(
  layout: import('@/engine/types').Layout,
  fin: { revenue: number; marginPct: number },
  failing: number,
  at: string,
  checks?: ProjectSummary['checks'],
): ProjectSummary {
  const apt = apartmentKpis(layout);
  return {
    plots: layout.plots.length,
    saleablePct: (layout.plotted / layout.gross) * 100,
    revenue: fin.revenue,
    marginPct: fin.marginPct,
    failing,
    gross: layout.gross,
    generatedAt: at,
    ...(checks ? { checks } : {}),
    ...(apt ? { towers: apt.towers, units: apt.units, fsi: apt.fsi } : {}),
  };
}
