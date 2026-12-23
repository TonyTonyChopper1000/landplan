import { useEffect, useMemo, useRef, useState, type Ref } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Line } from '@react-three/drei';
import type { Layout, Plot } from '@/engine/types';
import { bbox, centroid } from '@/engine/geometry';
import { clearBox, d, envelope, mid, toWorld, w } from '@/house/geom';
import type { HousePlan, HouseSite } from '@/house/types';
import { HouseModel, type HouseView } from '@/scene/HouseModel';
import { Rig, type Pose, type RigHandle } from '@/scene/Rig';
import { Light, PLOT_TOP, SiteModel, type SiteView } from '@/scene/SiteModel';
import { themes, type ThemeName } from '@/theme/tokens';
import { Tag } from '@/scene/Tag';
import type { Stage } from './sample';

const seg = (t: number, a: number, b: number) => {
  const k = Math.min(1, Math.max(0, (t - a) / (b - a)));
  return 1 - (1 - k) ** 3;
};
export const LENGTH = 7;
type Live = SiteView & HouseView & { foot: number };
const END: Record<Stage, Live> = {
  site: { trace: 1, ground: 1, plots: 1, mass: 1, grow: 1, lift: 0, upper: 1, furniture: 0, foot: 0 },
  plot: { trace: 1, ground: 1, plots: 1, mass: 0, grow: 0, lift: 0, upper: 0, furniture: 0, foot: 1 },
  plan: { trace: 1, ground: 1, plots: 1, mass: 0, grow: 0.45, lift: 0, upper: 0, furniture: 1, foot: 1 },
  '3d': { trace: 1, ground: 1, plots: 1, mass: 0, grow: 1, lift: 1, upper: 1, furniture: 1, foot: 1 },
};
/** The seven-second build: boundary, roads and parks, plots, one plot, its footprint, walls, then the furnished cutaway. */
const film = (t: number): Live => ({
  trace: seg(t, 0, 1),
  ground: seg(t, 0.8, 1.8),
  plots: seg(t, 1.5, 2.8),
  mass: seg(t, 2.3, 3) * (1 - seg(t, 3.1, 3.8)),
  foot: seg(t, 4.1, 4.8),
  grow: seg(t, 4.6, 5.6),
  upper: seg(t, 5.7, 6.5),
  lift: seg(t, 6, 6.9),
  furniture: seg(t, 5.4, 6.4),
});
const stageAt = (t: number): Stage => (t < 3 ? 'site' : t < 4.6 ? 'plot' : t < 5.7 ? 'plan' : '3d');

function Driver({
  live,
  stage,
  playing,
  from,
  onStage,
  onDone,
}: {
  live: { current: Live };
  stage: Stage;
  playing: boolean;
  from: { current: number };
  onStage: (s: Stage) => void;
  onDone: () => void;
}) {
  const { invalidate } = useThree();
  const tween = useRef<{ a: Live; b: Live; k: number } | null>(null);
  const shown = useRef(stage);
  useEffect(() => {
    if (playing) {
      tween.current = null;
      shown.current = stageAt(from.current);
      onStage(shown.current);
    } else tween.current = { a: { ...live.current }, b: END[stage], k: 0 };
    invalidate();
  }, [playing, stage]); // eslint-disable-line react-hooks/exhaustive-deps
  useFrame((_, dt) => {
    const step = Math.min(dt, 0.05);
    if (playing) {
      from.current = Math.min(LENGTH, from.current + step);
      Object.assign(live.current, film(from.current));
      const s = stageAt(from.current);
      if (s !== shown.current) onStage((shown.current = s));
      if (from.current >= LENGTH) onDone();
      invalidate();
    } else if (tween.current) {
      const q = tween.current;
      q.k = Math.min(1, q.k + step / 0.48);
      const e = 1 - (1 - q.k) ** 4;
      for (const n of Object.keys(q.b) as (keyof Live)[]) live.current[n] = q.a[n] + (q.b[n] - q.a[n]) * e;
      if (q.k >= 1) tween.current = null;
      else invalidate();
    }
  });
  return null;
}

function Footprint({
  site,
  plan,
  live,
  theme,
}: {
  site: HouseSite;
  plan: HousePlan | null;
  live: { current: Live };
  theme: ThemeName;
}) {
  const ref = useRef<{ visible: boolean } | null>(null);
  const t = themes[theme];
  const at = (p: { x: number; y: number }, y: number): [number, number, number] => {
    const q = toWorld(p, site.transform);
    return [q.x, y, -q.y];
  };
  const env = envelope(site)[0] ?? [];
  const f = plan?.footprint;
  useFrame(() => {
    if (ref.current) ref.current.visible = live.current.foot > 0.05;
  });
  return (
    <group ref={ref as never}>
      {env.length > 2 && (
        <Line
          points={[...env, env[0]].map((p) => at(p, PLOT_TOP + 0.08))}
          color={t.muted}
          lineWidth={1.5}
          dashed
          dashSize={0.5}
          gapSize={0.35}
        />
      )}
      {f && (
        <Line
          points={[
            { x: f.x0, y: f.y0 },
            { x: f.x1, y: f.y0 },
            { x: f.x1, y: f.y1 },
            { x: f.x0, y: f.y1 },
            { x: f.x0, y: f.y0 },
          ].map((p) => at(p, PLOT_TOP + 0.1))}
          color={t.accent}
          lineWidth={3}
        />
      )}
    </group>
  );
}

export default function SampleCanvas({
  layout,
  plot,
  site,
  plan,
  stage,
  floor,
  playing,
  clock,
  theme,
  reduced,
  active,
  onPick,
  onStage,
  onDone,
  onUser,
  onReady,
  rig,
}: {
  layout: Layout;
  plot: Plot;
  site: HouseSite;
  plan: HousePlan | null;
  stage: Stage;
  floor: number;
  playing: boolean;
  clock: { current: number };
  theme: ThemeName;
  reduced: boolean;
  active: boolean;
  onPick: (no: number) => void;
  onStage: (s: Stage) => void;
  onDone: () => void;
  onUser: () => void;
  onReady: () => void;
  rig: Ref<RigHandle>;
}) {
  const live = useRef<Live>({ ...(playing ? film(clock.current) : END[stage]) });
  const [lost, setLost] = useState(false);
  const pose = useMemo<Pose>(() => {
    const b = bbox(layout.parcel);
    const c = centroid(layout.parcel);
    const p = toWorld({ x: site.width / 2, y: site.depth / 2 }, site.transform);
    const rot = site.transform.rot;
    const f = plan ? toWorld(mid(plan.footprint), site.transform) : p;
    const span = plan ? Math.hypot(w(plan.footprint), d(plan.footprint)) : 14;
    if (stage === 'site')
      return {
        target: [c.x, 0, -c.y],
        size: Math.hypot(b.x1 - b.x0, b.y1 - b.y0) * 0.78,
        tall: Math.hypot(b.x1 - b.x0, b.y1 - b.y0) * 0.98,
        azimuth: 0.42,
        polar: 0.86,
      };
    if (stage === 'plot')
      return {
        target: [p.x, 0, -p.y],
        size: Math.hypot(site.width, site.depth) * 1.75,
        azimuth: rot + 0.35,
        polar: 0.7,
      };
    if (stage === 'plan')
      return { target: [f.x, 0, -f.y], size: span * 1.7, tall: span * 1.16, azimuth: rot, polar: 0 };
    return {
      target: [f.x, 5.4, -f.y],
      size: span * 1.72,
      tall: span * 1.4,
      azimuth: rot + 0.62,
      polar: 0.98,
    };
  }, [layout, site, plan, stage]);
  const house = stage !== 'site';
  const size = house ? 42 : pose.size * 1.25;
  const names =
    stage === 'plan' && plan
      ? plan.floors[floor].rooms
          .filter((r) => r.kind !== 'stairs' && Math.min(w(r.box), d(r.box)) > 1.3)
          .sort((a, b) => w(b.box) * d(b.box) - w(a.box) * d(a.box))
      : [];
  const hide = useMemo(() => [plot.no], [plot.no]);
  if (lost) throw new Error('webgl-lost');
  return (
    <Canvas
      flat
      shadows
      frameloop={active ? 'demand' : 'never'}
      dpr={[1, 1.75]}
      camera={{ fov: 26, near: 1, far: 2500 }}
      gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
      onCreated={({ gl }) => {
        gl.domElement.addEventListener('webglcontextlost', (e) => (e.preventDefault(), setLost(true)));
        requestAnimationFrame(() => requestAnimationFrame(onReady));
      }}
      aria-hidden
    >
      <Light theme={theme} centre={[pose.target[0], 0, pose.target[2]]} size={size} />
      <Rig pose={pose} ms={playing ? 1050 : 480} reduced={reduced} pageScroll handle={rig} onUser={onUser} />
      <Driver live={live} stage={stage} playing={playing} from={clock} onStage={onStage} onDone={onDone} />
      <SiteModel
        layout={layout}
        theme={theme}
        view={live.current}
        live={live}
        selected={plot.no}
        onPick={onPick}
        hide={hide}
      />
      <Footprint site={site} plan={plan} live={live} theme={theme} />
      {plan && (
        <HouseModel
          plan={plan}
          transform={site.transform}
          theme={theme}
          view={live.current}
          live={live}
          floor={stage === 'plan' ? floor : null}
          roof={stage === 'site'}
          hideNear={stage === '3d'}
          y={PLOT_TOP}
        />
      )}
      {names.map((r) => {
        const c = mid(clearBox(r, plan!));
        const q = toWorld(c, site.transform);
        return (
          <Tag
            key={`${floor}${r.id}`}
            at={[q.x, 1.6 + floor * plan!.floorHeight, -q.y]}
            text={r.name.replace(/ \(.*\)$/, '')}
            size={12}
            yields
          />
        );
      })}
    </Canvas>
  );
}
