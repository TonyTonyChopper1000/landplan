// The detailed render and the buyer's viewer. Lazy-loaded.
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Button, Notice } from '@/components/ui/controls';
import type { Layout } from '@/engine/types';
import type { ProjectDetails, ProjectType } from '@/features/projects/types';
import { plotKey } from '@/house/link';
import type { HouseRecord } from '@/house/types';
import { siteIsGeoreferenced } from '@/lib/geo';
import { hasWebGL } from '@/lib/webgl';
import { FULL, HouseModel } from '@/scene/HouseModel';
import { useUi } from '@/state/ui';
import { useWorkspace } from '@/state/workspace';
import { istDate, sunPosition } from '../sun';
import { buildScene, type Built } from './build';
import { Cameras } from './Cameras';
import { EsriGround, ProceduralGround } from './context/Ground';
import { AmenityLabels, PlotLabels, RoadLabels } from './Labels';
import { Plots } from './Plots';
import { Effects, Stage, useSun } from './Stage';
import {
  detectQuality,
  EMPTY_FILTER,
  PRESET_MINUTES,
  presetMinutes,
  todayDoy,
  useRender,
  type ContextMode,
} from './store';
import { Actions, Overlay } from './ui/Overlay';
import { registry } from './ui/registry';

const GoogleTiles = lazy(() => import('./context/GoogleTiles'));
const PathTracer = lazy(() => import('./ui/PathTracer'));

export type RenderProps = {
  layout: Layout;
  type: ProjectType;
  name: string;
  details: Partial<ProjectDetails>;
  projectId?: string;
  publicView?: boolean;
  /** Designed houses to stand on their own plots. Buyers only receive the ones chosen for sharing. */
  houses?: HouseRecord[];
  onOpenHouse?: (h: HouseRecord) => void;
  /** The buyer page's header; it receives the viewer's buttons. */
  header?: (actions: ReactNode) => ReactNode;
};

const GOOGLE_KEY = (import.meta.env.VITE_GOOGLE_MAPS_KEY as string | undefined) ?? '';

function Heading() {
  const { camera, invalidate } = useThree();
  const set = useRender((s) => s.set);
  const last = useRef(0);
  const v = useMemo(() => new THREE.Vector3(), []);
  useFrame(() => {
    camera.getWorldDirection(v);
    const h = (Math.atan2(v.x, -v.z) * 180) / Math.PI;
    if (Math.abs(h - last.current) > 1) {
      last.current = h;
      set({ heading: h });
    }
  });
  useEffect(() => {
    registry.invalidate = invalidate;
  }, [invalidate]);
  return null;
}

function Scene({
  built,
  lat,
  lon,
  context,
  houses,
  onContextFail,
}: {
  built: Built;
  lat: number;
  lon: number;
  context: ContextMode;
  houses: HouseRecord[];
  onContextFail: () => void;
}) {
  const units = useUi((s) => s.units);
  const sun = useSun(lat, lon);
  const quality = useRender((s) => s.quality);
  const tracing = useRender((s) => s.tracing);
  const site = built.ctx.layout.params.site;
  const geo = siteIsGeoreferenced(site);
  const amenities = useRender((s) => s.layers.amenities);
  return (
    <>
      <Stage built={built} lat={lat} lon={lon} />
      <primitive object={built.root} />
      <ProceduralGround built={built} showTrees={context !== '3d'} />
      {context === 'satellite' && geo && (
        <EsriGround built={built} anchor={site.anchor} onFail={onContextFail} />
      )}
      {context === '3d' && geo && GOOGLE_KEY && (
        <Suspense fallback={null}>
          <GoogleTiles built={built} anchor={site.anchor} apiKey={GOOGLE_KEY} onFail={onContextFail} />
        </Suspense>
      )}
      <Plots built={built} />
      {houses.map((h) => (
        <HouseModel
          key={h.id}
          plan={h.plan!}
          transform={h.site.transform}
          theme="light"
          view={FULL}
          roof
          hideNear={false}
          y={built.type.pads.top}
        />
      ))}
      <PlotLabels
        ctx={built.ctx}
        top={built.type.pads.top}
        units={built.ctx.type === 'farm' ? 'acre' : units}
      />
      <RoadLabels ctx={built.ctx} />
      {amenities && <AmenityLabels ctx={built.ctx} />}
      <Cameras ctx={built.ctx} />
      <Heading />
      {!tracing && <Effects night={sun.night} dof={false} />}
      {quality === 'ultra' && (
        <Suspense fallback={null}>
          <PathTracer />
        </Suspense>
      )}
    </>
  );
}

type Job = {
  layout: Layout;
  type: ProjectType;
  name: string;
  details: Partial<ProjectDetails>;
  houses: HouseRecord[];
  k: number;
};
const NONE: HouseRecord[] = [];

export default function RenderView(props: RenderProps) {
  const { layout, type, name, details, publicView } = props;
  const [gl] = useState(hasWebGL);
  const [lost, setLost] = useState(false);
  const [built, setBuilt] = useState<Built | null>(null);
  const [progress, setProgress] = useState<{ p: number; label: string }>({ p: 0.02, label: 'Preparing' });
  const [error, setError] = useState<string | null>(null);
  const houses = useMemo(() => {
    const keys = new Set(layout.plots.map(plotKey));
    return (props.houses ?? NONE).filter((h) => h.plan && h.link && !h.review && keys.has(h.link.plotKey));
  }, [props.houses, layout.plots]);
  const jobOf = (): Job => ({ layout, type, name, details, houses, k: Date.now() });
  // The scene is a snapshot: editing the layout marks it out of date instead of rebuilding on every keystroke.
  const [job, setJob] = useState<Job | null>(() => (publicView && gl ? jobOf() : null));
  const stale = !!job && !publicView && (job.layout !== layout || job.houses !== houses);
  const set = useRender((s) => s.set);
  const quality = useRender((s) => s.quality);
  const context = useRender((s) => s.layers.context);
  const geo = siteIsGeoreferenced(layout.params.site);
  const lat = geo ? layout.params.site.anchor.lat : 17.385;
  const lon = geo ? layout.params.site.anchor.lon : 78.4867;
  // Road names save with the project. A layout without a project keeps them in this browser.
  const roadNamesKey = `lp-roadnames-${props.projectId ?? 'scratch'}`;
  const [roadNames, setRoadNames] = useState<Record<string, string>>(() => {
    if (details.roadNames) return details.roadNames;
    try {
      return JSON.parse(localStorage.getItem(roadNamesKey) ?? '{}');
    } catch {
      return {};
    }
  });

  // Fresh viewer state per visit; ?plot, ?quality, ?light, ?camera and ?fill links keep working.
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    set({
      selected: null,
      focus: null,
      sheet: null,
      filming: false,
      camera: 'aerial',
      day: todayDoy(),
      minutes: PRESET_MINUTES.noon,
      preset: 'noon',
      layers: {
        status: true,
        statusFill: q.get('fill') === '1',
        labels: true,
        future: false,
        amenities: true,
        context: geo && GOOGLE_KEY ? '3d' : 'satellite',
      },
      filter: EMPTY_FILTER,
    });
    const qq = q.get('quality');
    if (qq === 'mobile' || qq === 'high' || qq === 'ultra') set({ quality: qq });
    const t = q.get('light');
    if (t === 'morning' || t === 'noon' || t === 'golden' || t === 'night')
      set({
        preset: t,
        minutes: presetMinutes(t, todayDoy(), (dd, mm) => sunPosition(istDate(dd, mm), lat, lon).elevation),
      });
    const cam = q.get('camera');
    if (cam === 'plan' || cam === 'walk' || cam === 'aerial') set({ camera: cam });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [set]);

  useEffect(() => {
    if (!job) return;
    const signal = { cancelled: false };
    let result: Built | null = null;
    setError(null);
    setProgress({ p: 0.02, label: 'Preparing' });
    buildScene(
      job.layout,
      job.type,
      job.name,
      job.details,
      roadNames,
      (p, label) => !signal.cancelled && setProgress({ p, label }),
      signal,
      new Set(job.houses.map((h) => h.link!.plotNo)),
    )
      .then((b) => {
        if (signal.cancelled) {
          b?.dispose();
          return;
        }
        result = b;
        setBuilt(b);
        const plot =
          useRender.getState().selected ?? Number(new URLSearchParams(window.location.search).get('plot'));
        if (plot && b?.ctx.layout.plots.some((p) => p.no === plot))
          setTimeout(() => set({ selected: plot, focus: { no: plot, k: Date.now() } }), 400);
      })
      .catch((e: Error) => !signal.cancelled && setError(e.message || 'The scene could not be built'));
    return () => {
      signal.cancelled = true;
      setBuilt(null);
      result?.dispose();
    };
  }, [job, roadNames, set]);

  const onContextFail = useCallback(() => {
    const { layers } = useRender.getState();
    set({
      layers: { ...layers, context: layers.context === '3d' ? 'satellite' : 'off' },
      imageryFailed: true,
    });
  }, [set]);

  const renameRoad = (id: string, text: string) => {
    const next = { ...roadNames, [id]: text };
    setRoadNames(next);
    const meta = useWorkspace.getState().meta;
    if (!publicView && meta && meta.id === props.projectId) {
      useWorkspace.setState({ meta: { ...meta, details: { ...meta.details, roadNames: next } } });
      return;
    }
    try {
      localStorage.setItem(roadNamesKey, JSON.stringify(next));
    } catch {
      /* private mode */
    }
  };

  const shell = (body: ReactNode, actions: ReactNode = null) => (
    <div
      className="flex h-full flex-col bg-ground"
      data-testid="render-view"
      data-ready={built ? 'true' : 'false'}
    >
      {props.header?.(actions)}
      <div className="relative min-h-0 flex-1 overflow-hidden">{body}</div>
    </div>
  );

  if (!gl || lost)
    return shell(
      <div className="mx-auto max-w-xl p-6">
        <Notice
          tone="warn"
          action={
            lost ? (
              <Button variant="outline" onClick={() => (setLost(false), setJob(jobOf()))}>
                Try again
              </Button>
            ) : undefined
          }
        >
          {lost
            ? 'The graphics card stopped drawing this scene. Your layout is safe.'
            : publicView
              ? 'This browser cannot draw 3D. Open the link in a current version of Chrome, Edge, Firefox or Safari.'
              : 'This browser cannot draw 3D. The Plan tab shows the same layout.'}
        </Notice>
      </div>,
    );

  if (!job)
    return shell(
      <div className="mx-auto flex h-full max-w-lg flex-col items-start justify-center gap-4 p-6">
        <h2 className="font-display text-[26px] leading-tight font-semibold">
          Render the finished{' '}
          {type === 'villas'
            ? 'villa community'
            : type === 'farm'
              ? 'farm project'
              : type === 'apartments'
                ? 'apartment community'
                : 'layout'}
        </h2>
        <p className="text-[16px] text-muted">
          Adds surfaced roads, the gate, gardens
          {type === 'villas'
            ? ', every villa'
            : type === 'farm'
              ? ', planting and fencing'
              : type === 'apartments'
                ? ', every tower'
                : ' and levelled plots'}{' '}
          to your current plan. You can then walk through it, save pictures and share it with buyers.
        </p>
        <Button variant="primary" size="lg" onClick={() => setJob(jobOf())} data-testid="generate-render">
          Build the render
        </Button>
        <p className="text-[14px] text-muted">
          An illustration of the plan. Materials, planting and buildings are examples.
        </p>
      </div>,
    );

  const dpr: [number, number] = quality === 'mobile' ? [1, 1.25] : [1, 2];
  return shell(
    <>
      <Canvas
        shadows="soft"
        flat
        dpr={dpr}
        frameloop={quality === 'ultra' ? 'always' : 'demand'}
        gl={{
          antialias: false,
          preserveDrawingBuffer: true,
          powerPreference: 'high-performance',
          stencil: false,
        }}
        camera={{ fov: 38, near: 0.5, far: 20000, position: [200, 200, 200] }}
        onCreated={({ gl, scene, camera, setDpr }) => {
          registry.gl = gl;
          registry.setDpr = setDpr;
          registry.scene = scene;
          registry.camera = camera;
          gl.domElement.addEventListener('webglcontextlost', (e) => (e.preventDefault(), setLost(true)));
          const d = detectQuality(gl.getContext());
          const forced = new URLSearchParams(window.location.search).get('quality');
          set({ ultraBlocked: d.ultraBlocked, ...(forced ? {} : { quality: d.quality }) });
        }}
        role="img"
        aria-label={`3D render of ${name}. Plots can also be found and chosen from the list under Find a plot.`}
      >
        {built && (
          <Scene
            built={built}
            lat={lat}
            lon={lon}
            context={context}
            houses={job.houses}
            onContextFail={onContextFail}
          />
        )}
      </Canvas>
      {built && (
        <Overlay
          built={built}
          props={{ ...props, houses: job.houses }}
          lat={lat}
          lon={lon}
          context={context}
          geo={geo}
          googleAvailable={!!GOOGLE_KEY && geo}
          onRenameRoad={renameRoad}
          stale={stale}
          onUpdate={() => setJob(jobOf())}
        />
      )}
      {!built && (
        <div
          className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-ground p-6 text-center"
          role={error ? 'alert' : 'status'}
        >
          {error ? (
            <>
              <p className="max-w-md text-[16px]">
                The render could not be built: {error}. Your layout has not changed.
              </p>
              <div className="flex gap-2">
                <Button variant="primary" onClick={() => setJob(jobOf())}>
                  Try again
                </Button>
                {!publicView && <Button onClick={() => setJob(null)}>Close</Button>}
              </div>
            </>
          ) : (
            <>
              <p className="font-display text-[20px] font-semibold">{progress.label}</p>
              <div
                className="h-1.5 w-[min(320px,80%)] overflow-hidden rounded-full bg-sunken"
                role="progressbar"
                aria-label="Building the render"
                aria-valuenow={Math.round(progress.p * 100)}
                aria-valuemin={0}
                aria-valuemax={100}
              >
                <div
                  className="h-full origin-left rounded-full bg-action transition-transform duration-200"
                  style={{ transform: `scaleX(${progress.p})` }}
                />
              </div>
              {!publicView && <Button onClick={() => setJob(null)}>Cancel</Button>}
            </>
          )}
        </div>
      )}
    </>,
    built && publicView ? <Actions /> : null,
  );
}
