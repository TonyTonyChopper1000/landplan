// The finished house. One component serves every view: a cutaway floor, floors apart, from above, outside, and walking.
import { useEffect, useMemo, useRef, type ReactNode } from 'react';
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import { boxPoly, clearBox, mid, outerSides, shell, toWorld } from '@/house/geom';
import type { HouseStyle } from '@/house/furniture/catalog';
import { itemOf } from '@/house/furniture/catalog';
import { allFurniture, roomKey } from '@/house/furniture/place';
import { SLAB } from '@/house/mesh';
import type { HousePlan, HouseSite, Side } from '@/house/types';
import type { Assets } from './assets';
import { GROUND } from '@/house/nav';
import { groundsOf } from './grounds';
import { Items, type Standing } from './Items';
import type { Lamp } from './light';
import type { Materials } from './materials';
import { doorLeaves, floorMesh, roofMesh, wallMesh, type Built, type WallGroup } from './shell';

export type WallView = 'up' | 'cut' | 'low';
const LOW = 0.14;
const CUT = 1.2;
const SIDES: Side[] = ['rear', 'left', 'front', 'right'];
const NO_CAST = new Set(['glass', 'railglass', 'lamp', 'skirting', 'line', 'ceiling']);

function free(b: { geometry: THREE.BufferGeometry }[]) {
  for (const q of b) q.geometry.dispose();
}
const Meshes = ({
  list,
  mats,
  only,
  shadows = true,
}: {
  list: Built;
  mats: Materials;
  only?: WallGroup;
  shadows?: boolean;
}) => (
  <>
    {list
      .filter((q) => !only || q.group === only)
      .map((q) => (
        <mesh
          key={`${q.group}${q.key}`}
          geometry={q.geometry}
          material={mats[q.key] ?? mats.plastic}
          castShadow={shadows && !NO_CAST.has(q.key)}
          receiveShadow={!q.key.includes('glass')}
        />
      ))}
  </>
);

/** Walls of a floor. Standing walls between the camera and the rooms drop to a kerb so you can see in. */
function Walls({
  plan,
  level,
  view,
  mats,
  see,
}: {
  plan: HousePlan;
  level: number;
  view: WallView;
  mats: Materials;
  see: boolean;
}) {
  const main = useMemo(
    () => wallMesh(plan, level, view === 'up' ? plan.floorHeight - SLAB : view === 'cut' ? CUT : LOW),
    [plan, level, view],
  );
  const low = useMemo(
    () => (see && view === 'up' ? wallMesh(plan, level, LOW) : null),
    [plan, level, view, see],
  );
  useEffect(() => () => free(main), [main]);
  useEffect(() => () => void (low && free(low)), [low]);
  const groups = useRef<Partial<Record<WallGroup, [THREE.Group | null, THREE.Group | null]>>>({});
  const root = useRef<THREE.Group>(null);
  const v = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ camera }) => {
    if (!low || !root.current) return;
    const near = nearSides(root.current, camera, plan, v);
    for (const s of SIDES) {
      const g = groups.current[s];
      if (g?.[0]) g[0].visible = !near.has(s);
      if (g?.[1]) g[1].visible = near.has(s);
    }
  });
  const set = (s: WallGroup, i: 0 | 1) => (g: THREE.Group | null) => {
    (groups.current[s] ??= [null, null])[i] = g;
  };
  if (!low) return <Meshes list={main} mats={mats} />;
  return (
    <group ref={root}>
      <Meshes list={main} mats={mats} only="in" />
      {SIDES.map((s) => (
        <group key={s}>
          <group ref={set(s, 0)}>
            <Meshes list={main} mats={mats} only={s} />
          </group>
          <group ref={set(s, 1)}>
            <Meshes list={low} mats={mats} only={s} />
          </group>
        </group>
      ))}
    </group>
  );
}
function nearSides(o: THREE.Object3D, camera: THREE.Camera, plan: HousePlan, v: THREE.Vector3): Set<Side> {
  o.worldToLocal(camera.getWorldPosition(v));
  const c = mid(plan.footprint);
  const x = v.x - c.x;
  const y = -v.z - c.y;
  const l = Math.hypot(x, y);
  const out = new Set<Side>();
  if (l < 0.5) return out;
  if (y / l < -0.3) out.add('front');
  if (y / l > 0.3) out.add('rear');
  if (x / l < -0.3) out.add('left');
  if (x / l > 0.3) out.add('right');
  return out;
}

export type Pick = { level: number; room: string; index: number };

function Storey({
  plan,
  level,
  view,
  see,
  style,
  assets,
  mats,
  ceiling,
  hide,
  doorsOpen,
  onRoom,
  onItem,
  shadows,
}: {
  plan: HousePlan;
  level: number;
  view: WallView;
  see: boolean;
  style: HouseStyle;
  assets: Assets;
  mats: Materials;
  /** Ceilings and what hangs from them, for being inside. */
  ceiling: boolean;
  hide?: string | null;
  doorsOpen: boolean;
  onRoom?: (id: string, level: number) => void;
  onItem?: (p: Pick, e: ThreeEvent<PointerEvent>) => void;
  shadows: boolean;
}) {
  const floor = useMemo(() => floorMesh(plan, level, style), [plan, level, style]);
  useEffect(() => () => (free(floor.base), free(floor.rooms)), [floor]);
  const H = plan.floorHeight - SLAB;
  const lists = useMemo(() => {
    const S = shell(plan);
    const still: Standing[] = [];
    const on: Record<Side, Standing[]> = { rear: [], left: [], front: [], right: [] };
    const counts = new Map<string, number>();
    for (const { room, p } of allFurniture(plan, level)) {
      const index = counts.get(room.id) ?? 0;
      counts.set(room.id, index + 1);
      const ref = `${level}|${room.id}|${index}`;
      if (ref === hide) continue;
      const z = itemOf(p.k)?.z;
      if (z === 'ceiling' && !ceiling) continue;
      const open = room.kind === 'terrace' || room.kind === 'courtyard';
      if (z === 'ceiling' && open) continue;
      const s: Standing = { p, ref };
      if (typeof z === 'number') {
        if (view !== 'up') continue;
        const side = SIDES[Math.round(p.rot / 90) % 4];
        if (outerSides(room.box, S).includes(side)) {
          on[side].push(s);
          continue;
        }
      }
      still.push(s);
    }
    if (view !== 'low') still.push(...doorLeaves(plan, level, doorsOpen).map((p) => ({ p })));
    return { still, on };
  }, [plan, level, view, ceiling, hide, doorsOpen]);
  const sides = useRef<Partial<Record<Side, THREE.Group | null>>>({});
  const root = useRef<THREE.Group>(null);
  const v = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ camera }) => {
    if (!see || !root.current) return;
    const near = nearSides(root.current, camera, plan, v);
    for (const s of SIDES) if (sides.current[s]) sides.current[s]!.visible = !near.has(s);
  });
  const pick = onItem
    ? (ref: string, e: ThreeEvent<PointerEvent>) => {
        // What hangs on a wall that is out of the way cannot be picked.
        for (let o: THREE.Object3D | null = e.object; o; o = o.parent) if (!o.visible) return;
        const [l, room, i] = ref.split('|');
        onItem({ level: +l, room, index: +i }, e);
      }
    : undefined;
  const common = { assets, mats, ceiling: H, onPick: pick, shadows };
  return (
    <group ref={root}>
      <Meshes list={floor.base} mats={mats} shadows={shadows} />
      {floor.rooms.map((r) => (
        <mesh
          key={r.id}
          geometry={r.geometry}
          material={mats[r.key]}
          receiveShadow
          onClick={
            onRoom ? (e) => (e.delta < 5 ? (e.stopPropagation(), onRoom(r.id, level)) : undefined) : undefined
          }
        />
      ))}
      <Walls plan={plan} level={level} view={view} mats={mats} see={see} />
      <Items list={lists.still} {...common} />
      {SIDES.map((s) => (
        <group key={s} ref={(g) => void (sides.current[s] = g)}>
          <Items list={lists.on[s]} {...common} />
        </group>
      ))}
    </group>
  );
}

/** Floors slide apart and back together. */
function Lift({ to, reduced, children }: { to: number; reduced: boolean; children: ReactNode }) {
  const g = useRef<THREE.Group>(null);
  const { invalidate } = useThree();
  useEffect(() => {
    if (reduced && g.current) g.current.position.y = to;
    invalidate();
  }, [to, reduced, invalidate]);
  useFrame((_, dt) => {
    const o = g.current!;
    if (Math.abs(o.position.y - to) < 0.004) {
      o.position.y = to;
      return;
    }
    o.position.y = THREE.MathUtils.damp(o.position.y, to, 7, Math.min(dt, 0.05));
    invalidate();
  });
  return <group ref={g}>{children}</group>;
}

export type Show = {
  /** Levels to draw, lowest first. */
  levels: number[];
  /** Level whose walls follow `walls`; the rest stand full height. */
  open: number | null;
  walls: WallView;
  apart: number;
  roof: boolean;
  ceilings: boolean;
  grounds: 'full' | 'plot' | 'none';
  doorsOpen: boolean;
};

export function House({
  plan,
  site,
  style,
  assets,
  mats,
  show,
  y = 0,
  selected,
  hide,
  reduced,
  onRoom,
  onItem,
  shadows = true,
  children,
}: {
  plan: HousePlan;
  site: HouseSite;
  style: HouseStyle;
  assets: Assets;
  mats: Materials;
  show: Show;
  y?: number;
  selected?: { level: number; id: string } | null;
  hide?: string | null;
  reduced: boolean;
  onRoom?: (id: string, level: number) => void;
  onItem?: (p: Pick, e: ThreeEvent<PointerEvent>) => void;
  shadows?: boolean;
  children?: ReactNode;
}) {
  const roof = useMemo(() => (show.roof ? roofMesh(plan) : null), [plan, show.roof]);
  useEffect(() => () => void (roof && free(roof)), [roof]);
  const top = plan.floors.length - 1;
  const at = (l: number) => l * (plan.floorHeight + show.apart);
  return (
    <group position={[site.transform.x, y, -site.transform.y]} rotation={[0, site.transform.rot, 0]}>
      {show.levels.map((l) => (
        <Lift key={l} to={at(l)} reduced={reduced}>
          <Storey
            plan={plan}
            level={l}
            view={show.open === l || show.apart > 0 ? show.walls : 'up'}
            see={(show.open === l || show.apart > 0) && show.walls === 'up' && !show.ceilings}
            style={style}
            assets={assets}
            mats={mats}
            ceiling={show.ceilings}
            hide={hide}
            doorsOpen={show.doorsOpen}
            onRoom={onRoom}
            onItem={onItem}
            shadows={shadows}
          />
          {l === top && roof && <Meshes list={roof} mats={mats} />}
          {selected?.level === l && <Outline plan={plan} level={l} id={selected.id} />}
        </Lift>
      ))}
      {show.grounds !== 'none' && (
        <GroundsView plan={plan} site={site} assets={assets} mats={mats} street={show.grounds === 'full'} />
      )}
      {children}
    </group>
  );
}

function Outline({ plan, level, id }: { plan: HousePlan; level: number; id: string }) {
  const r = plan.floors[level].rooms.find((q) => q.id === id);
  const g = useMemo(() => {
    if (!r) return null;
    const c = clearBox(r, plan);
    const s = new THREE.Shape(boxPoly(c).map((p) => new THREE.Vector2(p.x, p.y)));
    const k = 0.07;
    s.holes.push(
      new THREE.Path(
        boxPoly({ x0: c.x0 + k, x1: c.x1 - k, y0: c.y0 + k, y1: c.y1 - k }).map(
          (p) => new THREE.Vector2(p.x, p.y),
        ),
      ),
    );
    return new THREE.ShapeGeometry(s).rotateX(-Math.PI / 2);
  }, [r, plan]);
  useEffect(() => () => g?.dispose(), [g]);
  if (!g) return null;
  return (
    <mesh geometry={g} position-y={0.016} renderOrder={3}>
      <meshBasicMaterial color="#0b6bd3" toneMapped={false} />
    </mesh>
  );
}

function GroundsView({
  plan,
  site,
  assets,
  mats,
  street,
}: {
  plan: HousePlan;
  site: HouseSite;
  assets: Assets;
  mats: Materials;
  street: boolean;
}) {
  const g = useMemo(() => groundsOf(plan, site, street), [plan, site, street]);
  useEffect(
    () => () => {
      g.lawn.dispose();
      for (const q of g.parts.values()) q.dispose();
    },
    [g],
  );
  return (
    <group>
      <mesh geometry={g.lawn} material={mats.grass} position-y={GROUND} receiveShadow />
      {[...g.parts].map(([k, geometry]) => (
        <mesh
          key={k}
          geometry={geometry}
          material={mats[k]}
          castShadow={k !== 'line' && k !== 'earth'}
          receiveShadow
        />
      ))}
      <Items list={g.items} assets={assets} mats={mats} ceiling={0} />
    </group>
  );
}

/** One lamp per room, in the middle of its ceiling, in scene coordinates. */
export function lampsOf(
  plan: HousePlan,
  site: HouseSite,
  y: number,
  levels: number[],
  apart: number,
  low = false,
): Lamp[] {
  return levels.flatMap((l) =>
    plan.floors[l].rooms
      .filter((r) => !['terrace', 'courtyard', 'lift'].includes(r.kind))
      .map((r) => {
        const c = clearBox(r, plan);
        const p = toWorld(mid(c), site.transform);
        const size = Math.hypot(c.x1 - c.x0, c.y1 - c.y0);
        return {
          at: [
            p.x,
            y + l * (plan.floorHeight + apart) + (low ? 1.9 : plan.floorHeight - SLAB - 0.45),
            -p.y,
          ] as [number, number, number],
          reach: Math.max(4.5, size * 1.25),
          power: 5 + size * 1.5,
        };
      }),
  );
}
export const pickKey = (p: Pick) => `${p.level}|${p.room}|${p.index}`;
export { roomKey };
