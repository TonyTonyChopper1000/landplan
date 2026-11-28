// Pure helpers for tracing land on a map: reading a location from whatever people paste,
// square-corner snapping and boundary validation. Local metres, x east / y north.
import type { Pt } from '@/engine/geometry';

/** Degrees-minutes-seconds token like 17°24'44.3"N (minutes/seconds optional). */
const DMS = /(-?\d+(?:\.\d+)?)\s*[°º d]\s*(?:(\d+(?:\.\d+)?)\s*['′m]\s*)?(?:(\d+(?:\.\d+)?)\s*(?:["″]|''|s)\s*)?([NSEW])?/gi;

/**
 * Read a latitude/longitude from pasted text: "17.41, 78.35", "78.35 17.41" (lon first is detected
 * when the first number cannot be a latitude), degrees-minutes-seconds, or a Google / Apple / OSM
 * maps link. Returns null when nothing usable is found.
 */
export function parseLocation(raw: string): { lat: number; lon: number } | null {
  const s = raw.trim();
  if (!s) return null;
  // Map links: Google "!3dLAT!4dLON" (the pin) beats "@LAT,LON" (the viewport); q= / ll= / query= / mlat.
  const pin = /!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/.exec(s);
  if (pin) return check(+pin[1], +pin[2]);
  const q = /[?&](?:q|ll|query|sll|center)=(-?\d+(?:\.\d+)?)(?:,|%2C)\s*(-?\d+(?:\.\d+)?)/i.exec(s);
  if (q) return check(+q[1], +q[2]);
  const osm = /mlat=(-?\d+(?:\.\d+)?).*mlon=(-?\d+(?:\.\d+)?)/i.exec(s);
  if (osm) return check(+osm[1], +osm[2]);
  const at = /@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/.exec(s);
  if (at) return check(+at[1], +at[2]);
  // Degrees-minutes-seconds with hemispheres.
  if (/[°º′″'"]/.test(s)) {
    const vals: { v: number; h?: string }[] = [];
    for (const m of s.matchAll(DMS)) {
      if (!m[0].trim()) continue;
      const v = Math.abs(+m[1]) + (m[2] ? +m[2] / 60 : 0) + (m[3] ? +m[3] / 3600 : 0);
      const h = m[4]?.toUpperCase();
      vals.push({ v: (+m[1] < 0 || h === 'S' || h === 'W' ? -1 : 1) * v, h });
    }
    if (vals.length >= 2) {
      const [a, b] = vals;
      if (a.h === 'E' || a.h === 'W' || b.h === 'N' || b.h === 'S') return check(b.v, a.v);
      return check(a.v, b.v);
    }
  }
  const n = s.match(/-?\d+(?:\.\d+)?/g)?.map(Number);
  if (!n || n.length < 2) return null;
  // Latitude first unless the first value cannot be a latitude.
  return Math.abs(n[0]) <= 90 ? check(n[0], n[1]) : check(n[1], n[0]);
}

function check(lat: number, lon: number) {
  return Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? { lat, lon } : null;
}

/**
 * Square-corner snap: if the new edge is within `tolDeg` of perpendicular (or parallel) to the
 * previous edge, project the new corner so it is exactly. Needs at least two corners already.
 */
export function snapSquare(prev: Pt, last: Pt, next: Pt, tolDeg = 12): Pt {
  const dx = last.x - prev.x;
  const dy = last.y - prev.y;
  const L = Math.hypot(dx, dy);
  const vx = next.x - last.x;
  const vy = next.y - last.y;
  const V = Math.hypot(vx, vy);
  if (L < 0.5 || V < 0.5) return next;
  const ux = dx / L;
  const uy = dy / L;
  const along = (vx * ux + vy * uy) / V;
  const tol = Math.sin((tolDeg * Math.PI) / 180);
  if (Math.abs(along) < tol) {
    // Perpendicular: keep only the component across the previous edge.
    const k = -vx * uy + vy * ux;
    return { x: last.x - uy * k, y: last.y + ux * k };
  }
  if (Math.abs(along) > Math.cos((tolDeg * Math.PI) / 180)) {
    const k = vx * ux + vy * uy;
    return { x: last.x + ux * k, y: last.y + uy * k };
  }
  return next;
}

function segCross(a: Pt, b: Pt, c: Pt, d: Pt): boolean {
  const o = (p: Pt, q: Pt, r: Pt) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
  const d1 = o(c, d, a);
  const d2 = o(c, d, b);
  const d3 = o(a, b, c);
  const d4 = o(a, b, d);
  return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
}

/** Indices of edges (i → i+1, closing) that cross another non-adjacent edge. Empty = a valid simple polygon. */
export function crossingEdges(pts: Pt[]): number[] {
  const n = pts.length;
  const bad = new Set<number>();
  if (n < 4) return [];
  for (let i = 0; i < n; i++)
    for (let j = i + 1; j < n; j++) {
      if (j === i + 1 || (i === 0 && j === n - 1)) continue;
      if (segCross(pts[i], pts[(i + 1) % n], pts[j], pts[(j + 1) % n])) {
        bad.add(i);
        bad.add(j);
      }
    }
  return [...bad].sort((a, b) => a - b);
}

/** Interior angle at each corner in degrees (for spotting mis-clicks: spikes under ~15°). */
export function cornerAngles(pts: Pt[]): number[] {
  const n = pts.length;
  return pts.map((p, i) => {
    const a = pts[(i + n - 1) % n];
    const b = pts[(i + 1) % n];
    const v1 = Math.atan2(a.y - p.y, a.x - p.x);
    const v2 = Math.atan2(b.y - p.y, b.x - p.x);
    let d = Math.abs(v1 - v2) * (180 / Math.PI);
    if (d > 180) d = 360 - d;
    return d;
  });
}
