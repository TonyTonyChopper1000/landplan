// Procedural Hyderabad-contemporary villa built from the plot's real setbacks and floors.
// Flat roof + parapet, stair headroom, rooftop tank, chajjas, projecting frames, plinth,
// framed recessed glazing, balconies with glass/MS railings, car porch, stone cladding,
// compound wall and gate. Palettes and elevations come from a seeded PRNG.
import type { Pt } from '@/engine/geometry';
import { footprint } from '@/engine/massing';
import type { Plot } from '@/engine/types';
import * as THREE from 'three';
import { SQYD } from '@/engine/geometry';
import { box, Buckets, cyl, normalise, planarUV, wallSeg } from '../kit/geom';
import type { SceneCtx } from '../kit/ctx';

export type VillaOpts = {
  floors: number;
  floorHeight: number;
  setbacks: boolean;
  premium: boolean;
  hero: boolean;
  rng: () => number;
  ghost?: boolean;
};

const PALETTES = [
  { plaster: 'plaster0', accent: 'accent0', trim: 'white', roof: 'roofSlate' },
  { plaster: 'plaster1', accent: 'accent1', trim: 'white', roof: 'roofClay' },
  { plaster: 'plaster2', accent: 'accent0', trim: 'accent1', roof: 'roofSlate' },
  { plaster: 'plaster3', accent: 'accent2', trim: 'white', roof: 'roofTerra' },
  { plaster: 'plaster4', accent: 'accent0', trim: 'plaster0', roof: 'roofSlate' },
  { plaster: 'plaster5', accent: 'accent3', trim: 'plaster0', roof: 'roofTerra' },
  { plaster: 'plaster6', accent: 'accent1', trim: 'white', roof: 'roofSlate' },
  { plaster: 'plaster7', accent: 'accent3', trim: 'white', roof: 'roofClay' },
  { plaster: 'plaster0', accent: 'accent2', trim: 'accent0', roof: 'roofClay' },
];
const CARS = ['car0', 'car1', 'car2', 'car3', 'car4', 'car0', 'car1'];
type RoofStyle = 'flat-solar' | 'flat-garden' | 'hip' | 'gable' | 'num';
/** Last palette per scene so neighbours along a street never share a colour scheme. */
const lastPal = new WeakMap<object, number>();

/** Local frame: u across the frontage (centred), v from the road edge into the plot. */
export function plotFrame(ctx: SceneCtx, p: Plot) {
  const r = p.rect;
  const cx = (r.x0 + r.x1) / 2;
  const P = (u: number, v: number): Pt => ctx.rot({ x: cx + u, y: p.row === -1 ? r.y0 + v : r.y1 - v });
  return { P, W: r.x1 - r.x0, D: r.y1 - r.y0, a: ctx.theta };
}

export function buildVilla(ctx: SceneCtx, B: Buckets, p: Plot, o: VillaOpts, base = 0.12) {
  const { P, W, D, a } = plotFrame(ctx, p);
  const f = footprint(p, o.setbacks);
  const side = Math.max(o.setbacks ? 1 : 0.6, f.sb.side);
  const front = Math.max(3, f.sb.front);
  const rear = Math.max(1, f.sb.rear);
  const fw = Math.max(4, W - 2 * side);
  const fd = Math.max(5, D - front - rear);
  const v0 = front;
  const vm = front + fd / 2;
  const fh = o.floorHeight;
  const pl = 0.45;
  const g0 = base + pl;
  const F = o.floors + 1;
  let pi = Math.floor(o.rng() * PALETTES.length);
  if (pi === lastPal.get(ctx)) pi = (pi + 1 + Math.floor(o.rng() * (PALETTES.length - 1))) % PALETTES.length;
  lastPal.set(ctx, pi);
  const pal = PALETTES[pi];
  // House design follows plot size: compact plots get narrow louvred fronts and flat solar roofs;
  // mid plots frame/cantilever elevations; large or premium plots wider glazing and pitched roofs.
  const sqyd = p.area / SQYD;
  const size: 'compact' | 'mid' | 'large' =
    sqyd < 280 || W < 10 ? 'compact' : sqyd < 380 && !o.premium ? 'mid' : 'large';
  const elev =
    size === 'compact'
      ? o.rng() > 0.4
        ? 'fins'
        : 'cantilever'
      : size === 'mid'
        ? o.rng() > 0.5
          ? 'frame'
          : 'cantilever'
        : o.rng() > 0.35
          ? 'frame'
          : 'cantilever';
  const rr = o.rng();
  const roofStyle: RoofStyle =
    size === 'compact'
      ? rr > 0.35
        ? 'flat-solar'
        : 'num'
      : size === 'mid'
        ? rr > 0.6
          ? 'flat-garden'
          : rr > 0.3
            ? 'flat-solar'
            : rr > 0.15
              ? 'num'
              : 'hip'
        : rr > 0.55
          ? 'hip'
          : rr > 0.3
            ? 'gable'
            : 'flat-garden';
  const porchLeft = o.rng() > 0.5 ? 1 : -1;
  const bx = (m: string, u: number, v: number, w: number, d: number, h: number, y0: number) =>
    B.add(m, box(P(u, v), w, d, h, y0, a));
  const lit = () => (o.rng() > 0.3 ? 'glass' : 'glassDark');

  if (o.ghost) {
    bx('ghost', 0, vm, fw, fd, F * fh, base);
    return;
  }

  // Plinth with a stone band.
  B.add('stone', planarUV(box(P(0, vm), fw + 0.3, fd + 0.3, pl, base, a), 1.2, 'x'));
  // Floors
  for (let i = 0; i < F; i++) {
    const y = g0 + i * fh;
    const upper = i > 0;
    let fv0 = v0;
    let fdd = fd;
    const cu = 0;
    const cw = fw;
    if (upper && elev === 'frame') {
      // Recessed front for a deep balcony inside the projecting frame.
      fv0 = v0 + 1.4;
      fdd = fd - 1.4;
    }
    if (upper && elev === 'cantilever' && i === 1) {
      // Upper floor cantilevers 1.2 m over the porch on half the width.
      bx(pal.plaster, porchLeft * fw * 0.25, v0 - 0.6, fw * 0.5, 1.2, fh, y);
      bx(pal.accent, porchLeft * fw * 0.25, v0 - 1.22, fw * 0.5 + 0.2, 0.06, fh + 0.05, y - 0.02);
      B.add(lit(), box(P(porchLeft * fw * 0.25, v0 - 1.25), fw * 0.5 - 0.8, 0.05, fh - 1.0, y + 0.5, a));
    }
    bx(pal.plaster, cu, fv0 + fdd / 2, cw, fdd, fh, y);
    // Floor band / slab edge
    bx(pal.trim, 0, v0 + fd / 2, fw + 0.12, fd + 0.12, 0.18, y + fh - 0.18);
    // Front windows with frames and chajjas
    const nWin = Math.max(1, Math.floor(fw / 3.6));
    for (let k = 0; k < nWin; k++) {
      const u = -fw / 2 + (fw / nWin) * (k + 0.5);
      if (!upper && k === (porchLeft > 0 ? nWin - 1 : 0) && nWin > 1) {
        // Main door: tall wood door + glazed side light.
        bx('wood', u - 0.3, fv0 - 0.04, 1.2, 0.08, 2.4, y);
        B.add(lit(), box(P(u + 0.65, fv0 - 0.04), 0.5, 0.06, 2.4, y, a));
        bx(pal.accent, u, fv0 - 0.5, 2.4, 1.0, 0.12, y + 2.6);
        continue;
      }
      const ww = Math.min(2.6, fw / nWin - 1);
      const wh = upper && elev === 'frame' ? fh - 0.8 : 1.6;
      const wy = y + (upper && elev === 'frame' ? 0.15 : 0.85);
      B.add(lit(), box(P(u, fv0 - 0.02), ww, 0.05, wh, wy, a));
      bx('accent0', u, fv0 - 0.08, ww + 0.16, 0.12, 0.08, wy - 0.08);
      bx('accent0', u, fv0 - 0.08, ww + 0.16, 0.12, 0.08, wy + wh);
      for (const s of [-1, 1]) bx('accent0', u + s * (ww / 2 + 0.04), fv0 - 0.08, 0.08, 0.12, wh, wy);
      if (!(upper && elev === 'frame')) bx(pal.trim, u, fv0 - 0.35, ww + 0.5, 0.7, 0.08, wy + wh + 0.18);
    }
    // Side windows
    for (const s of [-1, 1])
      for (let k = 0; k < Math.max(1, Math.floor(fd / 5)); k++) {
        const v = v0 + 1.5 + k * 5 + 1;
        if (v > v0 + fd - 1) continue;
        B.add(lit(), box(P(s * (fw / 2 + 0.01), v), 0.05, 1.2, 1.3, y + 0.95, a));
        bx(pal.trim, s * (fw / 2 + 0.3), v, 0.6, 1.6, 0.07, y + 2.35);
      }
    if (upper && elev === 'frame') {
      // Balcony slab + glass railing with MS top rail.
      bx(pal.trim, 0, v0 + 0.7, fw - 0.6, 1.4, 0.15, y);
      B.add('railGlass', box(P(0, v0 + 0.05), fw - 0.8, 0.04, 1.0, y + 0.15, a));
      bx('darkMetal', 0, v0 + 0.05, fw - 0.8, 0.06, 0.05, y + 1.15);
    }
    if (upper && elev === 'fins') {
      // Vertical timber louvres over half the front.
      for (let u = 0; u < fw * 0.45; u += 0.35)
        bx('wood', -porchLeft * (fw / 2 - 0.3 - u), v0 - 0.18, 0.08, 0.25, fh - 0.2, y + 0.1);
      bx(pal.trim, 0, v0 - 0.45, fw + 0.4, 0.9, 0.12, y + fh - 0.05);
    }
  }
  const top = g0 + F * fh;
  if (elev === 'frame' && F > 1) {
    // The projecting picture frame around the upper floors.
    const y = g0 + fh;
    const h = (F - 1) * fh;
    bx(pal.accent, 0, v0 - 0.15, fw + 0.3, 0.9, 0.35, top - 0.15);
    bx(pal.accent, 0, v0 - 0.15, fw + 0.3, 0.9, 0.3, y - 0.3);
    for (const s of [-1, 1]) bx(pal.accent, s * (fw / 2 - 0.05), v0 - 0.15, 0.4, 0.9, h + 0.2, y - 0.3);
  }
  // Stone-clad feature wall on the front.
  const cs = -porchLeft;
  B.add(
    'stone',
    planarUV(box(P(cs * (fw / 2 - 0.45), v0 - 0.2), 0.9, 0.45, top - base + 0.6, base, a), 1.2, 'x'),
  );
  // Roof.
  // Local helper: place a geometry built in the plot frame (x = u, y = up, z = +v) at (u, v, y0).
  const vdir = (() => {
    const a0 = P(0, 0);
    const a1 = P(0, 1);
    return { x: a1.x - a0.x, y: a1.y - a0.y };
  })();
  // Local +z after rotateY(a) points to world (sin a, -cos a); flip when that is not +v.
  const zs = Math.sin(a) * vdir.x - Math.cos(a) * vdir.y > 0 ? 1 : -1;
  const place = (m: string, g: THREE.BufferGeometry, u: number, v: number, y0: number) => {
    if (zs < 0) g.rotateY(Math.PI); // geometries are symmetric in x, so this mirrors z without flipping winding
    g.translate(0, y0, 0);
    g.rotateY(a);
    const q = P(u, v);
    g.translate(q.x, 0, -q.y);
    B.add(m, normalise(g));
  };
  const ov = 0.55;
  if (roofStyle === 'hip' || roofStyle === 'gable' || roofStyle === 'num') {
    // Slab edge + fascia, then the pitched roof over the whole footprint.
    bx(pal.trim, 0, vm, fw + ov * 2, fd + ov * 2, 0.18, top - 0.05);
    const rh = Math.min(3.2, Math.max(1.8, fw * 0.24));
    if (roofStyle === 'hip') {
      const g = new THREE.ConeGeometry(1, rh, 4, 1);
      g.rotateY(Math.PI / 4);
      g.scale((fw / 2 + ov) * Math.SQRT2, 1, (fd / 2 + ov) * Math.SQRT2);
      g.translate(0, rh / 2, 0);
      place(pal.roof, g, 0, vm, top + 0.12);
    } else if (roofStyle === 'gable') {
      // Ridge runs front to back, gable end faces the street with a glazed infill.
      const sh = new THREE.Shape([
        new THREE.Vector2(-fw / 2 - ov, 0),
        new THREE.Vector2(fw / 2 + ov, 0),
        new THREE.Vector2(0, rh),
      ]);
      const g = new THREE.ExtrudeGeometry(sh, { depth: fd + ov * 2, bevelEnabled: false });
      g.translate(0, 0, -(fd + ov * 2) / 2);
      place(pal.roof, g, 0, vm, top + 0.12);
      const inner = new THREE.Shape([
        new THREE.Vector2(-fw / 2 + 0.2, 0),
        new THREE.Vector2(fw / 2 - 0.2, 0),
        new THREE.Vector2(0, rh - 0.35),
      ]);
      const gi = new THREE.ExtrudeGeometry(inner, { depth: 0.1, bevelEnabled: false });
      gi.translate(0, 0, -0.05);
      place(lit(), gi, 0, v0 + 0.15, top + 0.12);
    } else {
      // Mono-pitch: a single sloped slab rising to the rear, with a clerestory band.
      const g = new THREE.BoxGeometry(fw + ov * 2, 0.22, Math.hypot(fd + ov * 2, rh * 0.6));
      g.rotateX(-Math.atan2(rh * 0.6, fd + ov * 2));
      g.translate(0, rh * 0.3 + 0.2, 0);
      place(pal.roof, g, 0, vm, top);
      bx(lit(), 0, v0 + fd - 0.05, fw - 0.6, 0.05, rh * 0.5, top + 0.1);
      for (const sx of [-1, 1])
        bx(pal.plaster, sx * (fw / 2 - 0.1), vm + fd * 0.1, 0.2, fd * 0.8, rh * 0.45, top);
    }
  } else {
    // Flat roof: parapet, stair headroom; tanks are small, light and tucked behind the headroom.
    const ph = 1.0;
    const corners = [P(-fw / 2, v0), P(fw / 2, v0), P(fw / 2, v0 + fd), P(-fw / 2, v0 + fd)];
    for (let i = 0; i < 4; i++) {
      B.add(pal.plaster, wallSeg(corners[i], corners[(i + 1) % 4], 0.18, ph, top));
      B.add(pal.trim, wallSeg(corners[i], corners[(i + 1) % 4], 0.3, 0.08, top + ph));
    }
    bx('concrete', 0, vm, fw + 0.2, fd + 0.2, 0.1, top - 0.05);
    const hu = porchLeft * (fw / 2 - 1.7);
    const hv = v0 + fd - 2.2;
    bx(pal.plaster, hu, hv, 3.2, 4.2, 2.6, top);
    bx(pal.trim, hu, hv, 3.6, 4.6, 0.15, top + 2.6);
    B.add('glassDark', box(P(hu, hv - 2.12), 0.9, 0.05, 2.1, top, a));
    B.add('tank', cyl(P(hu - porchLeft * 2.3, hv + 1.2), 0.42, 0.42, 0.85, top, 12));
    if (roofStyle === 'flat-solar') {
      // Solar array on rails, tilted to the south-ish, in rows over the free roof.
      const rows = Math.max(1, Math.floor((fd - 5.5) / 2.2));
      const pw = Math.max(1.6, fw - 4.2);
      for (let k = 0; k < rows; k++) {
        const v = v0 + 1.4 + k * 2.2;
        const g = new THREE.BoxGeometry(pw, 0.05, 1.6);
        g.rotateX(-0.28);
        g.translate(0, 0.55, 0);
        place('solar', g, -porchLeft * 1.6, v, top);
        bx('steel', -porchLeft * 1.6, v, pw, 0.08, 0.35, top);
      }
    } else {
      // Terrace garden: lawn, planters and a pergola.
      const gw = Math.max(1.5, fw - 4.4);
      bx('lawn', -porchLeft * 1.7, v0 + (fd - 4.5) / 2 + 0.4, gw, Math.max(1.5, fd - 5.4), 0.06, top);
      for (const s2 of [-1, 1])
        bx('shrub', -porchLeft * 1.7 + s2 * (gw / 2 - 0.3), v0 + 1.2, 0.5, 1.6, 0.7, top);
      const pu = -porchLeft * fw * 0.2;
      for (let k = -2; k <= 2; k++) bx('wood', pu + k * 0.6, v0 + 2.5, 0.12, 3.6, 0.18, top + 2.6);
      for (const [s2, t] of [
        [-1, 0.9],
        [1, 0.9],
        [-1, 4.1],
        [1, 4.1],
      ])
        bx('darkMetal', pu + s2 * 1.3, v0 + t, 0.12, 0.12, 2.6, top);
    }
  }
  // Car porch over the driveway.
  const pu = porchLeft * (fw / 2 - 1.8);
  const pd = Math.min(front - 0.4, 5.4);
  if (elev !== 'cantilever') {
    bx(pal.trim, pu, v0 - pd / 2, 3.6, pd, 0.22, g0 + 2.75);
    bx(pal.accent, pu, v0 - pd / 2, 3.7, pd + 0.05, 0.08, g0 + 2.97);
    for (const s of [-1, 1]) bx('darkMetal', pu + s * 1.6, v0 - pd + 0.25, 0.16, 0.16, 2.75 + pl, base);
  }
  // Driveway, front lawn and compound wall with gate.
  bx('paver', pu, front / 2, 3.2, front, 0.05, base);
  const lw = fw - 4;
  if (lw > 1) bx('lawn', -porchLeft * (fw / 2 - lw / 2 - 0.3), front / 2 + 0.3, lw, front - 1.2, 0.04, base);
  const half = W / 2 - 0.1;
  const gateL = pu - 1.7;
  const gateR = pu + 1.7;
  // Front wall in two pieces either side of the gate, low with an MS grill on top.
  for (const [u0, u1] of [
    [-half, gateL],
    [gateR, half],
  ] as [number, number][]) {
    if (u1 - u0 < 0.3) continue;
    B.add('wall', wallSeg(P(u0, 0.15), P(u1, 0.15), 0.2, 1.0, base));
    B.add('darkMetal', wallSeg(P(u0, 0.15), P(u1, 0.15), 0.05, 0.05, base + 1.6));
    B.add(pal.accent, wallSeg(P(u0, 0.15), P(u1, 0.15), 0.26, 0.08, base + 1.0));
  }
  for (const u of [gateL, gateR]) bx('pillar', u, 0.15, 0.4, 0.4, 1.8, base);
  bx('darkMetal', pu, 0.15, 3.0, 0.06, 1.4, base + 0.1);
  for (const s of [-1, 1]) B.add('wall', wallSeg(P(s * half, 0.15), P(s * half, D - 0.15), 0.18, 1.6, base));
  B.add('wall', wallSeg(P(-half, D - 0.15), P(half, D - 0.15), 0.18, 1.6, base));
  // Porch / gate lights and a tree or two in the front lawn.
  ctx.lamps.push({ p: P(pu, v0 - pd + 0.4), h: g0 + 2.6, arm: 0, angle: 0 });
  // Setback landscaping: a front-yard tree, side hedges, a flower bed and a rear lawn.
  const tk = o.rng();
  ctx.trees.push({
    p: P(-porchLeft * (fw / 2 - 1.0), Math.min(1.6, front * 0.4)),
    kind: tk > 0.75 ? 'palm' : tk > 0.4 ? 'mango' : tk > 0.15 ? 'neem' : 'jacaranda',
    s: tk > 0.75 ? 0.42 : 0.32 + o.rng() * 0.1,
  });
  if (side >= 0.9) bx('shrub', -porchLeft * (W / 2 - 0.55), D / 2, 0.6, D - 1.2, 0.9, base);
  bx('flowers', -porchLeft * (W / 4), 0.6, Math.max(0.8, W / 2 - 1.2), 0.45, 0.3, base);
  if (rear >= 1.5) bx('lawn', 0, D - rear / 2, W - 0.6, rear - 0.4, 0.05, base);
  // A parked car on the driveway for most homes.
  if (front >= 4 && o.rng() > 0.2) {
    const cm = CARS[Math.floor(o.rng() * CARS.length)];
    const cv = Math.min(front - 2.4, 2.6);
    const cy = base + 0.05;
    bx(cm, pu, cv, 1.76, 4.3, 0.62, cy + 0.32);
    bx(cm, pu, cv + 0.25, 1.6, 2.2, 0.5, cy + 0.94);
    B.add('glassDark', box(P(pu, cv + 0.25), 1.64, 2.0, 0.42, cy + 0.98, a));
    for (const [su, sv] of [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ])
      bx('tyre', pu + su * 0.78, cv + sv * 1.35, 0.24, 0.66, 0.66, cy);
  }
  if (o.hero) {
    ctx.trees.push({ p: P(-porchLeft * (fw / 2 - 3.2), 1.6), kind: 'palm', s: 0.5 });
    bx('flowers', -porchLeft * (fw / 2 - 2), 0.8, Math.max(1, lw - 1), 0.6, 0.35, base);
    ctx.lamps.push(
      { p: P(gateL, 0.15), h: base + 1.9, arm: 0, angle: 0 },
      { p: P(gateR, 0.15), h: base + 1.9, arm: 0, angle: 0 },
    );
  }
}
