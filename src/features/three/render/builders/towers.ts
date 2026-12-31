// Gated apartments: towers built floor by floor from params.towers and the engine's tower placement.
// Every floor gets a slab edge, a window per flat bay on both long faces and balconies on the corner
// flats, so the flat mix you set (e.g. 2 × 3 BHK + 3 × 2 BHK) reads on the facade.
import * as THREE from 'three';
import { placeTowers, type Tower } from '@/engine/towers';
import type { Pt } from '@/engine/geometry';
import { offsetRegion } from '@/engine/clip';
import { box, Buckets, flatRegion, planarUV } from '../kit/geom';
import { shadeTree, type SceneCtx } from '../kit/ctx';
import type { Mats } from '../kit/materials';
import { buildPads } from './pads';
import type { TypeBuild } from './types';

const PLASTER = ['plaster0', 'plaster2', 'plaster7', 'plaster3'];

function frame(t: Tower) {
  const a = (t.theta * Math.PI) / 180;
  const u = { x: Math.cos(a), y: Math.sin(a) };
  const v = { x: -u.y, y: u.x };
  /** Local (along, across) → world. */
  const P = (x: number, y: number): Pt => ({
    x: t.centre.x + u.x * x + v.x * y,
    y: t.centre.y + u.y * x + v.y * y,
  });
  return { P, a, u, v };
}

function tower(ctx: SceneCtx, B: Buckets, t: Tower, i: number, floorHeight: number, base: number) {
  const { P, a } = frame(t);
  const { w, d } = t;
  const plaster = PLASTER[i % PLASTER.length];
  const accent = i % 2 ? 'accent1' : 'accent0';
  const bx = (m: string, x: number, y: number, bw: number, bd: number, h: number, y0: number) =>
    B.add(m, box(P(x, y), bw, bd, h, y0, a));
  const lobby = 5;
  // Podium plinth and a glazed double-height lobby with an entrance canopy.
  B.add('stone', planarUV(box(P(0, 0), w + 1.2, d + 1.2, base, 0, a), 1.2, 'x'));
  bx('plaster6', 0, 0, w, d, lobby, base);
  bx('glass', 0, -d / 2 - 0.02, w * 0.6, 0.06, lobby - 0.8, base + 0.3);
  bx(accent, 0, -d / 2 - 2.2, 9, 4.4, 0.35, base + lobby - 0.6);
  for (const s of [-1, 1]) bx('darkMetal', s * 4.2, -d / 2 - 4, 0.25, 0.25, lobby - 0.6, base);
  // Tower body: one core box, then per-floor slab edges, windows and balconies on top of it.
  const y0 = base + lobby;
  // Flats on floors 1 to N above the lobby, matching the unit numbers (A-101 … A-4005).
  const H = t.floors * floorHeight;
  bx(plaster, 0, 0, w, d, H, y0);
  for (let f = 0; f < t.floors; f++) {
    const y = y0 + f * floorHeight;
    bx('white', 0, 0, w + 0.5, d + 0.5, 0.22, y);
    let x = -w / 2;
    t.bays.forEach((bay, k) => {
      const cx = x + bay.width / 2;
      x += bay.width;
      const corner = k === 0 || k === t.bays.length - 1;
      for (const s of [-1, 1]) {
        // Window band per flat, slightly proud of the wall.
        B.add(
          f % 3 === k % 3 ? 'glass' : 'glassDark',
          box(P(cx, s * (d / 2 + 0.03)), bay.width * 0.62, 0.06, floorHeight * 0.58, y + 0.75, a),
        );
        if (corner) {
          // Corner (largest) flats get a cantilevered balcony with a glass railing.
          bx('white', cx, s * (d / 2 + 0.9), bay.width * 0.7, 1.8, 0.16, y + 0.22);
          B.add('railGlass', box(P(cx, s * (d / 2 + 1.75)), bay.width * 0.7, 0.04, 1.0, y + 0.38, a));
        }
      }
      // Party wall fin between flats.
      if (k < t.bays.length - 1)
        for (const s of [-1, 1]) bx(accent, x, s * (d / 2 + 0.25), 0.3, 0.5, floorHeight, y);
    });
    // End walls: a vertical strip of windows.
    for (const s of [-1, 1])
      B.add(
        f % 2 ? 'glassDark' : 'glass',
        box(P(s * (w / 2 + 0.03), 0), 0.06, d * 0.35, floorHeight * 0.55, y + 0.8, a),
      );
  }
  // Roof: parapet, lift machine room, water tank and a crown frame.
  const top = y0 + H;
  bx('white', 0, 0, w + 0.6, d + 0.6, 0.3, top);
  for (const [x, y, bw, bd] of [
    [0, -d / 2, w, 0.25],
    [0, d / 2, w, 0.25],
    [-w / 2, 0, 0.25, d],
    [w / 2, 0, 0.25, d],
  ] as const)
    bx(plaster, x, y, bw, bd, 1.2, top + 0.3);
  bx('concrete', 0, 0, 10, 8, 4, top + 0.3);
  bx('tank', 7, 0, 5, 5, 2.2, top + 0.3);
  bx(accent, 0, 0, w * 0.5, 0.6, 5, top + 0.3);
  // A label floating above the crown.
  ctx.labels.push({ text: t.name, p: t.centre, h: top + 10, size: Math.max(3, w / 9), kind: 'garden' });
  ctx.blockers.push({ p: t.centre, r: Math.hypot(w, d) / 2 + 4 });
  // Driveway loop around the tower and a ring of shade trees outside it.
  const ring: Pt[] = [
    P(-w / 2 - 7, -d / 2 - 7),
    P(w / 2 + 7, -d / 2 - 7),
    P(w / 2 + 7, d / 2 + 7),
    P(-w / 2 - 7, d / 2 + 7),
  ];
  const inner: Pt[] = [
    P(-w / 2 - 1, -d / 2 - 1),
    P(w / 2 + 1, -d / 2 - 1),
    P(w / 2 + 1, d / 2 + 1),
    P(-w / 2 - 1, d / 2 + 1),
  ];
  const drive = flatRegion([ring, [...inner].reverse()], 0.06);
  if (drive) B.add('paver', planarUV(drive, 2.5));
  for (let k = 0; k < 4; k++) {
    const p0 = ring[k];
    const p1 = ring[(k + 1) % 4];
    const L = Math.hypot(p1.x - p0.x, p1.y - p0.y);
    for (let s = 5; s < L - 3; s += 9) {
      const q = { x: p0.x + ((p1.x - p0.x) * s) / L, y: p0.y + ((p1.y - p0.y) * s) / L };
      const out = { x: q.x - t.centre.x, y: q.y - t.centre.y };
      const n = Math.hypot(out.x, out.y) || 1;
      ctx.trees.push({
        p: { x: q.x + (out.x / n) * 3, y: q.y + (out.y / n) * 3 },
        kind: shadeTree(ctx.rng),
        s: 0.7 + ctx.rng() * 0.3,
      });
    }
  }
}

export function buildApartments(ctx: SceneCtx, B: Buckets, mats: Mats): TypeBuild {
  const L = ctx.layout;
  const spec = L.params.towers;
  // Landscaped blocks under and around the towers.
  for (const b of L.blocks) {
    if (b.use !== 'plots') continue;
    const g = flatRegion(offsetRegion(b.region, -0.4), 0.05);
    if (g) B.add('lawn', planarUV(g, 24));
  }
  const towers = placeTowers(L, spec);
  towers.forEach((t, i) => tower(ctx, B, t, i, spec.floorHeight, 0.9));
  const pads = buildPads([], mats.pad, 0.05, 0.12, 0);
  return { pads, padColour: new THREE.Color('#9db07a') };
}
