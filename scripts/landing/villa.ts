// The homepage house: a jaali-screened upper floor over glass rooms, an open court with a tree, and ghat steps to water.
// It is a picture for the homepage, not a plan from the house planner. Plan metres: x along the water, y inland, z up.
import * as THREE from 'three';
import type { Standing } from '../../src/scene/house/Items';
import type { Lamp } from '../../src/scene/house/light';
import { Mesher } from '../../src/scene/house/mesher';

export const VILLA = {
  x0: -10.6,
  x1: 13.4,
  top: 7.3,
  water: -1.02,
  upper: { x0: 1.6, x1: 13.4, z0: 3.62, z1: 6.7 },
};

export function villa() {
  const m = new Mesher();
  const F = 3.2; // ceiling of the ground floor
  const U = VILLA.upper;

  // Plinth, terrace and ghat steps into the water.
  m.box('granite', -15, 17, -2.6, 16, -1.5, -0.02);
  for (let i = 0; i < 6; i++)
    m.box('granite', -7.5, 5.5, -2.6 - (i + 1) * 0.6, -2.6 - i * 0.6, -1.7, -0.16 - i * 0.13);
  m.box('finish_grey', -9.6, 11.8, 0, 10, -0.02, 0.0);

  // Ground floor: living pavilion, open court, dining and kitchen.
  m.box('facade', -9.6, -9.3, 0.2, 9, 0, F);
  m.box('wall', -9.3, -2.6, 7.2, 7.4, 0, F);
  m.box('feature', -9.3, -6.6, 7.12, 7.2, 0, F);
  m.box('facade', -2.7, -2.4, 3.4, 9, 0, F);
  m.box('facade', 1.6, 1.9, 2.6, 9, 0, F);
  m.box('wall', 1.9, 9, 7.2, 7.4, 0, F);
  m.box('feature', 5, 9, 7.1, 7.2, 0, F);
  m.box('boundary', 8.9, 9.5, -0.6, 9, 0, F); // the long stone wall that carries the upper floor
  m.box('wall', -2.4, 1.6, 9, 9.2, 0, 6.4); // court end wall
  // Glazing.
  const glaze = (x0: number, x1: number, y: number, z0: number, z1: number, n: number) => {
    m.box('glass', x0, x1, y, y + 0.03, z0, z1);
    for (let i = 0; i <= n; i++) {
      const x = x0 + ((x1 - x0) * i) / n;
      m.box('frame', x - 0.035, x + 0.035, y - 0.03, y + 0.06, z0, z1);
    }
    m.box('frame', x0, x1, y - 0.03, y + 0.06, z1 - 0.07, z1);
    m.box('frame', x0, x1, y - 0.03, y + 0.06, z0, z0 + 0.06);
  };
  glaze(-9.3, -2.7, 1.5, 0, F, 5);
  glaze(1.9, 8.9, 1.5, 0, F, 5);

  // Slabs: thin, deep eaves, teak underneath. The court stays open to the sky.
  const slab = (x0: number, x1: number, y0: number, y1: number, z: number, t = 0.34) => {
    m.box('facade', x0, x1, y0, y1, z, z + t, { b: 'feature' });
    m.box('trim', x0 - 0.02, x1 + 0.02, y0 - 0.02, y1, z + t, z + t + 0.05);
  };
  slab(VILLA.x0, -2.4, -0.9, 9.4, F);
  slab(-2.4, 1.6, 6.6, 9.4, F);
  slab(1.2, U.x1, -0.9, 9.4, F, 0.42);
  m.box('facade', -2.4, 1.6, -0.9, -0.55, F, F + 0.34, { b: 'feature' }); // beam across the court

  // Upper floor: a lit room behind a stone screen, reaching past the wall below.
  m.box('wall', U.x0, U.x1 - 0.2, 5.4, 5.6, U.z0, U.z1);
  m.box('feature', 9.2, U.x1 - 0.2, 5.3, 5.4, U.z0, U.z1);
  m.box('facade', U.x0, U.x0 + 0.24, -0.5, 9, U.z0, U.z1);
  m.box('facade', U.x1 - 0.24, U.x1, -0.75, 9, U.z0, U.z1);
  m.box('finish_oak', U.x0, U.x1, 0.3, 5.4, U.z0, U.z0 + 0.02);
  glaze(U.x0 + 0.24, U.x1 - 0.24, 0.75, U.z0, U.z1, 7);
  slab(U.x0 - 0.6, U.x1 + 0.5, -1.3, 9.2, U.z1, 0.3);

  // Roof terrace over the living pavilion, with a teak pergola.
  m.box('finish_grey', VILLA.x0, -2.4, -0.9, 9.4, F + 0.39, F + 0.4);
  m.box('railglass', VILLA.x0 + 0.1, -2.5, -0.8, -0.77, F + 0.4, F + 1.4);
  m.box('metal_dark', VILLA.x0 + 0.1, -2.5, -0.82, -0.75, F + 1.4, F + 1.45);
  for (const x of [-7.6, -3.1]) m.box('frame', x, x + 0.12, 1.2, 1.32, F + 0.4, 6.2);
  for (const x of [-7.6, -3.1]) m.box('frame', x, x + 0.12, 6, 6.12, F + 0.4, 6.2);
  m.box('frame', -7.9, -2.7, 1.15, 1.35, 6.2, 6.36);
  m.box('frame', -7.9, -2.7, 5.95, 6.15, 6.2, 6.36);
  for (let x = -7.8; x < -2.7; x += 0.34) m.box('feature', x, x + 0.08, 0.5, 6.8, 6.36, 6.52);
  m.box('wall', -7.6, -2.5, 6.9, 7.1, F + 0.4, 6.2);

  // The court: planter and tree.
  m.box('trim', -1.6, 0.8, 2.6, 5, 0, 0.45, { t: 'grass' });

  const parts = m.done();
  return parts;
}

/** One stone tile of the screen: an eight-point star opening with small diamonds between. */
export function jaaliTile(s: number, t = 0.07) {
  const shape = new THREE.Shape();
  const h = s / 2;
  shape.moveTo(-h, -h).lineTo(h, -h).lineTo(h, h).lineTo(-h, h).closePath();
  const star = new THREE.Path();
  const [R, r] = [s * 0.455, s * 0.335];
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const q = i % 2 ? r : R;
    const [x, y] = [Math.cos(a) * q, Math.sin(a) * q];
    if (i) star.lineTo(x, y);
    else star.moveTo(x, y);
  }
  star.closePath();
  shape.holes.push(star);
  return new THREE.ExtrudeGeometry(shape, { depth: t, bevelEnabled: false });
}
export function jaaliSpots(s: number): [number, number][] {
  const U = VILLA.upper;
  const [a, b] = [5.0, U.x1 - 0.24];
  const nx = Math.round((b - a) / s);
  const nz = Math.round((U.z1 - U.z0) / s);
  const out: [number, number][] = [];
  for (let i = 0; i < nx; i++)
    for (let k = 0; k < nz; k++)
      out.push([a + (i + 0.5) * ((b - a) / nx), U.z0 + (k + 0.5) * ((U.z1 - U.z0) / nz)]);
  return out;
}

const F0 = 0;
const at = (k: string, x: number, y: number, rot = 0, z = F0): Standing => ({ p: { k, x, y, rot }, z });
export const FURNITURE: Standing[] = [
  at('rug', -6, 4.2),
  at('sofa3', -6, 5.6),
  at('armchair', -8.2, 4, 90),
  at('armchair', -3.9, 4, 270),
  at('coffee_table', -6, 4),
  at('floor_lamp', -8.6, 6.2),
  at('plant_tall', -3.3, 6.3),
  at('art_wide', -5, 7.1, 0, F0),
  at('dining6', 4.1, 4.1),
  at('sideboard', 3.6, 6.8),
  at('plant_tall', 2.5, 6.4),
  at('bookshelf', 7, 6.8),
  at('armchair', 7.4, 3.6, 270),
  at('floor_lamp', 8.3, 5),
  at('bed_king', 3.4, 4, 0, 3.64),
  at('plant_tall', 2.4, 1.4, 0, 3.64),
  at('sofa2', 8, 4.6, 0, 3.64),
  at('floor_lamp', 10, 4.6, 0, 3.64),
  at('garden_table', -5.3, 3, 0, 3.6),
  at('garden_chair', -6.3, 3, 90, 3.6),
  at('garden_chair', -4.3, 3, 270, 3.6),
  at('planter', -9.8, 0, 0, 3.6),
  at('planter', -8.4, 0, 0, 3.6),
  at('planter', -3.4, 0, 0, 3.6),
];
export const COURT: Standing[] = [at('tree1', 0, 0)];
export const PLANTS: Standing[] = [
  at('tree2', -12.8, 4, 90, -0.05),
  at('tree1', -14.2, 9, 0, -0.05),
  at('tree1', 15.4, 6.5, 180, -0.05),
  at('palm', 14.6, 1.6, 0, -0.05),
  at('palm', -11.9, 0.2, 90, -0.05),
  at('palm', 10.9, 2.4, 0, -0.05),
  ...[10.2, 11.4, 12.5, 13.7, 15].map((x, i) => at('shrub', x, -1.5 + (i % 2) * 0.5, i * 90, -0.05)),
  ...[-14.2, -13, -11.9, -10.8].map((x, i) => at('shrub', x, -1.6 + (i % 2) * 0.5, i * 90, -0.05)),
];

const lamp = (x: number, y: number, z: number, reach: number, power: number): Lamp => ({
  at: [x, z, -y],
  reach,
  power,
});
export const LAMPS: Lamp[] = [
  lamp(-7.8, 4, 2.5, 8, 11),
  lamp(-4.4, 4, 2.5, 8, 11),
  lamp(3.6, 4, 2.4, 8, 11),
  lamp(7, 4.2, 2.4, 8, 11),
  lamp(3.4, 3, 5.9, 8, 11),
  lamp(7, 3, 5.6, 8, 14),
  lamp(11, 3, 5.6, 8, 14),
  lamp(-0.4, 7, 2.4, 9, 12),
  lamp(-0.4, 1.6, 0.6, 7, 7),
  lamp(-5.2, 4, 5.7, 7, 6),
  lamp(-6, -0.2, 2.2, 6, 3),
  lamp(5, -0.2, 2.2, 6, 3),
  lamp(11.3, 1, 2.2, 7, 6),
];
