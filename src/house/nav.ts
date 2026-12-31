// Where a person can stand and walk: rooms, doorways, stairs between floors, and the garden. The walkthrough, the
// guided tour and the "you are here" plan all use this, so none of them can disagree about a wall.
import { pointInPoly, type Pt } from '@/engine/geometry';
import { footOf, furnitureOf, isSolid, sizeOf } from './furniture/place';
import { clearBox, d, openingLine, roomOf, shell, w, wallsOf } from './geom';
import { stairRun, type StairRun } from './mesh';
import type { Box, HousePlan, HouseSite, Room } from './types';

/** Ground sits two steps below the ground floor. */
export const GROUND = -0.3;

/** Where the front door is, and the way it faces. */
export function frontDoor(plan: HousePlan): { x: number; y: number; dir: Pt; viaCar: boolean } | null {
  const f = plan.floors[0];
  const o = f.openings.find((q) => q.kind === 'main');
  if (!o) return null;
  const l = openingLine(f, o, shell(plan));
  if (!l) return null;
  const at = l.axis === 'h' ? { x: o.at, y: l.c } : { x: l.c, y: o.at };
  if (typeof o.b === 'object')
    return {
      ...at,
      viaCar: false,
      dir: { front: { x: 0, y: 1 }, rear: { x: 0, y: -1 }, left: { x: 1, y: 0 }, right: { x: -1, y: 0 } }[
        o.b.side
      ],
    };
  const into = roomOf(f, o.swing ?? o.b)!;
  const plus = l.axis === 'h' ? into.box.y0 > l.c - 1e-3 : into.box.x0 > l.c - 1e-3;
  return {
    ...at,
    viaCar: true,
    dir: l.axis === 'h' ? { x: 0, y: plus ? 1 : -1 } : { x: plus ? 1 : -1, y: 0 },
  };
}

/** `stair` is the lower floor of the flight you are on, or null off the stairs. Level -1 never occurs; outside is level 0. */
export type Spot = { x: number; y: number; level: number; stair: number | null };
const BODY = 0.2;
const CELL = 0.12;

type Flight = StairRun & { c: Box; len: number; wide: number; fw: number; run: number; mid: number };
type Level = {
  rooms: { r: Room; c: Box }[];
  doors: { axis: 'h' | 'v'; c: number; at: number; half: number }[];
  solid: Box[];
  /** Pieces tall enough to stand in the way of the view. */
  tall: Box[];
};

export class Nav {
  readonly levels: Level[];
  readonly flights: (Flight | null)[];
  private grids: (Grid | undefined)[] = [];
  constructor(
    readonly plan: HousePlan,
    readonly site: HouseSite,
  ) {
    const S = shell(plan);
    this.levels = plan.floors.map((f, level) => ({
      rooms: f.rooms
        .filter((r) => r.kind !== 'stairs' && r.kind !== 'lift' && !(r.kind === 'courtyard' && level > 0))
        .map((r) => {
          const c = clearBox(r, plan);
          // The car bay runs out to the drive.
          return { r, c: r.kind === 'parking' ? { ...c, y0: plan.footprint.y0 - BODY - 0.1 } : c };
        }),
      doors: f.openings.flatMap((o) => {
        const l = o.kind === 'window' ? null : openingLine(f, o, S);
        return l ? [{ axis: l.axis, c: l.c, at: o.at, half: o.width / 2 - 0.12 }] : [];
      }),
      solid: f.rooms.flatMap((r) =>
        furnitureOf(plan, level, r)
          .filter((p) => isSolid(p.k) && p.k !== 'shower' && p.z === undefined)
          .map(footOf),
      ),
      tall: f.rooms.flatMap((r) =>
        furnitureOf(plan, level, r)
          .filter((p) => isSolid(p.k) && sizeOf(p)[2] > 1.1)
          .map(footOf),
      ),
    }));
    this.flights = plan.floors.map((f, level) => {
      const r = f.rooms.find((q) => q.kind === 'stairs');
      if (!r || level === plan.floors.length - 1) return null;
      const s = stairRun(r, plan, level);
      const c = clearBox(r, plan);
      const len = s.along === 'x' ? w(c) : d(c);
      const wide = s.along === 'x' ? d(c) : w(c);
      const n = s.risers / 2;
      return { ...s, c, len, wide, fw: (wide - 0.08) / 2, run: (n - 1) * s.tread, mid: n * s.riser };
    });
  }
  /** Along a flight from the hall, and across it. */
  private onFlight(q: Flight, x: number, y: number): [number, number] {
    const along = q.along === 'x' ? x - q.c.x0 : y - q.c.y0;
    return [q.fromLo ? along : q.len - along, q.along === 'x' ? y - q.c.y0 : x - q.c.x0];
  }
  private offFlight(q: Flight, a: number, b: number): Pt {
    const t = q.fromLo ? a : q.len - a;
    return q.along === 'x' ? { x: q.c.x0 + t, y: q.c.y0 + b } : { x: q.c.x0 + b, y: q.c.y0 + t };
  }
  /** Floor under your feet, in metres above the ground floor. */
  height(s: Spot): number {
    const base = s.level * this.plan.floorHeight;
    if (s.stair === null) {
      if (s.level > 0) return base;
      const f = this.plan.footprint;
      const out = Math.max(f.x0 - s.x, s.x - f.x1, f.y0 - s.y, s.y - f.y1);
      return out <= 0 ? 0 : GROUND * Math.min(1, out / 0.7);
    }
    const q = this.flights[s.stair]!;
    const [a, b] = this.onFlight(q, s.x, s.y);
    const k = Math.min(1, Math.max(0, a / q.run));
    return s.stair * this.plan.floorHeight + (b < q.wide / 2 ? q.mid * k : q.mid * (2 - k));
  }
  roomAt(s: Pick<Spot, 'x' | 'y' | 'level'>): Room | undefined {
    return this.plan.floors[s.level]?.rooms.find(
      (r) => s.x >= r.box.x0 && s.x <= r.box.x1 && s.y >= r.box.y0 && s.y <= r.box.y1,
    );
  }
  private outside(x: number, y: number) {
    const f = this.plan.footprint;
    if (x > f.x0 - BODY && x < f.x1 + BODY && y > f.y0 - BODY && y < f.y1 + BODY) return false;
    return (
      pointInPoly({ x, y }, this.site.polygon) || (y <= 0.1 && y > -7 && x > -6 && x < this.site.width + 6)
    );
  }
  /** Walls only. */
  private open(level: number, x: number, y: number) {
    const L = this.levels[level];
    return (
      L.rooms.some(({ c }) => x > c.x0 + BODY && x < c.x1 - BODY && y > c.y0 + BODY && y < c.y1 - BODY) ||
      L.doors.some((o) => {
        const [along, across] = o.axis === 'v' ? [y, x] : [x, y];
        return Math.abs(across - o.c) < 0.45 && Math.abs(along - o.at) < o.half;
      }) ||
      (level === 0 && this.outside(x, y))
    );
  }
  private blocked(level: number, x: number, y: number, m: number, from?: Pt) {
    const inside = (b: Box, p: Pt) => p.x > b.x0 - m && p.x < b.x1 + m && p.y > b.y0 - m && p.y < b.y1 + m;
    // Something you are already standing in never traps you.
    return this.levels[level].solid.some((b) => inside(b, { x, y }) && !(from && inside(b, from)));
  }
  /** Take one small step. Null when something is in the way. */
  step(s: Spot, dx: number, dy: number): Spot | null {
    const x = s.x + dx;
    const y = s.y + dy;
    if (s.stair !== null) {
      const q = this.flights[s.stair]!;
      const [a, b] = this.onFlight(q, x, y);
      const [, was] = this.onFlight(q, s.x, s.y);
      if (b < 0.18 || b > q.wide - 0.18 || a > q.len - 0.2) return null;
      const upper = b > q.wide / 2;
      // The handrail between the flights.
      if (a < q.run - 0.05 && (Math.abs(b - q.wide / 2) < 0.14 || upper !== was > q.wide / 2)) return null;
      if (a > -0.06) return { x, y, stair: s.stair, level: this.nearer(s.stair, x, y) };
      const level = s.stair + (upper ? 1 : 0);
      return this.open(level, x, y) ? { x, y, stair: null, level } : null;
    }
    for (const k of [s.level, s.level - 1]) {
      const q = this.flights[k];
      if (!q) continue;
      const [a, b] = this.onFlight(q, x, y);
      if (a <= -0.06 || a > q.len || b < 0 || b > q.wide) continue;
      const upper = b > q.wide / 2;
      if (a > 0.6 || upper !== k < s.level || b < 0.18 || b > q.wide - 0.18) continue;
      return { x, y, stair: k, level: s.level };
    }
    const st = this.plan.floors[s.level].rooms.find((r) => r.kind === 'stairs');
    if (st && x > st.box.x0 && x < st.box.x1 && y > st.box.y0 && y < st.box.y1) return null;
    if (!this.open(s.level, x, y) || this.blocked(s.level, x, y, 0.14, s)) return null;
    return { x, y, stair: null, level: s.level };
  }
  private nearer(k: number, x: number, y: number) {
    const q = this.flights[k]!;
    const [a, b] = this.onFlight(q, x, y);
    return b > q.wide / 2 && a < q.run * 0.5 ? k + 1 : k;
  }
  /** A step in any direction, sliding along whatever is in the way. */
  walk(s: Spot, dx: number, dy: number): Spot {
    return this.step(s, dx, dy) ?? this.step(s, dx, 0) ?? this.step(s, 0, dy) ?? s;
  }
  grid(level: number): Grid {
    return (this.grids[level] ??= new Grid(
      this.plan,
      (x, y) => this.open(level, x, y) && !this.inStairs(level, x, y) && !this.blocked(level, x, y, 0.2),
      (x, y) => this.open(level, x, y) && !this.inStairs(level, x, y),
    ));
  }
  private inStairs(level: number, x: number, y: number) {
    const r = this.plan.floors[level].rooms.find((q) => q.kind === 'stairs');
    return !!r && x > r.box.x0 && x < r.box.x1 && y > r.box.y0 && y < r.box.y1;
  }
  /** Points up the stairs from one floor to the next, starting and ending in the hall. */
  climb(k: number): Pt[] {
    const q = this.flights[k];
    if (!q) return [];
    const lo = q.fw / 2;
    const hi = q.wide - q.fw / 2;
    const turn = q.run + (q.len - q.run) * 0.5;
    return [
      [-0.45, lo],
      [0.05, lo],
      [q.run * 0.5, lo],
      [turn, lo],
      [turn, hi],
      [q.run * 0.5, hi],
      [0.05, hi],
      [-0.45, hi],
    ].map(([a, b]) => this.offFlight(q, a, b));
  }
  /** How much stands right in front of you when you look from one point to another. */
  private crowded(level: number, a: Pt, b: Pt) {
    const l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    for (let t = 0; t < 2; t += 0.1) {
      const x = a.x + ((b.x - a.x) / l) * t;
      const y = a.y + ((b.y - a.y) / l) * t;
      if (
        this.levels[level].tall.some(
          (q) => x > q.x0 - 0.35 && x < q.x1 + 0.35 && y > q.y0 - 0.35 && y < q.y1 + 0.35,
        )
      )
        return 2.5 - t;
    }
    return 0;
  }
  /** A good place to stand in a room: the reachable corner with the longest view. */
  stand(level: number, r: Room, from?: Field): { at: Pt; yaw: number } | null {
    const g = this.grid(level);
    const c = clearBox(r, this.plan);
    const m = { x: (c.x0 + c.x1) / 2, y: (c.y0 + c.y1) / 2 };
    const small = w(c) * d(c) < 6.5;
    let top: { at: Pt; v: number } | null = null;
    for (const p of g.cells(c)) {
      if (p.x < c.x0 + 0.24 || p.x > c.x1 - 0.24 || p.y < c.y0 + 0.24 || p.y > c.y1 - 0.24) continue;
      const far = from?.at(p) ?? 0;
      if (from && !Number.isFinite(far)) continue;
      const v =
        -this.crowded(level, p, m) +
        Math.hypot(p.x - m.x, p.y - m.y) * (small ? 0.4 : 1) -
        far * (small ? 1 : 0.3);
      if (!top || v > top.v) top = { at: p, v };
    }
    if (!top) return null;
    return { at: top.at, yaw: Math.atan2(m.y - top.at.y, m.x - top.at.x) };
  }
}

/** Walking distance from one point to everywhere on a floor. */
export type Field = { at: (p: Pt) => number; to: (p: Pt) => Pt[] };

export class Grid {
  private nx: number;
  private ny: number;
  private x0: number;
  private y0: number;
  private ok: Uint8Array;
  constructor(
    plan: HousePlan,
    free: (x: number, y: number) => boolean,
    bare: (x: number, y: number) => boolean,
  ) {
    const f = plan.footprint;
    this.x0 = f.x0;
    this.y0 = f.y0;
    this.nx = Math.ceil(w(f) / CELL) + 1;
    this.ny = Math.ceil(d(f) / CELL) + 1;
    this.ok = new Uint8Array(this.nx * this.ny);
    for (let j = 0; j < this.ny; j++)
      for (let i = 0; i < this.nx; i++) {
        const [x, y] = [this.x0 + i * CELL, this.y0 + j * CELL];
        // 1 is clear floor, 2 is squeezing past furniture, used only when there is no other way.
        this.ok[j * this.nx + i] = free(x, y) ? 1 : bare(x, y) ? 2 : 0;
      }
  }
  private pt(k: number): Pt {
    return { x: this.x0 + (k % this.nx) * CELL, y: this.y0 + Math.floor(k / this.nx) * CELL };
  }
  *cells(b: Box): Generator<Pt> {
    for (let k = 0; k < this.ok.length; k++) {
      if (this.ok[k] !== 1) continue;
      const p = this.pt(k);
      if (p.x > b.x0 && p.x < b.x1 && p.y > b.y0 && p.y < b.y1) yield p;
    }
  }
  private near(p: Pt): number {
    const i0 = Math.round((p.x - this.x0) / CELL);
    const j0 = Math.round((p.y - this.y0) / CELL);
    let best = -1;
    let far = Infinity;
    for (let r = 0; r <= 8 && best < 0; r++)
      for (let j = j0 - r; j <= j0 + r; j++)
        for (let i = i0 - r; i <= i0 + r; i++) {
          if (i < 0 || j < 0 || i >= this.nx || j >= this.ny || !this.ok[j * this.nx + i]) continue;
          const q = Math.hypot(i - i0, j - j0) + (this.ok[j * this.nx + i] - 1);
          if (q < far) [far, best] = [q, j * this.nx + i];
        }
    return best;
  }
  /** Clear floor closest to a point, within about a metre. */
  nearest(p: Pt): Pt | null {
    const k = this.near(p);
    return k < 0 || this.ok[k] !== 1 ? null : this.pt(k);
  }
  field(from: Pt): Field {
    const n = this.ok.length;
    const dist = new Float64Array(n).fill(Infinity);
    const back = new Int32Array(n).fill(-1);
    const s = this.near(from);
    // Buckets of equal rounded cost keep this linear in the number of cells.
    const buckets: number[][] = [];
    const push = (k: number, v: number) => (buckets[Math.floor(v * 4)] ??= []).push(k);
    if (s >= 0) {
      dist[s] = 0;
      push(s, 0);
    }
    for (let b = 0; b < buckets.length; b++)
      for (let q = 0; q < (buckets[b]?.length ?? 0); q++) {
        const k = buckets[b][q];
        if (Math.floor(dist[k] * 4) < b) continue;
        const i = k % this.nx;
        const j = Math.floor(k / this.nx);
        for (let dj = -1; dj <= 1; dj++)
          for (let di = -1; di <= 1; di++) {
            const [u, v] = [i + di, j + dj];
            if ((!di && !dj) || u < 0 || v < 0 || u >= this.nx || v >= this.ny) continue;
            const t = v * this.nx + u;
            if (!this.ok[t]) continue;
            if (di && dj && (!this.ok[j * this.nx + u] || !this.ok[v * this.nx + i])) continue;
            const c = dist[k] + (di && dj ? Math.SQRT2 : 1) * (this.ok[t] === 2 ? 12 : 1);
            if (c < dist[t] - 1e-9) {
              dist[t] = c;
              back[t] = k;
              push(t, c);
            }
          }
      }
    return {
      at: (p) => {
        const k = this.near(p);
        return k < 0 ? Infinity : dist[k] * CELL;
      },
      to: (p) => {
        const k = this.near(p);
        if (k < 0 || !Number.isFinite(dist[k])) return [];
        const out: Pt[] = [];
        for (let q = k; q >= 0; q = back[q]) out.push(this.pt(q));
        return this.pull([from, ...out.reverse().slice(1), p]);
      },
    };
  }
  /** Straighten a path wherever the direct line is just as clear. */
  private pull(path: Pt[]): Pt[] {
    const clear = (a: Pt, b: Pt) => {
      const n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / (CELL / 2));
      for (let i = 1; i < n; i++) {
        const x = Math.round((a.x + ((b.x - a.x) * i) / n - this.x0) / CELL);
        const y = Math.round((a.y + ((b.y - a.y) * i) / n - this.y0) / CELL);
        if (this.ok[y * this.nx + x] !== 1) return false;
      }
      return true;
    };
    const out = [path[0]];
    let i = 0;
    while (i < path.length - 1) {
      let j = path.length - 1;
      while (j > i + 1 && !clear(path[i], path[j])) j--;
      out.push(path[j]);
      i = j;
    }
    return out;
  }
}

/** What can be seen from a point: the outline of the view, stopped by walls and let through doors and windows. */
export class Sight {
  private segs: [number, number, number, number][][];
  constructor(plan: HousePlan) {
    this.segs = plan.floors.map((_, level) => {
      const out: [number, number, number, number][] = [];
      for (const s of wallsOf(plan, level)) {
        if (s.build !== 'wall') continue;
        let at = s.lo;
        const add = (a: number, b: number) => {
          if (b - a > 0.01) out.push(s.axis === 'h' ? [a, s.c, b, s.c] : [s.c, a, s.c, b]);
        };
        for (const q of [...s.openings].sort((a, b) => a.lo - b.lo)) {
          add(at, q.lo);
          at = q.hi;
        }
        add(at, s.hi);
      }
      return out;
    });
  }
  cone(level: number, x: number, y: number, yaw: number, fov: number, reach = 9, rays = 48): Pt[] {
    const out: Pt[] = [{ x, y }];
    for (let i = 0; i <= rays; i++) {
      const a = yaw + fov / 2 - (fov * i) / rays;
      const [dx, dy] = [Math.cos(a), Math.sin(a)];
      let t = reach;
      for (const [x1, y1, x2, y2] of this.segs[level] ?? []) {
        const ex = x2 - x1;
        const ey = y2 - y1;
        const q = dx * ey - dy * ex;
        if (Math.abs(q) < 1e-9) continue;
        const u = ((x1 - x) * ey - (y1 - y) * ex) / q;
        const v = ((x1 - x) * dy - (y1 - y) * dx) / q;
        if (u > 0.01 && u < t && v >= 0 && v <= 1) t = u;
      }
      out.push({ x: x + dx * t, y: y + dy * t });
    }
    return out;
  }
}
