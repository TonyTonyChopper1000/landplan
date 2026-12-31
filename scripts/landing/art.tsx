// Draws the homepage house with the app's own models and lights. Opened by render.mjs, never shipped.
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { Canvas, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { useSceneAssets } from '../../src/features/house/useScene';
import type { HousePlan } from '../../src/house/types';
import { Items } from '../../src/scene/house/Items';
import { Daylight } from '../../src/scene/house/light';
import { COURT, FURNITURE, jaaliSpots, jaaliTile, LAMPS, PLANTS, villa, VILLA } from './villa';

const q = new URLSearchParams(location.search);
const num = (k: string, d: number) => Number(q.get(k) ?? d);
type Pass = 'beauty' | 'id' | 'normal';
/** Cool shell, warm rooms. */
const SHELL: Record<string, string> = {
  facade: '#a3c6d2',
  trim: '#86abb9',
  boundary: '#7c9fae',
  granite: '#4f7486',
};

const LEAFY = new Set(['leaf', 'leaf2', 'bark', 'grass', 'soil']);

const TILE = 0.44;

function Jaali({ material }: { material: THREE.Material }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const g = useMemo(() => jaaliTile(TILE), []);
  const spots = useMemo(() => jaaliSpots(TILE), []);
  useLayoutEffect(() => {
    const m = new THREE.Matrix4();
    spots.forEach(([x, z], i) => ref.current!.setMatrixAt(i, m.makeTranslation(x, z, 0.62)));
    ref.current!.instanceMatrix.needsUpdate = true;
    ref.current!.computeBoundingSphere();
  }, [spots]);
  return (
    <instancedMesh
      ref={ref}
      args={[g, undefined, spots.length]}
      material={material}
      castShadow
      receiveShadow
    />
  );
}

function Shot() {
  const { assets, mats } = useSceneAssets({} as HousePlan, 'evening');
  const { gl, scene, camera, size } = useThree();
  const parts = useMemo(() => [...villa()], []);
  const c = { x: num('cx', 1.2), y: 3 };
  const sent = useRef(false);
  const world = useRef<THREE.Group>(null);

  useEffect(() => {
    if (!mats || !assets || sent.current) return;
    const cam = camera as THREE.PerspectiveCamera;
    const az = (num('az', -24) * Math.PI) / 180;
    const far = num('dist', 46);
    cam.fov = num('fov', 20);
    cam.position.set(c.x + Math.sin(az) * far, num('eye', 1.1), -c.y + Math.cos(az) * far);
    cam.near = 1;
    cam.far = 400;
    // Level camera with a shifted frame, so walls stay upright and the waterline sits at the bottom.
    cam.lookAt(c.x + num('dx', 0), num('eye', 1.1), -c.y);
    cam.setViewOffset(size.width, size.height, 0, -size.height * num('lift', 0.36), size.width, size.height);
    cam.updateProjectionMatrix();
    gl.setClearColor(0, 0);
    gl.localClippingEnabled = true;
    for (const [k, v] of Object.entries(SHELL)) (mats[k] as THREE.MeshStandardMaterial).color.set(v);
    for (const [k, v] of [
      ['wall', num('glow', 0.55)],
      ['feature', 0.1],
    ] as const) {
      const m = mats[k] as THREE.MeshStandardMaterial;
      m.emissive.set('#ff9a3d');
      m.emissiveIntensity = v;
    }
    const shot = (p: Pass, below = false) => {
      // The lower half is the same house mirrored in the water plane, so it meets the real one exactly.
      world.current!.scale.y = below ? -1 : 1;
      world.current!.position.y = below ? 2 * VILLA.water : 0;
      world.current!.updateMatrixWorld(true);
      gl.clippingPlanes = [
        new THREE.Plane(new THREE.Vector3(0, below ? -1 : 1, 0), below ? VILLA.water : -VILLA.water),
      ];
      const kept: [THREE.Mesh, THREE.Material | THREE.Material[], boolean][] = [];
      let n = 0;
      gl.toneMapping = THREE.ACESFilmicToneMapping;
      gl.toneMappingExposure = num('ex', 1.15);
      if (p !== 'beauty') {
        gl.toneMapping = THREE.NoToneMapping;
        scene.traverse((o) => {
          const m = o as THREE.Mesh;
          if (!m.isMesh) return;
          kept.push([m, m.material, m.visible]);
          const name = (m.material as THREE.Material).name;
          const leafy = LEAFY.has(name);
          if (name.includes('glass') || name === 'line') m.visible = false;
          n++;
          const flat = new THREE.Color().setHSL((n * 0.618) % 1, 0.9, 0.3 + ((n * 7) % 5) * 0.1);
          m.material =
            p === 'id' || leafy
              ? new THREE.MeshBasicMaterial({
                  color: leafy ? '#808080' : flat,
                  side: THREE.DoubleSide,
                  toneMapped: false,
                })
              : new THREE.MeshNormalMaterial({ side: THREE.DoubleSide });
        });
      }
      gl.render(scene, cam);
      const url = gl.domElement.toDataURL('image/png');
      for (const [m, mat, v] of kept) ((m.material = mat), (m.visible = v));
      return url;
    };
    const px = (x: number, y: number, z: number) => {
      const v = new THREE.Vector3(x, z, -y).project(cam);
      return [((v.x + 1) / 2) * size.width, ((1 - v.y) / 2) * size.height];
    };
    sent.current = true;
    // Two frames for shadows, instances and lamps to settle.
    setTimeout(() => {
      gl.render(scene, cam);
      (window as unknown as { art: unknown }).art = {
        beauty: shot('beauty'),
        ...(q.has('lines')
          ? { below: shot('beauty', true), id: shot('id', true), normal: shot('normal', true) }
          : {}),
        facts: {
          size: [size.width, size.height],
          // Where real corners of the house land in the picture, for the dimension lines.
          left: px(VILLA.x0, -0.9, 0),
          right: px(VILLA.x1, -0.75, 0),
          roof: px(VILLA.x1, -1.3, VILLA.top),
          water: px(-1, -6.2, VILLA.water),
          horizon: px(0, 3000, num('eye', 1.2)),
          below: px(VILLA.x1, -1.3, 2 * VILLA.water - VILLA.top),
          metres: { across: VILLA.x1 - VILLA.x0, high: VILLA.top },
        },
      };
    }, 2500);
  });
  if (!assets || !mats) return null;
  return (
    <>
      <Daylight
        hour="evening"
        centre={[c.x, 0, -c.y]}
        size={40}
        rot={num('sun', 0)}
        sky={false}
        inside={false}
        quality="high"
      />
      <hemisphereLight args={['#6fb4d4', '#2c5563', num('fill', 0.42)]} />
      <directionalLight color="#f0b49c" intensity={num('rim', 0.3)} position={[60, 14, 10]} />
      <group ref={world}>
        {parts.map(([k, g]) => (
          <mesh key={k} geometry={g} material={mats[k]} castShadow={!k.includes('glass')} receiveShadow />
        ))}
        <Jaali material={mats.facade} />
        <Items list={FURNITURE} assets={assets} mats={mats} ceiling={0} />
        <Items list={PLANTS} assets={assets} mats={mats} ceiling={0} />
        <group position={[-0.4, 0.42, -3.8]} scale={1.75}>
          <Items list={COURT} assets={assets} mats={mats} ceiling={0} />
        </group>
        {LAMPS.map((l, i) => (
          <pointLight
            key={i}
            color="#ffa95c"
            position={l.at}
            distance={l.reach}
            intensity={l.power * num('lamp', 0.75)}
            decay={1.5}
          />
        ))}
      </group>
    </>
  );
}

createRoot(document.getElementById('root')!).render(
  <Canvas
    frameloop="demand"
    shadows
    dpr={num('dpr', 1)}
    gl={{ alpha: true, antialias: true, preserveDrawingBuffer: true }}
  >
    <Shot />
  </Canvas>,
);
