// Loads the furniture models and textures once, and keeps them for the rest of the visit.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CATALOG, type KitItem } from '@/house/furniture/catalog';

export type Part = { slot: string; geometry: THREE.BufferGeometry; own?: THREE.Material };
export type Kit = Map<string, Part[]>;
export const TEXTURES = [
  'antiskid',
  'antiskid_n',
  'art',
  'asphalt',
  'concrete',
  'fabric',
  'fabric_n',
  'granite',
  'grass',
  'grass_n',
  'marble',
  'marble_n',
  'pavers',
  'pavers_n',
  'planks',
  'planks_n',
  'plaster_n',
  'rug',
  'walltile',
  'walltile_n',
  'wood',
] as const;
export type TextureName = (typeof TEXTURES)[number];
export type Assets = { kit: Kit; tex: Record<TextureName, THREE.Texture> };

const base = `${import.meta.env.BASE_URL}models/house/`;

/** Compressed attributes are packed integers; instances need plain floats with the node's transform baked in. */
function plain(g: THREE.BufferGeometry, matrix: THREE.Matrix4): THREE.BufferGeometry {
  const out = new THREE.BufferGeometry();
  for (const name of ['position', 'normal', 'uv']) {
    const a = g.getAttribute(name);
    if (!a) continue;
    const f = new Float32Array(a.count * a.itemSize);
    for (let i = 0; i < a.count; i++)
      for (let k = 0; k < a.itemSize; k++) f[i * a.itemSize + k] = a.getComponent(i, k);
    out.setAttribute(name, new THREE.BufferAttribute(f, a.itemSize));
  }
  if (!out.getAttribute('uv'))
    out.setAttribute(
      'uv',
      new THREE.BufferAttribute(new Float32Array(out.getAttribute('position').count * 2), 2),
    );
  if (g.index) out.setIndex(Array.from(g.index.array));
  else out.setIndex(Array.from({ length: out.getAttribute('position').count }, (_, i) => i));
  if (!out.getAttribute('normal')) out.computeVertexNormals();
  return out.applyMatrix4(matrix);
}
/** Meshes under a node, joined by material. */
function partsOf(root: THREE.Object3D, keep: boolean): Part[] {
  root.updateWorldMatrix(true, true);
  const by = new Map<string, { list: THREE.BufferGeometry[]; mat: THREE.Material }>();
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const mat = m.material as THREE.Material;
    const key = mat.name || mat.uuid;
    const e = by.get(key) ?? { list: [], mat };
    e.list.push(plain(m.geometry, m.matrixWorld));
    by.set(key, e);
  });
  return [...by].map(([slot, { list, mat }]) => ({
    slot,
    geometry: list.length > 1 ? mergeGeometries(list) : list[0],
    ...(keep ? { own: mat } : {}),
  }));
}

/** Pictures and rugs show their whole image once, whatever their size. */
function spread(id: string, p: Part) {
  if (p.slot !== 'art' && p.slot !== 'rug') return;
  const g = p.geometry;
  g.computeBoundingBox();
  const b = g.boundingBox!;
  const pos = g.getAttribute('position');
  const uv = g.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const u = (pos.getX(i) - b.min.x) / (b.max.x - b.min.x);
    if (p.slot === 'rug') uv.setXY(i, u, (b.max.z - pos.getZ(i)) / (b.max.z - b.min.z));
    else uv.setXY(i, (u + (id === 'art_tall' ? 1 : 0)) / 3, (pos.getY(i) - b.min.y) / (b.max.y - b.min.y));
  }
}

/** Whatever its own origin, an added model stands centred on its spot with its feet on the floor, or hangs from the ceiling. */
function settle(model: THREE.Object3D, i: KitItem): THREE.Object3D {
  const out = new THREE.Group();
  out.add(model);
  model.scale.multiplyScalar(i.scale ?? 1);
  out.rotation.y = ((i.turn ?? 0) * Math.PI) / 180;
  const b = new THREE.Box3().setFromObject(out);
  out.position.set(
    -(b.min.x + b.max.x) / 2,
    i.z === 'ceiling' ? -b.max.y : -b.min.y,
    -(b.min.z + b.max.z) / 2,
  );
  return out;
}

async function loadKit(): Promise<Kit> {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const kit: Kit = new Map();
  const main = await loader.loadAsync(`${base}kit.glb`);
  for (const n of main.scene.children) kit.set(n.name, partsOf(n, false));
  for (const [id, parts] of kit) for (const p of parts) spread(id, p);
  // Models added later live in their own files and keep their own materials where a name is not one of ours.
  await Promise.all(
    CATALOG.filter((i) => i.file).map(async (i) => {
      try {
        kit.set(i.id, partsOf(settle((await loader.loadAsync(base + i.file)).scene, i), true));
      } catch (e) {
        console.warn(`The model for ${i.name} did not load.`, e);
      }
    }),
  );
  return kit;
}

let job: Promise<Assets> | null = null;
export function loadAssets(): Promise<Assets> {
  job ??= (async () => {
    const loader = new THREE.TextureLoader();
    const [kit, ...list] = await Promise.all([
      loadKit(),
      ...TEXTURES.map(async (n) => {
        const t = await loader.loadAsync(`${base}tex/${n}.webp`);
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.colorSpace = n.endsWith('_n') ? THREE.NoColorSpace : THREE.SRGBColorSpace;
        t.anisotropy = 8;
        return [n, t] as const;
      }),
    ]);
    return { kit, tex: Object.fromEntries(list) as Assets['tex'] };
  })().catch((e) => {
    job = null;
    throw e;
  });
  return job;
}
