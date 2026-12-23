// The massing view: the development as a paper model, with designed houses drawn in full and everything else as simple volumes.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import type { OrbitControls as OrbitImpl } from 'three-stdlib';
import * as THREE from 'three';
import { centroid } from '@/engine/geometry';
import { placeTowers } from '@/engine/towers';
import type { Layout } from '@/engine/types';
import type { HouseRecord } from '@/house/types';
import { FULL, HouseModel } from '@/scene/HouseModel';
import { PLOT_TOP, SITE_FULL, SiteModel } from '@/scene/SiteModel';
import { Tag } from '@/scene/Tag';
import { materials, type ThemeName } from '@/theme/tokens';

/** Each tower as a stack of floors; the thin gap between them reads as floor lines. */
export function Towers({
  layout,
  theme,
  detail = false,
}: {
  layout: Layout;
  theme: ThemeName;
  detail?: boolean;
}) {
  const spec = layout.params.towers;
  const { invalidate } = useThree();
  const ref = useRef<THREE.InstancedMesh>(null);
  const towers = useMemo(() => placeTowers(layout, spec), [layout, spec]);
  const floors = useMemo(
    () => towers.flatMap((t) => Array.from({ length: t.floors }, (_, f) => ({ t, f }))),
    [towers],
  );
  useLayoutEffect(() => {
    const m = ref.current;
    if (!m) return;
    const o = new THREE.Object3D();
    floors.forEach(({ t, f }, i) => {
      o.position.set(t.centre.x, (f + 0.45) * spec.floorHeight + PLOT_TOP, -t.centre.y);
      o.rotation.set(0, (t.theta * Math.PI) / 180, 0);
      o.scale.set(t.w, spec.floorHeight * (detail ? 0.42 : 0.9), t.d);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
    m.computeBoundingSphere();
    invalidate();
  }, [floors, spec.floorHeight, detail, invalidate]);
  return (
    <group>
      {detail &&
        towers.map((t) => (
          <mesh
            key={t.name}
            position={[t.centre.x, (t.floors * spec.floorHeight) / 2 + PLOT_TOP, -t.centre.y]}
            rotation-y={(t.theta * Math.PI) / 180}
            scale={[t.w - 1, t.floors * spec.floorHeight, t.d - 1]}
          >
            <boxGeometry />
            <meshStandardMaterial color={materials[theme].pane} roughness={0.35} />
          </mesh>
        ))}
      <instancedMesh
        key={floors.length}
        ref={ref}
        args={[undefined, undefined, floors.length]}
        castShadow
        receiveShadow
      >
        <boxGeometry />
        <meshStandardMaterial color={materials[theme].wall} roughness={0.9} />
      </instancedMesh>
    </group>
  );
}

/** One slow turn around the site. Any drag ends it. */
function FlyThrough({ layout, onEnd }: { layout: Layout; onEnd: () => void }) {
  const { camera, controls, invalidate } = useThree();
  const t = useRef(0);
  const c = useMemo(() => centroid(layout.parcel), [layout.parcel]);
  const size = Math.max(layout.bounds.x1 - layout.bounds.x0, layout.bounds.y1 - layout.bounds.y0);
  const from = useMemo(() => {
    const p = camera.position;
    return { a: Math.atan2(p.x - c.x, p.z + c.y), r: Math.hypot(p.x - c.x, p.z + c.y), y: p.y };
  }, [camera, c]);
  useEffect(() => {
    const o = controls as unknown as OrbitImpl | null;
    o?.addEventListener('start', onEnd);
    invalidate();
    return () => o?.removeEventListener('start', onEnd);
  }, [controls, invalidate, onEnd]);
  useFrame((_, dt) => {
    t.current = Math.min(1, t.current + Math.min(dt, 0.05) / 14);
    const k = Math.sin(t.current * Math.PI) ** 0.8;
    const a = from.a + t.current * Math.PI * 2;
    const r = from.r + (size * 0.55 - from.r) * k;
    camera.position.set(c.x + Math.sin(a) * r, from.y + (size * 0.2 - from.y) * k, -c.y + Math.cos(a) * r);
    camera.lookAt(c.x, 0, -c.y);
    (controls as unknown as OrbitImpl | null)?.target.set(c.x, 0, -c.y);
    if (t.current >= 1) onEnd();
    else invalidate();
  });
  return null;
}

export function MassingScene({
  layout,
  theme,
  houses,
  selected,
  onPick,
  fly,
  onFlyEnd,
}: {
  layout: Layout;
  theme: ThemeName;
  houses: HouseRecord[];
  selected: number | null;
  onPick: (no: number) => void;
  fly: boolean;
  onFlyEnd: () => void;
}) {
  const hide = useMemo(() => houses.map((h) => h.link!.plotNo), [houses]);
  const [near, setNear] = useState(false);
  const plot = layout.plots.find((p) => p.no === selected);
  useFrame(({ camera }) => {
    const n =
      !!plot && camera.position.distanceTo(new THREE.Vector3(plot.centroid.x, 0, -plot.centroid.y)) < 900;
    if (n !== near) setNear(n);
  });
  return (
    <>
      <SiteModel
        layout={layout}
        theme={theme}
        view={SITE_FULL}
        selected={selected}
        onPick={onPick}
        hide={hide}
      />
      {layout.params.site.projectType === 'apartments' && <Towers layout={layout} theme={theme} />}
      {houses.map((h) => (
        <HouseModel
          key={h.id}
          plan={h.plan!}
          transform={h.site.transform}
          theme={theme}
          view={FULL}
          roof
          hideNear={false}
          y={PLOT_TOP}
        />
      ))}
      {plot && near && (
        <Tag
          at={[
            plot.centroid.x,
            (layout.params.built.floors + 1) * layout.params.built.floorHeight + 4,
            -plot.centroid.y,
          ]}
          text={`Plot ${plot.no}`}
        />
      )}
      {fly && <FlyThrough layout={layout} onEnd={onFlyEnd} />}
    </>
  );
}
