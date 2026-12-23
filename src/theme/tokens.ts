// The one colour source. CSS variables, SVG drawings, canvas, charts, 3D materials and printed sheets all read this file.
// `npm run theme` writes src/styles/theme.css from it; a test fails if the two drift apart.

export type Role =
  | 'ground'
  | 'surface'
  | 'sunken'
  | 'line'
  | 'line-strong'
  | 'ink'
  | 'muted'
  | 'action'
  | 'action-hover'
  | 'on-action'
  | 'action-ink'
  | 'tint'
  | 'accent'
  | 'focus'
  | 'select'
  | 'halo'
  | 'pass'
  | 'pass-ink'
  | 'fail'
  | 'fail-ink'
  | 'warn'
  | 'warn-ink'
  | 'conflict'
  | 'info'
  | 'unknown'
  | 'paper'
  | 'grid'
  | 'label'
  | 'scrim'
  | 'band-1'
  | 'band-2'
  | 'band-3'
  | 'band-4'
  | 'band-irr'
  | 'road'
  | 'road-edge'
  | 'park'
  | 'park-edge'
  | 'water'
  | 'util'
  | 'social'
  | 'buffer'
  | 'mortgage'
  | 'chart-1'
  | 'chart-2'
  | 'chart-3'
  | 'chart-4'
  | 'chart-5'
  | 'chart-axis'
  | 'st-available'
  | 'st-held'
  | 'st-booked'
  | 'st-sold'
  | 'st-mortgaged';

export type Tokens = Record<Role, string>;
export type RoomTone =
  | 'living'
  | 'dining'
  | 'kitchen'
  | 'utility'
  | 'bedroom'
  | 'bath'
  | 'hall'
  | 'stairs'
  | 'lift'
  | 'puja'
  | 'study'
  | 'store'
  | 'courtyard'
  | 'balcony'
  | 'parking'
  | 'terrace';

/** Shared by all light palettes: land use, plot bands, inventory and compliance never borrow the brand colour. */
const lightDomain = {
  fail: '#b3261e',
  'fail-ink': '#9f1f18',
  warn: '#c98a12',
  'warn-ink': '#7a5200',
  conflict: '#5b4aa0',
  info: '#2b5f93',
  unknown: '#68706b',
  paper: '#fdfdfb',
  grid: '#e7e9e2',
  label: '#ffffff',
  scrim: 'rgba(23, 40, 36, 0.38)',
  'band-1': '#d9b548',
  'band-2': '#83b3cf',
  'band-3': '#a58cc4',
  'band-4': '#d8835c',
  'band-irr': '#a7aea9',
  road: '#e9eae5',
  'road-edge': '#b3b8b0',
  park: '#cfdfbf',
  'park-edge': '#7f9c63',
  water: '#b7d6e6',
  util: '#e2d8bd',
  social: '#ddd3e6',
  buffer: '#5b4aa0',
  mortgage: '#59443a',
  'chart-2': '#b26a2c',
  'chart-3': '#4a78a8',
  'chart-4': '#8a6bab',
  'chart-5': '#8b8f43',
  'chart-axis': '#68706b',
  'st-available': '#5f9e74',
  'st-held': '#d9a93a',
  'st-booked': '#5a8fc0',
  'st-sold': '#7b8480',
  'st-mortgaged': '#a56f55',
};

const darkDomain = {
  fail: '#e5736a',
  'fail-ink': '#f39a92',
  warn: '#dba63f',
  'warn-ink': '#ecc274',
  conflict: '#b1a2ec',
  info: '#8dbbe6',
  unknown: '#96a39d',
  paper: '#121a18',
  grid: '#1e2926',
  label: '#1a2421',
  scrim: 'rgba(3, 8, 7, 0.6)',
  'band-1': '#c9a63f',
  'band-2': '#6fa3c0',
  'band-3': '#9a82ba',
  'band-4': '#cc7a55',
  'band-irr': '#7f8a85',
  road: '#26312e',
  'road-edge': '#55635e',
  park: '#2f4a35',
  'park-edge': '#6f9a6d',
  water: '#23475a',
  util: '#4a4230',
  social: '#40384e',
  buffer: '#b1a2ec',
  mortgage: '#e0c0b0',
  'chart-2': '#dd9a5e',
  'chart-3': '#86b0dc',
  'chart-4': '#b89cd6',
  'chart-5': '#bcc06c',
  'chart-axis': '#a3b2aa',
  'st-available': '#74b88a',
  'st-held': '#dcb24c',
  'st-booked': '#7cabd8',
  'st-sold': '#8c9691',
  'st-mortgaged': '#c48d72',
};

export type PaletteId = 'pine' | 'ink' | 'teal';

/** The three candidates that were rendered side by side. Only `pine` ships; see DESIGN.md for the comparison. */
export const PALETTES: Record<PaletteId, { name: string; light: Tokens }> = {
  pine: {
    name: 'Warm paper and pine',
    light: {
      ...lightDomain,
      ground: '#f7f7f2',
      surface: '#ffffff',
      sunken: '#edefe8',
      line: '#d8dbd1',
      'line-strong': '#838b85',
      ink: '#172824',
      muted: '#51605a',
      action: '#086451',
      'action-hover': '#064d3f',
      'on-action': '#ffffff',
      'action-ink': '#086451',
      tint: '#e1f1e9',
      accent: '#ae482c',
      focus: '#086451',
      select: '#172824',
      halo: '#ffffff',
      pass: '#2f7d46',
      'pass-ink': '#246237',
      'chart-1': '#086451',
    },
  },
  ink: {
    name: 'Porcelain and ink blue',
    light: {
      ...lightDomain,
      ground: '#f5f8fc',
      surface: '#ffffff',
      sunken: '#e9eef6',
      line: '#d3dbe7',
      'line-strong': '#7f8a9b',
      ink: '#18283e',
      muted: '#516074',
      action: '#2456a4',
      'action-hover': '#1b4483',
      'on-action': '#ffffff',
      'action-ink': '#2456a4',
      tint: '#dfeafc',
      accent: '#975017',
      focus: '#2456a4',
      select: '#18283e',
      halo: '#ffffff',
      pass: '#2f7d46',
      'pass-ink': '#246237',
      'chart-1': '#2456a4',
    },
  },
  teal: {
    name: 'Limestone and deep teal',
    light: {
      ...lightDomain,
      ground: '#faf8f3',
      surface: '#ffffff',
      sunken: '#f0ede4',
      line: '#ddd8ca',
      'line-strong': '#8b877b',
      ink: '#202e30',
      muted: '#576264',
      action: '#006669',
      'action-hover': '#004f51',
      'on-action': '#ffffff',
      'action-ink': '#006669',
      tint: '#d8f1ed',
      accent: '#92415d',
      focus: '#006669',
      select: '#202e30',
      halo: '#ffffff',
      pass: '#2f7d46',
      'pass-ink': '#246237',
      'chart-1': '#006669',
    },
  },
};

export const light: Tokens = PALETTES.pine.light;

export const dark: Tokens = {
  ...darkDomain,
  ground: '#101715',
  surface: '#18211e',
  sunken: '#222d29',
  line: '#32403b',
  'line-strong': '#73867e',
  ink: '#ecf1ea',
  muted: '#a6b5ad',
  action: '#62c4a5',
  'action-hover': '#7fd4b8',
  'on-action': '#06231b',
  'action-ink': '#7fd4b8',
  tint: '#1d3a31',
  accent: '#ee9273',
  focus: '#7fd4b8',
  select: '#ffffff',
  halo: '#0a100e',
  pass: '#6fbf83',
  'pass-ink': '#8bd19c',
  'chart-1': '#62c4a5',
};

export const roomsLight: Record<RoomTone, string> = {
  living: '#f5e9cf',
  dining: '#f3e2cb',
  kitchen: '#f4d9c6',
  utility: '#e9e2d2',
  bedroom: '#dfe8ef',
  bath: '#d3e8e8',
  hall: '#f3f3ee',
  stairs: '#e6e6e0',
  lift: '#dcdcd6',
  puja: '#f6e3b8',
  study: '#e5e0ee',
  store: '#e8e6dd',
  courtyard: '#d9e6cc',
  balcony: '#e4ebdc',
  parking: '#e5e7e6',
  terrace: '#eceee8',
};
export const roomsDark: Record<RoomTone, string> = {
  living: '#3d3727',
  dining: '#3e3426',
  kitchen: '#432f25',
  utility: '#36332a',
  bedroom: '#27343f',
  bath: '#213c3d',
  hall: '#232b28',
  stairs: '#2d3431',
  lift: '#353b38',
  puja: '#453a1f',
  study: '#332e40',
  store: '#33322b',
  courtyard: '#2c3d28',
  balcony: '#2c3729',
  parking: '#2b312f',
  terrace: '#272e2b',
};

/** 3D materials for the massing, house and landing scenes. Lit in linear space, so these sit lighter than the drawing colours. */
export const materials = {
  light: {
    sky: '#eef1ec',
    soil: '#e6e7dd',
    site: '#f1f1ea',
    road: '#cfd2cc',
    kerb: '#b9bdb5',
    park: '#bcd3a4',
    tree: '#7da05f',
    trunk: '#8a7358',
    water: '#a5cde0',
    plot: '#f4f2e8',
    plotEdge: '#a9ada3',
    wall: '#fbfaf5',
    wallCut: '#172824',
    slab: '#e3e2d9',
    floor: '#efe8d8',
    roof: '#dcd9cd',
    glass: '#b9d4dc',
    frame: '#5d6a64',
    door: '#a9744c',
    stair: '#d5cdbc',
    furniture: '#d9c7a8',
    soft: '#b7c7bd',
    fixture: '#ffffff',
    car: '#8a9b9f',
    pane: '#7f9aa3',
    tile: '#c98a68',
    future: '#dfe2da',
    select: '#172824',
    sun: '#fff4e0',
  },
  dark: {
    sky: '#121a18',
    soil: '#1b2421',
    site: '#26302c',
    road: '#3a4541',
    kerb: '#4b5752',
    park: '#3a5a3d',
    tree: '#54794f',
    trunk: '#6b5843',
    water: '#2b566b',
    plot: '#36413c',
    plotEdge: '#5d6b65',
    wall: '#d9d8d0',
    wallCut: '#0a100e',
    slab: '#8d918a',
    floor: '#a89f8b',
    roof: '#7d8079',
    glass: '#7fa3ae',
    frame: '#39443f',
    door: '#8a5f3e',
    stair: '#948c7c',
    furniture: '#a08d6e',
    soft: '#7c9084',
    fixture: '#d6dbd8',
    car: '#6a7a7e',
    pane: '#e3c98d',
    tile: '#a06a50',
    future: '#4a5650',
    select: '#ffffff',
    sun: '#cfd9e6',
  },
} as const;
export type MaterialName = keyof (typeof materials)['light'];

export const EASE = [0.22, 1, 0.36, 1] as const;
export const DUR = { press: 0.14, drawer: 0.22, camera: 0.45 } as const;

export type ThemeName = 'light' | 'dark';
export const themes: Record<ThemeName, Tokens> = { light, dark };
export const token = (r: Role, t: ThemeName) => themes[t][r];

const block = (sel: string, t: Tokens, rooms: Record<RoomTone, string>, scheme: ThemeName) =>
  `${sel} {\n${Object.entries(t)
    .map(([k, v]) => `  --${k}: ${v};`)
    .join('\n')}\n${Object.entries(rooms)
    .map(([k, v]) => `  --room-${k}: ${v};`)
    .join('\n')}\n  color-scheme: ${scheme};\n}`;

export function themeCss(): string {
  const names = Object.keys(light);
  return [
    '/* Generated from src/theme/tokens.ts by `npm run theme`. Do not edit by hand. */',
    block(':root', light, roomsLight, 'light'),
    block(":root[data-theme='dark']", dark, roomsDark, 'dark'),
    `@theme inline {\n${names.map((k) => `  --color-${k}: var(--${k});`).join('\n')}\n}`,
    '',
  ].join('\n\n');
}
