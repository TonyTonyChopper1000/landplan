// House planner data model. Canonical unit is metres everywhere; feet are display only.
//
// Local frame: x runs along the street edge, y runs from the street into the site, so the street is
// always at y = 0 of a rectangular site. `HouseSite.transform` is a rigid move (no mirroring) from that
// frame to the development's world frame (x = east, y = north).
import type { Poly, Region } from '@/engine/geometry';

export const HOUSE_SCHEMA = 1;

export type RoomKind =
  | 'living'
  | 'dining'
  | 'hall'
  | 'kitchen'
  | 'utility'
  | 'bedroom'
  | 'bath'
  | 'puja'
  | 'study'
  | 'store'
  | 'stairs'
  | 'lift'
  | 'courtyard'
  | 'balcony'
  | 'parking'
  | 'terrace';

/** Axis-aligned rectangle on wall centrelines, local metres. */
export type Box = { x0: number; y0: number; x1: number; y1: number };

export type Room = {
  id: string;
  kind: RoomKind;
  name: string;
  box: Box;
  locked?: boolean;
  /** Bath: the bedroom it is attached to. */
  attachedTo?: string;
};

/** Outside faces are named from the street: front = street side. */
export type Side = 'front' | 'rear' | 'left' | 'right';

export type Opening = {
  id: string;
  kind: 'main' | 'door' | 'open' | 'window';
  a: string;
  /** The other room, or the outside face the opening looks through. */
  b: string | { side: Side };
  /** Centre, measured along the wall in local metres (x for front/rear walls, y for side walls). */
  at: number;
  width: number;
  height: number;
  sill: number;
  /** Door leaf: which jamb carries the hinge, and which room it swings into. */
  hinge?: 'lo' | 'hi';
  swing?: string;
  custom?: boolean;
};

export type Floor = { level: number; name: string; rooms: Room[]; openings: Opening[] };

/** A piece of furniture. x, y is the middle of its footprint; rot is degrees anticlockwise in steps of 90 (0 = front to the street). */
export type Placed = { k: string; x: number; y: number; rot: number; z?: number; w?: number; d?: number };
/** Pieces the owner arranged in one room, measured from the room's low corner, with the room size they were set in. */
export type RoomItems = { w: number; d: number; items: Placed[] };
export type Decor = {
  style?: string;
  /** Keyed `level:room`. A room that is not listed is furnished by the rules. */
  rooms?: Record<string, RoomItems>;
  floors?: Record<string, string>;
};

export type HousePlan = {
  id: string;
  seed: number;
  topology: string;
  title: string;
  tradeoffs: string[];
  /** Outer faces of the building. */
  footprint: Box;
  floorHeight: number;
  wall: { ext: number; int: number };
  floors: Floor[];
  decor?: Decor;
};

export type Transform = { x: number; y: number; rot: number };

export type HouseSite = {
  polygon: Poly;
  /** True when the outline is the simple width x depth rectangle. */
  width: number;
  depth: number;
  road: 'N' | 'NE' | 'E' | 'SE' | 'S' | 'SW' | 'W' | 'NW';
  setbacks: Record<Side, number>;
  /** No-build areas inside the site (local metres). */
  restricted: Region;
  transform: Transform;
  /** Bearing of true north in the world frame, degrees anticlockwise from +y. */
  northOffset: number;
};

export type HouseBrief = {
  floors: 1 | 2 | 3;
  bedrooms: number;
  groundBedrooms: number;
  bathrooms: number;
  /** Shared baths included in `bathrooms`; the rest are attached to bedrooms. */
  sharedBaths: number;
  parking: 0 | 1 | 2;
  /** The nose of the car may stand in the front setback (open to sky). */
  carInSetback: boolean;
  utility: boolean;
  puja: boolean;
  study: boolean;
  balcony: boolean;
  courtyard: boolean;
  lift: boolean;
  /** 900 mm clear doors and a step-free ground floor with a bedroom and bath. */
  accessible: boolean;
  /** Rooms that may be dropped, with a note, when they do not fit. */
  preferred: ('utility' | 'puja' | 'study' | 'balcony' | 'courtyard')[];
  targets: { living: number; bedroom: number; kitchen: number };
  floorHeight: number;
  /** Preferences: they rank plans and are reported, and never override a required room or a setback. */
  vastu: {
    kitchenSE: boolean;
    pujaNE: boolean;
    masterSW: boolean;
    bathNotNE?: boolean;
    stairsNotNE?: boolean;
  };
};

/** Planning defaults. These are design assumptions, not regulations. */
export type Limits = {
  bedroomArea: number;
  bedroomWidth: number;
  livingArea: number;
  livingWidth: number;
  kitchenArea: number;
  kitchenWidth: number;
  bathArea: number;
  bathWidth: number;
  smallWidth: number;
  hallWidth: number;
  stairWidth: number;
  stairLength: number;
  parkingWidth: number;
  parkingLength: number;
  balconyDepth: number;
  liftSize: number;
  /** Smallest gap to the boundary that may carry a window. */
  windowGap: number;
};

export type Issue = {
  code: string;
  level: 'error' | 'warn';
  message: string;
  rooms?: string[];
  floor?: number;
};

export type HouseLink = {
  /** Stable plot identity: geometry-based key, never the displayed number alone. */
  plotKey: string;
  plotNo: number;
  scenarioId: string;
};

export type HouseRecord = {
  schema: number;
  id: string;
  name: string;
  revision: number;
  link: HouseLink | null;
  site: HouseSite;
  brief: HouseBrief;
  limits: Limits;
  plan: HousePlan | null;
  options: HousePlan[];
  /** Set when the parent layout no longer contains the plot this house was drawn for. */
  review: { reason: string; at: string } | null;
  history: {
    revision: number;
    at: string;
    note: string;
    site: HouseSite;
    plan: HousePlan | null;
    link: HouseLink | null;
  }[];
  /** Interiors stay private unless the owner opts in. */
  shared: boolean;
  /** Rough building rate in rupees per sq ft, kept apart from the land figures. */
  estimateRate?: number;
  createdAt: string;
  updatedAt: string;
};
