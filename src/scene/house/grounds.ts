// Everything between the house and the road: lawn, drive, path, compound wall, gate, planting, footpath and street.
import * as THREE from 'three';
import { pointInPoly, polyDistance, segDist, type Pt } from '@/engine/geometry';
import { boxPoly, clearBox, edgeSide } from '@/house/geom';
import type { Box, HousePlan, HouseSite } from '@/house/types';
import { frontDoor, GROUND } from '@/house/nav';
import type { Standing } from './Items';
import { Mesher } from './mesher';

export type Grounds = {
  lawn: THREE.BufferGeometry;
  parts: Map<string, THREE.BufferGeometry>;
  items: Standing[];
  gate: number;
};

export function groundsOf(plan: HousePlan, site: HouseSite, street: boolean, canopy = street): Grounds {
  const m = new Mesher();
  const G = GROUND;
  const FP = plan.footprint;
  const poly = site.polygon;
  const items: Standing[] = [];
  const ways: Box[] = [];
  const gates: [number, number][] = [];

  const cars = plan.floors[0].rooms.filter((r) => r.kind === 'parking');
  if (cars.length) {
    const x0 = Math.min(...cars.map((r) => clearBox(r, plan).x0));
    const x1 = Math.max(...cars.map((r) => clearBox(r, plan).x1));
    m.quad('finish_pavers', [x0, 0, G + 0.02], [x1, 0, G + 0.02], [x1, FP.y0, -0.01], [x0, FP.y0, -0.01]);
    for (const x of [x0, x1]) m.bar('kerb', [x, 0, G + 0.03], [x, FP.y0, 0], 0.1, 0.08);
    ways.push({ x0, x1, y0: 0, y1: FP.y0 });
    gates.push([x0, x1]);
  }
  const door = frontDoor(plan);
  let gate = cars.length ? (gates[0][0] + gates[0][1]) / 2 : (FP.x0 + FP.x1) / 2;
  if (door && !door.viaCar) {
    const side = door.dir.x !== 0;
    const out = side ? (door.dir.x > 0 ? FP.x0 : FP.x1) : 0;
    const x = side ? out - door.dir.x * 0.75 : door.x;
    const half = 0.65;
    const end = side ? door.y + 0.75 : FP.y0;
    m.box('finish_pavers', x - half, x + half, 0, end, G, G + 0.03, { b: null });
    ways.push({ x0: x - half, x1: x + half, y0: 0, y1: end });
    gates.push([x - half - 0.05, x + half + 0.05]);
    gate = x;
    if (side) {
      const s = -door.dir.x;
      const b = (a: number, z: number) =>
        m.box(
          'granite',
          Math.min(out, out + s * a),
          Math.max(out, out + s * a),
          door.y - 0.8,
          door.y + 0.8,
          G,
          z,
        );
      b(0.62, -0.15);
      b(0.31, -0.02);
    } else {
      m.box('granite', x - 0.85, x + 0.85, FP.y0 - 0.7, FP.y0, G, -0.15);
      m.box('granite', x - 0.85, x + 0.85, FP.y0 - 0.35, FP.y0, -0.15, -0.02);
      // A slim canopy over the entrance.
      if (canopy) m.box('feature', x - 0.95, x + 0.95, FP.y0 - 1.0, FP.y0, 2.36, 2.46);
    }
  }
  // Plinth.
  m.box('trim', FP.x0 - 0.03, FP.x1 + 0.03, FP.y0 - 0.03, FP.y1 + 0.03, G, -0.15, { t: 'granite', b: null });

  // Compound wall, open at the gates.
  gates.sort((a, b) => a[0] - b[0]);
  const merged: [number, number][] = [];
  for (const g of gates) {
    const l = merged.at(-1);
    if (l && g[0] < l[1] + 0.5) l[1] = Math.max(l[1], g[1]);
    else merged.push([...g]);
  }
  const run = (a: Pt, b: Pt, h: number) => {
    if (Math.hypot(b.x - a.x, b.y - a.y) < 0.08) return;
    m.bar('boundary', [a.x, a.y, G + h / 2], [b.x, b.y, G + h / 2], 0.14, h);
    m.bar('granite', [a.x, a.y, G + h + 0.025], [b.x, b.y, G + h + 0.025], 0.2, 0.05);
  };
  const post = (x: number, y: number, h = 1.5) => {
    m.box('feature', x - 0.13, x + 0.13, y - 0.13, y + 0.13, G, G + h);
    m.box('granite', x - 0.16, x + 0.16, y - 0.16, y + 0.16, G + h, G + h + 0.05);
    m.box('lamp', x - 0.07, x + 0.07, y - 0.07, y + 0.07, G + h + 0.05, G + h + 0.19);
  };
  poly.forEach((a, i) => {
    const b = poly[(i + 1) % poly.length];
    const front = edgeSide(a, b) === 'front' && Math.abs(b.x - a.x) > 1e-3;
    if (!front) return run(a, b, 1.35);
    const [p, q] = a.x < b.x ? [a, b] : [b, a];
    const y = (x: number) => p.y + ((x - p.x) / (q.x - p.x)) * (q.y - p.y);
    let from = p.x;
    for (const [g0, g1] of merged) {
      if (g1 <= p.x || g0 >= q.x) continue;
      const lo = Math.max(p.x, g0 - 0.13);
      const hi = Math.min(q.x, g1 + 0.13);
      run({ x: from, y: y(from) }, { x: lo, y: y(lo) }, 1.05);
      post(lo, y(lo));
      post(hi, y(hi));
      // The gate stands open, folded back beside the drive.
      const leaf = Math.min(1.5, (hi - lo) / 2 - 0.1);
      for (const [x, s] of [
        [lo + 0.16, 1],
        [hi - 0.16, -1],
      ] as const) {
        const y0 = y(x) + 0.1;
        void s;
        for (const z of [0.12, 1.12]) m.bar('metal_dark', [x, y0, G + z], [x, y0 + leaf, G + z], 0.035);
        for (let k = 0; k <= 8; k++)
          m.bar('metal_dark', [x, y0 + (leaf * k) / 8, G + 0.12], [x, y0 + (leaf * k) / 8, G + 1.12], 0.02);
      }
      from = hi;
    }
    run({ x: from, y: y(from) }, { x: q.x, y: q.y }, 1.05);
  });

  // Planting: a tree wherever there is room for its crown, shrubs along the walls.
  const house = boxPoly(FP);
  const edges = (p: Pt) => Math.min(...poly.map((a, i) => segDist(p, a, poly[(i + 1) % poly.length])));
  const toHouse = (p: Pt) => polyDistance([p, p, p], house);
  const clearOfWays = (p: Pt, r: number) =>
    ways.every((b) => p.x < b.x0 - r || p.x > b.x1 + r || p.y < b.y0 - r || p.y > b.y1 + r);
  const X = poly.map((p) => p.x);
  const Y = poly.map((p) => p.y);
  const [bx0, bx1, by0, by1] = [Math.min(...X), Math.max(...X), Math.min(...Y), Math.max(...Y)];
  const trees: Pt[] = [];
  const tryAt = (step: number, k: string, wall: number, bound: number, gap: number, max: number) => {
    let n = 0;
    for (let y = by0 + bound; y <= by1 - bound + 1e-6 && n < max; y += step)
      for (let x = bx0 + bound; x <= bx1 - bound + 1e-6 && n < max; x += step) {
        const p = { x, y };
        if (
          !pointInPoly(p, poly) ||
          edges(p) < bound - 0.02 ||
          toHouse(p) < wall ||
          !clearOfWays(p, wall * 0.45)
        )
          continue;
        if (pointInPoly(p, house) || trees.some((t) => Math.hypot(t.x - x, t.y - y) < gap)) continue;
        trees.push(p);
        items.push({ p: { k, x, y, rot: ((x * 57 + y * 91) % 4) * 90 }, z: G });
        n++;
      }
  };
  tryAt(0.5, 'tree1', 2.0, 1.3, 4.2, 5);
  tryAt(0.5, 'tree2', 1.35, 0.9, 3.2, 5);
  tryAt(0.4, 'palm', 1.0, 0.6, 2.6, 4);
  tryAt(0.3, 'shrub', 0.6, 0.62, 1.25, 26);

  if (street) {
    const far = 70;
    m.quad(
      'earth',
      [-450, -450, G - 0.14],
      [450, -450, G - 0.14],
      [450, 450, G - 0.14],
      [-450, 450, G - 0.14],
    );
    const [a, b] = [bx0 - far, bx1 + far];
    m.box('finish_pavers', a, b, -1.7, 0, G - 0.12, G + 0.005, { b: null });
    m.box('kerb', a, b, -1.86, -1.7, G - 0.12, G + 0.03, { b: null });
    m.quad('asphalt', [a, -8.4, G - 0.1], [b, -8.4, G - 0.1], [b, -1.86, G - 0.1], [a, -1.86, G - 0.1]);
    m.box('kerb', a, b, -8.56, -8.4, G - 0.12, G + 0.03, { b: null });
    m.box('finish_pavers', a, b, -10.2, -8.56, G - 0.12, G + 0.005, { b: null });
    for (let x = a; x < b; x += 4)
      m.quad(
        'line',
        [x, -5.2, G - 0.094],
        [x + 1.8, -5.2, G - 0.094],
        [x + 1.8, -5.06, G - 0.094],
        [x, -5.06, G - 0.094],
      );
    for (const x of [bx0 - 1.2, bx1 + 11, bx0 - 14])
      items.push({ p: { k: 'street_lamp', x, y: -1.45, rot: 0 }, z: G });
    for (let i = 0; i < 7; i++)
      items.push({
        p: { k: 'tree1', x: bx0 - 26 + i * 10.5, y: -12.4 - (i % 2) * 1.6, rot: (i % 4) * 90 },
        z: G,
      });
    for (const x of [bx0 - 7, bx0 - 16, bx1 + 7, bx1 + 17])
      items.push({ p: { k: 'tree1', x, y: 4 + (Math.abs(x) % 3) * 2, rot: 90 }, z: G });
  }
  const lawn = new THREE.ShapeGeometry(new THREE.Shape(poly.map((p) => new THREE.Vector2(p.x, p.y))));
  lawn.rotateX(-Math.PI / 2);
  return { lawn, parts: m.done(), items, gate };
}
