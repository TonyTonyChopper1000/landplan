import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import type * as THREE from 'three';
import { useReducedMotion } from 'motion/react';
import { Button, cx, IconButton, Notice, Segmented } from '@/components/ui/controls';
import type { Layout } from '@/engine/types';
import { hasWebGL } from '@/lib/webgl';
import { clearBox, d, mid, toLocal, toWorld, w } from '@/house/geom';
import { len } from '@/house/drawing';
import { HouseAxo } from '@/scene/axo';
import { GROUND } from '@/house/nav';
import { House, lampsOf, type Show } from '@/scene/house/House';
import { Daylight, Finish, Lamps, qualityOf } from '@/scene/house/light';
import { Rig, type Pose, type RigHandle } from '@/scene/Rig';
import { PLOT_TOP, SITE_FULL, SiteModel } from '@/scene/SiteModel';
import { useUi } from '@/state/ui';
import { themes } from '@/theme/tokens';
import { Tag } from '@/scene/Tag';
import type { HouseSite } from '@/house/types';
import { besidePlan, MiniPlan, type Here } from './MiniPlan';
import { useHouse } from './store';
import { useSceneAssets } from './useScene';

const APART = 2.1;

/** Tells the plan beside the view where the camera is and which way it looks. */
function Track({ here, site, floor }: { here: { current: Here }; site: HouseSite; floor: number }) {
  useFrame(({ camera, controls, size }) => {
    const t = (controls as unknown as { target?: THREE.Vector3 } | null)?.target;
    const p = toLocal({ x: camera.position.x, y: -camera.position.z }, site.transform);
    const q = t ? toLocal({ x: t.x, y: -t.z }, site.transform) : { x: p.x, y: p.y + 1 };
    const c = camera as THREE.PerspectiveCamera;
    here.current = {
      ...p,
      level: floor,
      yaw: Math.atan2(q.y - p.y, q.x - p.x),
      fov: 2 * Math.atan(Math.tan((c.fov * Math.PI) / 360) * (size.width / size.height)),
    };
  });
  return null;
}

/** A longer lens for looking into a model, a wider one for standing in the street. Set before the camera is placed. */
function Lens({ fov }: { fov: number }) {
  const { camera, invalidate } = useThree();
  useLayoutEffect(() => {
    const c = camera as THREE.PerspectiveCamera;
    c.fov = fov;
    c.updateProjectionMatrix();
    invalidate();
  }, [camera, fov, invalidate]);
  return null;
}

export function House3D({ layout }: { layout?: Layout | null }) {
  const { house, floor, sel, mode, walls, hour, units, mini, set } = useHouse();
  const theme = useUi((s) => s.theme);
  const reduced = !!useReducedMotion();
  const [gl] = useState(hasWebGL);
  const [quality] = useState(qualityOf);
  const [lost, setLost] = useState(false);
  const rig = useRef<RigHandle>(null);
  const here = useRef<Here>({ x: 0, y: -5, level: floor, yaw: Math.PI / 2, fov: 0.6 });
  const plan = house!.plan!;
  const site = house!.site;
  const { assets, mats, style, failed, retry } = useSceneAssets(plan, hour);
  const linked = !!(layout && house!.link && !house!.review);
  const y = (linked ? PLOT_TOP : 0) - GROUND;
  const outside = mode === 'site';
  const pose = useMemo<Pose>(() => {
    const c = toWorld(mid(plan.footprint), site.transform);
    const span = Math.hypot(w(plan.footprint), d(plan.footprint));
    const rot = site.transform.rot;
    const up = y + floor * plan.floorHeight;
    if (mode === 'top') return { target: [c.x, up, -c.y], size: span * 1.12, azimuth: rot, polar: 0 };
    if (mode === 'site') {
      const tall = plan.floors.length * plan.floorHeight;
      return {
        target: [c.x, y + tall * 0.42, -c.y],
        size: linked ? 90 : Math.max(span * 1.3, tall * 1.75),
        azimuth: rot + 0.52,
        polar: linked ? 0.9 : 1.42,
      };
    }
    if (mode === 'exploded')
      return {
        target: [c.x, y + ((plan.floors.length - 1) * (plan.floorHeight + APART)) / 2 + 0.6, -c.y],
        size: span * (0.98 + plan.floors.length * 0.24),
        azimuth: rot + 0.55,
        polar: 1.02,
      };
    return { target: [c.x, up + 0.7, -c.y], size: span * 1.14, azimuth: rot + 0.5, polar: 0.62 };
  }, [plan, site, mode, floor, linked, y]);
  const all = useMemo(() => plan.floors.map((f) => f.level), [plan]);
  const show = useMemo<Show>(
    () => ({
      levels: mode === 'cutaway' ? all.filter((l) => l <= floor) : mode === 'top' ? [floor] : all,
      open: mode === 'cutaway' || mode === 'top' ? floor : null,
      walls: mode === 'top' && walls === 'up' ? 'cut' : mode === 'site' ? 'up' : walls,
      apart: mode === 'exploded' ? APART : 0,
      roof: outside,
      ceilings: false,
      grounds: linked ? 'plot' : outside ? 'full' : 'plot',
      doorsOpen: !outside,
    }),
    [mode, all, floor, walls, outside, linked],
  );
  const lamps = useMemo(
    () => lampsOf(plan, site, y, mode === 'exploded' || outside ? all : [floor], show.apart, true),
    [plan, site, y, mode, outside, all, floor, show.apart],
  );
  const hideMass = useMemo(() => (house!.link ? [house!.link.plotNo] : []), [house]);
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
  const named =
    mode === 'top'
      ? plan.floors[floor].rooms.filter((r) => r.kind !== 'lift')
      : sel && show.open === sel.level
        ? plan.floors[sel.level].rooms.filter((r) => r.id === sel.id)
        : [];
  return (
    <div className="relative h-full bg-sunken">
      <div className={cx('absolute inset-0', mini === 'half' && besidePlan)}>
        <Canvas
          shadows
          frameloop="demand"
          dpr={[1, quality === 'high' ? 2 : 1.5]}
          camera={{ fov: 26, near: 0.5, far: 2500 }}
          gl={{ antialias: quality === 'low', preserveDrawingBuffer: true }}
          onCreated={({ gl: g }) =>
            g.domElement.addEventListener('webglcontextlost', (e) => (e.preventDefault(), setLost(true)))
          }
          aria-label={`3D view of ${house!.name}`}
        >
          {!outside && <color attach="background" args={[themes[theme].sunken]} />}
          <Daylight
            hour={hour}
            centre={[pose.target[0], 0, pose.target[2]]}
            size={linked && outside ? 80 : outside ? 46 : 34}
            rot={site.transform.rot}
            sky={outside}
            inside={false}
            quality={quality}
          />
          <Lens fov={outside && !linked ? 40 : 26} />
          <Track here={here} site={site} floor={floor} />
          <Rig pose={pose} reduced={reduced} wheel handle={rig} />
          {assets && mats && (
            <>
              {hour === 'evening' && <Lamps list={lamps} hour={hour} count={quality === 'high' ? 10 : 5} />}
              {linked && outside && (
                <SiteModel
                  layout={layout!}
                  theme={theme}
                  view={SITE_FULL}
                  selected={house!.link!.plotNo}
                  hide={hideMass}
                />
              )}
              <House
                plan={plan}
                site={site}
                style={style}
                assets={assets}
                mats={mats}
                show={show}
                y={y}
                reduced={reduced}
                selected={outside ? null : sel}
                onRoom={(id, level) => set({ sel: { id, level }, floor: level })}
              />
              <Finish quality={quality} inside={false} />
            </>
          )}
          {named.map((r) => {
            const c = clearBox(r, plan);
            const p = toWorld(mid(c), site.transform);
            return (
              <Tag
                key={r.id}
                yields
                at={[p.x, y + floor * plan.floorHeight + 1.3, -p.y]}
                text={
                  mode === 'top' && w(c) > 2.6
                    ? `${r.name}  ${len(w(c), units)} × ${len(d(c), units)}`
                    : r.name
                }
                size={mode === 'top' ? 12 : 13}
              />
            );
          })}
        </Canvas>
        {!assets && (
          <div className="absolute inset-0 grid place-items-center" role="status">
            {failed ? (
              <Notice
                tone="fail"
                action={
                  <Button size="sm" variant="outline" onClick={retry}>
                    Try again
                  </Button>
                }
              >
                The furniture models did not load. Check the connection.
              </Notice>
            ) : (
              <span className="rounded bg-surface px-4 py-2.5 text-[14px] shadow-[var(--shadow-pop)]">
                Bringing in the furniture…
              </span>
            )}
          </div>
        )}
        <div className="absolute top-3 left-3 flex max-w-[calc(100%-24px)] flex-wrap items-center gap-2">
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
          {!outside && (
            <Segmented
              label="Walls"
              size="sm"
              value={walls}
              onChange={(v) => set({ walls: v })}
              options={[
                { value: 'up', label: 'Walls up' },
                { value: 'cut', label: 'Cut' },
                { value: 'low', label: 'Low' },
              ]}
            />
          )}
          <Segmented
            label="Time of day"
            size="sm"
            value={hour}
            onChange={(v) => set({ hour: v })}
            options={[
              { value: 'day', label: 'Day' },
              { value: 'evening', label: 'Evening' },
            ]}
          />
        </div>
        <div className="absolute right-3 bottom-3 flex gap-1 rounded bg-surface p-1 shadow-[var(--shadow-pop)]">
          <IconButton icon="zoomout" label="Zoom out" onClick={() => rig.current?.zoom(1 / 1.3)} />
          <IconButton icon="zoomin" label="Zoom in" onClick={() => rig.current?.zoom(1.3)} />
          <IconButton
            icon="rotate"
            label="Turn the view"
            onClick={() => rig.current?.orbit(Math.PI / 6, 0)}
          />
          <IconButton icon="fit" label="Reset the camera" onClick={() => rig.current?.reset()} />
        </div>
        {outside && linked && (
          <p className="absolute bottom-3 left-3 rounded bg-surface px-3 py-2 text-[13px] text-muted">
            Plain blocks are possible future houses, not designs.
          </p>
        )}
      </div>
      {mode !== 'top' && (
        <MiniPlan
          plan={plan}
          site={site}
          here={here}
          room={sel?.level === floor ? sel.id : null}
          onJump={(level, p) => {
            const r = plan.floors[level].rooms.find(
              (q) => p.x >= q.box.x0 && p.x <= q.box.x1 && p.y >= q.box.y0 && p.y <= q.box.y1,
            );
            set({ sel: r ? { level, id: r.id } : null });
          }}
        />
      )}
    </div>
  );
}
