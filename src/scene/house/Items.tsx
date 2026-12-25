// Furniture as instances: one draw call per material of each kind of piece, however many there are.
import { useLayoutEffect, useMemo, useRef } from 'react';
import { useThree, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import { itemOf } from '@/house/furniture/catalog';
import type { Placed } from '@/house/types';
import type { Assets, Part } from './assets';
import type { Materials } from './materials';

/** `ref` is handed back when the piece is clicked. */
export type Standing = { p: Placed; z?: number; ref?: string };

const M = new THREE.Matrix4();
const Q = new THREE.Quaternion();
const UP = new THREE.Vector3(0, 1, 0);
export function matrixOf({ p, z = 0 }: Standing, ceiling: number, out = M): THREE.Matrix4 {
  const it = itemOf(p.k)!;
  const sx = (p.w ?? it.size[0]) / it.size[0];
  const sy = (p.d ?? it.size[1]) / it.size[1];
  const a = (p.rot * Math.PI) / 180;
  // The footprint's middle goes on the spot, whatever the model's own origin.
  const hinged = it.id.startsWith('door');
  const cx = hinged ? 0 : it.centre[0] * sx;
  const cy = hinged ? 0 : it.centre[1] * sy;
  const x = p.x - (cx * Math.cos(a) - cy * Math.sin(a));
  const y = p.y - (cx * Math.sin(a) + cy * Math.cos(a));
  const up = it.z === 'ceiling' ? ceiling : (p.z ?? it.z ?? 0);
  return out.compose(
    new THREE.Vector3(x, z + up, -y),
    Q.setFromAxisAngle(UP, a),
    new THREE.Vector3(sx, 1, sy),
  );
}

const CASTS = new Set(['rug', 'glass', 'lamp', 'art']);
function Kind({
  list,
  part,
  mats,
  ceiling,
  onPick,
  shadows,
}: {
  list: Standing[];
  part: Part;
  mats: Materials;
  ceiling: number;
  shadows: boolean;
  onPick?: (ref: string, e: ThreeEvent<PointerEvent>) => void;
}) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const { invalidate } = useThree();
  useLayoutEffect(() => {
    const m = ref.current!;
    list.forEach((s, i) => m.setMatrixAt(i, matrixOf(s, ceiling)));
    m.count = list.length;
    m.instanceMatrix.needsUpdate = true;
    m.computeBoundingSphere();
    m.computeBoundingBox();
    invalidate();
  }, [list, ceiling, invalidate]);
  return (
    <instancedMesh
      key={list.length}
      ref={ref}
      args={[part.geometry, undefined, list.length]}
      material={mats[part.slot] ?? part.own ?? mats.plastic}
      castShadow={shadows && !CASTS.has(part.slot)}
      receiveShadow
      dispose={null}
      onPointerDown={
        onPick
          ? (e) => {
              const r = e.instanceId === undefined ? undefined : list[e.instanceId]?.ref;
              if (r) onPick(r, e);
            }
          : undefined
      }
    />
  );
}

export function Items({
  list,
  assets,
  mats,
  ceiling,
  onPick,
  shadows = true,
}: {
  list: Standing[];
  assets: Assets;
  mats: Materials;
  ceiling: number;
  onPick?: (ref: string, e: ThreeEvent<PointerEvent>) => void;
  shadows?: boolean;
}) {
  const kinds = useMemo(() => {
    const by = new Map<string, Standing[]>();
    for (const s of list) {
      const e = by.get(s.p.k);
      if (e) e.push(s);
      else by.set(s.p.k, [s]);
    }
    return [...by];
  }, [list]);
  return (
    <>
      {kinds.map(([k, all]) =>
        assets.kit
          .get(k)
          ?.map((part) => (
            <Kind
              key={`${k}-${part.slot}-${all.length}`}
              list={all}
              part={part}
              mats={mats}
              ceiling={ceiling}
              onPick={onPick}
              shadows={shadows}
            />
          )),
      )}
    </>
  );
}
