import { FT } from '@/engine/geometry';
import type { HouseBrief, HouseSite, Limits, RoomKind, Transform } from './types';

export const DEFAULT_LIMITS: Limits = {
  bedroomArea: 8.4,
  bedroomWidth: 2.7,
  livingArea: 12,
  livingWidth: 3,
  kitchenArea: 5,
  kitchenWidth: 1.95,
  bathArea: 2.2,
  bathWidth: 1.15,
  smallWidth: 1.1,
  hallWidth: 1.05,
  stairWidth: 1.9,
  stairLength: 2.9,
  parkingWidth: 2.5,
  parkingLength: 4.8,
  balconyDepth: 1.1,
  liftSize: 1.4,
  windowGap: 0.75,
};

export const LIMIT_LABELS: Record<keyof Limits, { label: string; unit: 'm' | 'm²' }> = {
  bedroomArea: { label: 'Bedroom, smallest area', unit: 'm²' },
  bedroomWidth: { label: 'Bedroom, narrowest side', unit: 'm' },
  livingArea: { label: 'Living room, smallest area', unit: 'm²' },
  livingWidth: { label: 'Living room, narrowest side', unit: 'm' },
  kitchenArea: { label: 'Kitchen, smallest area', unit: 'm²' },
  kitchenWidth: { label: 'Kitchen, narrowest side', unit: 'm' },
  bathArea: { label: 'Bathroom, smallest area', unit: 'm²' },
  bathWidth: { label: 'Bathroom, narrowest side', unit: 'm' },
  smallWidth: { label: 'Utility, puja and store, narrowest side', unit: 'm' },
  hallWidth: { label: 'Hall, narrowest side', unit: 'm' },
  stairWidth: { label: 'Staircase, width of two flights', unit: 'm' },
  stairLength: { label: 'Staircase, length', unit: 'm' },
  parkingWidth: { label: 'Car bay, width', unit: 'm' },
  parkingLength: { label: 'Car bay, length', unit: 'm' },
  balconyDepth: { label: 'Balcony, depth', unit: 'm' },
  liftSize: { label: 'Lift shaft, side', unit: 'm' },
  windowGap: { label: 'Gap to boundary needed for a window', unit: 'm' },
};

export function defaultBrief(): HouseBrief {
  return {
    floors: 2,
    bedrooms: 3,
    groundBedrooms: 1,
    bathrooms: 2,
    sharedBaths: 1,
    parking: 1,
    carInSetback: true,
    utility: false,
    puja: false,
    study: false,
    balcony: true,
    courtyard: false,
    lift: false,
    accessible: false,
    preferred: ['utility', 'puja', 'study', 'balcony', 'courtyard'],
    targets: { living: 17, bedroom: 12, kitchen: 8 },
    floorHeight: 3,
    vastu: { kitchenSE: true, pujaNE: true, masterSW: true, bathNotNE: true, stairsNotNE: true },
  };
}

/** Direction of the local x axis for a road on each side (world radians). Local +y points away from the road. */
export const ROAD_ROT: Record<HouseSite['road'], number> = {
  S: 0,
  SE: Math.PI / 4,
  E: Math.PI / 2,
  NE: (3 * Math.PI) / 4,
  N: Math.PI,
  NW: (-3 * Math.PI) / 4,
  W: -Math.PI / 2,
  SW: -Math.PI / 4,
};

export function rectSite(
  width: number,
  depth: number,
  road: HouseSite['road'],
  setbacks: HouseSite['setbacks'],
): HouseSite {
  const transform: Transform = { x: 0, y: 0, rot: ROAD_ROT[road] };
  return {
    polygon: [
      { x: 0, y: 0 },
      { x: width, y: 0 },
      { x: width, y: depth },
      { x: 0, y: depth },
    ],
    width,
    depth,
    road,
    setbacks,
    restricted: [],
    transform,
    northOffset: 0,
  };
}

/** The acceptance example: 30 x 40 ft, road on the east. Setbacks are example values, not a rule. */
export const exampleSite = () => rectSite(30 * FT, 40 * FT, 'E', { front: 1.5, rear: 1, left: 1, right: 1 });

export const ROOM_LABEL: Record<RoomKind, string> = {
  living: 'Living room',
  dining: 'Dining',
  hall: 'Hall',
  kitchen: 'Kitchen',
  utility: 'Utility',
  bedroom: 'Bedroom',
  bath: 'Bathroom',
  puja: 'Puja room',
  study: 'Study',
  store: 'Store',
  stairs: 'Stairs',
  lift: 'Lift',
  courtyard: 'Courtyard',
  balcony: 'Balcony',
  parking: 'Parking',
  terrace: 'Terrace',
};

/** Rooms people live in: they need daylight and count toward usable area. */
export const HABITABLE: RoomKind[] = ['living', 'dining', 'kitchen', 'bedroom', 'study'];
export const CIRCULATION: RoomKind[] = ['hall', 'stairs', 'lift'];
export const OUTDOOR: RoomKind[] = ['balcony', 'parking', 'courtyard', 'terrace'];
/** Rooms that must sit in the same place on every floor. */
export const STACKED: RoomKind[] = ['stairs', 'lift', 'courtyard'];

export const FLOOR_NAMES = ['Ground floor', 'First floor', 'Second floor', 'Third floor'];

/**
 * A site from any outline (local metres, y up = north) with the road along one edge. The edge becomes y = 0,
 * so the planner sees the street at the bottom; the transform keeps the true orientation.
 */
export function siteFromOutline(
  outline: { x: number; y: number }[],
  edge: number,
  setbacks: HouseSite['setbacks'],
): HouseSite {
  const area = outline.reduce(
    (s, p, i) => s + p.x * outline[(i + 1) % outline.length].y - outline[(i + 1) % outline.length].x * p.y,
    0,
  );
  const pts = area < 0 ? [...outline].reverse() : outline;
  const k =
    area < 0 ? (((outline.length - 2 - edge) % outline.length) + outline.length) % outline.length : edge;
  const a = pts[k];
  const b = pts[(k + 1) % pts.length];
  const rot = Math.atan2(b.y - a.y, b.x - a.x);
  const c = Math.cos(rot);
  const s = Math.sin(rot);
  const mm = (n: number) => Math.round(n * 1000) / 1000;
  const local = pts.map((p) => ({
    x: (p.x - a.x) * c + (p.y - a.y) * s,
    y: -(p.x - a.x) * s + (p.y - a.y) * c,
  }));
  const x0 = Math.min(...local.map((p) => p.x));
  const y0 = Math.min(...local.map((p) => p.y));
  const polygon = local.map((p) => ({ x: mm(p.x - x0), y: mm(p.y - y0) }));
  const names = ['E', 'NE', 'N', 'NW', 'W', 'SW', 'S', 'SE'] as const;
  // Outward from the road edge is local -y.
  const out = ((rot - Math.PI / 2) * 4) / Math.PI;
  return {
    polygon,
    width: Math.max(...polygon.map((p) => p.x)),
    depth: Math.max(...polygon.map((p) => p.y)),
    road: names[((Math.round(out) % 8) + 8) % 8],
    setbacks,
    restricted: [],
    transform: { x: a.x + x0 * c - y0 * s, y: a.y + x0 * s + y0 * c, rot },
    northOffset: 0,
  };
}
export const isRect = (s: HouseSite) =>
  s.polygon.length === 4 &&
  s.polygon.every(
    (p) =>
      (Math.abs(p.x) < 0.002 || Math.abs(p.x - s.width) < 0.002) &&
      (Math.abs(p.y) < 0.002 || Math.abs(p.y - s.depth) < 0.002),
  );
