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
  | 'st-mortgaged'
  | 'sky-top'
  | 'sky-mid'
  | 'sky-low';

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
  'sky-top': '#ffffff',
  'sky-mid': '#ffffff',
  'sky-low': '#ffffff',
};

export type PaletteId = 'sky' | 'pine' | 'ink' | 'teal';

/** White and sky blue ships. The other three were rendered first and turned down; see DESIGN.md. */
export const PALETTES: Record<PaletteId, { name: string; light: Tokens }> = {
  sky: {
    name: 'White and sky blue',
    light: {
      ...lightDomain,
      ground: '#ffffff',
      surface: '#ffffff',
      sunken: '#edf7fe',
      line: '#d2e6f4',
      'line-strong': '#6b8ba4',
      ink: '#08243c',
      muted: '#46627a',
      action: '#0878bd',
      'action-hover': '#06629b',
      'on-action': '#ffffff',
      'action-ink': '#076aa8',
      tint: '#dcf1fe',
      accent: '#0b86d3',
      focus: '#0878bd',
      select: '#08243c',
      halo: '#ffffff',
      pass: '#23805f',
      'pass-ink': '#1a674c',
      warn: '#3f6391',
      'warn-ink': '#2f4f7a',
      conflict: '#5a55b0',
      info: '#0878bd',
      unknown: '#5f7688',
      paper: '#ffffff',
      grid: '#e6f1f9',
      label: '#ffffff',
      scrim: 'rgba(8, 36, 60, 0.38)',
      'band-1': '#b5def6',
      'band-2': '#7cc0ea',
      'band-3': '#4a97d1',
      'band-4': '#7d8ed8',
      'band-irr': '#aebcc8',
      road: '#eef3f7',
      'road-edge': '#a5bacb',
      park: '#cdeedd',
      'park-edge': '#4fa283',
      water: '#58b4e6',
      util: '#dde6ee',
      social: '#dedff6',
      buffer: '#5a55b0',
      mortgage: '#24435f',
      'chart-1': '#0878bd',
      'chart-2': '#08243c',
      'chart-3': '#3c93cc',
      'chart-4': '#6d6cc2',
      'chart-5': '#25917c',
      'chart-axis': '#5f7688',
      'st-available': '#4aa384',
      'st-held': '#8b86d8',
      'st-booked': '#3c93cc',
      'st-sold': '#8393a1',
      'st-mortgaged': '#3f5b76',
      'sky-top': '#6fc6f7',
      'sky-mid': '#b9e4fc',
      'sky-low': '#ffffff',
    },
  },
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

export const light: Tokens = PALETTES.sky.light;

export const dark: Tokens = {
  ground: '#061725',
  surface: '#0c2233',
  sunken: '#143149',
  line: '#274a65',
  'line-strong': '#6b90ad',
  ink: '#edf7fe',
  muted: '#a6c1d6',
  action: '#67c5f8',
  'action-hover': '#8dd4fb',
  'on-action': '#03202f',
  'action-ink': '#8dd4fb',
  tint: '#123c5a',
  accent: '#58bdf5',
  focus: '#8dd4fb',
  select: '#ffffff',
  halo: '#04111c',
  pass: '#63c2a0',
  'pass-ink': '#85d4b7',
  fail: '#ee7f86',
  'fail-ink': '#f7a4a9',
  warn: '#9db9e0',
  'warn-ink': '#b9d0ee',
  conflict: '#b3aef2',
  info: '#8dd4fb',
  unknown: '#8fa8bb',
  paper: '#081c2c',
  grid: '#12304a',
  label: '#0f2a3f',
  scrim: 'rgba(2, 9, 16, 0.62)',
  'band-1': '#2d6e98',
  'band-2': '#3f8fc4',
  'band-3': '#66b3e6',
  'band-4': '#8a97e2',
  'band-irr': '#5e7588',
  road: '#16324a',
  'road-edge': '#48698a',
  park: '#1c4a42',
  'park-edge': '#5fb596',
  water: '#1c6fa3',
  util: '#25394b',
  social: '#2f3360',
  buffer: '#b3aef2',
  mortgage: '#d5e8f6',
  'chart-1': '#67c5f8',
  'chart-2': '#edf7fe',
  'chart-3': '#3f8fc4',
  'chart-4': '#a29ff0',
  'chart-5': '#63c2a0',
  'chart-axis': '#a6c1d6',
  'st-available': '#63c2a0',
  'st-held': '#aaa5f0',
  'st-booked': '#67b7ea',
  'st-sold': '#8ba0b1',
  'st-mortgaged': '#8fb0cb',
  'sky-top': '#0b3d63',
  'sky-mid': '#0a2a44',
  'sky-low': '#061725',
};

export const roomsLight: Record<RoomTone, string> = {
  living: '#d6ecfb',
  dining: '#e4f3fd',
  kitchen: '#c8e4f5',
  utility: '#e5edf4',
  bedroom: '#dde5fb',
  bath: '#caedf0',
  hall: '#f5f9fc',
  stairs: '#e2eaf1',
  lift: '#d5dfe8',
  puja: '#e6dffa',
  study: '#e2e3f9',
  store: '#e8eef3',
  courtyard: '#d2efe0',
  balcony: '#e0f4ea',
  parking: '#e5ebf0',
  terrace: '#edf4f9',
};
export const roomsDark: Record<RoomTone, string> = {
  living: '#173c57',
  dining: '#1a3a50',
  kitchen: '#1c4660',
  utility: '#20323f',
  bedroom: '#25335a',
  bath: '#14444c',
  hall: '#132a3b',
  stairs: '#1c3242',
  lift: '#263d4e',
  puja: '#352f5a',
  study: '#2d3058',
  store: '#22323f',
  courtyard: '#1a4539',
  balcony: '#1d4238',
  parking: '#213442',
  terrace: '#182c3b',
};

/** 3D materials for the massing, house and landing scenes. Lit in linear space, so these sit lighter than the drawing colours. */
export const materials = {
  light: {
    sky: '#e3f3fe',
    soil: '#e9f4fc',
    site: '#f3f9fd',
    road: '#cbdce9',
    kerb: '#b3c7d6',
    park: '#bde5d0',
    tree: '#6fbb98',
    trunk: '#8ba2b4',
    water: '#6dbfec',
    plot: '#ffffff',
    plotEdge: '#9ab8ce',
    wall: '#ffffff',
    wallCut: '#08243c',
    slab: '#dde9f2',
    floor: '#e6f3fc',
    roof: '#dfebf4',
    glass: '#a4d7f4',
    frame: '#48677f',
    door: '#3c93cc',
    stair: '#d0dfea',
    furniture: '#c3dcee',
    soft: '#a3cae6',
    fixture: '#ffffff',
    car: '#7698b5',
    pane: '#7cb7dc',
    tile: '#58b4ee',
    future: '#eff7fd',
    select: '#08243c',
    sun: '#ffffff',
  },
  dark: {
    sky: '#061725',
    soil: '#0b2133',
    site: '#12304a',
    road: '#24465f',
    kerb: '#35597a',
    park: '#1f5a4b',
    tree: '#4f9c80',
    trunk: '#55708a',
    water: '#1c6fa3',
    plot: '#1f4563',
    plotEdge: '#4d7596',
    wall: '#dbe9f4',
    wallCut: '#04111c',
    slab: '#87a2b8',
    floor: '#7fa3bf',
    roof: '#6d8ba3',
    glass: '#7fc3ea',
    frame: '#2b4760',
    door: '#3f8fc4',
    stair: '#7893a9',
    furniture: '#7ea3bf',
    soft: '#6a96b7',
    fixture: '#dbe8f2',
    car: '#5d7f9c',
    pane: '#c9ebff',
    tile: '#2f86bd',
    future: '#35566f',
    select: '#ffffff',
    sun: '#cfe6f8',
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
    block(":root[data-theme='dark'],\n[data-scheme='dark']", dark, roomsDark, 'dark'),
    `@theme inline {\n${names.map((k) => `  --color-${k}: var(--${k});`).join('\n')}\n}`,
    '',
  ].join('\n\n');
}
