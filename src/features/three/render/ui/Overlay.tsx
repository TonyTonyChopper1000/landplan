// Controls around the render: one camera group, one side panel for everything else, and a card for the chosen plot.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Button, cx, IconButton, Notice, Segmented } from '@/components/ui/controls';
import { Icon } from '@/components/ui/Icon';
import { Sheet as SidePanel } from '@/components/ui/overlays';
import { plotPrice } from '@/engine/finance';
import { area as fmtArea, facingName, metres, money } from '@/lib/format';
import { useUi } from '@/state/ui';
import type { Built } from '../build';
import { walkInput } from '../Cameras';
import { googleAttribution } from '../context/GoogleTiles';
import { ESRI_ATTRIBUTION } from '../context/Ground';
import { filterActive, statusOf } from '../Plots';
import type { RenderProps } from '../RenderView';
import { STATUS_COLOURS, useRender, type CameraMode, type Sheet } from '../store';
import type { StampInfo } from './exports';
import { AboutTab, PlotsTab, ShareTab, ViewTab } from './Tabs';
import { registry } from './registry';

const CAMERAS: { value: CameraMode; label: string }[] = [
  { value: 'aerial', label: 'Aerial' },
  { value: 'arrival', label: 'Arrival' },
  { value: 'plan', label: 'Plan' },
  { value: 'walk', label: 'Walk' },
];
const TABS: { value: Exclude<Sheet, null>; label: string }[] = [
  { value: 'plots', label: 'Plots' },
  { value: 'view', label: 'View' },
  { value: 'share', label: 'Share' },
  { value: 'about', label: 'About' },
];

/** Opens the side panel. The buyer page puts these in its header; Studio floats them on the scene. */
export function Actions() {
  const sheet = useRender((s) => s.sheet);
  const filter = useRender((s) => s.filter);
  const set = useRender((s) => s.set);
  const go = (x: Exclude<Sheet, null>) => set({ sheet: sheet === x ? null : x });
  const on = filterActive(filter);
  return (
    <div className="flex items-center gap-1">
      <Button
        variant={on ? 'outline' : 'ghost'}
        aria-expanded={sheet === 'plots'}
        onClick={() => go('plots')}
      >
        <Icon name="search" />
        <span className="max-sm:sr-only">{on ? 'Plots filtered' : 'Find a plot'}</span>
      </Button>
      <Button aria-expanded={sheet === 'view'} onClick={() => go('view')}>
        <Icon name="tune" />
        <span className="max-sm:sr-only">View</span>
      </Button>
      <Button aria-expanded={sheet === 'share'} onClick={() => go('share')}>
        <Icon name="share" />
        <span className="max-sm:sr-only">Share</span>
      </Button>
    </div>
  );
}

export type Place = { lat: number; lon: number; geo: boolean };

export function Overlay({
  built,
  props,
  lat,
  lon,
  context,
  geo,
  googleAvailable,
  onRenameRoad,
  stale,
  onUpdate,
}: {
  built: Built;
  props: RenderProps;
  lat: number;
  lon: number;
  context: 'satellite' | '3d' | 'off';
  geo: boolean;
  googleAvailable: boolean;
  onRenameRoad: (id: string, t: string) => void;
  stale: boolean;
  onUpdate: () => void;
}) {
  const s = useRender();
  const units = useUi((u) => u.units);
  const { ctx } = built;
  const params = ctx.layout.params;
  const d = props.details;
  const sel = ctx.layout.plots.find((p) => p.no === s.selected) ?? null;
  const [google, setGoogle] = useState(googleAttribution.text);
  useEffect(() => {
    const f = () => setGoogle(googleAttribution.text);
    googleAttribution.listeners.add(f);
    return () => void googleAttribution.listeners.delete(f);
  }, []);
  const attribution =
    context === '3d' && googleAvailable
      ? `Google${google ? `, ${google}` : ''}`
      : context === 'satellite' && geo
        ? ESRI_ATTRIBUTION
        : '';
  const stamp: StampInfo = {
    name: props.name || 'LandPlan project',
    lpNumber: d.lpNumber,
    authority: d.authority,
    attribution,
  };
  const shareBase = props.projectId ? `${window.location.origin}/view/${props.projectId}` : '';
  const present = useMemo(() => {
    const c = new Set(ctx.layout.plots.map((p) => statusOf(p, params.inventory)));
    return (['Available', 'Booked', 'Sold', 'Held', 'Mortgaged'] as const).filter((k) => c.has(k));
  }, [ctx, params]);
  const farm = ctx.type === 'farm' ? 'acre' : units;
  const house = sel && props.houses?.find((h) => h.link?.plotNo === sel.no);

  if (s.filming)
    return (
      <div className="absolute top-3 right-3">
        <Button variant="outline" onClick={() => s.set({ filming: false })}>
          Stop the film
        </Button>
      </div>
    );

  return (
    <>
      {!props.publicView && (
        <div className="absolute top-3 left-3 rounded border border-line bg-surface p-0.5">
          <Actions />
        </div>
      )}
      {stale && (
        <Notice
          tone="warn"
          className="absolute top-16 left-3 max-w-[min(380px,calc(100%-80px))]"
          action={
            <Button size="sm" variant="outline" onClick={onUpdate}>
              Update the render
            </Button>
          }
        >
          The layout has changed since this was built.
        </Notice>
      )}

      <div
        className="absolute top-3 right-3 flex flex-col rounded border border-line bg-surface p-0.5"
        role="group"
        aria-label="Camera controls"
      >
        <button
          type="button"
          onClick={() => registry.nudge((s.heading * Math.PI) / 180, 1)}
          className="ctl flex h-9 w-9 items-center justify-center rounded hover:bg-sunken"
          title="Turn north up"
          aria-label={`Facing ${Math.round(((s.heading % 360) + 360) % 360)}°. Turn north up`}
        >
          <svg
            viewBox="0 0 24 24"
            width="22"
            height="22"
            style={{ transform: `rotate(${-s.heading}deg)` }}
            aria-hidden
          >
            <path d="M12 2.5 16 12H8z" fill="var(--accent)" />
            <path d="M12 21.5 16 12H8z" fill="var(--line-strong)" />
          </svg>
        </button>
        <IconButton icon="zoomin" label="Zoom in" onClick={() => registry.nudge(0, 1.3)} />
        <IconButton icon="zoomout" label="Zoom out" onClick={() => registry.nudge(0, 1 / 1.3)} />
        <IconButton
          icon="undo"
          label="Turn left"
          onClick={() => registry.nudge(-0.35, 1)}
          className="max-sm:hidden"
        />
        <IconButton
          icon="redo"
          label="Turn right"
          onClick={() => registry.nudge(0.35, 1)}
          className="max-sm:hidden"
        />
        <IconButton
          icon="fit"
          label="Show the whole site"
          onClick={() => s.set({ camera: 'aerial', selected: null, focus: null, recenter: Date.now() })}
        />
      </div>

      <div className="pointer-events-none absolute inset-x-3 bottom-3 flex flex-col items-center gap-2">
        {sel && (
          <article
            aria-label={`Plot ${sel.no}`}
            className="pointer-events-auto w-full max-w-[340px] self-start rounded-lg border border-line bg-surface p-4 max-sm:max-w-none"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="font-display text-[22px] leading-tight font-semibold">Plot {sel.no}</h2>
                <p className="mt-0.5 flex items-center gap-1.5 text-[14px]">
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ background: STATUS_COLOURS[statusOf(sel, params.inventory)] }}
                  />
                  {statusOf(sel, params.inventory)}
                </p>
              </div>
              <IconButton
                icon="close"
                label="Close plot details"
                onClick={() => s.set({ selected: null })}
                className="-mt-1 -mr-1"
              />
            </div>
            <dl className="num mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-[14px]">
              {(
                [
                  ['Size', `${sel.width.toFixed(1)} × ${metres(sel.depth)}`],
                  ['Area', fmtArea(sel.area, farm)],
                  ['Facing', `${facingName(sel.facing)}${sel.corner ? ', corner' : ''}`],
                  ['Price', money(plotPrice(sel, params))],
                ] as const
              ).map(([k, v]) => (
                <div key={k}>
                  <dt className="text-[13px] text-muted">{k}</dt>
                  <dd className="font-medium">{v}</dd>
                </div>
              ))}
            </dl>
            <div className="mt-3 flex flex-wrap gap-2">
              {house && props.onOpenHouse && (
                <Button variant="primary" onClick={() => props.onOpenHouse!(house)}>
                  Look inside the house
                </Button>
              )}
              <CopyLink
                url={shareBase ? `${shareBase}?plot=${sel.no}` : null}
                title={`${props.name}, plot ${sel.no}`}
              />
            </div>
          </article>
        )}
        {s.camera === 'walk' && <WalkPad />}
        <div className="flex w-full items-end justify-center gap-3">
          <div className="pointer-events-auto max-sm:w-full">
            <Segmented
              label="Camera"
              value={s.camera}
              options={CAMERAS}
              onChange={(camera) => s.set({ camera })}
              className="border border-line"
            />
          </div>
        </div>
      </div>

      {s.layers.status && !sel && s.camera !== 'walk' && present.length > 1 && (
        <ul
          aria-label="Plot status colours"
          className="absolute bottom-3 left-3 space-y-1 rounded border border-line bg-surface px-3 py-2 text-[13px] max-md:hidden"
        >
          {present.map((k) => (
            <li key={k} className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: STATUS_COLOURS[k] }} />
              {k}
            </li>
          ))}
        </ul>
      )}
      {(attribution || s.imageryFailed) && (
        <p
          className={cx(
            'absolute right-3 bottom-3 max-w-[38%] rounded-sm bg-surface/90 px-1.5 py-0.5 text-right text-[12px] text-muted max-md:right-3 max-md:bottom-[68px] max-md:max-w-[70%]',
          )}
        >
          {s.imageryFailed
            ? 'Map imagery did not load. The surroundings are drawn as plain fields.'
            : attribution}
        </p>
      )}

      {s.sheet && (
        <SidePanel
          label="Viewer panel"
          title={
            { plots: 'Find a plot', view: 'View', share: 'Share and save', about: 'About this project' }[
              s.sheet
            ]
          }
          width={360}
          onClose={() => s.set({ sheet: null })}
        >
          <div className="sticky top-0 z-10 border-b border-line bg-surface p-3">
            <Segmented
              size="sm"
              label="Panel section"
              value={s.sheet}
              options={TABS}
              onChange={(sheet) => s.set({ sheet })}
            />
          </div>
          <div className="p-4">
            {s.sheet === 'plots' && <PlotsTab built={built} units={farm} />}
            {s.sheet === 'view' && (
              <ViewTab
                built={built}
                lat={lat}
                lon={lon}
                geo={geo}
                googleAvailable={googleAvailable}
                editable={!props.publicView}
                onRenameRoad={onRenameRoad}
              />
            )}
            {s.sheet === 'share' && (
              <ShareTab built={built} props={props} stamp={stamp} base={shareBase} plot={sel?.no} />
            )}
            {s.sheet === 'about' && <AboutTab built={built} props={props} />}
          </div>
        </SidePanel>
      )}
    </>
  );
}

function CopyLink({ url, title }: { url: string | null; title: string }) {
  const [done, setDone] = useState<'copied' | 'failed' | null>(null);
  const go = async () => {
    try {
      if (navigator.share && matchMedia('(pointer: coarse)').matches)
        await navigator.share({ title, url: url! });
      else {
        await navigator.clipboard.writeText(url!);
        setDone('copied');
      }
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setDone('failed');
    }
  };
  return (
    <Button
      variant="outline"
      reason={url ? undefined : 'Save this layout as a project to get a link'}
      onClick={go}
    >
      <Icon name={done === 'copied' ? 'check' : 'link'} />
      <span aria-live="polite">
        {done === 'copied'
          ? 'Link copied'
          : done === 'failed'
            ? 'Copy blocked. Open Share'
            : 'Copy plot link'}
      </span>
    </Button>
  );
}

function WalkPad() {
  const ref = useRef<HTMLDivElement>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  useEffect(() => {
    // Drag the scene to look around.
    let last: { x: number; y: number } | null = null;
    const canvas = registry.gl?.domElement;
    const down = (e: PointerEvent) => (last = { x: e.clientX, y: e.clientY });
    const move = (e: PointerEvent) => {
      if (!last) return;
      walkInput.yaw -= (e.clientX - last.x) * 0.004;
      walkInput.pitch = Math.max(-0.9, Math.min(0.9, walkInput.pitch - (e.clientY - last.y) * 0.003));
      last = { x: e.clientX, y: e.clientY };
      registry.invalidate();
    };
    const up = () => (last = null);
    canvas?.addEventListener('pointerdown', down);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    return () => {
      canvas?.removeEventListener('pointerdown', down);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      walkInput.x = walkInput.y = 0;
    };
  }, []);
  const push = (e: React.PointerEvent) => {
    if (e.buttons === 0 && e.pointerType === 'mouse') return;
    const r = ref.current!.getBoundingClientRect();
    const x = Math.max(-1, Math.min(1, (e.clientX - r.left - r.width / 2) / (r.width / 2)));
    const y = Math.max(-1, Math.min(1, (e.clientY - r.top - r.height / 2) / (r.height / 2)));
    walkInput.x = x;
    walkInput.y = -y;
    setKnob({ x, y });
    registry.invalidate();
  };
  const stop = () => {
    walkInput.x = walkInput.y = 0;
    setKnob({ x: 0, y: 0 });
  };
  return (
    <div className="pointer-events-auto flex items-center gap-3 self-start">
      <div
        ref={ref}
        onPointerDown={(e) => (e.currentTarget.setPointerCapture(e.pointerId), push(e))}
        onPointerMove={push}
        onPointerUp={stop}
        onPointerCancel={stop}
        role="img"
        aria-label="Walking pad. With a keyboard, use W A S D to walk and the arrow keys to turn."
        className="grid h-26 w-26 touch-none place-items-center rounded-full border border-line-strong bg-surface/90"
      >
        <span
          className="h-10 w-10 rounded-full bg-action"
          style={{ transform: `translate(${knob.x * 26}px, ${knob.y * 26}px)` }}
        />
      </div>
      <p className="rounded bg-surface px-2.5 py-1.5 text-[13px] max-md:hidden">
        W A S D to walk, arrow keys or drag to look
      </p>
    </div>
  );
}
