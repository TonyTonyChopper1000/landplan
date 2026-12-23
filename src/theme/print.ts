// Ink-on-paper colours for exported sheets. Always the light theme, whatever the screen shows.
import { light, roomsLight } from './tokens';

export const PRINT = {
  ink: light.ink,
  muted: light.muted,
  paper: '#ffffff',
  brand: light.action,
  accent: light.accent,
  line: light.line,
  road: light.road,
  roadEdge: light['road-edge'],
  park: light.park,
  parkEdge: light['park-edge'],
  util: light.util,
  social: light.social,
  water: light.water,
  buffer: light.buffer,
  mortgage: light.mortgage,
  bands: [light['band-1'], light['band-2'], light['band-3'], light['band-4'], light['band-irr']],
  rooms: roomsLight,
} as const;
