// The furniture catalogue. kit.json is written by scripts/blender/build_kit.py, so every size is the model's own.
// custom.json is the open slot: models added with `npm run kit:add` land there, and may replace a kit piece.
import kit from './kit.json';
import custom from './custom.json';

export type KitItem = {
  id: string;
  name: string;
  category: string;
  /** Width, depth, height in metres. At rot 0 the front faces the street (-y). */
  size: [number, number, number];
  /** Where the middle of the footprint sits from the model's origin. */
  centre: [number, number];
  /** Height off the floor for wall pieces, or 'ceiling'. */
  z?: number | 'ceiling';
  /** False: does not take up floor (rugs, pictures, lights). */
  solid?: false;
  /** May be made wider or narrower to fill a run. */
  stretch?: true;
  round?: true;
  /** Own file under public/models/house, for added models. */
  file?: string;
  /** For added models: how many metres one of its units is, and degrees to turn it until its front faces the street. */
  scale?: number;
  turn?: number;
  /** This model stands in for a kit piece everywhere. */
  replaces?: string;
};

const added = custom as unknown as KitItem[];
const base = kit as unknown as KitItem[];
export const CATALOG: KitItem[] = [
  ...base.map((i) => {
    const r = added.find((a) => a.replaces === i.id);
    return r ? { ...i, ...r, id: i.id, name: r.name || i.name } : i;
  }),
  ...added.filter((a) => !a.replaces),
];
const byId = new Map(CATALOG.map((i) => [i.id, i]));
export const itemOf = (id: string) => byId.get(id);
export const CATEGORIES = [...new Set(CATALOG.map((i) => i.category))].filter((c) => c !== 'Hidden');
/** Order of the pictures in thumbs.webp, eight to a row. */
const pictured = base.filter((i) => i.category !== 'Hidden');
export const THUMB = {
  cols: 8,
  rows: Math.ceil(pictured.length / 8),
  index: (id: string) => (itemOf(id)?.file ? -1 : pictured.findIndex((i) => i.id === id)),
};

export type FloorFinish =
  | 'oak'
  | 'walnut'
  | 'marble'
  | 'grey'
  | 'antiskid'
  | 'terracotta'
  | 'pavers'
  | 'concrete';
export const FLOOR_FINISHES: { id: FloorFinish; name: string; swatch: string }[] = [
  { id: 'oak', name: 'Oak boards', swatch: '#c9a77c' },
  { id: 'walnut', name: 'Walnut boards', swatch: '#6f4e37' },
  { id: 'marble', name: 'White marble', swatch: '#efece7' },
  { id: 'grey', name: 'Grey vitrified', swatch: '#b9bdbf' },
  { id: 'antiskid', name: 'Anti-skid tile', swatch: '#c3c8c9' },
  { id: 'terracotta', name: 'Clay tile', swatch: '#b5714f' },
  { id: 'pavers', name: 'Pavers', swatch: '#a7a49e' },
  { id: 'concrete', name: 'Polished concrete', swatch: '#a9acad' },
];

export type StyleId = 'coastal' | 'warm' | 'minimal' | 'heritage';
export type HouseStyle = {
  name: string;
  note: string;
  wood: string;
  woodDark: string;
  fabric: string;
  accent: string;
  lacquer: string;
  rug: string;
  wall: string;
  /** Outside: plaster, the feature band and the second colour. */
  facade: string;
  feature: string;
  car: string;
  living: FloorFinish;
  bed: FloorFinish;
};
export const STYLES: Record<StyleId, HouseStyle> = {
  coastal: {
    name: 'Coastal',
    note: 'White, pale oak and sea blue',
    wood: '#c99f6e',
    woodDark: '#5b3d2a',
    fabric: '#aebcc4',
    accent: '#2f7fae',
    lacquer: '#f1f3f3',
    rug: '#dcdcd6',
    wall: '#f3f3ef',
    facade: '#f4f4f0',
    feature: '#a9784c',
    car: '#2b5f86',
    living: 'marble',
    bed: 'oak',
  },
  warm: {
    name: 'Warm modern',
    note: 'Walnut, sand and clay',
    wood: '#8a5a38',
    woodDark: '#3d2719',
    fabric: '#cbb9a1',
    accent: '#b4623f',
    lacquer: '#e9e2d6',
    rug: '#cdb795',
    wall: '#f1eadf',
    facade: '#efe7da',
    feature: '#7a4a2e',
    car: '#8b2f2a',
    living: 'oak',
    bed: 'walnut',
  },
  minimal: {
    name: 'Minimal',
    note: 'Light grey, ash and black',
    wood: '#d8c3a3',
    woodDark: '#2a2725',
    fabric: '#8d9396',
    accent: '#3a4247',
    lacquer: '#fafafa',
    rug: '#bfc2c2',
    wall: '#f6f6f5',
    facade: '#dfe1e1',
    feature: '#3b4043',
    car: '#c9cdd0',
    living: 'grey',
    bed: 'concrete',
  },
  heritage: {
    name: 'Indian heritage',
    note: 'Teak, brass and deep green',
    wood: '#7b4524',
    woodDark: '#36200f',
    fabric: '#e2d3b3',
    accent: '#1f6152',
    lacquer: '#efe6cf',
    rug: '#a24b3a',
    wall: '#f6efdd',
    facade: '#f3e6c8',
    feature: '#9b4f30',
    car: '#ece9e2',
    living: 'terracotta',
    bed: 'walnut',
  },
};

export const styleOf = (id?: string): HouseStyle => STYLES[(id as StyleId) ?? 'coastal'] ?? STYLES.coastal;
