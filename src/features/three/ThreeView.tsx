import { lazy, Suspense, useCallback, useMemo, useRef, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { useReducedMotion } from 'motion/react';
import { Button, IconButton, Notice, Segmented } from '@/components/ui/controls';
import { Icon } from '@/components/ui/Icon';
import { Popover } from '@/components/ui/overlays';
import { centroid } from '@/engine/geometry';
import { coverageFor } from '@/engine/massing';
import type { ProjectType } from '@/features/projects/types';
import { openHouse } from '@/features/studio/houses';
import { plotKey } from '@/house/link';
import { siteIsGeoreferenced } from '@/lib/geo';
import { Rig, type Pose, type RigHandle } from '@/scene/Rig';
import { Light } from '@/scene/SiteModel';
import { useDerived } from '@/state/derived';
import { useProject } from '@/state/project';
import { useHouses } from '@/state/scenarios';
import { useUi } from '@/state/ui';
import { useWorkspace } from '@/state/workspace';
import { materials } from '@/theme/tokens';
import { hasWebGL } from '@/lib/webgl';
import { clock, dateWords, Daylight } from './Daylight';
import { MassingScene } from './Scene';
import { istDate, sunPosition } from './sun';

const RenderView = lazy(() => import('./render/RenderView'));
const ProjectMap = lazy(() => import('@/features/map/ProjectMap'));
type Mode = 'massing' | 'render' | 'map';
const MODES: { value: Mode; label: string }[] = [
  { value: 'massing', label: 'Massing' },
  { value: 'render', label: 'Render' },
  { value: 'map', label: 'Map' },
];

export default function ThreeView() {
  const layout = useDerived((s) => s.layout);
  const site = useProject((s) => s.params.site);
  const meta = useWorkspace((s) => s.meta);
  const houses = useHouses();
  const [mode, setMode] = useState<Mode>('massing');
  const [day, setDay] = useState(172);
  const [minutes, setMinutes] = useState(15 * 60 + 30);
  const located = siteIsGeoreferenced(site);
  const place = located ? `${site.anchor.lat.toFixed(3)}°N, ${site.anchor.lon.toFixed(3)}°E` : 'Hyderabad';
  const lat = located ? site.anchor.lat : 17.385;
  const lon = located ? site.anchor.lon : 78.4867;
  const sun = useMemo(() => sunPosition(istDate(day, minutes), lat, lon), [day, minutes, lat, lon]);
  if (!layout) return null;
  const type = (site.projectType ?? 'plots') as ProjectType;
  const wait = <div className="skeleton h-full" role="status" aria-label="Loading" />;
  return (
    <div className="flex h-full flex-col">
      <div className="flex min-h-12 shrink-0 items-center gap-2 border-b border-line bg-surface px-3 py-1.5">
        <Segmented size="sm" label="3D view" value={mode} options={MODES} onChange={setMode} />
        {mode === 'massing' && (
          <Popover
            label="Date and time"
            align="start"
            trigger={
              <Button variant="ghost" size="sm" title="Change the date and time">
                <Icon name="sun" />
                <span className="max-sm:hidden">{dateWords(day)},</span> {clock(minutes)}
              </Button>
            }
          >
            <Daylight
              day={day}
              minutes={minutes}
              sun={sun}
              place={place}
              assumed={!located}
              onChange={(p) => (p.day && setDay(p.day), p.minutes !== undefined && setMinutes(p.minutes))}
            />
          </Popover>
        )}
        {mode === 'massing' && !located && (
          <span className="ml-auto hidden text-[13px] text-muted md:block">
            Sun shown for Hyderabad. This site has no map location yet.
          </span>
        )}
      </div>
      <div className="relative min-h-0 flex-1">
        <Suspense fallback={wait}>
          {mode === 'massing' ? (
            <Massing sun={sun} />
          ) : mode === 'map' ? (
            <ProjectMap layout={layout} />
          ) : (
            <RenderView
              layout={layout}
              type={type}
              name={meta?.name || site.projectName || 'Untitled layout'}
              details={meta?.details ?? {}}
              projectId={meta?.id}
              houses={houses}
              onOpenHouse={(h) => openHouse(h.id)}
            />
          )}
        </Suspense>
      </div>
    </div>
  );
}

function Massing({ sun }: { sun: { elevation: number; azimuth: number } }) {
  const layout = useDerived((s) => s.layout)!;
  const theme = useUi((s) => s.theme);
  const selected = useUi((s) => s.selected);
  const reduced = !!useReducedMotion();
  const all = useHouses();
  const rig = useRef<RigHandle>(null);
  const [fly, setFly] = useState(false);
  const [lost, setLost] = useState(false);
  const [top, setTop] = useState(false);
  const { built, towers } = layout.params;
  const type = layout.params.site.projectType ?? 'plots';
  const houses = useMemo(() => {
    const keys = new Set(layout.plots.map(plotKey));
    return all.filter((h) => h.plan && h.link && !h.review && keys.has(h.link.plotKey));
  }, [all, layout.plots]);
  const pose = useMemo<Pose>(() => {
    const c = centroid(layout.parcel);
    const span = Math.hypot(layout.bounds.x1 - layout.bounds.x0, layout.bounds.y1 - layout.bounds.y0);
    const tall = type === 'apartments' ? towers.floors * towers.floorHeight : 0;
    return {
      target: [c.x, tall * 0.3, -c.y],
      size: Math.max(span * 0.78, tall * 2.2),
      azimuth: top ? 0 : 0.42,
      polar: top ? 0 : tall ? 1.05 : 0.9,
    };
  }, [layout, type, towers, top]);
  const el = (Math.max(0, sun.elevation) * Math.PI) / 180;
  const az = (sun.azimuth * Math.PI) / 180;
  const dir: [number, number, number] =
    sun.elevation <= 0
      ? [0, 0, 0]
      : [Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)];
  const endFly = useCallback(() => setFly(false), []);
  const pick = useCallback(
    (no: number) =>
      useUi.setState((s) => ({ selected: s.selected.length === 1 && s.selected[0] === no ? [] : [no] })),
    [],
  );
  const one = selected.length === 1 ? selected[0] : null;
  const house = houses.find((h) => h.link!.plotNo === one);
  if (!hasWebGL() || lost)
    return (
      <div className="p-6">
        <Notice
          tone="warn"
          action={
            lost ? (
              <Button variant="outline" onClick={() => setLost(false)}>
                Try again
              </Button>
            ) : undefined
          }
        >
          {lost
            ? 'The graphics card stopped drawing this view. Your layout is safe.'
            : 'This browser cannot draw 3D. The Plan tab shows the same layout, and exports still work.'}
        </Notice>
      </div>
    );
  const height = (built.floors + 1) * built.floorHeight;
  return (
    <div className="absolute inset-0" style={{ background: materials[theme].sky }}>
      <Canvas
        flat
        shadows
        frameloop="demand"
        dpr={[1, 1.75]}
        camera={{ fov: 28, near: 2, far: 9000 }}
        gl={{ antialias: true, alpha: true }}
        onCreated={({ gl }) =>
          gl.domElement.addEventListener('webglcontextlost', (e) => (e.preventDefault(), setLost(true)))
        }
        role="img"
        aria-label={`3D model of the layout with ${layout.plots.length} plots. Use the camera buttons to turn and zoom.`}
      >
        <Light theme={theme} centre={[pose.target[0], 0, pose.target[2]]} size={pose.size * 1.35} sun={dir} />
        <Rig pose={pose} reduced={reduced} wheel handle={rig} />
        <MassingScene
          layout={layout}
          theme={theme}
          houses={houses}
          selected={one}
          onPick={pick}
          fly={fly}
          onFlyEnd={endFly}
        />
      </Canvas>
      <div
        className="absolute top-3 right-3 flex flex-col rounded border border-line bg-surface p-0.5"
        role="group"
        aria-label="Camera"
      >
        <IconButton icon="zoomin" label="Zoom in" onClick={() => rig.current?.zoom(1.35)} />
        <IconButton icon="zoomout" label="Zoom out" onClick={() => rig.current?.zoom(1 / 1.35)} />
        <IconButton icon="undo" label="Turn left" onClick={() => rig.current?.orbit(-0.4, 0)} />
        <IconButton icon="redo" label="Turn right" onClick={() => rig.current?.orbit(0.4, 0)} />
        <IconButton
          icon="cube"
          label={top ? 'Look from an angle' : 'Look straight down'}
          pressed={top}
          onClick={() => setTop(!top)}
        />
        <IconButton
          icon="fit"
          label="Reset the camera"
          onClick={() => (setFly(false), rig.current?.reset())}
        />
        <IconButton
          icon={fly ? 'pause' : 'play'}
          label={fly ? 'Stop the fly-through' : 'Play a fly-through'}
          pressed={fly}
          reason={reduced ? 'Your device asks for less motion' : undefined}
          onClick={() => setFly(!fly)}
        />
      </div>
      <div className="absolute bottom-3 left-3 max-w-[min(420px,calc(100%-24px))] rounded border border-line bg-surface px-3.5 py-2.5 text-[14px]">
        {house ? (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <span>
              <strong className="font-semibold">{house.name}</strong>
              <span className="block text-[13px] text-muted">Your design, shown at full detail</span>
            </span>
            <Button variant="outline" size="sm" onClick={() => openHouse(house.id)}>
              Open house
            </Button>
          </div>
        ) : type === 'apartments' ? (
          <>
            {towers.floors} floors, {(towers.floors * towers.floorHeight).toFixed(0)} m tall
            <span className="block text-[13px] text-muted">
              Every floor: {towers.mix.map((m) => `${m.perFloor} × ${m.name}`).join(', ')}
            </span>
          </>
        ) : type === 'farm' ? (
          <>
            {layout.plots.length} farm plots with planting
            <span className="block text-[13px] text-muted">No buildings are assumed on farm plots</span>
          </>
        ) : (
          <>
            {type === 'plots' ? 'Possible future homes' : 'Villas'}: ground plus {built.floors},{' '}
            {height.toFixed(1)} m tall
            <span className="block text-[13px] text-muted">
              Simple volumes inside the setbacks, covering {(coverageFor(layout) * 100).toFixed(0)}% of plot
              area{built.setbacks ? '' : ' (setbacks are off)'}.{' '}
              {houses.length
                ? `${houses.length} designed ${houses.length === 1 ? 'house is' : 'houses are'} shown in detail.`
                : 'Irregular plots stay empty.'}
            </span>
          </>
        )}
      </div>
    </div>
  );
}
