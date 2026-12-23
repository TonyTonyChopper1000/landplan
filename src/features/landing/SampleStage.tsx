import {
  Component,
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useReducedMotion } from 'motion/react';
import { Button, cx, IconButton, LinkButton, Segmented } from '@/components/ui/controls';
import { Icon } from '@/components/ui/Icon';
import { SQYD } from '@/engine/geometry';
import { PlanItems } from '@/features/house/PlanItems';
import { floorDrawing, len } from '@/house/drawing';
import { quantities } from '@/house/geom';
import { facingName, fmtInt, pct } from '@/lib/format';
import { HouseAxo, SitePlan } from '@/scene/axo';
import type { RigHandle } from '@/scene/Rig';
import { useUi } from '@/state/ui';
import { hasWebGL, recall, remember, sampleLayout, useSampleHouse, type Stage } from './sample';
import { plotSite } from '@/house/link';
import type { HouseRecord } from '@/house/types';

const SampleCanvas = lazy(() => import('./SampleCanvas'));
const STAGES: { value: Stage; label: string }[] = [
  { value: 'site', label: 'Site' },
  { value: 'plot', label: 'Plot' },
  { value: 'plan', label: 'Floor plan' },
  { value: '3d', label: '3D' },
];

export class Guard extends Component<{ children: ReactNode; fallback: ReactNode }, { bad: boolean }> {
  state = { bad: false };
  static getDerivedStateFromError() {
    return { bad: true };
  }
  render() {
    return this.state.bad ? this.props.fallback : this.props.children;
  }
}

/** The floor plan as a drawing, street at the bottom. */
export function FlatPlan({
  house,
  floor,
  className,
  dimensions = true,
  labels = true,
  units = 'ft',
}: {
  house: HouseRecord;
  floor: number;
  className?: string;
  dimensions?: boolean;
  labels?: boolean;
  units?: 'ft' | 'm';
}) {
  const p = house.plan!;
  const items = useMemo(
    () => floorDrawing(p, house.site, floor, { units, dimensions, labels, site: false }),
    [p, house.site, floor, dimensions, labels, units],
  );
  const f = p.footprint;
  const l = dimensions ? 1.6 : 0.3;
  return (
    <svg
      viewBox={`${f.x0 - l} ${-f.y1 - 0.3} ${f.x1 - f.x0 + l + 0.3} ${f.y1 - f.y0 + 0.3 + l}`}
      className={className}
      role="img"
      aria-label={`${p.floors[floor].name} plan`}
    >
      <PlanItems items={items} />
    </svg>
  );
}

export function SampleStage() {
  const start = useRef(recall()).current;
  const reduced = !!useReducedMotion();
  const theme = useUi((s) => s.theme);
  const layout = sampleLayout();
  const [no, setNo] = useState(start.plot);
  const [stage, setStage] = useState<Stage>(start.stage);
  const [floor, setFloor] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [done, setDone] = useState(true);
  const [ready, setReady] = useState(false);
  const [visible, setVisible] = useState(true);
  const [say, setSay] = useState('');
  const [gl] = useState(hasWebGL);
  const clock = useRef(0);
  const played = useRef(start.played);
  const rig = useRef<RigHandle>(null);
  const box = useRef<HTMLDivElement>(null);
  const { house, error, plot } = useSampleHouse(no);
  const site = useMemo(() => plotSite(layout, plot), [layout, plot]);

  useEffect(
    () => remember({ plot: no, stage: playing ? '3d' : stage, played: played.current }),
    [no, stage, playing],
  );
  useEffect(() => {
    const o = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { rootMargin: '80px' });
    if (box.current) o.observe(box.current);
    return () => o.disconnect();
  }, []);
  // Plays once per visit, after the house is solved and the scene has drawn. Never with reduced motion.
  useEffect(() => {
    if (!ready || !house || played.current || reduced || !gl) return;
    played.current = true;
    clock.current = 0;
    setDone(false);
    setPlaying(true);
  }, [ready, house, reduced, gl]);

  const jump = useCallback((s: Stage) => {
    setPlaying(false);
    setDone(true);
    setStage(s);
  }, []);
  const pick = useCallback(
    (n: number) => {
      const p = layout.plots.find((q) => q.no === n)!;
      setNo(n);
      setFloor(0);
      setSay(
        `Plot ${n} selected, ${len(p.width, 'ft')} by ${len(p.depth, 'ft')}, facing ${facingName(p.facing).toLowerCase()}.`,
      );
      setPlaying(false);
      setDone(true);
      setStage((s) => (s === 'site' ? 'plot' : s));
    },
    [layout],
  );
  const replay = () => {
    clock.current = 0;
    setFloor(0);
    setDone(false);
    setPlaying(true);
  };
  const stop = useCallback(() => {
    setPlaying(false);
  }, []);

  const needsHouse = stage === 'plan' || stage === '3d';
  const flat = (
    <div className="flex h-full items-center justify-center p-3 sm:p-6">
      {stage === 'site' || stage === 'plot' ? (
        <SitePlan
          layout={layout}
          selected={no}
          onPick={pick}
          zoom={stage === 'plot'}
          className="h-full w-full"
        />
      ) : house ? (
        stage === 'plan' ? (
          <FlatPlan house={house} floor={floor} className="h-full w-full" />
        ) : (
          <HouseAxo plan={house.plan!} theme={theme} className="h-full w-full" />
        )
      ) : null}
    </div>
  );
  const q = house?.plan && quantities(house.plan);
  const caption =
    stage === 'site'
      ? [
          `${layout.plots.length} plots`,
          `${pct((layout.plotted / layout.gross) * 100, 0)} of the site is saleable`,
          `${fmtInt(layout.open.filter((o) => o.use === 'park').reduce((s, o) => s + o.area, 0))} m² of park`,
        ]
      : stage === 'plot' || !house?.plan
        ? [
            `Plot ${no}`,
            `${len(plot.width, 'ft')} × ${len(plot.depth, 'ft')}, ${fmtInt(plot.area / SQYD)} sq yd`,
            `${facingName(plot.facing)} facing`,
          ]
        : [
            `Plot ${no}, ${facingName(plot.facing).toLowerCase()} facing`,
            `${house.brief.bedrooms} bedrooms on ${house.plan.floors.length} floors`,
            `${fmtInt(q!.builtUp)} m² built-up`,
          ];
  const open =
    stage === 'site'
      ? '/studio?sample=1'
      : stage === 'plot' || !house
        ? `/studio?sample=1&plot=${no}`
        : `/studio/house/sample_${no}?sample=1&view=${stage}`;

  return (
    <div ref={box} className="min-w-0 lg:absolute lg:inset-0">
      <div className="relative h-[min(58svh,520px)] min-h-[340px] overflow-hidden lg:absolute lg:top-[17%] lg:right-0 lg:bottom-[7%] lg:left-[20%] lg:h-auto">
        {gl ? (
          <Guard fallback={flat}>
            <img
              src={`/hero-${theme}.webp`}
              alt=""
              width={1400}
              height={1000}
              className={cx(
                'hero-stage absolute inset-0 h-full w-full object-contain transition-opacity duration-300',
                ready && (house || error) ? 'opacity-0' : 'opacity-100',
              )}
            />
            <Suspense fallback={null}>
              <div
                className={cx(
                  'hero-stage absolute inset-0 transition-opacity duration-300',
                  ready && (house || error) ? 'opacity-100' : 'opacity-0',
                )}
              >
                <SampleCanvas
                  layout={layout}
                  plot={plot}
                  site={site}
                  plan={house?.plan ?? null}
                  stage={stage}
                  floor={floor}
                  playing={playing}
                  clock={clock}
                  theme={theme}
                  reduced={reduced}
                  active={visible}
                  onPick={pick}
                  onStage={setStage}
                  onDone={() => (setPlaying(false), setDone(true))}
                  onUser={stop}
                  onReady={() => setReady(true)}
                  rig={rig}
                />
              </div>
            </Suspense>
          </Guard>
        ) : (
          flat
        )}
        {needsHouse && !house && (ready || !gl) && (
          <p role="status" className="absolute inset-x-3 bottom-3 rounded bg-surface px-3 py-2 text-[14px]">
            {error ?? `Fitting a house on plot ${no}…`}
          </p>
        )}
        {gl && (
          <div className="absolute right-4 bottom-3 flex rounded-full bg-surface p-1 lg:top-1/2 lg:right-6 lg:bottom-auto lg:-translate-y-1/2 lg:flex-col">
            <IconButton icon="zoomin" label="Zoom in" onClick={() => rig.current?.zoom(1.3)} />
            <IconButton icon="zoomout" label="Zoom out" onClick={() => rig.current?.zoom(1 / 1.3)} />
            <IconButton
              icon="rotate"
              label="Turn the view"
              onClick={() => rig.current?.orbit(Math.PI / 6, 0)}
            />
            <IconButton icon="fit" label="Reset the camera" onClick={() => rig.current?.reset()} />
          </div>
        )}
      </div>
      <div className="relative z-10 mx-4 mt-3 mb-8 rounded-[20px] bg-surface p-3 md:mx-6 lg:absolute lg:right-6 lg:bottom-6 lg:m-0 lg:max-w-[calc(100%-26rem)]">
        <div className="flex flex-wrap items-center gap-2">
          <Segmented label="View" value={stage} onChange={jump} options={STAGES} className="max-sm:w-full" />
          {stage === 'plan' && house?.plan && (
            <Segmented
              label="Floor"
              size="sm"
              value={String(floor)}
              onChange={(v) => setFloor(Number(v))}
              options={house.plan.floors.map((f) => ({ value: String(f.level), label: f.name }))}
            />
          )}

          {gl && !reduced && (
            <Button onClick={playing ? stop : done ? replay : () => setPlaying(true)}>
              <Icon size={16} name={playing ? 'pause' : done ? 'replay' : 'play'} />
              {playing ? 'Pause' : done ? 'Replay' : 'Continue'}
            </Button>
          )}
          <div className="flex-1 lg:w-6" />
          <label className="flex items-center gap-2 text-[14px] text-muted">
            Plot
            <select
              aria-label="Choose a plot"
              value={no}
              onChange={(e) => pick(Number(e.target.value))}
              className="ctl num h-9 rounded border border-line-strong bg-surface px-2 text-ink"
            >
              {layout.plots.map((p) => (
                <option key={p.no} value={p.no}>
                  {p.no}
                </option>
              ))}
            </select>
          </label>
          <LinkButton to={open}>Open in Studio</LinkButton>
        </div>
        <p className="num mt-2 px-1 text-[14px] text-muted">
          Sample layout, for illustration: {caption.join(' · ')}.
        </p>
      </div>
      <p className="sr-only" aria-live="polite">
        {say}
      </p>
    </div>
  );
}
