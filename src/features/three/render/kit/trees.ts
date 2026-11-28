// Instanced trees with vertex-shader wind sway, and instanced street lamps with night glow.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { mulberry32 } from '@/engine/prng';
import { normalise } from './geom';
import { shared, type Mats } from './materials';
import type { Lamp, TreeKind, TreeSpot } from './ctx';
import type { Textures } from './textures';

function swayMaterial(base: THREE.MeshStandardMaterial, amount: number): THREE.MeshStandardMaterial {
  const m = base.clone();
  m.onBeforeCompile = (s) => {
    s.uniforms.uTime = shared.time;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vec3 ip = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
        #else
          vec3 ip = vec3(0.0);
        #endif
        float bend = max(0.0, position.y - 1.5) * ${amount.toFixed(3)};
        float ph = ip.x * 0.11 + ip.z * 0.07;
        transformed.x += sin(uTime * 1.3 + ph) * bend;
        transformed.z += cos(uTime * 1.1 + ph * 1.3) * bend * 0.6;`,
      );
  };
  m.customProgramCacheKey = () => `sway${amount}`;
  return m;
}

/** Lumpy foliage clump: an icosphere pushed in and out by a cheap 3D noise so crowns read as leaf masses. */
const blob = (r: number, x: number, y: number, z: number, detail = 1, seed = 0) => {
  const g = new THREE.IcosahedronGeometry(r, detail);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const vx = p.getX(i);
    const vy = p.getY(i);
    const vz = p.getZ(i);
    const n = Math.sin(vx * 2.1 + seed) * Math.cos(vy * 1.7 - seed * 0.7) * Math.sin(vz * 2.3 + seed * 1.3);
    const k = 1 + n * 0.22 - (vy < 0 ? 0.12 * (-vy / r) : 0);
    p.setXYZ(i, vx * k, vy * k * (vy < 0 ? 0.75 : 1), vz * k);
  }
  g.translate(x, y, z);
  return normalise(g);
};

/** Foliage palettes per species (sRGB). Flowering trees keep green blobs so they read as trees in bloom. */
const PALETTE: Record<TreeKind, [string, number][]> = {
  neem: [['#3d6a2b', 3], ['#4a7832', 2], ['#33592a', 2]],
  rain: [['#4b7633', 3], ['#5a8439', 2], ['#3f6a2d', 2]],
  mango: [['#2c5524', 3], ['#36632a', 2], ['#28491f', 2]],
  teak: [['#5a7a33', 2], ['#6a8740', 1]],
  sanders: [['#40652d', 1]],
  gulmohar: [['#c4482e', 3], ['#d25a33', 1], ['#4a7531', 2]],
  jacaranda: [['#8670bd', 3], ['#977fca', 1], ['#4c7834', 2]],
  palm: [['#4a7a32', 1]],
  coconut: [['#557f35', 1]],
};

/** Bake a per-vertex colour: species palette per clump, darker underneath and inside (fake crown occlusion). */
function paint(g: THREE.BufferGeometry, base: THREE.Color, lo: number, hi: number, cx = 0, cz = 0, rad = 3) {
  const p = g.attributes.position;
  const col = new Float32Array(p.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const h = Math.max(0, Math.min(1, (p.getY(i) - lo) / Math.max(0.01, hi - lo)));
    const out = Math.min(1, Math.hypot(p.getX(i) - cx, p.getZ(i) - cz) / rad);
    const k = 0.5 + 0.55 * h + 0.2 * out;
    c.copy(base).multiplyScalar(k);
    col[i * 3] = c.r;
    col[i * 3 + 1] = c.g;
    col[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

function pick(kind: TreeKind, r: number): THREE.Color {
  const list = PALETTE[kind];
  const total = list.reduce((s, [, w]) => s + w, 0);
  let x = r * total;
  for (const [c, w] of list) if ((x -= w) <= 0) return new THREE.Color(c);
  return new THREE.Color(list[0][0]);
}

function canopy(kind: TreeKind): THREE.BufferGeometry {
  // Clump layout: [radius, x, y, z]. More, smaller clumps than a lollipop.
  let spec: [number, number, number, number][];
  let squash = 1;
  if (kind === 'teak') spec = [[1.5, 0, 7.4, 0], [1.2, 0.5, 9.0, 0.2], [1.1, -0.6, 6.3, -0.3], [1.0, 0.2, 8.2, -0.8], [0.9, -0.4, 9.6, 0.5]];
  else if (kind === 'sanders') spec = [[1.2, 0, 3.6, 0], [0.95, 0.5, 4.4, 0.3], [0.8, -0.5, 4.0, -0.4]];
  else if (kind === 'mango') spec = [[2.4, 0, 4.3, 0], [1.9, 1.5, 4.6, 0.6], [1.9, -1.4, 4.4, -0.7], [1.7, 0.2, 5.7, -0.4], [1.5, -0.8, 5.4, 1.2], [1.5, 1.0, 3.6, -1.3], [1.3, 0.3, 6.4, 0.6]];
  else if (kind === 'gulmohar' || kind === 'rain') {
    // Wide umbrella crown.
    squash = 0.55;
    spec = [[3.3, 0, 9.5, 0], [2.5, 2.4, 9.1, 1.0], [2.5, -2.3, 9.2, -0.9], [2.1, 0.6, 10.3, -1.9], [2.2, -0.9, 9.0, 2.2], [1.9, 3.2, 8.8, -1.6], [1.8, -3.1, 8.9, 1.5]];
  } else if (kind === 'jacaranda') spec = [[2.4, 0, 7.4, 0], [1.9, 1.7, 7.0, 0.8], [1.9, -1.6, 7.1, -0.6], [1.6, 0.2, 8.6, -0.5], [1.5, -0.6, 8.3, 1.3], [1.4, 1.2, 6.4, -1.4]];
  else spec = [[2.2, 0, 6.5, 0], [1.9, 1.6, 6.1, 0.9], [1.9, -1.5, 6.4, -0.8], [1.7, 0.3, 7.7, -0.3], [1.6, -0.7, 7.3, 1.4], [1.5, 1.1, 5.6, -1.5], [1.3, 0.2, 8.4, 0.9]];
  const r = mulberry32(kind.length * 977 + kind.charCodeAt(0));
  const ys = spec.map((s) => s[2]);
  const lo = Math.min(...ys) - 2.5;
  const hi = Math.max(...ys) + 2.5;
  const rad = Math.max(...spec.map((s) => Math.hypot(s[1], s[3]) + s[0]));
  const parts = spec.map(([rr, x, y, z], i) => {
    const g = blob(rr, 0, 0, 0, 1, i * 1.7 + r() * 3);
    g.scale(1, squash, 1);
    g.translate(x, y, z);
    return paint(g, pick(kind, r()), lo, hi, 0, 0, rad);
  });
  return mergeGeometries(parts)!;
}

function trunk(kind: TreeKind): THREE.BufferGeometry {
  if (kind === 'palm' || kind === 'coconut') {
    // Gently curved, ringed trunk.
    const pts: THREE.Vector2[] = [];
    for (let i = 0; i <= 10; i++) pts.push(new THREE.Vector2(0.28 - i * 0.012, (i / 10) * (kind === 'coconut' ? 10 : 8.5)));
    const g = new THREE.LatheGeometry(pts, 8);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) + Math.pow(p.getY(i) / 9, 2) * 0.8);
    return normalise(g);
  }
  const h = kind === 'teak' ? 7 : kind === 'sanders' ? 3.2 : kind === 'mango' ? 3.2 : kind === 'gulmohar' || kind === 'rain' ? 8.2 : 5.8;
  const r = kind === 'sanders' ? 0.14 : kind === 'teak' ? 0.22 : 0.32;
  const g = new THREE.CylinderGeometry(r * 0.7, r, h, 7);
  g.translate(0, h / 2, 0);
  const parts = [normalise(g)];
  if (kind === 'gulmohar' || kind === 'rain') {
    for (const a of [0.6, 2.6, 4.4]) {
      const b = new THREE.CylinderGeometry(0.1, 0.18, 3.4, 5);
      b.translate(0, 1.7, 0);
      b.rotateZ(0.8);
      b.rotateY(a);
      b.translate(0, 6.5, 0);
      parts.push(normalise(b));
    }
  }
  return mergeGeometries(parts)!;
}

function fronds(kind: TreeKind): THREE.BufferGeometry {
  const H = kind === 'coconut' ? 10 : 8.5;
  const parts: THREE.BufferGeometry[] = [];
  const n = kind === 'coconut' ? 11 : 9;
  for (let i = 0; i < n; i++) {
    // A drooping frond: a bent, tapering strip.
    const segs = 6;
    const pos: number[] = [];
    const L = kind === 'coconut' ? 4.6 : 3.8;
    for (let k = 0; k < segs; k++) {
      const t0 = k / segs;
      const t1 = (k + 1) / segs;
      const w0 = Math.sin(Math.PI * Math.min(1, t0 + 0.08)) * 0.75;
      const w1 = Math.sin(Math.PI * Math.min(1, t1 + 0.08)) * 0.75;
      const y0 = Math.sin(t0 * 1.4) * 1.2 - t0 * t0 * 2.6;
      const y1 = Math.sin(t1 * 1.4) * 1.2 - t1 * t1 * 2.6;
      const x0 = t0 * L;
      const x1 = t1 * L;
      pos.push(x0, y0, -w0, x1, y1, -w1, x1, y1 + 0.15, 0, x0, y0, -w0, x1, y1 + 0.15, 0, x0, y0 + 0.15, 0);
      pos.push(x0, y0 + 0.15, 0, x1, y1 + 0.15, 0, x1, y1, w1, x0, y0 + 0.15, 0, x1, y1, w1, x0, y0, w0);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    g.rotateZ(0.15 + (i % 3) * 0.12);
    g.rotateY((i / n) * Math.PI * 2 + (i % 2) * 0.2);
    g.translate(0.75, H, 0);
    parts.push(normalise(g));
  }
  if (kind === 'coconut') for (let k = 0; k < 5; k++) parts.push(blob(0.22, 0.75 + Math.cos(k) * 0.35, H - 0.4, Math.sin(k) * 0.35, 0));
  // Fronds: lighter at the crown, darker and yellower at the drooping tips.
  const base = new THREE.Color(PALETTE[kind][0][0]);
  const tip = new THREE.Color('#7d8a3a');
  for (const g of parts) {
    const p = g.attributes.position;
    const col = new Float32Array(p.count * 3);
    const c = new THREE.Color();
    for (let i = 0; i < p.count; i++) {
      const d = Math.min(1, Math.hypot(p.getX(i) - 0.75, p.getZ(i)) / 4.5);
      c.copy(base).lerp(tip, d * 0.55).multiplyScalar(0.75 + 0.35 * (1 - d));
      col.set([c.r, c.g, c.b], i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  }
  return mergeGeometries(parts)!;
}

const CANOPY_MAT: Record<TreeKind, string> = {
  palm: 'palm',
  coconut: 'palm',
  gulmohar: 'gulmohar',
  jacaranda: 'jacaranda',
  neem: 'neem',
  rain: 'rain',
  mango: 'neem',
  teak: 'neem',
  sanders: 'neem',
};

/** Build one InstancedMesh per tree part and kind. Colour jitter per instance. */
export function buildTrees(spots: TreeSpot[], mats: Mats, seedRng: () => number): THREE.Group {
  const group = new THREE.Group();
  group.name = 'trees';
  const kinds = new Map<TreeKind, TreeSpot[]>();
  for (const s of spots) kinds.set(s.kind, [...(kinds.get(s.kind) ?? []), s]);
  const sway = new Map<string, THREE.MeshStandardMaterial>();
  const swayFor = (k: string, amount: number) => {
    const key = `${k}:${amount}`;
    if (!sway.has(key)) sway.set(key, swayMaterial(mats[k] as THREE.MeshStandardMaterial, amount));
    return sway.get(key)!;
  };
  const o = new THREE.Object3D();
  const col = new THREE.Color();
  for (const [kind, list] of kinds) {
    const palmy = kind === 'palm' || kind === 'coconut';
    const parts: [THREE.BufferGeometry, THREE.Material, boolean][] = [
      [trunk(kind), palmy ? swayFor('trunk', 0.012) : (mats.trunk as THREE.Material), false],
      [palmy ? fronds(kind) : canopy(kind), swayFor(CANOPY_MAT[kind], palmy ? 0.03 : 0.018), true],
    ];
    for (const [geo, mat, tint] of parts) {
      const m = new THREE.InstancedMesh(geo, mat, list.length);
      list.forEach((s, i) => {
        o.position.set(s.p.x, 0, -s.p.y);
        o.rotation.set(0, seedRng() * Math.PI * 2, 0);
        o.scale.setScalar(s.s);
        o.updateMatrix();
        m.setMatrixAt(i, o.matrix);
        if (tint) m.setColorAt(i, col.setRGB(0.86 + seedRng() * 0.22, 0.88 + seedRng() * 0.2, 0.84 + seedRng() * 0.16));
      });
      m.castShadow = true;
      m.receiveShadow = !tint;
      m.computeBoundingSphere();
      group.add(m);
    }
  }
  return group;
}

/** Street lamps: poles + heads instanced; glow sprites and ground light pools fade in at night. */
export function buildLamps(lamps: Lamp[], mats: Mats, tex: Textures): { group: THREE.Group; glowMats: THREE.Material[] } {
  const group = new THREE.Group();
  group.name = 'lamps';
  const poles = lamps.filter((l) => l.h >= 5);
  const pole = new THREE.CylinderGeometry(0.07, 0.11, 1, 8);
  pole.translate(0, 0.5, 0);
  const arm = new THREE.BoxGeometry(1, 0.08, 0.08);
  arm.translate(0.5, 0, 0);
  const head = new THREE.BoxGeometry(0.7, 0.14, 0.32);
  const o = new THREE.Object3D();
  const mk = (g: THREE.BufferGeometry, mat: THREE.Material, n: number, f: (i: number) => void) => {
    const m = new THREE.InstancedMesh(g, mat, n);
    for (let i = 0; i < n; i++) {
      f(i);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
    }
    m.castShadow = true;
    m.computeBoundingSphere();
    group.add(m);
    return m;
  };
  const tip = (l: Lamp) => new THREE.Vector3(l.p.x + Math.cos(l.angle) * l.arm, l.h, -(l.p.y + Math.sin(l.angle) * l.arm));
  if (poles.length) {
    mk(pole, mats.darkMetal, poles.length, (i) => {
      o.position.set(poles[i].p.x, 0, -poles[i].p.y);
      o.rotation.set(0, 0, 0);
      o.scale.set(1, poles[i].h, 1);
    });
    mk(arm, mats.darkMetal, poles.length, (i) => {
      o.position.set(poles[i].p.x, poles[i].h, -poles[i].p.y);
      o.rotation.set(0, poles[i].angle, 0);
      o.scale.set(poles[i].arm || 0.01, 1, 1);
    });
    mk(head, mats.lampHead, poles.length, (i) => {
      o.position.copy(tip(poles[i])).add(new THREE.Vector3(0, -0.08, 0));
      o.rotation.set(0, poles[i].angle, 0);
      o.scale.set(1, 1, 1);
    });
  }
  // Glow halos (sprites) and light pools on the ground — additive, scaled by the night factor.
  const halo = new THREE.PointsMaterial({ map: tex.glow, color: '#ffd29a', size: 1.7, sizeAttenuation: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 });
  const haloPos = new Float32Array(lamps.length * 3);
  const poolMat = new THREE.MeshBasicMaterial({ map: tex.glow, color: '#b98552', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  const poolGeo = new THREE.PlaneGeometry(1, 1);
  poolGeo.rotateX(-Math.PI / 2);
  const pools = new THREE.InstancedMesh(poolGeo, poolMat, lamps.length);
  lamps.forEach((l, i) => {
    const t = tip(l);
    haloPos.set([t.x, t.y - 0.25, t.z], i * 3);
    o.position.set(t.x, 0.2, t.z);
    o.rotation.set(0, 0, 0);
    o.scale.setScalar(l.h >= 5 ? l.h * 1.15 : 3.2);
    o.updateMatrix();
    pools.setMatrixAt(i, o.matrix);
  });
  pools.computeBoundingSphere();
  const hg = new THREE.BufferGeometry();
  hg.setAttribute('position', new THREE.BufferAttribute(haloPos, 3));
  const points = new THREE.Points(hg, halo);
  points.renderOrder = 3;
  group.add(points);
  pools.renderOrder = 2;
  group.add(pools);
  return { group, glowMats: [halo, poolMat] };
}
