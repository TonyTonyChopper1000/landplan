// Seeded, repeatable floor-plan generator.
//
// Every floor is a front band, a middle band (hall, stairs) and a rear band. Rooms fill the front and rear
// bands side by side, small rooms stack in service columns between them, and the middle band connects
// everything. Candidates are sampled from the seed, checked by validatePlan, then ranked.
import { mulberry32 } from '@/engine/prng';
import { area as polyArea, type Region } from '@/engine/geometry';
import { FLOOR_NAMES, ROOM_LABEL } from './defaults';
import { boxPoly, d, envelope, largestRect, mid, mm, shell, toWorld, w } from './geom';
import { placeOpenings, type Ctx } from './openings';
import { metrics, validatePlan } from './validate';
import type { Box, Floor, HouseBrief, HousePlan, HouseSite, Limits, Room, RoomKind, Side } from './types';

export const WALL = { ext: 0.23, int: 0.115 };

type Small = { kind: 'bath' | 'utility' | 'puja' | 'store'; owner?: string; id: string; name: string };
type Cell =
  | {
      type: 'big';
      kind: RoomKind;
      id: string;
      name: string;
      min: number;
      want: number;
      max: number;
      strip?: { id: string; name: string };
    }
  | { type: 'col'; items: Small[]; min: number; want: number; max: number }
  | { type: 'stairs'; min: number; want: number; max: number };

const shuffle = <T>(a: T[], r: () => number) => {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

export type Program = {
  beds: number;
  attached: number;
  shared: number;
  utility: boolean;
  puja: boolean;
  study: boolean;
  balcony: boolean;
}[];

/** Which rooms go on which floor. */
export function programFor(b: HouseBrief): Program | { error: string } {
  const n = b.floors;
  if (b.groundBedrooms > b.bedrooms)
    return { error: 'You asked for more ground-floor bedrooms than bedrooms in total.' };
  if (n === 1 && b.groundBedrooms < b.bedrooms && b.bedrooms > 0) b = { ...b, groundBedrooms: b.bedrooms };
  const rest = b.bedrooms - b.groundBedrooms;
  const beds = [b.groundBedrooms];
  for (let i = 1; i < n; i++) beds.push(Math.floor(rest / (n - 1)) + (i - 1 < rest % (n - 1) ? 1 : 0));
  const baths = beds.map(() => 0);
  let left = b.bathrooms;
  const order = beds.map((_, i) => i).sort((p, q) => (beds[q] > 0 ? 1 : 0) - (beds[p] > 0 ? 1 : 0) || p - q);
  for (const i of order)
    if (left > 0 && (beds[i] > 0 || b.bathrooms >= n)) {
      baths[i]++;
      left--;
    }
  while (left > 0) {
    const i = beds.map((x, k) => [x + 1 - baths[k], k]).sort((p, q) => q[0] - p[0])[0][1];
    baths[i]++;
    left--;
  }
  // Attached or shared is settled per candidate (see splitBaths), because it decides what can sit behind the stairs.
  return beds.map((x, i) => ({
    beds: x,
    attached: 0,
    shared: baths[i],
    utility: i === 0 && b.utility,
    puja: i === 0 && b.puja,
    study: b.study && i === (n > 1 ? 1 : 0),
    balcony: i > 0 && b.balcony,
  }));
}

function splitBaths(prog: Program, wanted: number, r: () => number): Program {
  const out = prog.map((p) => ({ ...p }));
  let left = wanted;
  while (left > 0) {
    const can = out.filter((p) => p.shared > 0 && p.attached < p.beds);
    if (!can.length) break;
    const p = can[Math.floor(r() * can.length)];
    p.attached++;
    p.shared--;
    left--;
  }
  return out;
}

type Band = { cells: Cell[] };

function bandsFor(
  level: number,
  prog: Program[number],
  b: HouseBrief,
  L: Limits,
  r: () => number,
  stairBand: 'mid' | 'rear' | 'front',
  stairEnd: 'l' | 'r',
  depthF: number,
  depthR: number,
  multi: boolean,
): { front: Band; rear: Band } | null {
  const t = WALL.int + 0.06;
  const front: Cell[] = [];
  const rear: Cell[] = [];
  const big = (
    kind: RoomKind,
    id: string,
    name: string,
    minW: number,
    area: number,
    minA: number,
    depth: number,
    maxK = 1.9,
  ): Cell => {
    const min = Math.max(minW + t, minA / (depth - t) + t);
    return {
      type: 'big',
      kind,
      id,
      name,
      min,
      want: Math.max(min, area / (depth - t) + t),
      max: Math.max(min, (area * maxK) / (depth - t)),
    };
  };
  const place = (kind: RoomKind, id: string, name: string, band: 'f' | 'r') => {
    const depth = band === 'f' ? depthF : depthR;
    const c =
      kind === 'living'
        ? big(kind, id, name, L.livingWidth, b.targets.living, L.livingArea, depth)
        : kind === 'kitchen'
          ? big(kind, id, name, L.kitchenWidth, b.targets.kitchen, L.kitchenArea, depth, 1.7)
          : kind === 'study'
            ? big(kind, id, name, 1.9, 7, 4.5, depth, 1.7)
            : big(kind, id, name, L.bedroomWidth, b.targets.bedroom, L.bedroomArea, depth, 1.8);
    (band === 'f' ? front : rear).push(c);
    return c;
  };
  if (level === 0) {
    place('living', 'living', b.bedrooms ? 'Living room' : 'Living room', r() < 0.88 ? 'f' : 'r');
    place('kitchen', 'kitchen', 'Kitchen', r() < 0.85 ? 'r' : 'f');
  }
  const bedIds: { id: string; band: 'f' | 'r' }[] = [];
  for (let i = 0; i < prog.beds; i++) {
    const nFront = front.filter((c) => c.type === 'big').length;
    const nRear = rear.filter((c) => c.type === 'big').length;
    const band: 'f' | 'r' =
      r() < 0.75 ? (level === 0 ? 'r' : nFront <= nRear ? 'f' : 'r') : r() < 0.5 ? 'f' : 'r';
    const id = `bed${level}${i}`;
    place('bedroom', id, 'Bedroom', band);
    bedIds.push({ id, band });
  }
  if (prog.study) place('study', `study${level}`, 'Study', r() < 0.5 ? 'f' : 'r');
  shuffle(front, r);
  shuffle(rear, r);
  if (level === 0 && b.parking) {
    const bays: Cell[] = Array.from({ length: b.parking }, (_, i) => ({
      type: 'big',
      kind: 'parking',
      id: `car${i}`,
      name: b.parking > 1 ? `Parking ${i + 1}` : 'Parking',
      min: L.parkingWidth + 0.12,
      want: L.parkingWidth + 0.2,
      max: L.parkingWidth + 0.7,
    }));
    if (r() < 0.5) front.unshift(...bays);
    else front.push(...bays);
  }
  // Small rooms: attached baths beside their bedroom, utility beside the kitchen, the rest near the hall.
  const col = (items: Small[]): Cell => ({ type: 'col', items, min: L.bathWidth + t, want: 1.55, max: 2.1 });
  const insertBy = (band: Cell[], owner: string, c: Cell) => {
    const i = band.findIndex((x) => x.type === 'big' && x.id === owner);
    band.splice(r() < 0.5 ? i : i + 1, 0, c);
  };
  for (let i = 0; i < prog.attached; i++) {
    const o = bedIds[(i + Math.floor(r() * bedIds.length)) % bedIds.length];
    const taken = [...front, ...rear].some((c) => c.type === 'col' && c.items.some((s) => s.owner === o.id));
    const own = taken
      ? bedIds.find(
          (q) => ![...front, ...rear].some((c) => c.type === 'col' && c.items.some((s) => s.owner === q.id)),
        )
      : o;
    if (!own) return null;
    insertBy(
      own.band === 'f' ? front : rear,
      own.id,
      col([{ kind: 'bath', owner: own.id, id: `bath-${own.id}`, name: 'Bathroom' }]),
    );
  }
  const inBand = (id: string) => (front.some((c) => c.type === 'big' && c.id === id) ? front : rear);
  const addSmall = (s: Small, near?: string) => {
    const band = near ? inBand(near) : r() < (level === 0 ? 0.8 : 0.5) ? rear : front;
    const depth = band === front ? depthF : depthR;
    // Stack onto an existing column when there is depth for both.
    const cols = band.filter(
      (c): c is Extract<Cell, { type: 'col' }> => c.type === 'col' && (c.items.length + 1) * 1.45 <= depth,
    );
    const fits = cols.filter((c) => {
      if (!near) return true;
      const i = band.indexOf(c);
      return [band[i - 1], band[i + 1]].some((q) => q?.type === 'big' && q.id === near);
    });
    if (fits.length && r() < 0.8) {
      const c = fits[Math.floor(r() * fits.length)];
      // Rooms entered from the hall sit on the hall side of the stack.
      if (s.owner || s.kind === 'utility') c.items.push(s);
      else c.items.unshift(s);
      return;
    }
    if (near) insertBy(band, near, col([s]));
    else band.splice(Math.floor(r() * (band.length + 1)), 0, col([s]));
  };
  for (let i = 0; i < prog.shared; i++)
    addSmall({ kind: 'bath', id: `bath${level}${i}`, name: 'Shared bathroom' });
  if (prog.puja) addSmall({ kind: 'puja', id: 'puja', name: 'Puja room' });
  if (prog.utility)
    addSmall({ kind: 'utility', owner: 'kitchen', id: 'utility', name: 'Utility' }, 'kitchen');
  if (level === 0 && b.parking) {
    // A car bay never has a service column between it and the street edge of the band end.
    const cars = front.filter((c) => c.type === 'big' && c.kind === 'parking');
    const others = front.filter((c) => !cars.includes(c));
    front.splice(0, front.length, ...(r() < 0.5 ? [...cars, ...others] : [...others, ...cars]));
  }
  if (prog.balcony) {
    const host = front.filter((c) => c.type === 'big' && c.kind === 'bedroom');
    if (host.length && depthF > L.bedroomWidth + L.balconyDepth + 0.35 && r() < 0.6) {
      const h = host[Math.floor(r() * host.length)] as Extract<Cell, { type: 'big' }>;
      h.strip = { id: `balcony${level}`, name: 'Balcony' };
      const inner = depthF - L.balconyDepth - 0.1;
      h.min = Math.max(L.bedroomWidth + t, L.bedroomArea / (inner - t) + t);
      h.want = Math.max(h.min, b.targets.bedroom / (inner - t));
      h.max = h.want * 1.6;
    } else
      front.splice(r() < 0.5 ? 0 : front.length, 0, {
        type: 'big',
        kind: 'balcony',
        id: `balcony${level}`,
        name: 'Balcony',
        min: 1.4,
        want: 2.2,
        max: 4.4,
      });
  }
  if (multi && stairBand !== 'mid') {
    const s: Cell = {
      type: 'stairs',
      min: L.stairWidth + 0.2,
      want: L.stairWidth + 0.2,
      max: L.stairWidth + 0.2,
    };
    const band = stairBand === 'rear' ? rear : front;
    if (stairEnd === 'l') band.unshift(s);
    else band.push(s);
  }
  if (multi && stairBand === 'mid') for (const band of [front, rear]) behindStairs(band, stairEnd, r);
  splitLong(front, depthF);
  splitLong(rear, depthR);
  return { front: { cells: front }, rear: { cells: rear } };
}

/**
 * The end of a band beside a middle-band staircase cannot open onto the hall. Put something there that does not
 * need to: the car bay, a balcony, or an attached bathroom with its bedroom next to it.
 */
function behindStairs(band: Cell[], end: 'l' | 'r', r: () => number) {
  if (r() < 0.1) return;
  const put = (cs: Cell[]) => {
    const rest = band.filter((c) => !cs.includes(c));
    band.splice(0, band.length, ...(end === 'l' ? [...cs, ...rest] : [...rest, ...[...cs].reverse()]));
  };
  const cars = band.filter((c) => c.type === 'big' && c.kind === 'parking');
  if (cars.length) return put(cars);
  const open = band.find((c) => c.type === 'big' && c.kind === 'balcony');
  const baths = band.filter(
    (c) => c.type === 'col' && c.items.every((i) => i.owner && i.owner !== 'kitchen'),
  );
  const bath = baths[Math.floor(r() * baths.length)];
  if (bath && (!open || r() < 0.6)) {
    const owner = band.find((c) => c.type === 'big' && bath.type === 'col' && c.id === bath.items[0].owner)!;
    return put([bath, owner]);
  }
  if (open) put([open]);
}

/**
 * A small room on its own in a deep band would be a corridor. The spare length becomes a dressing room for the
 * bedroom next door, or a pantry for the kitchen, entered from there.
 */
function splitLong(band: Cell[], depth: number) {
  band.forEach((c, i) => {
    if (c.type !== 'col' || c.items.length !== 1 || depth < 3.5) return;
    const it = c.items[0];
    const beside = [band[i - 1], band[i + 1]].filter(
      (q): q is Extract<Cell, { type: 'big' }> =>
        q?.type === 'big' && (q.kind === 'bedroom' || q.kind === 'kitchen'),
    );
    const own = beside.find((q) => q.id === it.owner) ?? (it.owner ? undefined : beside[0]);
    if (!own) return;
    const extra: Small = {
      kind: 'store',
      owner: own.id,
      id: `store-${it.id}`,
      name: own.kind === 'kitchen' ? 'Pantry' : 'Dressing',
    };
    // An attached bathroom takes the window; a room entered from the hall stays on the hall side.
    c.items = it.owner ? [extra, it] : [it, extra];
  });
}

function solveWidths(cells: Cell[], W: number, r: () => number): number[] | null {
  if (!cells.length) return null;
  const min = cells.reduce((s, c) => s + c.min, 0);
  if (min > W + 1e-6) return null;
  const x = cells.map((c) => c.min);
  let left = W - min;
  const grow = (goal: (c: Cell) => number) => {
    const g = cells.map((c, i) => Math.max(0, goal(c) - x[i]) * (0.6 + r() * 0.8));
    const sum = g.reduce((s, v) => s + v, 0);
    if (sum <= 0) return;
    const k = Math.min(1, left / sum);
    g.forEach((v, i) => {
      const add = Math.min(v * k, Math.max(0, goal(cells[i]) - x[i]));
      x[i] += add;
      left -= add;
    });
  };
  grow((c) => c.want);
  if (left > 0.01) grow((c) => c.max);
  if (left > 0.01) grow((c) => c.max);
  if (left > 0.01) {
    const c = cells
      .map((q, i) => [q.type === 'big' && q.kind !== 'parking' ? 1 : 0, i] as const)
      .filter((q) => q[0]);
    if (!c.length || left > 1.6 * c.length) return null;
    for (const [, i] of c) x[i] += left / c.length;
  }
  return x;
}

function layBand(
  cells: Cell[],
  xs: number[],
  S: Box,
  y0: number,
  y1: number,
  hallAt: 'top' | 'bottom',
  level: number,
  L: Limits,
): Room[] {
  const rooms: Room[] = [];
  let x = S.x0;
  cells.forEach((c, i) => {
    const xe = i === cells.length - 1 ? S.x1 : mm(x + xs[i]);
    const add = (id: string, kind: RoomKind, name: string, a: number, b: number, owner?: string) =>
      rooms.push({
        id,
        kind,
        name,
        box: { x0: x, x1: xe, y0: mm(a), y1: mm(b) },
        ...(owner && (kind === 'bath' || kind === 'store') ? { attachedTo: owner } : {}),
      });
    if (c.type === 'stairs') add('stairs', 'stairs', 'Stairs', y0, y1);
    else if (c.type === 'big') {
      if (c.strip) {
        const cut = hallAt === 'top' ? y0 + L.balconyDepth + 0.1 : y1 - L.balconyDepth - 0.1;
        if (hallAt === 'top') {
          add(c.strip.id, 'balcony', c.strip.name, y0, cut);
          add(c.id, c.kind, c.name, cut, y1);
        } else {
          add(c.id, c.kind, c.name, y0, cut);
          add(c.strip.id, 'balcony', c.strip.name, cut, y1);
        }
      } else add(c.id, c.kind, c.name, y0, y1);
    } else {
      // items[0] is nearest the hall.
      const n = c.items.length;
      const D = y1 - y0;
      const main = Math.min(2.6, Math.max(2.05, D * 0.56));
      const store = c.items.some((s) => s.kind === 'store');
      let from = 0;
      c.items.forEach((s, k) => {
        const h = n === 2 && store ? (s.kind === 'store' ? D - main : main) : D / n;
        const to = k === n - 1 ? D : from + h;
        const [a, z] = hallAt === 'top' ? [y1 - to, y1 - from] : [y0 + from, y0 + to];
        add(s.id, s.kind, s.name, a, z, s.owner);
        from = to;
      });
    }
    x = xe;
  });
  void level;
  return rooms;
}

const gapsOf = (site: HouseSite, fp: Box): Record<Side, number> => {
  const xs = site.polygon.map((p) => p.x);
  const ys = site.polygon.map((p) => p.y);
  return {
    left: fp.x0 - Math.min(...xs),
    right: Math.max(...xs) - fp.x1,
    front: fp.y0 - Math.min(...ys) + 3,
    rear: Math.max(...ys) - fp.y1,
  };
};
export const ctxFor = (
  plan: Pick<HousePlan, 'footprint' | 'wall'>,
  site: HouseSite,
  brief: HouseBrief,
  limits: Limits,
): Ctx => ({
  site,
  brief,
  limits,
  shell: shell(plan),
  footprint: plan.footprint,
  wall: plan.wall,
  gaps: gapsOf(site, plan.footprint),
});

/** Compass direction of a room from the centre of the house: 0 = north, 90 = east. */
export function bearingInHouse(plan: HousePlan, site: HouseSite, room: Room): number {
  const c = toWorld(mid(plan.footprint), site.transform);
  const p = toWorld(mid(room.box), site.transform);
  return ((((Math.atan2(p.x - c.x, p.y - c.y) * 180) / Math.PI + site.northOffset) % 360) + 360) % 360;
}
const near = (a: number, b: number) => {
  const x = Math.abs(a - b) % 360;
  return Math.min(x, 360 - x) <= 45;
};
export function vastuResults(
  plan: HousePlan,
  site: HouseSite,
  brief: HouseBrief,
): { label: string; met: boolean }[] {
  const out: { label: string; met: boolean }[] = [];
  const rooms = plan.floors.flatMap((f) => f.rooms);
  const k = rooms.find((r) => r.kind === 'kitchen');
  const p = rooms.find((r) => r.kind === 'puja');
  const beds = rooms
    .filter((r) => r.kind === 'bedroom')
    .sort((a, b) => w(b.box) * d(b.box) - w(a.box) * d(a.box));
  if (brief.vastu.kitchenSE)
    out.push({ label: 'Kitchen in the south-east', met: !!k && near(bearingInHouse(plan, site, k), 135) });
  if (brief.vastu.pujaNE && (p || brief.puja))
    out.push({ label: 'Puja room in the north-east', met: !!p && near(bearingInHouse(plan, site, p), 45) });
  if (brief.vastu.masterSW)
    out.push({
      label: 'Largest bedroom in the south-west',
      met: !!beds[0] && near(bearingInHouse(plan, site, beds[0]), 225),
    });
  // Close to the centre counts as the centre, not as a direction.
  const inNE = (r: Room) => {
    const m = mid(plan.footprint);
    const q = mid(r.box);
    return (
      Math.hypot((q.x - m.x) / w(plan.footprint), (q.y - m.y) / d(plan.footprint)) > 0.17 &&
      Math.abs(((bearingInHouse(plan, site, r) - 45 + 540) % 360) - 180) <= 22.5
    );
  };
  if (brief.vastu.bathNotNE)
    out.push({
      label: 'No bathroom in the north-east',
      met: !rooms.some((r) => r.kind === 'bath' && inNE(r)),
    });
  const stairs = rooms.filter((r) => r.kind === 'stairs');
  if (brief.vastu.stairsNotNE && stairs.length)
    out.push({ label: 'Stairs clear of the north-east', met: !stairs.some(inNE) });
  return out;
}

export function nameRooms(plan: HousePlan) {
  const beds = plan.floors.flatMap((f) => f.rooms.filter((r) => r.kind === 'bedroom'));
  const big = [...beds].sort((a, b) => w(b.box) * d(b.box) - w(a.box) * d(a.box))[0];
  let n = 2;
  for (const b of beds) b.name = b === big ? 'Main bedroom' : `Bedroom ${n++}`;
  for (const f of plan.floors)
    for (const r of f.rooms)
      if (r.kind === 'bath' && r.attachedTo) {
        const o = f.rooms.find((q) => q.id === r.attachedTo);
        r.name = o === big ? 'Main bathroom' : `Bathroom (${o?.name.toLowerCase() ?? 'attached'})`;
      }
}

type Cand = { plan: HousePlan; m: ReturnType<typeof metrics>; score: number; vastu: number };

function sample(
  env: Box,
  site: HouseSite,
  b: HouseBrief,
  L: Limits,
  prog: Program,
  r: () => number,
  seed: number,
): HousePlan | null {
  const multi = b.floors > 1;
  const wide = w(env);
  const deep = d(env);
  const needW = 5.2;
  const W = r() < 0.55 ? wide : Math.max(Math.min(needW, wide), wide * (0.62 + r() * 0.38));
  const stairBand = !multi ? 'mid' : r() < (b.courtyard ? 0.1 : 0.55) ? 'mid' : r() < 0.7 ? 'rear' : 'front';
  const stairEnd = r() < 0.5 ? 'l' : 'r';
  const t = WALL.ext;
  const minM = stairBand === 'mid' && multi ? L.stairWidth + 0.12 : L.hallWidth + 0.15;
  const M = minM + r() * r() * (stairBand === 'mid' && multi ? 0.7 : 1.9);
  const nose = b.carInSetback ? Math.min(site.setbacks.front, 1.6) : 0;
  const minF = Math.max(
    b.parking ? L.parkingLength - nose + 0.02 : 0,
    L.bedroomWidth + 0.18,
    stairBand === 'front' && multi ? L.stairLength + 0.2 : 0,
  );
  const minR = Math.max(L.bedroomWidth + 0.18, stairBand === 'rear' && multi ? L.stairLength + 0.2 : 0);
  const room = deep - t - M - minF - minR;
  if (room < 0) return null;
  // Rooms deeper than about 5.2 m are hard to light, so long sites keep the rest as garden.
  const extra = r() < 0.5 ? Math.min(room, 4) : r() * Math.min(room, 4);
  const share = 0.2 + r() * 0.6;
  const F = Math.min(minF + extra * share, 5.6);
  const R = Math.min(minR + extra * (1 - share), 5.4);
  const D = F + M + R + t;
  // Spare width goes to one side as garden.
  const ox = W < wide - 0.05 ? (r() < 0.5 ? 0 : wide - W) : 0;
  const fp: Box = { x0: mm(env.x0 + ox), y0: mm(env.y0), x1: mm(env.x0 + ox + W), y1: mm(env.y0 + D) };
  const S = shell({ footprint: fp, wall: WALL });
  const yA = mm(S.y0 + F);
  const yB = mm(yA + M);
  const plan: HousePlan = {
    id: '',
    seed,
    topology: '',
    title: '',
    tradeoffs: [],
    footprint: fp,
    floorHeight: b.floorHeight,
    wall: WALL,
    floors: [],
  };
  const ctx = ctxFor(plan, site, b, L);
  const sig: string[] = [stairBand + stairEnd];
  const courtW = b.courtyard ? 2 + r() * 1 : 0;
  for (let l = 0; l < b.floors; l++) {
    const bands = bandsFor(l, prog[l], b, L, r, stairBand, stairEnd, yA - S.y0, S.y1 - yB, multi);
    if (!bands) return null;
    // Nothing planned for part of an upper floor: leave it as an open terrace instead of stretching rooms.
    const fill = (cells: Cell[]) => {
      const max = cells.reduce((s, c) => s + c.want * (c.type === 'big' ? 1.35 : 1.1), 0);
      if (l > 0 && w(S) - max > 1.4)
        cells.splice(r() < 0.5 ? cells.length : 0, 0, {
          type: 'big',
          kind: 'terrace',
          id: `terrace${l}${cells === bands.front.cells ? 'f' : 'r'}`,
          name: 'Open terrace',
          min: 1.3,
          want: w(S) - max,
          max: w(S),
        });
    };
    fill(bands.front.cells);
    fill(bands.rear.cells);
    const xf = solveWidths(bands.front.cells, w(S), r);
    const xr = solveWidths(bands.rear.cells, w(S), r);
    if (!xf || !xr) return null;
    const rooms = [
      ...layBand(bands.front.cells, xf, S, S.y0, yA, 'top', l, L),
      ...layBand(bands.rear.cells, xr, S, yB, S.y1, 'bottom', l, L),
    ];
    // Middle band.
    let hx0 = S.x0;
    let hx1 = S.x1;
    const midRoom = (id: string, kind: RoomKind, name: string, wd: number, end: 'l' | 'r') => {
      const bx = end === 'l' ? { x0: hx0, x1: mm(hx0 + wd) } : { x0: mm(hx1 - wd), x1: hx1 };
      rooms.push({ id, kind, name, box: { ...bx, y0: yA, y1: yB } });
      if (end === 'l') hx0 = bx.x1;
      else hx1 = bx.x0;
    };
    if (multi && stairBand === 'mid') midRoom('stairs', 'stairs', 'Stairs', L.stairLength + 0.2, stairEnd);
    if (b.lift) midRoom('lift', 'lift', 'Lift', L.liftSize + 0.1, stairEnd);
    if (b.courtyard) midRoom('courtyard', 'courtyard', 'Courtyard', courtW, stairEnd === 'l' ? 'r' : 'l');
    if (hx1 - hx0 < 1.4) return null;
    const dining = l === 0 && yB - yA >= 1.95 && hx1 - hx0 >= 2.5;
    rooms.push({
      id: `hall${l}`,
      kind: dining ? 'dining' : 'hall',
      name: dining ? 'Dining' : l === 0 ? 'Hall' : 'Family hall',
      box: { x0: hx0, x1: hx1, y0: yA, y1: yB },
    });
    if (l === 0 && !dining) {
      const lv = rooms.find((q) => q.kind === 'living')!;
      lv.name = 'Living and dining';
      if (w(lv.box) * d(lv.box) < 15) return null;
    }
    const f: Floor = { level: l, name: FLOOR_NAMES[l], rooms, openings: [] };
    f.openings = placeOpenings(f, ctx);
    plan.floors.push(f);
    sig.push(
      [bands.front.cells, bands.rear.cells]
        .map((cs) =>
          cs
            .map((c) =>
              c.type === 'big'
                ? c.kind.slice(0, 3)
                : c.type === 'col'
                  ? c.items.map((s) => s.kind[0]).join('')
                  : 'st',
            )
            .join('.'),
        )
        .join('/'),
    );
  }
  plan.topology = sig.join('|');
  return plan;
}

function scoreOf(
  plan: HousePlan,
  m: ReturnType<typeof metrics>,
  site: HouseSite,
  b: HouseBrief,
): { score: number; vastu: number } {
  const v = vastuResults(plan, site, b);
  const vastu = v.length ? v.filter((x) => x.met).length / v.length : 1;
  let shape = 0;
  let target = 0;
  let n = 0;
  for (const f of plan.floors)
    for (const q of f.rooms) {
      const ratio = Math.max(w(q.box), d(q.box)) / Math.min(w(q.box), d(q.box));
      if (['living', 'bedroom', 'kitchen', 'study'].includes(q.kind)) {
        const goal =
          q.kind === 'living'
            ? b.targets.living
            : q.kind === 'bedroom'
              ? b.targets.bedroom
              : q.kind === 'kitchen'
                ? b.targets.kitchen
                : 7;
        const a = w(q.box) * d(q.box);
        target += Math.max(0, 1 - Math.abs(a - goal) / goal);
        shape += ratio <= 1.5 ? 1 : Math.max(0, 1 - (ratio - 1.5) / 1.5);
        n++;
      } else if (['bath', 'puja', 'utility', 'store'].includes(q.kind))
        shape -= ratio > 2.2 ? Math.min(1, 0.35 + (ratio - 2.2) * 0.5) : 0;
    }
  const usable = m.usable / m.builtUp;
  const circ = m.circulation / m.builtUp;
  const issues = b.preferred.filter(
    (k) => b[k] && !plan.floors.some((f) => f.rooms.some((q) => q.kind === k)),
  ).length;
  return {
    vastu,
    score:
      usable * 3 -
      circ * 1.5 +
      (target / Math.max(1, n)) * 2 +
      (shape / Math.max(1, n)) * 1.6 +
      m.wet * 0.7 +
      (m.kitchenByDining ? 0.5 : 0) +
      vastu * 4 -
      issues * 0.4,
  };
}

function pool(
  site: HouseSite,
  b: HouseBrief,
  L: Limits,
  env: Region,
  rect: Box,
  seed: number,
  tries: number,
  stopAt = Infinity,
): Cand[] {
  const prog = programFor(b);
  if ('error' in prog) return [];
  const r = mulberry32(seed);
  const out: Cand[] = [];
  for (let i = 0; i < tries && out.length < stopAt; i++) {
    const plan = sample(
      rect,
      site,
      b,
      L,
      splitBaths(prog, Math.max(0, b.bathrooms - b.sharedBaths), r),
      r,
      seed,
    );
    if (!plan) continue;
    const issues = validatePlan(plan, site, b, L, env);
    if (issues.some((x) => x.level === 'error')) continue;
    const m = metrics(plan);
    const s = scoreOf(plan, m, site, b);
    // Unwanted compromises: bedrooms straight off the living room, long thin baths.
    const adv = issues.filter((x) => x.code === 'privacy').length;
    out.push({ plan, m, score: s.score - adv * 0.4, vastu: s.vastu });
  }
  return out;
}

export type Remedy = { label: string; patch: Partial<HouseBrief> };
export type GenerateResult = {
  options: HousePlan[];
  tried: number;
  valid: number;
  left: string[];
  error: string | null;
  remedies: Remedy[];
  envelope: Region;
  rect: Box | null;
};

const DROP: HouseBrief['preferred'] = ['courtyard', 'study', 'puja', 'utility', 'balcony'];

export function generateHouse(
  site: HouseSite,
  brief: HouseBrief,
  L: Limits,
  seed = 1,
  tries = 5000,
): GenerateResult {
  const env = envelope(site);
  const rect = largestRect(env, 3);
  const base = {
    tried: tries,
    valid: 0,
    left: [] as string[],
    remedies: [] as Remedy[],
    envelope: env,
    rect,
  };
  if (polyArea(site.polygon) < 20)
    return {
      ...base,
      options: [],
      error: 'The site is smaller than 20 m². Check the units and the outline.',
    };
  if (!rect || w(rect) < 4 || d(rect) < 6)
    return {
      ...base,
      options: [],
      error: `After setbacks, the largest straight-sided building that fits is ${rect ? `${w(rect).toFixed(1)} × ${d(rect).toFixed(1)} m` : 'too small to draw'}. The planner needs at least 4 × 6 m. Check the setbacks, or use a site with a longer straight run along the street.`,
    };
  const prog = programFor(brief);
  if ('error' in prog) return { ...base, options: [], error: prog.error };
  // Preferred rooms may drop out, one at a time, and are always reported. Required rooms never do.
  let b = brief;
  const left: string[] = [];
  let cands = pool(site, b, L, env, rect, seed, tries);
  for (const k of DROP) {
    if (cands.length) break;
    if (!b[k] || !b.preferred.includes(k)) continue;
    b = { ...b, [k]: false };
    left.push(k);
    cands = pool(site, b, L, env, rect, seed, tries);
  }
  if (!cands.length) {
    const tests: Remedy[] = [];
    if (brief.parking)
      tests.push({
        label: brief.parking > 1 ? 'Plan for one car' : 'Leave out covered parking',
        patch: { parking: (brief.parking - 1) as 0 | 1 },
      });
    if (brief.floors < 3)
      tests.push({
        label: `Add a floor (G+${brief.floors})`,
        patch: { floors: (brief.floors + 1) as 2 | 3 },
      });
    if (brief.groundBedrooms > 0 && brief.floors > 1)
      tests.push({ label: 'Move a bedroom upstairs', patch: { groundBedrooms: brief.groundBedrooms - 1 } });
    if (brief.bedrooms > 1)
      tests.push({
        label: `Plan ${brief.bedrooms - 1} bedroom${brief.bedrooms > 2 ? 's' : ''}`,
        patch: {
          bedrooms: brief.bedrooms - 1,
          groundBedrooms: Math.min(brief.groundBedrooms, brief.bedrooms - 1),
          bathrooms: Math.min(brief.bathrooms, brief.bedrooms),
        },
      });
    if (brief.bathrooms > 1)
      tests.push({
        label: `Plan ${brief.bathrooms - 1} bathroom${brief.bathrooms > 2 ? 's' : ''}`,
        patch: {
          bathrooms: brief.bathrooms - 1,
          sharedBaths: Math.min(brief.sharedBaths, brief.bathrooms - 1),
        },
      });
    for (const k of DROP)
      if (brief[k] && !brief.preferred.includes(k))
        tests.push({ label: `Make the ${k} optional`, patch: { preferred: [...brief.preferred, k] } });
    if (brief.lift) tests.push({ label: 'Leave out the lift', patch: { lift: false } });
    const works = (p: Partial<HouseBrief>) => {
      const t = { ...brief, ...p };
      for (const k of DROP) if (t.preferred.includes(k)) t[k] = false;
      return pool(site, t, L, env, rect, seed, 2500, 1).length > 0;
    };
    let ok = tests.filter((t) => works(t.patch));
    if (!ok.length) {
      const pairs = tests.flatMap((a, i) =>
        tests.slice(i + 1).map((c) => ({
          label: `${a.label} and ${c.label[0].toLowerCase()}${c.label.slice(1)}`,
          patch: { ...a.patch, ...c.patch },
        })),
      );
      ok = pairs.filter((t) => works(t.patch)).slice(0, 2);
    }
    const area = w(rect) * d(rect);
    return {
      ...base,
      options: [],
      left: [],
      remedies: ok.slice(0, 4),
      error: `These rooms do not fit. The building can be at most ${w(rect).toFixed(1)} × ${d(rect).toFixed(1)} m (${area.toFixed(0)} m²) on each of ${brief.floors} floor${brief.floors > 1 ? 's' : ''} inside your setbacks.${ok.length ? ' Any one of these changes makes it work:' : ' Reduce the number of rooms, or check the setbacks and smallest room sizes.'}`,
    };
  }
  return { ...base, valid: cands.length, left, options: pick(cands, left, b, seed, site), error: null };
}

function pick(cands: Cand[], left: string[], b: HouseBrief, seed: number, site: HouseSite): HousePlan[] {
  cands.sort((p, q) => q.score - p.score || p.plan.topology.localeCompare(q.plan.topology));
  const top = cands.slice(0, Math.max(40, Math.floor(cands.length * 0.4)));
  const best = cands[0];
  const siteArea = polyArea(site.polygon);
  const norm = (f: (c: Cand) => number) => {
    const v = top.map(f);
    const lo = Math.min(...v);
    const hi = Math.max(...v);
    return (c: Cand) => (hi - lo < 1e-9 ? 0 : (f(c) - lo) / (hi - lo));
  };
  const sc = norm((c) => c.score);
  const living = norm((c) => c.m.living);
  const bed = norm((c) => c.m.smallestBedroom);
  const outd = norm((c) => c.m.outdoor - c.m.footprint);
  const chosen: { c: Cand; title: string }[] = [{ c: best, title: 'Balanced' }];
  const take = (title: string, f: (c: Cand) => number, gain: (c: Cand) => boolean) => {
    const c = [...top]
      .sort((p, q) => f(q) - f(p))
      .find((x) => chosen.every((h) => h.c.plan.topology !== x.plan.topology) && gain(x));
    if (c) chosen.push({ c, title });
  };
  take(
    'Larger living room',
    (c) => living(c) * 1.6 + sc(c),
    (c) => c.m.living > best.m.living * 1.08,
  );
  take(
    'More outdoor space',
    (c) => outd(c) * 1.6 + sc(c),
    (c) => siteArea - c.m.footprint + c.m.outdoor > (siteArea - best.m.footprint + best.m.outdoor) * 1.08,
  );
  if (chosen.length < 3)
    take(
      'Larger bedrooms',
      (c) => bed(c) * 1.6 + sc(c),
      (c) => c.m.smallestBedroom > best.m.smallestBedroom * 1.06,
    );
  return chosen.slice(0, 3).map(({ c, title }, i) => {
    const p = c.plan;
    p.id = `opt-${seed}-${i}`;
    p.title = title;
    nameRooms(p);
    const vs = chosen.filter((x) => x.c !== c).map((x) => x.c.m);
    const t: string[] = [];
    const open = siteArea - c.m.footprint + c.m.outdoor;
    if (vs.length) {
      if (vs.every((v) => c.m.living > v.living + 0.4))
        t.push(`Largest living room, ${c.m.living.toFixed(1)} m²`);
      if (vs.every((v) => c.m.living < v.living - 0.4))
        t.push(`Smallest living room, ${c.m.living.toFixed(1)} m²`);
      if (vs.every((v) => open > siteArea - v.footprint + v.outdoor + 1))
        t.push(`Most open space, ${open.toFixed(0)} m²`);
      if (vs.every((v) => c.m.circulation < v.circulation - 0.4))
        t.push(`Least space spent on halls and stairs`);
      if (vs.every((v) => c.m.smallestBedroom > v.smallestBedroom + 0.2))
        t.push(`Smallest bedroom is still ${c.m.smallestBedroom.toFixed(1)} m²`);
      if (vs.every((v) => c.m.builtUp < v.builtUp - 1))
        t.push(`Least to build, ${c.m.builtUp.toFixed(0)} m²`);
    }
    if (c.m.wet >= 0.99 && b.floors > 1) t.push('Upstairs plumbing sits over plumbing');
    if (!t.length) t.push(`${c.m.usable.toFixed(0)} m² of rooms from ${c.m.builtUp.toFixed(0)} m² built`);
    if (left.length) t.push(`Left out: ${left.join(', ')}`);
    p.tradeoffs = t.slice(0, 4);
    return p;
  });
}

export { boxPoly, ROOM_LABEL };
