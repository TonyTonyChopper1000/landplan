// The live models further down the homepage. Each one builds itself when it comes into view, rebuilds when a control
// changes the plan, and turns with the page as it scrolls. Nothing renders once it has settled.
import { useEffect, useMemo, useRef, useState, type Ref } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { bbox, centroid } from '@/engine/geometry';
import type { Layout, Plot } from '@/engine/types';
import { bandColor } from '@/features/studio/style';
import { Towers } from '@/features/three/Scene';
import { d, w } from '@/house/geom';
import type { HousePlan } from '@/house/types';
import { HouseModel, type HouseView } from '@/scene/HouseModel';
import { Tag } from '@/scene/Tag';
import { Rig, type Pose, type RigHandle } from '@/scene/Rig';
import { Light, PLOT_TOP, SiteModel, type SiteView } from '@/scene/SiteModel';
import { materials, themes, type Role, type ThemeName } from '@/theme/tokens';

export type SiteScene = {
  kind: 'site';
  layout: Layout;
  show: SiteView;
  /** Plots coloured by size, as in the drawings. */
  bands?: boolean;
  /** Plots shaded by this share, 0 to 1, from pale to deep. */
  shade?: (p: Plot) => number;
  height?: (p: Plot) => number;
  selected?: number | null;
  /** Text kept over the selected plot. */
  tag?: string;
  onPick?: (no: number) => void;
};
export type HouseScene = { kind: 'house'; plan: HousePlan; open: boolean };
export type ModelScene = SiteScene | HouseScene;

type Live = SiteView & HouseView;
const NONE: Live = { trace: 0, ground: 0, plots: 0, mass: 0, grow: 0, lift: 0, upper: 0, furniture: 0 };
/** Start and length of each part of a build, as a share of the whole. */
const PART: Record<keyof Live, [number, number]> = {
  trace: [0, 0.4],
  ground: [0.18, 0.3],
  plots: [0.32, 0.45],
  mass: [0.62, 0.38],
  grow: [0, 0.4],
  upper: [0.35, 0.35],
  furniture: [0.5, 0.3],
  lift: [0.62, 0.38],
};
const goalOf = (s: ModelScene): Live =>
  s.kind === 'site'
    ? { ...NONE, ...s.show }
    : { ...NONE, grow: 1, upper: 1, furniture: 1, lift: s.open ? 1 : 0 };

function Build({
  live,
  scene,
  subject,
  replay,
  active,
  reduced,
}: {
  live: { current: Live };
  scene: ModelScene;
  subject: unknown;
  replay: number;
  active: boolean;
  reduced: boolean;
}) {
  const { invalidate } = useThree();
  const run = useRef<{ a: Live; b: Live; t: number; s: number } | null>(null);
  const seen = useRef<{ subject: unknown; replay: number } | null>(null);
  const goal = goalOf(scene);
  const key = Object.values(goal).join();
  useEffect(() => {
    if (!active) return;
    const was = seen.current;
    seen.current = { subject, replay };
    if (reduced) {
      Object.assign(live.current, goal);
      run.current = null;
    } else if (!was || was.replay !== replay) {
      Object.assign(live.current, NONE);
      run.current = { a: { ...NONE }, b: goal, t: 0, s: 2.4 };
    } else if (was.subject !== subject) {
      // The plan changed: plots, houses and rooms settle back in, the land stays put.
      const a = {
        ...live.current,
        plots: Math.min(live.current.plots, 0.45),
        mass: 0,
        upper: 0.3,
        furniture: 0,
        lift: 0,
      };
      Object.assign(live.current, a);
      run.current = { a, b: goal, t: 0, s: 1.1 };
    } else run.current = { a: { ...live.current }, b: goal, t: 0, s: 0.9 };
    invalidate();
  }, [key, subject, replay, active, reduced]); // eslint-disable-line react-hooks/exhaustive-deps
  useFrame((_, dt) => {
    const r = run.current;
    if (!r) return;
    r.t = Math.min(1, r.t + Math.min(dt, 0.05) / r.s);
    for (const k of Object.keys(PART) as (keyof Live)[]) {
      const [t0, len] = PART[k];
      const e = 1 - (1 - Math.min(1, Math.max(0, (r.t - t0) / len))) ** 3;
      live.current[k] = r.a[k] + (r.b[k] - r.a[k]) * e;
    }
    if (r.t >= 1) run.current = null;
    else invalidate();
  });
  return null;
}

/** Turns its children with the page: the model swings round as it crosses the screen, and stops when scrolling stops. */
function Turntable({
  centre,
  amount,
  children,
}: {
  centre: [number, number];
  amount: number;
  children: React.ReactNode;
}) {
  const g = useRef<THREE.Group>(null);
  const to = useRef(0);
  const { gl, invalidate } = useThree();
  useEffect(() => {
    if (!amount) return void (to.current = 0);
    const read = () => {
      const r = gl.domElement.getBoundingClientRect();
      const k = (r.top + r.height / 2 - innerHeight / 2) / (innerHeight / 2 + r.height / 2);
      to.current = Math.max(-1, Math.min(1, k)) * amount;
      invalidate();
    };
    read();
    addEventListener('scroll', read, { passive: true });
    return () => removeEventListener('scroll', read);
  }, [amount, gl, invalidate]);
  useFrame((_, dt) => {
    const q = g.current;
    if (!q) return;
    const gap = to.current - q.rotation.y;
    if (Math.abs(gap) < 0.0005) return void (q.rotation.y = to.current);
    q.rotation.y += gap * (1 - Math.exp(-9 * Math.min(dt, 0.05)));
    invalidate();
  });
  return (
    <group position={[centre[0], 0, centre[1]]}>
      <group ref={g}>
        <group position={[-centre[0], 0, -centre[1]]}>{children}</group>
      </group>
    </group>
  );
}

function Rise({ live, children }: { live: { current: Live }; children: React.ReactNode }) {
  const g = useRef<THREE.Group>(null);
  useFrame(() => {
    if (!g.current) return;
    g.current.visible = live.current.mass > 0.001;
    g.current.scale.y = Math.max(0.001, live.current.mass);
  });
  return <group ref={g}>{children}</group>;
}

export default function ModelCanvas({
  scene,
  theme,
  active,
  reduced,
  replay,
  onReady,
  rig,
}: {
  scene: ModelScene;
  theme: ThemeName;
  active: boolean;
  reduced: boolean;
  replay: number;
  onReady: () => void;
  rig: Ref<RigHandle>;
}) {
  const live = useRef<Live>({ ...NONE });
  const [lost, setLost] = useState(false);
  const layout = scene.kind === 'site' ? scene.layout : null;
  const plan = scene.kind === 'house' ? scene.plan : null;
  const raised = scene.kind === 'site' && !!scene.height;
  const pose = useMemo<Pose>(() => {
    if (layout) {
      const b = bbox(layout.parcel);
      const c = centroid(layout.parcel);
      const tall = layout.params.site.projectType === 'apartments';
      return {
        target: [Math.round(c.x), tall ? 22 : 0, -Math.round(c.y)],
        size: Math.round(Math.hypot(b.x1 - b.x0, b.y1 - b.y0) * (tall ? 1.02 : 0.93)),
        azimuth: 0.42,
        polar: tall ? 1.08 : raised ? 0.7 : 0.88,
      };
    }
    const f = plan!.footprint;
    return {
      target: [f.x0 + w(f) / 2, plan!.floors.length * 2.6, -(f.y0 + d(f) / 2)],
      size: Math.hypot(w(f), d(f)) * 1.42,
      azimuth: 0.62,
      polar: 1,
    };
  }, [layout, plan, raised]);
  const bands = scene.kind === 'site' && scene.bands;
  const shade = scene.kind === 'site' ? scene.shade : undefined;
  const tint = useMemo(() => {
    const t = themes[theme];
    if (shade)
      return (p: Plot) =>
        `#${new THREE.Color(t.tint).lerp(new THREE.Color(t['chart-1']), shade(p)).getHexString()}`;
    if (!bands) return undefined;
    const base = new THREE.Color(materials[theme].plot);
    return (p: Plot) =>
      `#${new THREE.Color(t[bandColor(p).slice(6, -1) as Role]).lerp(base, 0.12).getHexString()}`;
  }, [bands, shade, theme]);
  const spot =
    scene.kind === 'site' && scene.selected != null
      ? scene.layout.plots.find((p) => p.no === scene.selected)
      : undefined;
  if (lost) throw new Error('webgl-lost');
  return (
    <Canvas
      flat
      shadows
      frameloop={active ? 'demand' : 'never'}
      dpr={[1, 1.5]}
      camera={{ fov: 26, near: 1, far: 3500 }}
      gl={{ antialias: true, alpha: true }}
      onCreated={({ gl }) => {
        gl.domElement.addEventListener('webglcontextlost', (e) => (e.preventDefault(), setLost(true)));
        requestAnimationFrame(() => requestAnimationFrame(onReady));
      }}
      aria-hidden
    >
      <Light theme={theme} centre={[pose.target[0], 0, pose.target[2]]} size={pose.size * 1.3} />
      <Rig pose={pose} reduced={reduced} pageScroll handle={rig} />
      <Build
        live={live}
        scene={scene}
        subject={layout ?? plan}
        replay={replay}
        active={active}
        reduced={reduced}
      />
      <Turntable centre={[pose.target[0], pose.target[2]]} amount={reduced ? 0 : 0.6}>
        {scene.kind === 'site' ? (
          <>
            <SiteModel
              layout={scene.layout}
              theme={theme}
              view={live.current}
              live={live}
              tint={tint}
              height={scene.height}
              masses={!scene.height}
              detail
              selected={scene.selected}
              onPick={scene.onPick}
            />
            {scene.layout.params.site.projectType === 'apartments' && (
              <Rise live={live}>
                <Towers layout={scene.layout} theme={theme} detail />
              </Rise>
            )}
            {spot && scene.tag && (
              <Tag
                at={[spot.centroid.x, (scene.height?.(spot) ?? PLOT_TOP) + 9, -spot.centroid.y]}
                text={scene.tag}
                size={14}
              />
            )}
          </>
        ) : (
          <HouseModel
            plan={scene.plan}
            transform={{ x: 0, y: 0, rot: 0 }}
            theme={theme}
            view={live.current}
            live={live}
          />
        )}
      </Turntable>
    </Canvas>
  );
}
