import { lazy, Suspense, useMemo, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { useDerived } from '@/state/derived';
import { useProject } from '@/state/project';
import { coverageFor } from '@/engine/massing';
import { Button, Caps, Field } from '@/components/ui/controls';
import { Icon } from '@/components/ui/Icon';
import { sunPosition, istDate } from './sun';
import { Scene } from './Scene';
import { useWorkspace } from '@/state/workspace';
import { siteIsGeoreferenced } from '@/lib/geo';

const RenderView = lazy(() => import('./render/RenderView'));
const ProjectMap = lazy(() => import('@/features/map/ProjectMap'));
type Mode = 'massing' | 'render' | 'map';

function ModeToggle({ mode, onChange }: { mode: Mode; onChange: (m: Mode) => void }) {
  return (
    <div className="absolute top-3 right-3 z-10 flex rounded-full border border-line bg-asphalt-2/90 p-0.5 text-[12px] backdrop-blur" role="group" aria-label="3D mode">
      {(['massing', 'render', 'map'] as const).map((m) => (
        <button key={m} onClick={() => onChange(m)} aria-pressed={mode === m} className={`rounded-full px-3 py-1 ${mode === m ? 'bg-lane text-asphalt' : 'text-lane-dim hover:text-lane'}`}>
          {m === 'massing' ? 'Massing' : m === 'render' ? 'Render' : 'Map'}
        </button>
      ))}
    </div>
  );
}

const fmtTime = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(Math.round(m % 60)).padStart(2, '0')}`;
const fmtDay = (d: number) => istDate(d, 720).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' });

export default function ThreeView() {
  const layout = useDerived((s) => s.layout);
  const built = useProject((s) => s.params.built);
  const [day, setDay] = useState(172);
  const [minutes, setMinutes] = useState(15 * 60 + 30);
  const [fly, setFly] = useState(false);
  const [mode, setMode] = useState<Mode>('massing');
  const meta = useWorkspace((s) => s.meta);
  const projectName = useProject((s) => s.params.site.projectName);
  // Sun path at the project's own location (Andhra Pradesh projects aren't in Hyderabad).
  const site = useProject((s) => s.params.site);
  const geo = siteIsGeoreferenced(site);
  const lat = geo ? site.anchor.lat : 17.385;
  const lon = geo ? site.anchor.lon : 78.4867;
  const sun = useMemo(() => sunPosition(istDate(day, minutes), lat, lon), [day, minutes, lat, lon]);
  if (!layout) return null;
  const type = layout.params.site.projectType ?? 'plots';
  const size = Math.max(layout.bounds.x1 - layout.bounds.x0, layout.bounds.y1 - layout.bounds.y0);
  // Tall towers need the camera further out to fit in view.
  const reach = type === 'apartments' ? Math.max(size, layout.params.towers.floors * layout.params.towers.floorHeight * 2.2) : size;
  const cov = coverageFor(layout);
  if (mode === 'map')
    return (
      <div className="relative h-full">
        <Suspense fallback={<div className="h-full bg-asphalt" />}>
          <ProjectMap layout={layout} />
        </Suspense>
        <div className="absolute top-3 left-1/2 z-20 -translate-x-1/2 max-md:top-auto max-md:bottom-[140px]">
          <ModeToggle mode={mode} onChange={setMode} />
        </div>
      </div>
    );
  if (mode === 'render')
    return (
      <div className="relative h-full">
        <Suspense fallback={<div className="h-full bg-asphalt" />}>
          <RenderView layout={layout} type={meta?.type ?? type} name={meta?.name || projectName || 'Untitled layout'} details={meta?.details ?? {}} projectId={meta?.id} />
        </Suspense>
        <div className="absolute top-3 left-1/2 z-10 -translate-x-1/2 max-md:top-auto max-md:bottom-[140px]">
          <ModeToggle mode={mode} onChange={setMode} />
        </div>
      </div>
    );
  return (
    <div className="relative h-full">
      <ModeToggle mode={mode} onChange={setMode} />
      <Canvas shadows frameloop={fly ? 'always' : 'demand'} camera={{ position: [reach * 0.75, reach * 0.7, reach * 0.95], fov: 40, near: 1, far: reach * 10 }} dpr={[1, 2]} aria-label="3D massing view">
        <Scene layout={layout} sun={sun} fly={fly} onFlyEnd={() => setFly(false)} />
      </Canvas>
      <div className="absolute top-3 left-3 w-[min(300px,calc(100%-24px))] rounded-[4px] border border-line bg-asphalt-2/90 p-3 backdrop-blur">
        <Caps>Sun path · {geo ? `${lat.toFixed(3)}°N, ${lon.toFixed(3)}°E` : 'Hyderabad 17.385°N (no location set)'}</Caps>
        <Field label="Date" hint={fmtDay(day)} value={day} min={1} max={365} step={1} onChange={setDay} />
        <Field label="Time (IST)" hint={fmtTime(minutes)} value={minutes} min={300} max={1200} step={5} onChange={setMinutes} />
        <div className="num mt-1 flex justify-between text-[11px] text-lane-dim">
          <span>elev {sun.elevation.toFixed(1)}°</span>
          <span>az {sun.azimuth.toFixed(1)}°</span>
        </div>
        <div className="mt-2 flex gap-1.5">
          <Button size="sm" variant={fly ? 'blue' : 'outline'} onClick={() => setFly((f) => !f)}>
            <Icon name="play" size={12} /> {fly ? 'Stop fly-through' : 'Fly-through'}
          </Button>
        </div>
      </div>
      <div className="num absolute right-3 bottom-3 rounded-[4px] max-md:bottom-[84px] max-md:left-3 border border-line bg-asphalt-2/90 px-3 py-2 text-[11px] backdrop-blur">
        {type === 'apartments' ? (
          <>
            <div>Towers · {layout.params.towers.floors} floors · {layout.params.towers.floorHeight} m floor to floor · {(layout.params.towers.floors * layout.params.towers.floorHeight).toFixed(0)} m high</div>
            <div className="text-lane-dim">{layout.params.towers.mix.map((m) => `${m.perFloor} × ${m.name}`).join(' + ')} on every floor</div>
          </>
        ) : type === 'farm' ? (
          <>
            <div>Farm plots · plantation shown, no buildings</div>
            <div className="text-lane-dim">{layout.plots.length} plots · park blocks as green cover</div>
          </>
        ) : (
          <>
            <div>
              {type === 'plots' ? 'Open plots · future homes shown see-through · ' : 'Villas · '}G+{built.floors} · {built.floorHeight} m floors · {((built.floors + 1) * built.floorHeight).toFixed(1)} m high
            </div>
            <div className="text-lane-dim">Ground coverage {(cov * 100).toFixed(1)}% (derived from setbacks{built.setbacks ? '' : ' — off'})</div>
            <div className="text-lane-dim">Irregular plots shown as pads only</div>
          </>
        )}
      </div>
    </div>
  );
}
