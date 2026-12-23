// The four sections of the viewer's side panel.
import { useMemo, useState, type ReactNode } from 'react';
import { Badge, Button, cx, Field, NumberInput, Segmented, Toggle } from '@/components/ui/controls';
import { Icon } from '@/components/ui/Icon';
import { Lines } from '@/components/ui/page';
import { runChecks, tally } from '@/engine/checks';
import { plotPrice } from '@/engine/finance';
import { placeTowers } from '@/engine/towers';
import { DIRS, type Dir8, type PlotStatus } from '@/engine/types';
import { TYPE_INFO, type ProjectDetails } from '@/features/projects/types';
import { checkState } from '@/lib/checkState';
import { area as fmtArea, facingName, money, type Units } from '@/lib/format';
import { useWorkspace } from '@/state/workspace';
import { Daylight } from '../../Daylight';
import { istDate, sunPosition } from '../../sun';
import type { Built } from '../build';
import { defaultRoadName } from '../kit/ctx';
import { filterActive, matches, statusOf } from '../Plots';
import type { RenderProps } from '../RenderView';
import {
  EMPTY_FILTER,
  presetMinutes,
  STATUS_COLOURS,
  useRender,
  type Filter,
  type LightPreset,
} from '../store';
import { brochure, captureStill, download, recordFilm, stampLine, type StampInfo } from './exports';

const STATUSES: PlotStatus[] = ['Available', 'Booked', 'Sold', 'Held', 'Mortgaged'];
const flip = <T,>(a: T[], v: T) => (a.includes(v) ? a.filter((x) => x !== v) : [...a, v]);

function Block({ title, children, note }: { title: string; children: ReactNode; note?: ReactNode }) {
  return (
    <fieldset className="mb-5 min-w-0">
      <legend className="mb-1.5 text-[14px] font-semibold">{title}</legend>
      {children}
      {note && <p className="mt-1.5 text-[13px] text-muted">{note}</p>}
    </fieldset>
  );
}
const Chip = ({ on, children, onClick }: { on: boolean; children: ReactNode; onClick: () => void }) => (
  <button
    type="button"
    aria-pressed={on}
    onClick={onClick}
    className={cx(
      'ctl flex h-8 items-center gap-1.5 rounded border px-2.5 text-[14px]',
      on ? 'border-action bg-tint font-medium' : 'border-line-strong hover:bg-sunken',
    )}
  >
    {children}
  </button>
);

/** Filters act straight away, and the list below is the way to reach a plot without the 3D scene. */
export function PlotsTab({ built, units }: { built: Built; units: Units }) {
  const f = useRender((s) => s.filter);
  const selected = useRender((s) => s.selected);
  const set = useRender((s) => s.set);
  const [no, setNo] = useState('');
  const [more, setMore] = useState(false);
  const { plots, params } = built.ctx.layout;
  const patch = (p: Partial<Filter>) => set({ filter: { ...f, ...p } });
  const prices = useMemo(() => plots.map((p) => plotPrice(p, params)), [plots, params]);
  const lo = prices.length ? Math.floor(Math.min(...prices) / 1e5) : 0;
  const hi = prices.length ? Math.ceil(Math.max(...prices) / 1e5) : 0;
  const present = useMemo(() => {
    const c = new Set(plots.map((p) => statusOf(p, params.inventory)));
    return STATUSES.filter((k) => c.has(k));
  }, [plots, params]);
  const q = no.replace(/\D/g, '');
  const found = plots.filter((p) => matches(f, p, built) && (!q || String(p.no).startsWith(q)));
  const go = (n: number) =>
    set({
      selected: n,
      focus: { no: n, k: Date.now() },
      ...(matchMedia('(max-width: 767px)').matches ? { sheet: null } : {}),
    });
  if (built.ctx.type === 'apartments' && !plots.length)
    return (
      <p className="text-[14px] text-muted">
        Apartment communities are sold by flat, so there are no plots to list. See About for the towers.
      </p>
    );
  return (
    <div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (found.length) go((found.find((p) => String(p.no) === q) ?? found[0]).no);
        }}
        className="relative mb-4"
      >
        <Icon
          name="search"
          className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted"
        />
        <input
          value={no}
          onChange={(e) => setNo(e.target.value)}
          inputMode="numeric"
          placeholder="Plot number"
          aria-label="Plot number"
          className="ctl num h-10 w-full rounded border border-line-strong bg-surface pr-3 pl-10 text-[15px]"
        />
      </form>
      {present.length > 1 && (
        <Block title="Status">
          <div className="flex flex-wrap gap-1.5">
            {present.map((k) => (
              <Chip key={k} on={f.status.includes(k)} onClick={() => patch({ status: flip(f.status, k) })}>
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: STATUS_COLOURS[k] }} />
                {k}
              </Chip>
            ))}
          </div>
        </Block>
      )}
      <Block title="Facing">
        <div className="flex flex-wrap gap-1.5">
          {DIRS.filter((k) => plots.some((p) => p.facing === k)).map((k: Dir8) => (
            <Chip key={k} on={f.facing.includes(k)} onClick={() => patch({ facing: flip(f.facing, k) })}>
              {facingName(k)}
            </Chip>
          ))}
        </div>
      </Block>
      <Button size="sm" aria-expanded={more} onClick={() => setMore(!more)} className="mb-3 -ml-2">
        <Icon name={more ? 'down' : 'right'} /> Size, price and frontage
      </Button>
      {more && (
        <div>
          <Block title="Size">
            <Segmented
              size="sm"
              label="Plot size"
              value={f.size}
              options={[
                { value: 'all', label: 'Any' },
                { value: 'small', label: 'Small' },
                { value: 'medium', label: 'Medium' },
                { value: 'large', label: 'Large' },
                { value: 'custom', label: 'Set' },
              ]}
              onChange={(size) => patch({ size })}
            />
            {f.size === 'custom' && (
              <div className="mt-2 space-y-1">
                <NumberInput
                  label="Smallest"
                  unit="m²"
                  value={f.custom[0]}
                  min={0}
                  max={99999}
                  step={10}
                  onChange={(v) => patch({ custom: [v, f.custom[1]] })}
                />
                <NumberInput
                  label="Largest"
                  unit="m²"
                  value={f.custom[1]}
                  min={0}
                  max={99999}
                  step={10}
                  onChange={(v) => patch({ custom: [f.custom[0], v] })}
                />
              </div>
            )}
          </Block>
          <Block title="Price">
            <NumberInput
              label="From"
              unit="₹ lakh"
              value={Math.round((f.budget?.[0] ?? lo * 1e5) / 1e5)}
              min={0}
              max={hi}
              onChange={(v) => patch({ budget: [v * 1e5, f.budget?.[1] ?? hi * 1e5] })}
            />
            <NumberInput
              label="To"
              unit="₹ lakh"
              value={Math.round((f.budget?.[1] ?? hi * 1e5) / 1e5)}
              min={0}
              max={hi}
              onChange={(v) => patch({ budget: [f.budget?.[0] ?? lo * 1e5, v * 1e5] })}
            />
          </Block>
          <Field
            label="Road frontage of at least"
            unit="m"
            value={f.frontage}
            min={0}
            max={Math.ceil(Math.max(1, ...plots.map((p) => p.width)))}
            step={0.5}
            onChange={(frontage) => patch({ frontage })}
          />
          <Toggle
            label="Corner plots only"
            checked={f.cornerOnly}
            onChange={(cornerOnly) => patch({ cornerOnly })}
          />
        </div>
      )}
      <div className="mt-2 flex min-h-9 items-center justify-between border-t border-line pt-2 text-[14px]">
        <span aria-live="polite" className="num font-medium">
          {found.length} {found.length === 1 ? 'plot' : 'plots'}
        </span>
        {filterActive(f) && (
          <Button size="sm" onClick={() => set({ filter: EMPTY_FILTER })}>
            Clear filters
          </Button>
        )}
      </div>
      {found.length === 0 && (
        <p className="text-[14px] text-muted">No plot matches. Clear a filter to see more.</p>
      )}
      <ul>
        {found.slice(0, 200).map((p) => (
          <li key={p.no}>
            <button
              type="button"
              aria-current={selected === p.no || undefined}
              onClick={() => go(p.no)}
              className={cx(
                'num flex min-h-11 w-full items-center gap-3 rounded px-2 text-left text-[14px]',
                selected === p.no ? 'bg-tint' : 'hover:bg-sunken',
              )}
            >
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ background: STATUS_COLOURS[statusOf(p, params.inventory)] }}
              />
              <span className="w-14 shrink-0 font-semibold">Plot {p.no}</span>
              <span className="min-w-0 flex-1 text-muted">
                {fmtArea(p.area, units)}, {facingName(p.facing).toLowerCase()}
                <span className="sr-only">, {statusOf(p, params.inventory)}</span>
              </span>
              <span>{money(plotPrice(p, params))}</span>
            </button>
          </li>
        ))}
      </ul>
      {found.length > 200 && (
        <p className="mt-2 text-[13px] text-muted">Showing the first 200. Filter to narrow the list.</p>
      )}
    </div>
  );
}

export function ViewTab({
  built,
  lat,
  lon,
  geo,
  googleAvailable,
  editable,
  onRenameRoad,
}: {
  built: Built;
  lat: number;
  lon: number;
  geo: boolean;
  googleAvailable: boolean;
  editable: boolean;
  onRenameRoad: (id: string, t: string) => void;
}) {
  const { layers, quality, ultraBlocked, preset, day, minutes, set } = useRender();
  const L = (p: Partial<typeof layers>) =>
    set({ layers: { ...layers, ...p }, ...(p.context ? { imageryFailed: false } : {}) });
  const sun = sunPosition(istDate(day, minutes), lat, lon);
  const light = (p: LightPreset) =>
    p !== 'custom' &&
    set({
      preset: p,
      minutes: presetMinutes(p, day, (dd, mm) => sunPosition(istDate(dd, mm), lat, lon).elevation),
    });
  return (
    <div>
      <Block title="Light">
        <Segmented
          size="sm"
          className="mb-3"
          label="Light"
          value={preset}
          options={[
            { value: 'morning', label: 'Morning' },
            { value: 'noon', label: 'Noon' },
            { value: 'golden', label: 'Evening' },
            { value: 'night', label: 'Night' },
          ]}
          onChange={light}
        />
        <Daylight
          day={day}
          minutes={minutes}
          sun={sun}
          place={geo ? `${lat.toFixed(3)}°N, ${lon.toFixed(3)}°E` : 'Hyderabad'}
          assumed={!geo}
          onChange={(p) => set({ ...p, preset: 'custom' })}
        />
      </Block>
      <Block title="Show">
        <Toggle label="Plot status" checked={layers.status} onChange={(status) => L({ status })} />
        <Toggle
          label="Fill plots with their status colour"
          disabled={!layers.status}
          checked={layers.statusFill}
          onChange={(statusFill) => L({ statusFill })}
        />
        <Toggle label="Numbers and road names" checked={layers.labels} onChange={(labels) => L({ labels })} />
        <Toggle
          label="Garden and amenity names"
          checked={layers.amenities}
          onChange={(amenities) => L({ amenities })}
        />
        {built.type.ghosts && (
          <Toggle
            label="Possible future homes"
            checked={layers.future}
            onChange={(future) => L({ future })}
          />
        )}
      </Block>
      <Block
        title="Surroundings"
        note={
          !geo
            ? 'Satellite needs a real location. Trace the land on the map, import a boundary, or place the project from the Map view.'
            : !googleAvailable
              ? '3D surroundings need a Google Maps key on this server.'
              : undefined
        }
      >
        <Segmented
          size="sm"
          label="Surroundings"
          value={!geo ? 'off' : layers.context}
          options={[
            { value: 'off', label: 'Fields' },
            { value: 'satellite', label: 'Satellite', disabled: geo ? undefined : 'No location set' },
            { value: '3d', label: '3D city', disabled: googleAvailable ? undefined : 'Not available here' },
          ]}
          onChange={(context) => L({ context })}
        />
      </Block>
      <Block
        title="Picture quality"
        note={
          ultraBlocked ??
          (quality === 'ultra' ? 'A finer picture develops whenever the camera rests.' : undefined)
        }
      >
        <Segmented
          size="sm"
          label="Picture quality"
          value={quality}
          options={[
            { value: 'mobile', label: 'Faster' },
            { value: 'high', label: 'Better' },
            { value: 'ultra', label: 'Best', disabled: ultraBlocked ?? undefined },
          ]}
          onChange={(quality) => set({ quality })}
        />
      </Block>
      {editable && built.ctx.layout.roadRuns.length > 0 && (
        <Block title="Road names">
          <div className="space-y-1.5">
            {built.ctx.layout.roadRuns.map((r, i) => {
              const now = built.ctx.roadNames[r.id] ?? defaultRoadName(r, i);
              return (
                <input
                  key={r.id}
                  aria-label={`Name of road ${i + 1}`}
                  defaultValue={now}
                  onBlur={(e) => e.target.value !== now && onRenameRoad(r.id, e.target.value)}
                  className="ctl h-9 w-full rounded border border-line-strong bg-surface px-2.5 text-[14px]"
                />
              );
            })}
          </div>
        </Block>
      )}
    </div>
  );
}

function CopyRow({ label, value, area }: { label: string; value: string; area?: boolean }) {
  const [state, setState] = useState<'idle' | 'done' | 'failed'>('idle');
  const cls = 'code w-full rounded border border-line-strong bg-surface px-2.5 py-2 text-[13px]';
  return (
    <div className="mb-4">
      <label className="block text-[14px]">
        {label}
        {area ? (
          <textarea readOnly rows={3} value={value} className={cx(cls, 'mt-1 resize-none')} />
        ) : (
          <input readOnly value={value} onFocus={(e) => e.target.select()} className={cx(cls, 'ctl mt-1')} />
        )}
      </label>
      <Button
        size="sm"
        variant="outline"
        className="mt-1.5"
        onClick={() =>
          navigator.clipboard?.writeText(value).then(
            () => setState('done'),
            () => setState('failed'),
          )
        }
      >
        <span aria-live="polite">
          {state === 'done'
            ? 'Copied'
            : state === 'failed'
              ? 'Copy blocked. Select the text instead'
              : 'Copy'}
        </span>
      </Button>
    </div>
  );
}

export function ShareTab({
  built,
  props,
  stamp,
  base,
  plot,
}: {
  built: Built;
  props: RenderProps;
  stamp: StampInfo;
  base: string;
  plot?: number;
}) {
  const gallery = useRender((s) => s.gallery);
  const [busy, setBusy] = useState<string | null>(null);
  const [state, setState] = useState<{ ok?: string; bad?: string; again?: () => void }>({});
  const d = props.details;
  const subtitle = [TYPE_INFO[built.ctx.type].title, d.village || d.location, d.authority]
    .filter(Boolean)
    .join(', ');
  const run = (label: string, f: () => Promise<string>) => async () => {
    setBusy(label);
    setState({});
    try {
      setState({ ok: await f() });
    } catch (e) {
      setState({ bad: (e as Error).message, again: run(label, f) });
    } finally {
      setBusy(null);
    }
  };
  const still = (k: 1 | 2 | '4k') =>
    run('Saving the picture', async () => {
      const r = await captureStill(k, stamp);
      download(r.url, r.name);
      return `Saved ${r.name}`;
    });
  return (
    <div>
      {base ? (
        <>
          <CopyRow
            label={plot ? `Buyer link to plot ${plot}` : 'Buyer link'}
            value={base + (plot ? `?plot=${plot}` : '')}
          />
          <CopyRow
            area
            label="Code to place the viewer on your website"
            value={`<iframe src="${base}" width="100%" height="560" style="border:0" allow="fullscreen" loading="lazy" title="${props.name.replace(/"/g, '&quot;')}"></iframe>`}
          />
        </>
      ) : (
        <p className="mb-5 text-[14px] text-muted">
          Save this layout as a project to get a buyer link and website code.
        </p>
      )}
      <Block title="Save a picture" note={`Stamped: ${stampLine(stamp)}`}>
        <div className="flex flex-wrap gap-1.5">
          <Button variant="outline" disabled={!!busy} onClick={still(1)}>
            Screen size
          </Button>
          <Button variant="outline" disabled={!!busy} onClick={still(2)}>
            Double
          </Button>
          <Button variant="outline" disabled={!!busy} onClick={still('4k')}>
            4K
          </Button>
        </div>
      </Block>
      <Block title="Film and brochure">
        <div className="flex flex-col items-start gap-1.5">
          <Button
            variant="outline"
            disabled={!!busy}
            onClick={run('Recording the film', async () => {
              const r = await recordFilm(stamp);
              if (r) download(r.url, r.name);
              return r ? `Saved ${r.name}` : 'The film was stopped';
            })}
          >
            <Icon name="play" /> Record a 28-second film
          </Button>
          <Button
            variant="outline"
            disabled={!!busy}
            onClick={run('Making the brochure', async () => {
              await brochure(built, stamp, subtitle);
              return 'Brochure saved';
            })}
          >
            <Icon name="file" /> PDF brochure with the plot list
          </Button>
        </div>
      </Block>
      <div aria-live="polite" className="text-[14px]">
        {busy && <p className="text-muted">{busy}…</p>}
        {state.ok && <p className="text-pass-ink">{state.ok}</p>}
        {state.bad && (
          <p className="text-fail-ink">
            That did not work: {state.bad}.{' '}
            <button type="button" className="font-medium underline" onClick={state.again}>
              Try again
            </button>
          </p>
        )}
      </div>
      {gallery.length > 0 && (
        <Block title="Saved in this visit">
          <div className="grid grid-cols-2 gap-2">
            {gallery.map((g) => (
              <button
                key={g.url}
                type="button"
                onClick={() => download(g.url, g.name)}
                aria-label={`Download ${g.name} again`}
                className="overflow-hidden rounded border border-line"
              >
                {g.name.endsWith('.webm') ? (
                  <video src={g.url} muted className="aspect-[16/10] w-full object-cover" />
                ) : (
                  <img src={g.url} alt="" className="aspect-[16/10] w-full object-cover" />
                )}
              </button>
            ))}
          </div>
        </Block>
      )}
    </div>
  );
}

export function AboutTab({ built, props }: { built: Built; props: RenderProps }) {
  const L = built.ctx.layout;
  const d = props.details;
  const t = useMemo(() => tally(runChecks(L)), [L]);
  const c = checkState({ failing: t.failing, conflict: t.conflict, notChecked: t.notChecked });
  const meta = useWorkspace((s) => s.meta);
  const patch = (p: Partial<ProjectDetails>) =>
    meta && useWorkspace.setState({ meta: { ...meta, details: { ...meta.details, ...p } } });
  const flats = built.ctx.type === 'apartments';
  const spec = L.params.towers;
  const towers = useMemo(() => (flats ? placeTowers(L, spec) : []), [flats, L, spec]);
  const per = spec.mix.reduce((s, m) => s + m.perFloor, 0);
  const rows: [string, ReactNode][] = [
    ['Type', TYPE_INFO[built.ctx.type].title],
    ['Location', [d.village, d.location].filter(Boolean).join(', ') || 'Not entered'],
    ['Authority', d.authority ?? L.params.site.authority],
    ['Survey numbers', d.surveyNos || L.params.site.surveyNos || 'Not entered'],
    ['Layout permission number', d.lpNumber || 'Not entered'],
    ['Land area', fmtArea(L.gross, 'acre')],
    ...(flats
      ? [['Towers', `${towers.length}`] as [string, ReactNode]]
      : [
          ['Plots', `${L.plots.length}`] as [string, ReactNode],
          ['Plotted share of the land', `${((L.plotted / L.gross) * 100).toFixed(1)}%`] as [
            string,
            ReactNode,
          ],
        ]),
    ['Open space', `${((L.openArea / L.gross) * 100).toFixed(1)}%`],
  ];
  return (
    <div>
      <Lines rows={rows} />
      {built.ctx.gardens.length > 0 && (
        <div className="mt-5">
          <h3 className="mb-1 text-[14px] font-semibold">Gardens and amenities</h3>
          <ul className="space-y-1.5 text-[14px]">
            {built.ctx.gardens.map((g, i) => (
              <li key={i}>
                {g.name}
                <span className="block text-[13px] text-muted">
                  {g.items.map((x) => x.toLowerCase()).join(', ')}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {towers.length > 0 && (
        <div className="mt-5">
          <h3 className="mb-1 text-[14px] font-semibold">Towers</h3>
          <ul className="space-y-1.5 text-[14px]">
            {towers.map((w) => (
              <li key={w.id}>
                {w.name}
                <span className="block text-[13px] text-muted">
                  {w.floors} floors, {w.floors * per} flats:{' '}
                  {spec.mix.map((m) => `${m.perFloor * w.floors} × ${m.name}`).join(', ')}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="mt-5 rounded-lg bg-sunken p-3">
        <Badge tone={c.tone} icon={c.icon}>
          {c.label}
        </Badge>
        <p className="mt-2 text-[13px] text-muted">
          Automatic checks against {L.params.site.authority} rules on file. This is a yield study, not a
          submission drawing or an approval. Pictures are illustrations.
        </p>
      </div>
      {!props.publicView && meta && (
        <div className="mt-5">
          <h3 className="mb-2 text-[14px] font-semibold">Shown to buyers</h3>
          <label className="block text-[14px]">
            Layout permission number
            <input
              defaultValue={d.lpNumber ?? ''}
              onBlur={(e) => patch({ lpNumber: e.target.value.slice(0, 60) })}
              className="ctl mt-1 h-9 w-full rounded border border-line-strong bg-surface px-2.5"
            />
          </label>
          <label className="mt-3 flex items-center justify-between text-[14px]">
            Your brand colour
            <input
              type="color"
              defaultValue={d.brandColour ?? '#086451'}
              onChange={(e) => patch({ brandColour: e.target.value })}
              className="ctl h-9 w-14 rounded border border-line-strong bg-surface p-1"
            />
          </label>
        </div>
      )}
    </div>
  );
}
