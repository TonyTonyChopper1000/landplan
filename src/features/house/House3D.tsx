import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Line } from '@react-three/drei';
import * as THREE from 'three';
import { useReducedMotion } from 'motion/react';
import { Button, IconButton, Notice, Segmented } from '@/components/ui/controls';
import type { Layout } from '@/engine/types';
import { hasWebGL } from '@/features/landing/sample';
import { clearBox, d, mid, openingLine, shell, toWorld, w } from '@/house/geom';
import type { HousePlan, HouseRecord } from '@/house/types';
import { HouseAxo } from '@/scene/axo';
import { HouseModel, type HouseView } from '@/scene/HouseModel';
import { Rig, type Pose, type RigHandle } from '@/scene/Rig';
import { Light, PLOT_TOP, SITE_FULL, SiteModel } from '@/scene/SiteModel';
import { useUi } from '@/state/ui';
import { materials, themes } from '@/theme/tokens';
import { Tag } from '@/scene/Tag';
import { useHouse, type Mode3 } from './store';

/** Ease a set of numbers toward a goal, then stop asking for frames. */
function Ease({ live, to, reduced }: { live: { current: HouseView }; to: HouseView; reduced: boolean }) {
  const { invalidate } = useThree();
  const run = useRef<{ a: HouseView; k: number } | null>(null);
  useEffect(() => {
    if (reduced) Object.assign(live.current, to);
    else run.current = { a: { ...live.current }, k: 0 };
    invalidate();
  }, [to, reduced, live, invalidate]);
  useFrame((_, dt) => {
    const r = run.current;
    if (!r) return;
    r.k = Math.min(1, r.k + Math.min(dt, 0.05) / 0.45);
    const e = 1 - (1 - r.k) ** 4;
    for (const n of Object.keys(to) as (keyof HouseView)[]) live.current[n] = r.a[n] + (to[n] - r.a[n]) * e;
    if (r.k >= 1) run.current = null;
    else invalidate();
  });
  return null;
}

function Ground({ house, theme }: { house: HouseRecord; theme: 'light' | 'dark' }) {
  const m = materials[theme];
  const t = themes[theme];
  const s = house.site;
  const shape = useMemo(
    () => new THREE.Shape(s.polygon.map((p) => new THREE.Vector2(p.x, p.y))),
    [s.polygon],
  );
  return (
    <group position={[s.transform.x, 0, -s.transform.y]} rotation={[0, s.transform.rot, 0]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 0]} receiveShadow>
        <shapeGeometry args={[shape]} />
        <meshStandardMaterial color={m.plot} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[s.width / 2, -0.06, 3.2]} receiveShadow>
        <planeGeometry args={[s.width + 10, 6]} />
        <meshStandardMaterial color={m.road} />
      </mesh>
      <Line
        points={[...s.polygon, s.polygon[0]].map((p) => [p.x, 0.02, -p.y] as [number, number, number])}
        color={t.ink}
        lineWidth={2}
      />
    </group>
  );
}

const VIEWS: Record<Mode3, HouseView> = {
  cutaway: { grow: 1, lift: 0, upper: 0, furniture: 1 },
  exploded: { grow: 1, lift: 1, upper: 1, furniture: 1 },
  top: { grow: 0.45, lift: 0, upper: 0, furniture: 1 },
  site: { grow: 1, lift: 0, upper: 1, furniture: 1 },
};

export function House3D({ layout }: { layout?: Layout | null }) {
  const { house, floor, sel, mode, set } = useHouse();
  const theme = useUi((s) => s.theme);
  const reduced = !!useReducedMotion();
  const [gl] = useState(hasWebGL);
  const [lost, setLost] = useState(false);
  const live = useRef<HouseView>({ ...VIEWS[mode] });
  const rig = useRef<RigHandle>(null);
  const plan = house!.plan!;
  const site = house!.site;
  const linked = !!(layout && house!.link && !house!.review);
  const y = linked ? PLOT_TOP : 0;
  const pose = useMemo<Pose>(() => {
    const c = toWorld(mid(plan.footprint), site.transform);
    const span = Math.hypot(w(plan.footprint), d(plan.footprint));
    const rot = site.transform.rot;
    if (mode === 'top')
      return { target: [c.x, floor * plan.floorHeight, -c.y], size: span * 1.15, azimuth: rot, polar: 0 };
    if (mode === 'site')
      return { target: [c.x, 2, -c.y], size: linked ? 90 : span * 2.2, azimuth: rot + 0.6, polar: 0.9 };
    if (mode === 'exploded')
      return {
        target: [c.x, plan.floors.length * 2.3, -c.y],
        size: span * (1.05 + plan.floors.length * 0.24),
        azimuth: rot + 0.62,
        polar: 1,
      };
    return {
      target: [c.x, floor * plan.floorHeight + 1, -c.y],
      size: span * 1.15,
      azimuth: rot + 0.55,
      polar: 0.82,
    };
  }, [plan, site, mode, floor, linked]);
  const hide = useMemo(() => (house!.link ? [house!.link.plotNo] : []), [house]);
  const single = mode === 'cutaway' || mode === 'top';
  if (!gl || lost)
    return (
      <div className="drawing-ground flex h-full flex-col gap-3 p-4">
        <Notice tone="info">
          3D needs WebGL, which this browser is not providing. This drawing shows the same rooms and sizes.
          The floor plan and all edits still work.
        </Notice>
        <HouseAxo plan={plan} theme={theme} className="min-h-0 flex-1" />
      </div>
    );
  const label = sel && plan.floors[sel.level]?.rooms.find((r) => r.id === sel.id);
  const lp = label && toWorld(mid(clearBox(label, plan)), site.transform);
  return (
    <div className="relative h-full bg-sunken">
      <Canvas
        flat
        shadows
        frameloop="demand"
        dpr={[1, 1.75]}
        camera={{ fov: 28, near: 0.5, far: 2500 }}
        gl={{ antialias: true, preserveDrawingBuffer: true }}
        onCreated={({ gl: g }) =>
          g.domElement.addEventListener('webglcontextlost', (e) => (e.preventDefault(), setLost(true)))
        }
        aria-label={`3D view of ${house!.name}`}
      >
        <color attach="background" args={[themes[theme].sunken]} />
        <Light theme={theme} centre={[pose.target[0], 0, pose.target[2]]} size={mode === 'site' ? 80 : 30} />
        <Rig pose={pose} reduced={reduced} wheel handle={rig} />
        <Ease live={live} to={VIEWS[mode]} reduced={reduced} />
        {linked ? (
          <SiteModel
            layout={layout!}
            theme={theme}
            view={SITE_FULL}
            selected={house!.link!.plotNo}
            hide={hide}
          />
        ) : (
          <Ground house={house!} theme={theme} />
        )}
        <HouseModel
          plan={plan}
          transform={site.transform}
          theme={theme}
          view={live.current}
          live={live}
          floor={single ? floor : null}
          roof={mode === 'site'}
          hideNear={mode !== 'site'}
          selected={sel?.id ?? null}
          onPick={(id, level) => set({ sel: { id, level }, floor: level })}
          y={y}
        />
        {label && lp && single && sel!.level === floor && (
          <Tag at={[lp.x, y + floor * plan.floorHeight + 1.4, -lp.y]} text={label.name} />
        )}
      </Canvas>
      <div className="absolute top-3 left-3 max-w-[calc(100%-24px)]">
        <Segmented
          label="3D view"
          size="sm"
          value={mode}
          onChange={(m) => set({ mode: m })}
          options={[
            { value: 'cutaway', label: 'Cutaway' },
            {
              value: 'exploded',
              label: 'Floors apart',
              disabled: plan.floors.length < 2 ? 'This house has one floor' : undefined,
            },
            { value: 'top', label: 'From above' },
            { value: 'site', label: linked ? 'In the site' : 'Outside' },
          ]}
        />
      </div>
      <div className="absolute right-3 bottom-3 flex gap-1 rounded bg-surface p-1 shadow-[var(--shadow-pop)]">
        <IconButton icon="zoomout" label="Zoom out" onClick={() => rig.current?.zoom(1 / 1.3)} />
        <IconButton icon="zoomin" label="Zoom in" onClick={() => rig.current?.zoom(1.3)} />
        <IconButton icon="rotate" label="Turn the view" onClick={() => rig.current?.orbit(Math.PI / 6, 0)} />
        <IconButton icon="fit" label="Reset the camera" onClick={() => rig.current?.reset()} />
      </div>
      {mode === 'site' && linked && (
        <p className="absolute bottom-3 left-3 rounded bg-surface px-3 py-2 text-[13px] text-muted">
          Plain blocks are possible future houses, not designs.
        </p>
      )}
    </div>
  );
}

type Walk = { x: number; y: number; yaw: number; pitch: number };
/** You can stand inside a room or in a doorway between two rooms, and nowhere else. */
function free(plan: HousePlan, level: number, x: number, y: number) {
  const f = plan.floors[level];
  const r = 0.22;
  for (const q of f.rooms) {
    const c = clearBox(q, plan);
    if (x > c.x0 + r && x < c.x1 - r && y > c.y0 + r && y < c.y1 - r) return true;
  }
  const S = shell(plan);
  return f.openings.some((o) => {
    if (o.kind === 'window') return false;
    const l = openingLine(f, o, S);
    if (!l) return false;
    const along = l.axis === 'v' ? y : x;
    const across = l.axis === 'v' ? x : y;
    return Math.abs(across - l.c) < 0.5 && Math.abs(along - o.at) < o.width / 2 - 0.1;
  });
}

function Walker({
  plan,
  level,
  live,
  keys,
  house,
  y,
}: {
  plan: HousePlan;
  level: number;
  live: { current: Walk };
  keys: { current: Set<string> };
  house: HouseRecord;
  y: number;
}) {
  const { camera, invalidate, gl } = useThree();
  const t = house.site.transform;
  useEffect(() => {
    const el = gl.domElement;
    let last: { x: number; y: number; id: number } | null = null;
    const down = (e: PointerEvent) => {
      last = { x: e.clientX, y: e.clientY, id: e.pointerId };
      el.setPointerCapture(e.pointerId);
    };
    const move = (e: PointerEvent) => {
      if (!last || last.id !== e.pointerId) return;
      live.current.yaw += (e.clientX - last.x) * 0.0045;
      live.current.pitch = Math.max(-0.9, Math.min(0.9, live.current.pitch + (e.clientY - last.y) * 0.0035));
      last = { ...last, x: e.clientX, y: e.clientY };
      invalidate();
    };
    const up = () => (last = null);
    el.style.touchAction = 'none';
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    return () => {
      el.removeEventListener('pointerdown', down);
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
    };
  }, [gl, invalidate, live]);
  useFrame((_, dt) => {
    const k = keys.current;
    const s = live.current;
    const step = Math.min(dt, 0.05);
    if (k.has('tl')) s.yaw += 1.7 * step;
    if (k.has('tr')) s.yaw -= 1.7 * step;
    const fwd = (k.has('f') ? 1 : 0) - (k.has('b') ? 1 : 0);
    const side = (k.has('r') ? 1 : 0) - (k.has('l') ? 1 : 0);
    if (fwd || side) {
      const v = (k.has('fast') ? 2.6 : 1.5) * step;
      const dx = (Math.cos(s.yaw) * fwd + Math.sin(s.yaw) * side) * v;
      const dy = (Math.sin(s.yaw) * fwd - Math.cos(s.yaw) * side) * v;
      // Try the full step, then slide along a wall.
      if (free(plan, level, s.x + dx, s.y + dy)) {
        s.x += dx;
        s.y += dy;
      } else if (free(plan, level, s.x + dx, s.y)) s.x += dx;
      else if (free(plan, level, s.x, s.y + dy)) s.y += dy;
    }
    const p = toWorld({ x: s.x, y: s.y }, t);
    const eye = y + level * plan.floorHeight + 1.58;
    camera.position.set(p.x, eye, -p.y);
    const a = s.yaw + t.rot;
    camera.lookAt(
      p.x + Math.cos(a) * Math.cos(s.pitch),
      eye + Math.sin(s.pitch),
      -(p.y + Math.sin(a) * Math.cos(s.pitch)),
    );
    if (k.size) invalidate();
  });
  return null;
}

const KEY: Record<string, string> = {
  ArrowUp: 'f',
  w: 'f',
  W: 'f',
  ArrowDown: 'b',
  s: 'b',
  S: 'b',
  ArrowLeft: 'tl',
  ArrowRight: 'tr',
  a: 'l',
  A: 'l',
  d: 'r',
  D: 'r',
  q: 'tl',
  e: 'tr',
  Shift: 'fast',
};

export function WalkView({ layout }: { layout?: Layout | null }) {
  const { house, floor, sel, set } = useHouse();
  const theme = useUi((s) => s.theme);
  const plan = house!.plan!;
  const [gl] = useState(hasWebGL);
  const keys = useRef(new Set<string>());
  const wrap = useRef<HTMLDivElement>(null);
  const poke = useRef<() => void>(() => undefined);
  const linked = !!(layout && house!.link && !house!.review);
  const y = linked ? PLOT_TOP : 0;
  const live = useRef<Walk>({ x: 0, y: 0, yaw: Math.PI / 2, pitch: 0 });
  const rooms = plan.floors[floor].rooms.filter((r) => !['lift', 'courtyard'].includes(r.kind));
  const room =
    (sel?.level === floor && rooms.find((r) => r.id === sel.id)) ||
    rooms.find((r) => r.kind === (floor ? 'hall' : 'living')) ||
    rooms[0];
  const stand = useMemo(() => {
    const c = clearBox(room, plan);
    // Start near the corner with the longest view, looking across the room.
    const wide = w(c) > d(c);
    return {
      x: c.x0 + 0.45,
      y: c.y0 + 0.45,
      yaw: wide ? Math.atan2(d(c) * 0.6, w(c)) : Math.atan2(d(c), w(c) * 0.7),
      pitch: -0.08,
    };
  }, [room, plan]);
  useEffect(() => {
    Object.assign(live.current, stand);
    poke.current();
  }, [stand]);
  useEffect(() => {
    wrap.current?.focus();
    const down = (e: KeyboardEvent) => {
      const k = KEY[e.key];
      if (!k || (e.target as HTMLElement).closest('input,select,textarea,[role=radiogroup],[role=menu]'))
        return;
      e.preventDefault();
      keys.current.add(k);
      poke.current();
    };
    const up = (e: KeyboardEvent) => keys.current.delete(KEY[e.key]);
    const clear = () => keys.current.clear();
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', clear);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', clear);
    };
  }, []);
  const hold = (k: string) => ({
    onPointerDown: (e: React.PointerEvent) => {
      e.preventDefault();
      keys.current.add(k);
      poke.current();
    },
    onPointerUp: () => keys.current.delete(k),
    onPointerLeave: () => keys.current.delete(k),
    onPointerCancel: () => keys.current.delete(k),
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
  });
  if (!gl)
    return (
      <div className="drawing-ground h-full p-4">
        <Notice tone="info">
          The walkthrough needs WebGL, which this browser is not providing. Use the floor plan or open this
          house in another browser.
        </Notice>
      </div>
    );
  const pad =
    'flex h-12 w-12 touch-none items-center justify-center rounded bg-surface shadow-[var(--shadow-pop)] select-none active:bg-tint';
  return (
    <div ref={wrap} tabIndex={-1} className="relative h-full bg-sunken outline-none">
      <Canvas
        flat
        shadows
        frameloop="demand"
        dpr={[1, 1.75]}
        camera={{ fov: 68, near: 0.05, far: 800 }}
        gl={{ antialias: true, preserveDrawingBuffer: true }}
        onCreated={(s) => (poke.current = () => s.invalidate())}
        aria-label={`Walkthrough, ${plan.floors[floor].name}`}
      >
        <color attach="background" args={[theme === 'dark' ? '#1b2a33' : '#dfe9ee']} />
        <Light
          theme={theme}
          centre={[
            toWorld(mid(plan.footprint), house!.site.transform).x,
            0,
            -toWorld(mid(plan.footprint), house!.site.transform).y,
          ]}
          size={26}
        />
        <hemisphereLight intensity={0.8} />
        {linked ? (
          <SiteModel layout={layout!} theme={theme} view={SITE_FULL} hide={[house!.link!.plotNo]} />
        ) : (
          <Ground house={house!} theme={theme} />
        )}
        <HouseModel
          plan={plan}
          transform={house!.site.transform}
          theme={theme}
          view={{ grow: 1, lift: 0, upper: 1, furniture: 1 }}
          roof
          hideNear={false}
          y={y}
        />
        <Walker plan={plan} level={floor} live={live} keys={keys} house={house!} y={y} />
      </Canvas>
      <div className="absolute top-3 left-3 flex max-w-[calc(100%-24px)] flex-wrap items-center gap-2 rounded bg-surface p-1.5">
        <label className="flex items-center gap-2 pl-1.5 text-[14px]">
          Stand in
          <select
            value={room.id}
            onChange={(e) => set({ sel: { level: floor, id: e.target.value } })}
            className="ctl h-8 max-w-44 rounded border border-line-strong bg-surface px-2"
          >
            {rooms.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
        </label>
        {plan.floors.length > 1 && (
          <Button
            size="sm"
            onClick={() => {
              const up = (floor + 1) % plan.floors.length;
              const s = plan.floors[up].rooms.find((r) => r.kind === 'hall') ?? plan.floors[up].rooms[0];
              set({ floor: up, sel: { level: up, id: s.id } });
            }}
          >
            {floor + 1 < plan.floors.length
              ? `Go up to the ${plan.floors[floor + 1].name.toLowerCase()}`
              : 'Go down to the ground floor'}
          </Button>
        )}
      </div>
      <div className="absolute bottom-3 left-3 grid grid-cols-3 gap-1">
        <button type="button" aria-label="Turn left" className={pad} {...hold('tl')}>
          ↺
        </button>
        <button type="button" aria-label="Walk forward" className={pad} {...hold('f')}>
          ↑
        </button>
        <button type="button" aria-label="Turn right" className={pad} {...hold('tr')}>
          ↻
        </button>
        <button type="button" aria-label="Step left" className={pad} {...hold('l')}>
          ←
        </button>
        <button type="button" aria-label="Walk back" className={pad} {...hold('b')}>
          ↓
        </button>
        <button type="button" aria-label="Step right" className={pad} {...hold('r')}>
          →
        </button>
      </div>
      <p className="absolute right-3 bottom-3 rounded bg-surface px-3 py-2 text-[13px] text-muted max-md:hidden">
        Drag to look. Arrow keys or W A S D to walk.
      </p>
    </div>
  );
}
