// The guided tour: in at the gate, through every room, up the stairs and through the next floor, worked out from the
// plan. It is a list of camera frames, so it can be played, paused, scrubbed and recorded, and it is always the same.
import type { Pt } from '@/engine/geometry';
import { clearBox, d, mid, w } from './geom';
import { frontDoor, Nav, type Spot } from './nav';
import type { HousePlan, HouseSite, Room } from './types';

export const HZ = 20;
const PACE = 1.25;
export type Frame = Spot & { z: number; yaw: number; pitch: number };
export type Stop = { t: number; level: number; id: string; name: string };
export type Tour = { frames: Frame[]; stops: Stop[]; seconds: number };

type Leg = { pts: Pt[]; level: number; stair: number | null };

export function planTour(plan: HousePlan, site: HouseSite, nav = new Nav(plan, site)): Tour {
  const raw: { x: number; y: number; level: number; stair: number | null; yaw: number; pitch: number }[] = [];
  const stops: Stop[] = [];
  let here: Pt = mid(plan.footprint);

  /** Walk a line at an even pace, looking a little way ahead. */
  const walk = ({ pts, level, stair }: Leg) => {
    const line = pts.filter((p, i) => !i || Math.hypot(p.x - pts[i - 1].x, p.y - pts[i - 1].y) > 1e-3);
    if (line.length < 2) return;
    const s = [0];
    for (let i = 1; i < line.length; i++)
      s.push(s[i - 1] + Math.hypot(line[i].x - line[i - 1].x, line[i].y - line[i - 1].y));
    const total = s.at(-1)!;
    const at = (q: number): Pt => {
      const v = Math.min(total, Math.max(0, q));
      let i = 1;
      while (i < s.length - 1 && s[i] < v) i++;
      const k = (v - s[i - 1]) / (s[i] - s[i - 1]);
      return {
        x: line[i - 1].x + (line[i].x - line[i - 1].x) * k,
        y: line[i - 1].y + (line[i].y - line[i - 1].y) * k,
      };
    };
    // Round the corners off by averaging a short stretch either side.
    const soft = (q: number): Pt => {
      const r = Math.min(0.22, q, total - q);
      const a = [at(q - r), at(q - r / 2), at(q), at(q + r / 2), at(q + r)];
      return { x: a.reduce((n, p) => n + p.x, 0) / 5, y: a.reduce((n, p) => n + p.y, 0) / 5 };
    };
    const n = Math.max(2, Math.round((total / (stair === null ? PACE : 0.85)) * HZ));
    let yaw = raw.at(-1)?.yaw ?? 0;
    for (let i = 1; i <= n; i++) {
      const q = (total * i) / n;
      const p = soft(q);
      const a = at(q + 0.9);
      if (Math.hypot(a.x - p.x, a.y - p.y) > 0.15) yaw = Math.atan2(a.y - p.y, a.x - p.x);
      raw.push({ ...p, level, stair, yaw, pitch: stair === null ? -0.06 : 0.02 });
    }
    here = line.at(-1)!;
  };
  /** Stand and look across the room. */
  const look = (r: Room, level: number, yaw: number) => {
    const c = clearBox(r, plan);
    const area = w(c) * d(c);
    stops.push({ t: raw.length / HZ, level, id: r.id, name: r.name });
    const secs = area < 6.5 ? 1.6 : area < 13 ? 2.8 : 3.8;
    const swing = area < 6.5 ? 0.18 : 0.5;
    const n = Math.round(secs * HZ);
    for (let i = 1; i <= n; i++)
      raw.push({
        ...here,
        level,
        stair: null,
        yaw: yaw + Math.sin((i / n) * 2 * Math.PI) * swing,
        pitch: area < 6.5 ? -0.32 : -0.13,
      });
  };

  // In from the street.
  const door = frontDoor(plan);
  if (door) {
    const F = plan.footprint;
    const inside = { x: door.x + door.dir.x * 0.75, y: door.y + door.dir.y * 0.75 };
    const near = { x: door.x - door.dir.x * 0.85, y: door.y - door.dir.y * 0.85 };
    let pts: Pt[];
    if (door.viaCar) {
      // Past the car on the side the door is on.
      const car = plan.floors[0].rooms.find((r) => r.kind === 'parking')!;
      const c = clearBox(car, plan);
      const x =
        door.dir.x > 0
          ? c.x1 - 0.3
          : door.dir.x < 0
            ? c.x0 + 0.3
            : Math.min(c.x1 - 0.3, Math.max(c.x0 + 0.3, door.x));
      pts = [{ x, y: -4 }, { x, y: 0.4 }, { x, y: near.y }, near, inside];
    } else if (door.dir.x) {
      const x = door.dir.x > 0 ? F.x0 - 0.75 : F.x1 + 0.75;
      pts = [{ x, y: -4 }, { x, y: 0.4 }, { x, y: door.y }, inside];
    } else pts = [{ x: door.x, y: -4 }, { x: door.x, y: near.y }, inside];
    raw.push({ ...pts[0], level: 0, stair: null, yaw: Math.PI / 2, pitch: 0.05 });
    const a = plan.floors[0].rooms.find((r) => r.kind === 'living') ?? plan.floors[0].rooms[0];
    stops.push({ t: 0, level: 0, id: '', name: 'Street' });
    void a;
    for (let i = 0; i < HZ * 1.4; i++) raw.push({ ...raw[0] });
    walk({ pts, level: 0, stair: null });
  }

  plan.floors.forEach((f, level) => {
    const left = new Set(
      f.rooms.filter(
        (r) => !['stairs', 'lift', 'parking'].includes(r.kind) && !(r.kind === 'courtyard' && level),
      ),
    );
    const g = nav.grid(level);
    while (left.size) {
      const field = g.field(here);
      let next: { r: Room; at: Pt; yaw: number; far: number } | null = null;
      for (const r of left) {
        const s = nav.stand(level, r, field);
        const far = s ? field.at(s.at) : Infinity;
        if (!s || !Number.isFinite(far)) {
          left.delete(r);
          continue;
        }
        // A room's own bathroom and balcony come straight after it.
        const cost = far - (stops.at(-1)?.id === r.attachedTo ? 4 : 0);
        if (!next || cost < next.far) next = { r, ...s, far: cost };
      }
      if (!next) break;
      left.delete(next.r);
      walk({ pts: field.to(next.at), level, stair: null });
      look(next.r, level, next.yaw);
    }
    const up = nav.climb(level);
    if (!up.length) return;
    const st = f.rooms.find((r) => r.kind === 'stairs')!;
    walk({ pts: g.field(here).to(up[0]), level, stair: null });
    stops.push({
      t: raw.length / HZ,
      level,
      id: st.id,
      name: `Up to the ${plan.floors[level + 1].name.toLowerCase()}`,
    });
    walk({ pts: up, level, stair: level });
  });

  // Ease every turn: unwrap the headings, then average them over about a second, twice.
  let turn = 0;
  const yaw = raw.map((q, i) => {
    if (i) {
      let dy = q.yaw - raw[i - 1].yaw;
      while (dy > Math.PI) dy -= 2 * Math.PI;
      while (dy < -Math.PI) dy += 2 * Math.PI;
      turn += dy;
    } else turn = q.yaw;
    return turn;
  });
  const smooth = (v: number[], r: number) => {
    const sum = [0];
    for (const n of v) sum.push(sum.at(-1)! + n);
    return v.map((_, i) => {
      const a = Math.max(0, i - r);
      const b = Math.min(v.length, i + r + 1);
      return (sum[b] - sum[a]) / (b - a);
    });
  };
  const ys = smooth(smooth(yaw, 9), 7);
  const ps = smooth(
    smooth(
      raw.map((q) => q.pitch),
      9,
    ),
    7,
  );
  const zs = smooth(
    raw.map((q) => nav.height(flight(nav, q))),
    3,
  );
  const frames = raw.map((q, i): Frame => {
    const s = flight(nav, q);
    return { ...s, z: zs[i], yaw: ys[i], pitch: ps[i] };
  });
  return { frames, stops, seconds: frames.length / HZ };
}
/** On the stairs, the floor you count as being on changes half way up. */
function flight(nav: Nav, q: Spot): Spot {
  if (q.stair === null) return { x: q.x, y: q.y, level: q.level, stair: null };
  const z = nav.height({ ...q, level: q.stair });
  return {
    x: q.x,
    y: q.y,
    stair: q.stair,
    level: q.stair + (z > (q.stair + 0.6) * nav.plan.floorHeight ? 1 : 0),
  };
}

/** The camera between two frames. */
export function frameAt(t: Tour, seconds: number): Frame {
  const q = Math.min(t.frames.length - 1.001, Math.max(0, seconds * HZ));
  const i = Math.floor(q);
  const k = q - i;
  const a = t.frames[i];
  const b = t.frames[i + 1] ?? a;
  const mix = (m: number, n: number) => m + (n - m) * k;
  return {
    ...(k < 0.5 ? a : b),
    x: mix(a.x, b.x),
    y: mix(a.y, b.y),
    z: mix(a.z, b.z),
    yaw: mix(a.yaw, b.yaw),
    pitch: mix(a.pitch, b.pitch),
  };
}
export const stopAt = (t: Tour, seconds: number) =>
  [...t.stops].reverse().find((s) => s.t <= seconds + 0.01) ?? t.stops[0];
