// The house in 3D. Every box comes from houseBoxes(), so walls carry the plan's own measurements.
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import { materials, roomsDark, roomsLight, type RoomTone, type ThemeName } from '@/theme/tokens';
import { d, shell, w } from '@/house/geom';
import { houseBoxes, SLAB, type MeshBox } from '@/house/mesh';
import type { HousePlan, Side, Transform } from '@/house/types';

export type HouseView = {
  /** 0 = outlines on the ground, 1 = full height. */
  grow: number;
  /** 0 = floors stacked, 1 = floors lifted apart. */
  lift: number;
  /** Show floors above the current one. */
  upper: number;
  furniture: number;
};
export const FULL: HouseView = { grow: 1, lift: 0, upper: 1, furniture: 1 };

const unit = new THREE.BoxGeometry(1, 1, 1).translate(0.5, 0.5, -0.5);
const OUT: Record<Side, [number, number]> = { front: [0, -1], rear: [0, 1], left: [-1, 0], right: [1, 0] };
const WALLISH = new Set(['wall', 'glass', 'frame', 'door']);

type Group = { key: string; level: number; kind: MeshBox['kind']; side: Side | null; boxes: MeshBox[] };

function group(plan: HousePlan): Group[] {
  const S = shell(plan);
  const m = new Map<string, Group>();
  const near = (a: number, b: number) => Math.abs(a - b) < 0.02;
  for (const b of houseBoxes(plan)) {
    const side: Side | null = !WALLISH.has(b.kind)
      ? null
      : near(b.y + b.d / 2, S.y0)
        ? 'front'
        : near(b.y + b.d / 2, S.y1)
          ? 'rear'
          : near(b.x + b.w / 2, S.x0)
            ? 'left'
            : near(b.x + b.w / 2, S.x1)
              ? 'right'
              : null;
    const key = `${b.level}|${b.kind}|${side ?? ''}`;
    let g = m.get(key);
    if (!g) m.set(key, (g = { key, level: b.level, kind: b.kind, side, boxes: [] }));
    g.boxes.push(b);
  }
  return [...m.values()];
}

function Boxes({
  g,
  theme,
  selected,
  onPick,
  shadows,
}: {
  g: Group;
  theme: ThemeName;
  selected?: string | null;
  onPick?: (room: string, level: number) => void;
  shadows: boolean;
}) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const mat = materials[theme];
  const { invalidate } = useThree();
  useLayoutEffect(() => {
    const m = ref.current!;
    const o = new THREE.Object3D();
    g.boxes.forEach((b, i) => {
      o.position.set(b.x, b.z, -b.y);
      o.scale.set(b.w, b.h, b.d);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
    m.computeBoundingSphere();
  }, [g]);
  useEffect(() => {
    const m = ref.current!;
    const c = new THREE.Color();
    const rooms = theme === 'light' ? roomsLight : roomsDark;
    g.boxes.forEach((b, i) => {
      if (b.kind === 'floor') c.set(b.tone === 2 ? mat.soft : rooms[(b.roomKind ?? 'hall') as RoomTone]);
      else if (b.kind === 'soft') c.set(b.tone ? mat.fixture : mat.soft);
      else if (b.kind === 'rail' || b.kind === 'parapet') c.set(mat.wall);
      else if (b.kind === 'plant') c.set(mat.tree);
      else if (b.kind === 'car') c.set(b.tone ? mat.glass : mat.car);
      else c.set(mat[b.kind]);
      if (selected && b.room === selected && b.kind === 'floor')
        c.lerp(new THREE.Color(theme === 'light' ? '#2f9f83' : '#7fd4b8'), 0.55);
      m.setColorAt(i, c);
    });
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    invalidate();
  }, [g, theme, selected, mat, invalidate]);
  useEffect(() => {
    const m = ref.current;
    return () => void m?.dispose();
  }, []);
  const glass = g.kind === 'glass';
  return (
    <instancedMesh
      ref={ref}
      args={[unit, undefined, g.boxes.length]}
      castShadow={shadows && !glass && g.kind !== 'floor'}
      receiveShadow={shadows && !glass}
      onClick={
        onPick
          ? (e: ThreeEvent<MouseEvent>) => {
              const b = g.boxes[e.instanceId ?? -1];
              if (!b?.room || b.kind === 'door' || e.delta > 5) return;
              e.stopPropagation();
              onPick(b.room, b.level);
            }
          : undefined
      }
    >
      <meshStandardMaterial
        roughness={glass ? 0.15 : 0.85}
        metalness={0}
        transparent={glass}
        opacity={glass ? 0.45 : 1}
      />
    </instancedMesh>
  );
}

export function HouseModel({
  plan,
  transform,
  theme,
  view,
  live,
  floor,
  roof = false,
  hideNear = true,
  selected,
  onPick,
  shadows = true,
  y = 0,
}: {
  plan: HousePlan;
  transform: Transform;
  theme: ThemeName;
  view: HouseView;
  /** Values read every frame while an animation runs. */ live?: { current: HouseView };
  /** Only this floor and the ones below it. */ floor?: number | null;
  roof?: boolean;
  hideNear?: boolean;
  selected?: string | null;
  onPick?: (room: string, level: number) => void;
  shadows?: boolean;
  y?: number;
}) {
  const groups = useMemo(() => group(plan), [plan]);
  const root = useRef<THREE.Group>(null);
  const floors = useRef<(THREE.Group | null)[]>([]);
  const parts = useRef(new Map<string, THREE.Group>());
  const S = shell(plan);
  const f = plan.footprint;
  const { invalidate } = useThree();
  useEffect(() => invalidate(), [view, floor, roof, hideNear, invalidate]);
  useFrame(({ camera }) => {
    const v = live?.current ?? view;
    const q = root.current;
    if (!q) return;
    q.visible = v.grow > 0.001;
    // Which way is the camera, in the house's own axes.
    const c = q.worldToLocal(camera.position.clone());
    const cx = c.x - (S.x0 + S.x1) / 2;
    const cy = -c.z - (S.y0 + S.y1) / 2;
    const n = Math.hypot(cx, cy, c.y) || 1;
    plan.floors.forEach((_, l) => {
      const g = floors.current[l];
      if (!g) return;
      const up = l === 0 || (floor != null && l <= floor) ? 1 : v.upper;
      g.visible = (floor === null || floor === undefined || l <= floor) && up > 0.01;
      g.position.y = l * (plan.floorHeight + v.lift * 3.4) + (l ? (1 - up) * 5 : 0);
    });
    for (const g of groups) {
      const m = parts.current.get(g.key);
      if (!m) continue;
      const up = g.level === 0 || (floor != null && g.level <= floor) ? 1 : v.upper;
      if (WALLISH.has(g.kind)) {
        const facing = g.side ? (OUT[g.side][0] * cx + OUT[g.side][1] * cy) / n : 0;
        const cut = hideNear && g.side && facing > 0.12 && c.y > 0;
        m.scale.y = Math.max(0.0001, v.grow * up * (cut ? (g.kind === 'wall' ? 0.12 : 0.0001) : 1));
      } else if (g.kind === 'slab' || g.kind === 'floor') m.scale.y = 1;
      else if (g.kind === 'parapet') m.visible = roof;
      else m.scale.y = Math.max(0.0001, v.furniture * up);
    }
  });
  const top = plan.floors.length - 1;
  return (
    <group ref={root} position={[transform.x, y, -transform.y]} rotation-y={transform.rot}>
      {plan.floors.map((_, l) => (
        <group key={l} ref={(g) => void (floors.current[l] = g)}>
          {groups
            .filter((g) => g.level === l)
            .map((g) => (
              <group
                key={g.key}
                ref={(o) => void (o ? parts.current.set(g.key, o) : parts.current.delete(g.key))}
              >
                <Boxes g={g} theme={theme} selected={selected} onPick={onPick} shadows={shadows} />
              </group>
            ))}
          {roof && l === top && (
            <mesh
              geometry={unit}
              position={[f.x0, plan.floorHeight - SLAB, -f.y0]}
              scale={[w(f), SLAB, d(f)]}
              castShadow
              receiveShadow
            >
              <meshStandardMaterial color={materials[theme].tile} roughness={0.9} />
            </mesh>
          )}
        </group>
      ))}
    </group>
  );
}
