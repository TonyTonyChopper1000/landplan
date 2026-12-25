// One set of materials per style. Models and walls name what a surface is; the style decides what that looks like.
import * as THREE from 'three';
import { FLOOR_FINISHES, type HouseStyle } from '@/house/furniture/catalog';
import type { Assets, TextureName } from './assets';

type Spec = {
  color: string;
  map?: TextureName;
  normal?: TextureName;
  /** Metres one repeat covers. */
  size?: number;
  rough?: number;
  metal?: number;
  bump?: number;
  env?: number;
  /** Lifts a texture drawn darker than the surface should look. */
  gain?: number;
  extra?: THREE.MeshStandardMaterialParameters;
};
const mix = (a: string, b: string, k: number) =>
  `#${new THREE.Color(a).lerp(new THREE.Color(b), k).getHexString()}`;

const FINISH: Record<string, Spec> = {
  oak: { color: '#d9b88c', map: 'planks', normal: 'planks_n', size: 1.2, rough: 0.5 },
  walnut: { color: '#94694a', map: 'planks', normal: 'planks_n', size: 1.2, rough: 0.45 },
  marble: { color: '#f4f1ec', map: 'marble', normal: 'marble_n', size: 1.2, rough: 0.16, bump: 0.4 },
  grey: { color: '#c3c7c9', map: 'marble', normal: 'marble_n', size: 1.2, rough: 0.28, bump: 0.4 },
  antiskid: { color: '#d3d9da', map: 'antiskid', normal: 'antiskid_n', size: 1.2, rough: 0.62 },
  terracotta: { color: '#cf8a66', map: 'antiskid', normal: 'antiskid_n', size: 1.2, rough: 0.66 },
  pavers: { color: '#c4beb4', map: 'pavers', normal: 'pavers_n', size: 1.2, rough: 0.85 },
  concrete: { color: '#c0c2c2', map: 'concrete', normal: 'plaster_n', size: 2.4, rough: 0.5, bump: 0.15 },
};

export function specs(s: HouseStyle): Record<string, Spec> {
  const steel = '#c3c8cb';
  return {
    // Furniture
    wood: { color: s.wood, map: 'wood', size: 1, rough: 0.52 },
    wood_dark: { color: s.woodDark, map: 'wood', size: 1, rough: 0.48 },
    wood_light: { color: mix(s.wood, '#ffffff', 0.45), map: 'wood', size: 1, rough: 0.55 },
    fabric: { color: s.fabric, map: 'fabric', normal: 'fabric_n', size: 0.25, rough: 0.95, bump: 0.6 },
    accent: { color: s.accent, map: 'fabric', normal: 'fabric_n', size: 0.25, rough: 0.9, bump: 0.5 },
    linen: { color: '#f3f1eb', map: 'fabric', normal: 'fabric_n', size: 0.2, rough: 0.96, bump: 0.35 },
    lacquer: { color: s.lacquer, rough: 0.3 },
    stone: { color: '#e4e0d8', map: 'marble', size: 1.8, rough: 0.2 },
    metal: { color: steel, rough: 0.28, metal: 1 },
    metal_dark: { color: '#2c3236', rough: 0.42, metal: 0.6 },
    brass: { color: '#c79a4b', rough: 0.3, metal: 1 },
    ceramic: { color: '#f7f8f7', rough: 0.12 },
    mirror: { color: '#e9f0f2', rough: 0.03, metal: 1, env: 1.3 },
    screen: { color: '#0c0f12', rough: 0.12 },
    leaf: { color: '#4f7f3c', rough: 0.72, extra: { side: THREE.DoubleSide } },
    leaf2: { color: '#7fa552', rough: 0.72, extra: { side: THREE.DoubleSide } },
    bark: { color: '#6b5140', map: 'wood', size: 0.6, rough: 0.95 },
    pot: { color: mix(s.accent, '#efe9df', 0.72), rough: 0.7 },
    soil: { color: '#3c2d22', rough: 1 },
    rug: { color: s.rug, map: 'rug', rough: 1 },
    art: { color: '#ffffff', map: 'art', rough: 0.7 },
    paint: { color: s.car, rough: 0.22, metal: 0.35, env: 1.3 },
    rubber: { color: '#1b1d1f', rough: 0.85 },
    light_red: { color: '#b3261e', rough: 0.25 },
    light_white: { color: '#f2f6f8', rough: 0.12 },
    plastic: { color: '#e9ebec', rough: 0.45 },
    book1: { color: s.accent, rough: 0.8 },
    book2: { color: mix(s.woodDark, '#d9c9a8', 0.75), rough: 0.8 },
    book3: { color: '#4b5b66', rough: 0.8 },
    water: { color: '#7db7cc', rough: 0.05, extra: { transparent: true, opacity: 0.6 } },
    // The building
    wall: { color: s.wall, normal: 'plaster_n', size: 1.6, rough: 0.92, bump: 0.18 },
    wall_accent: {
      color: mix(s.accent, s.wall, 0.42),
      normal: 'plaster_n',
      size: 1.6,
      rough: 0.9,
      bump: 0.18,
    },
    walltile: { color: '#eef2f1', map: 'walltile', normal: 'walltile_n', size: 1.2, rough: 0.2, bump: 0.6 },
    facade: { color: s.facade, normal: 'plaster_n', size: 1.2, rough: 0.95, bump: 0.5 },
    feature: { color: s.feature, map: 'planks', normal: 'planks_n', size: 1.2, rough: 0.6 },
    trim: { color: mix(s.facade, '#8f979b', 0.3), normal: 'plaster_n', size: 1.2, rough: 0.9, bump: 0.3 },
    cap: { color: '#26343d', rough: 0.9 },
    ceiling: { color: '#fbfbf9', rough: 0.96 },
    skirting: { color: mix(s.wall, '#ffffff', 0.5), rough: 0.5 },
    granite: { color: '#a3a7a8', map: 'concrete', size: 1.1, rough: 0.35 },
    frame: { color: '#30373b', rough: 0.45, metal: 0.4 },
    curtain: {
      color: mix(s.fabric, '#ffffff', 0.45),
      map: 'fabric',
      size: 0.3,
      rough: 0.98,
      extra: { side: THREE.DoubleSide },
    },
    tank: { color: '#1f2326', rough: 0.55 },
    // The site
    grass: { color: '#dbe8b4', gain: 1.9, map: 'grass', normal: 'grass_n', size: 1.8, rough: 1, bump: 0.8 },
    earth: { color: '#cfe0a6', gain: 1.75, map: 'grass', size: 7, rough: 1 },
    asphalt: { color: '#b9bec2', gain: 1.25, map: 'asphalt', size: 2.4, rough: 0.96 },
    kerb: { color: '#cfd1ce', map: 'concrete', size: 1.4, rough: 0.9 },
    line: { color: '#f3f1e6', rough: 0.9 },
    boundary: {
      color: mix(s.facade, '#c8c3b8', 0.35),
      normal: 'plaster_n',
      size: 1.2,
      rough: 0.95,
      bump: 0.5,
    },
    ...Object.fromEntries(FLOOR_FINISHES.map((q) => [`finish_${q.id}`, FINISH[q.id]])),
  };
}

export type Materials = Record<string, THREE.Material>;
/** Lamps glow after dark and only look switched on by day. */
export function lampOf(m: Materials, night: boolean) {
  const l = m.lamp as THREE.MeshStandardMaterial;
  l.emissiveIntensity = night ? 5 : 0.7;
}

export function buildMaterials({ tex }: Assets, style: HouseStyle): Materials {
  const out: Materials = {};
  const scaled = new Map<string, THREE.Texture>();
  const at = (n: TextureName, size: number) => {
    const k = `${n}@${size}`;
    let t = scaled.get(k);
    if (!t) {
      t = tex[n].clone();
      t.repeat.set(1 / size, 1 / size);
      scaled.set(k, t);
    }
    return t;
  };
  for (const [name, s] of Object.entries(specs(style))) {
    const { color, ...rest } = { color: s.color, ...s.extra };
    out[name] = new THREE.MeshStandardMaterial({
      name,
      color,
      roughness: s.rough ?? 0.8,
      metalness: s.metal ?? 0,
      envMapIntensity: s.env ?? 1,
      ...(s.map ? { map: at(s.map, s.size ?? 1) } : {}),
      ...(s.normal
        ? {
            normalMap: at(s.normal, s.size ?? 1),
            normalScale: new THREE.Vector2(s.bump ?? 0.8, s.bump ?? 0.8),
          }
        : {}),
      ...rest,
    });
    if (s.gain) (out[name] as THREE.MeshStandardMaterial).color.multiplyScalar(s.gain);
  }
  out.lamp = new THREE.MeshStandardMaterial({
    name: 'lamp',
    color: '#fff1d8',
    emissive: '#ffc983',
    roughness: 0.6,
  });
  const pane = (opacity: number, color: string) =>
    new THREE.MeshStandardMaterial({
      name: 'glass',
      color,
      roughness: 0.04,
      metalness: 0.1,
      transparent: true,
      opacity,
      envMapIntensity: 1.2,
      depthWrite: false,
    });
  out.glass = pane(0.16, '#cfe6ee');
  out.railglass = pane(0.22, '#d3e8ec');
  return out;
}
export function disposeMaterials(m: Materials) {
  for (const x of Object.values(m)) {
    const s = x as THREE.MeshStandardMaterial;
    s.map?.dispose();
    s.normalMap?.dispose();
    s.dispose();
  }
}
