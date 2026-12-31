import * as Comlink from 'comlink';
import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { Button, cx, LinkButton, Notice } from '@/components/ui/controls';
import { Icon } from '@/components/ui/Icon';
import { Confirm } from '@/components/ui/overlays';
import { generate } from '@/engine/layout';
import type { Candidate } from '@/engine/optimize';
import { placeTowers, towerStats } from '@/engine/towers';
import type { Layout, Params, PresetId } from '@/engine/types';
import type { OptimizerApi } from '@/engine/worker';
import { BriefFields, SiteFields, SiteSketch } from '@/features/house/fields';
import { PlanFigure } from '@/features/landing/PlanFigure';
import { SAMPLE_PLOT, sampleHouse, sampleLayout } from '@/features/landing/sample';
import { exampleSite } from '@/house/defaults';
import { houseArea, len, type HouseUnits } from '@/house/drawing';
import type { Remedy } from '@/house/generate';
import { envelope, envelopeArea } from '@/house/geom';
import { newHouse } from '@/house/link';
import { solveHouse, type Job } from '@/house/run';
import type { HouseRecord } from '@/house/types';
import { fmt2, fmtInt } from '@/lib/format';
import { navigate } from '@/router';
import { PROFILES } from '@/rules/profiles';
import { compute } from '@/state/derived';
import { withProjectType } from '@/state/persist';
import { houseSummary } from '@/state/sample';
import { PageChrome } from './PageChrome';
import { HouseFigure } from './thumb';
import { L, PlanStep, SiteStep } from './WizardFields';
import { createProject, newId, saveProject } from './repo';
import {
  DEV_TYPES,
  defaultDetails,
  HOUSE_INFO,
  kindInfo,
  paramsFor,
  summarize,
  type ProjectDetails,
  type ProjectKind,
  type ProjectMeta,
  type ProjectType,
} from './types';

const steps = (house: boolean) => ['Type', 'Site', house ? 'Rooms' : 'Plan', 'Generate'];

function Stepper({ step, names, go }: { step: number; names: string[]; go: (n: number) => void }) {
  return (
    <nav aria-label="Steps">
      <p className="text-[14px] text-muted sm:hidden">
        Step {step + 1} of {names.length}: <strong className="font-semibold text-ink">{names[step]}</strong>
      </p>
      <ol className="flex gap-1 max-sm:hidden">
        {names.map((s, i) => (
          <li key={s}>
            <button
              type="button"
              aria-current={i === step ? 'step' : undefined}
              disabled={i > step}
              onClick={() => go(i)}
              className={cx(
                'ctl flex items-center gap-1.5 border-b-[3px] px-3 py-2 text-[14px] disabled:cursor-default',
                i === step
                  ? 'border-action font-semibold'
                  : i < step
                    ? 'border-line-strong hover:border-action'
                    : 'border-line text-muted',
              )}
            >
              {i < step && <Icon name="check" size={15} className="text-pass-ink" />}
              {s}
            </button>
          </li>
        ))}
      </ol>
    </nav>
  );
}

/** New projects follow Vastu unless it is turned off. Saved projects keep the layout they have. */
const startDetails = (t: ProjectType): ProjectDetails => ({ ...defaultDetails(t), vastu: true });
const SHAPES: PresetId[] = ['rect', 'tri', 'trap', 'L', 'irr'];
/** The homepage passes on the shape and size already tried there. Anything unreadable is ignored. */
export function fromQuery(search: string): Partial<ProjectDetails> {
  const q = new URLSearchParams(search);
  const acres = Number(q.get('acres'));
  const shape = q.get('shape') as PresetId;
  return {
    ...(acres >= 1 && acres <= 500 ? { acres } : {}),
    ...(SHAPES.includes(shape) ? { shape } : {}),
  };
}
const cache = new Map<string, Layout>();
/** A real layout for each type, from the same defaults the wizard starts with. */
const example = (t: ProjectType) => {
  if (!cache.has(t))
    cache.set(
      t,
      generate(
        paramsFor(t, 'Example', {
          ...startDetails(t),
          ...(t === 'plots' || t === 'villas' ? { acres: 6, shape: 'rect' as const } : {}),
        }),
      ),
    );
  return cache.get(t)!;
};

function TypeStep({
  kind,
  pick,
  next,
}: {
  kind: ProjectKind;
  pick: (k: ProjectKind) => void;
  next: () => void;
}) {
  const [house, setHouse] = useState<HouseRecord | null>(null);
  useEffect(() => {
    let live = true;
    const plot = sampleLayout().plots.find((p) => p.no === SAMPLE_PLOT);
    if (plot)
      void Promise.resolve(sampleHouse(plot))
        .then((h) => live && setHouse(h ?? null))
        .catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);
  return (
    <fieldset className="grid gap-x-4 gap-y-5 sm:grid-cols-2 lg:grid-cols-6">
      <legend className="sr-only">Project type</legend>
      {[...DEV_TYPES, 'house' as const].map((k, i) => {
        const on = kind === k;
        const info = kindInfo(k);
        return (
          <button
            key={k}
            type="button"
            aria-pressed={on}
            onClick={() => pick(k)}
            onDoubleClick={() => (pick(k), next())}
            className={cx(
              'flex flex-col overflow-hidden rounded-lg border-2 bg-surface text-left transition-colors duration-150',
              i < 3 ? 'lg:col-span-2' : 'lg:col-span-3',
              on ? 'border-action' : 'border-line hover:border-line-strong',
              i === 4 && 'max-lg:sm:col-span-2',
            )}
          >
            <span className="drawing-ground flex h-40 items-center justify-center p-3">
              {k === 'house' ? (
                house?.plan ? (
                  <HouseFigure plan={house.plan} site={house.site} className="h-full" />
                ) : (
                  <span className="skeleton h-full w-28 rounded" />
                )
              ) : (
                <PlanFigure layout={example(k)} className="h-full w-full" />
              )}
            </span>
            <span className="flex flex-1 items-start gap-3 p-4">
              <span className="flex-1">
                <span className="block font-display text-[18px] font-semibold">{info.title}</span>
                <span className="mt-1 block text-[14px] text-muted">{info.blurb}</span>
              </span>
              <span
                aria-hidden
                className={cx(
                  'mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2',
                  on ? 'border-action bg-action text-on-action' : 'border-line-strong',
                )}
              >
                {on && <Icon name="check" size={13} />}
              </span>
            </span>
          </button>
        );
      })}
    </fieldset>
  );
}

function first(params: Params, type: ProjectType): { layout: Layout; line: string } | null {
  try {
    const l = generate(params);
    if (type !== 'apartments')
      return {
        layout: l,
        line: `${fmtInt(l.plots.length)} plots, ${((l.plotted / l.gross) * 100).toFixed(1)}% saleable`,
      };
    const s = towerStats(l, params.towers, placeTowers(l, params.towers));
    return { layout: l, line: `${s.towers} towers, ${fmtInt(s.units)} flats, FSI ${fmt2(s.fsi)}` };
  } catch {
    return null;
  }
}

type Phase = 'idle' | 'saving-details' | 'running' | 'saving' | 'stopped' | 'error';
type Gen = {
  phase: Phase;
  done: number;
  total: number;
  best: Candidate | null;
  preview: Layout | null;
  error?: string;
  remedies?: Remedy[];
};
const FRESH: Gen = { phase: 'idle', done: 0, total: 486, best: null, preview: null };

function Summary({ rows, onEdit, title }: { rows: [string, string][]; onEdit: () => void; title: string }) {
  return (
    <section className="border-t border-line py-4 first:border-0 first:pt-0">
      <div className="flex items-center justify-between">
        <h2 className="font-display text-[18px] font-semibold">{title}</h2>
        <Button size="sm" onClick={onEdit} aria-label={`Edit ${title.toLowerCase()}`}>
          Edit
        </Button>
      </div>
      <dl className="num mt-2 grid grid-cols-[minmax(110px,auto)_1fr] gap-x-6 gap-y-1.5 text-[15px]">
        {rows.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-muted">{k}</dt>
            <dd className="break-words">{v}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

export function NewProject() {
  const q = new URLSearchParams(window.location.search).get('type');
  const start: ProjectKind =
    q === 'house' || (q && DEV_TYPES.includes(q as ProjectType)) ? (q as ProjectKind) : 'plots';
  // A preset link has already chosen the type.
  const [step, setStep] = useState(q === start ? 1 : 0);
  const [kind, setKind] = useState<ProjectKind>(start);
  const house = kind === 'house';
  const type: ProjectType = house ? 'villas' : (kind as ProjectType);
  const [name, setName] = useState('');
  /** Each type keeps its own answers, so looking at another type loses nothing. */
  const [all, setAll] = useState<Partial<Record<ProjectType, ProjectDetails>>>({});
  const [given] = useState(() => fromQuery(window.location.search));
  const begin = { ...startDetails(type), ...given };
  const details = all[type] ?? begin;
  const set = (p: Partial<ProjectDetails>) =>
    setAll((a) => ({ ...a, [type]: { ...(a[type] ?? begin), ...p } }));
  const [h, setH] = useState<HouseRecord>(() => newHouse('House', exampleSite()));
  const [units, setUnits] = useState<HouseUnits>('ft');
  const [place, setPlace] = useState('');
  const [gen, setGen] = useState<Gen>(FRESH);
  const [leaving, setLeaving] = useState(false);
  const [meta, setMeta] = useState<ProjectMeta | null>(null);
  const [saveFailed, setSaveFailed] = useState(false);
  const worker = useRef<Worker | null>(null);
  const job = useRef<Job<unknown> | null>(null);
  const run = useRef(0);
  const top = useRef<HTMLHeadingElement>(null);
  const title = name.trim() || (house ? 'My house' : 'Untitled layout');
  const busy = gen.phase === 'saving-details' || gen.phase === 'running' || gen.phase === 'saving';
  const touched = !!(name || place || Object.keys(all).length || step > 1) && !meta;

  useEffect(() => () => (run.current++, worker.current?.terminate(), job.current?.cancel()), []);
  useEffect(() => {
    if (!touched && !busy) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [touched, busy]);
  const go = (n: number) => {
    setStep(n);
    if (!busy) setGen(FRESH);
    window.scrollTo(0, 0);
    requestAnimationFrame(() => top.current?.focus({ preventScroll: true }));
  };

  const params = useMemo(() => paramsFor(type, title, details), [type, title, details]);
  const slow = useDeferredValue(params);
  const quick = useMemo(() => (house || step === 0 ? null : first(slow, type)), [slow, type, house, step]);
  const env = useMemo(() => envelopeArea(envelope(h.site)), [h.site]);
  const stop =
    !house && step === 1 && !name.trim()
      ? 'Give the project a name'
      : house && step >= 1 && env < 12
        ? 'The setbacks leave no room for a house'
        : null;

  /** Saves once. A retry writes to the same project. */
  const store = async (p: Params, houses: HouseRecord[]): Promise<ProjectMeta> => {
    const t = new Date().toISOString();
    const d: ProjectDetails = house
      ? {
          ...defaultDetails('villas'),
          location: place,
          acres: h.site.polygon.length ? Math.abs(h.site.width * h.site.depth) / 4046.8564224 : 0,
          house: houseSummary(houses[0]),
        }
      : details;
    if (meta?.activeScenario) {
      const m = { ...meta, name: title, details: d, updatedAt: t };
      await saveProject(
        m,
        [{ id: meta.activeScenario, name: 'Base case', params: p, updatedAt: Date.now(), houses }],
        meta.activeScenario,
      );
      return m;
    }
    return createProject(
      {
        id: newId('prj'),
        name: title,
        type: kind,
        details: d,
        summary: null,
        activeScenario: null,
        createdAt: t,
        updatedAt: t,
      },
      p,
      houses,
    );
  };

  const generateAll = async () => {
    const mine = ++run.current;
    const live = () => run.current === mine;
    const base = house ? withProjectType(params, 'house') : params;
    setGen({ ...FRESH, phase: 'saving-details' });
    setSaveFailed(false);
    let saved: ProjectMeta;
    try {
      saved = await store(base, house ? [h] : []);
      setMeta(saved);
    } catch (e) {
      setSaveFailed(true);
      return setGen({ ...FRESH, phase: 'error', error: e instanceof Error ? e.message : String(e) });
    }
    if (!live()) return;
    setGen((g) => ({ ...g, phase: 'running' }));
    try {
      if (house) {
        const j = solveHouse(h.site, h.brief, h.limits, 7);
        job.current = j;
        const r = await j.done;
        if (!live()) return;
        if (r.error || !r.options.length)
          return setGen({
            ...FRESH,
            phase: 'error',
            error: r.error ?? 'No plan met every requirement.',
            remedies: r.remedies,
          });
        setGen((g) => ({ ...g, phase: 'saving' }));
        const done: HouseRecord = {
          ...h,
          name: title,
          options: r.options,
          plan: r.options[0],
          revision: 1,
          updatedAt: new Date().toISOString(),
        };
        const m = { ...saved, details: { ...saved.details, house: houseSummary(done) } };
        await saveProject(
          m,
          [
            {
              id: saved.activeScenario!,
              name: 'Base case',
              params: base,
              updatedAt: Date.now(),
              houses: [done],
            },
          ],
          saved.activeScenario!,
        );
        return navigate(`/projects/${saved.id}`);
      }
      const w = new Worker(new URL('../../engine/worker.ts', import.meta.url), { type: 'module' });
      worker.current = w;
      const withGrid = (c: Candidate): Params => ({
        ...base,
        grid: { theta: c.theta, blockLenFactor: c.blFactor, offX: c.offX, offY: c.offY },
      });
      let shown: Candidate | null = null;
      const best = await Comlink.wrap<OptimizerApi>(w).run(
        base,
        Comlink.proxy((batch: Candidate[], done: number, total: number) => {
          if (!live()) return;
          setGen((g) => {
            let b = g.best;
            for (const c of batch) if (!b || c.plotted > b.plotted + 1e-9) b = c;
            let preview = g.preview;
            if (b && b !== shown) {
              shown = b;
              preview = generate(withGrid(b));
            }
            return { ...g, done, total, best: b, preview };
          });
        }),
      );
      w.terminate();
      if (!live()) return;
      setGen((g) => ({ ...g, phase: 'saving', best, done: g.total }));
      const final = withGrid(best);
      const d = compute(final);
      const t = new Date().toISOString();
      const summary =
        d.layout && d.fin
          ? summarize(d.layout, d.fin, d.tally.failing, t, {
              conflict: d.tally.conflict,
              notChecked: d.tally.notChecked,
              total: d.tally.total,
            })
          : null;
      const sid = saved.activeScenario ?? newId('scn');
      await saveProject(
        { ...saved, summary, updatedAt: t },
        [{ id: sid, name: 'Base case', params: final, updatedAt: Date.now() }],
        sid,
      );
      if (live()) navigate(`/projects/${saved.id}`);
    } catch (e) {
      if (live())
        setGen((g) => ({ ...g, phase: 'error', error: e instanceof Error ? e.message : String(e) }));
    }
  };
  const cancel = () => {
    run.current++;
    worker.current?.terminate();
    job.current?.cancel();
    setGen((g) => ({ ...g, phase: 'stopped' }));
  };

  const heading = [
    `What are you planning?`,
    house ? 'The site' : 'The land',
    house ? 'Rooms you need' : 'Prices and standards',
    'Check and generate',
  ][step];
  const shown = gen.preview ?? quick?.layout ?? null;
  const input = 'ctl h-10 w-full rounded border border-line-strong bg-surface px-3 text-[15px]';
  const side = step > 0 && (
    <aside aria-label="Preview" className="min-w-0 lg:sticky lg:top-20 lg:self-start">
      {house ? (
        <>
          <SiteSketch
            site={h.site}
            units={units}
            floors={h.brief.floors}
            className="drawing-ground rounded-lg p-4"
          />
          <p className="num mt-2 text-[14px] text-muted">
            {houseArea(env, units)} a floor is left inside the setbacks,{' '}
            {houseArea(env * h.brief.floors, units)} over {h.brief.floors}{' '}
            {h.brief.floors === 1 ? 'floor' : 'floors'}.
          </p>
        </>
      ) : (
        <>
          <div className="drawing-ground h-[min(440px,48vh)] overflow-hidden rounded-lg p-4 max-lg:h-64">
            {shown ? (
              <PlanFigure layout={shown} className="h-full w-full" label="Preliminary layout on this site" />
            ) : (
              <div className="flex h-full items-center justify-center p-6 text-center text-[15px] text-muted">
                These values do not give a drawable layout yet. Check the land area and boundary.
              </div>
            )}
          </div>
          <p className="num mt-2 text-[14px] text-muted" aria-live="polite">
            {gen.best ? (
              <>
                Best so far:{' '}
                <strong className="font-semibold text-ink">
                  {fmtInt(gen.best.plots)} {type === 'apartments' ? 'flats' : 'plots'}
                </strong>
                , {fmtInt(gen.best.plotted)} m² {type === 'apartments' ? 'built-up' : 'plotted'}
              </>
            ) : quick ? (
              <>
                First pass: <strong className="font-semibold text-ink">{quick.line}</strong>. Generating tries
                other road angles and block lengths.
              </>
            ) : null}
          </p>
        </>
      )}
    </aside>
  );
  const buildName = (
    <div className="mb-6 grid gap-4 sm:grid-cols-2">
      <L label="Project name">
        <input
          className={input}
          value={name}
          maxLength={200}
          onChange={(e) => setName(e.target.value)}
          placeholder="My house"
        />
      </L>
      <L label="Location">
        <input
          className={input}
          value={place}
          maxLength={200}
          onChange={(e) => setPlace(e.target.value)}
          placeholder="Kompally, Hyderabad"
        />
      </L>
    </div>
  );
  return (
    <PageChrome action={false}>
      <div className="mx-auto max-w-[1320px] px-4 pt-6 pb-28 md:px-6 md:pt-8">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
          <Stepper step={step} names={steps(house)} go={(n) => !busy && go(n)} />
          <Button onClick={() => (touched || busy ? setLeaving(true) : navigate('/projects'))}>Cancel</Button>
        </div>
        <h1
          ref={top}
          tabIndex={-1}
          className="mt-6 mb-6 font-display text-[clamp(28px,3vw,36px)] font-bold outline-none"
        >
          {heading}
        </h1>
        {step === 0 ? (
          <TypeStep kind={kind} pick={setKind} next={() => go(1)} />
        ) : (
          <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.85fr)] lg:gap-12">
            <div className="min-w-0">
              {step === 1 && !house && (
                <SiteStep name={name} setName={setName} d={details} set={set} params={params} />
              )}
              {step === 1 && house && (
                <>
                  {buildName}
                  <SiteFields site={h.site} units={units} onChange={(site) => setH({ ...h, site })} />
                  <Button
                    size="sm"
                    variant="outline"
                    className="mt-3"
                    onClick={() => setUnits(units === 'ft' ? 'm' : 'ft')}
                  >
                    {units === 'ft' ? 'Enter metres instead' : 'Enter feet instead'}
                  </Button>
                </>
              )}
              {step === 2 && !house && <PlanStep type={type} d={details} set={set} />}
              {step === 2 && house && (
                <BriefFields
                  brief={h.brief}
                  limits={h.limits}
                  units={units}
                  onChange={(brief) => setH({ ...h, brief })}
                  onLimits={(limits) => setH({ ...h, limits })}
                />
              )}
              {step === 3 && (
                <>
                  {house ? (
                    <>
                      <Summary
                        title="Site"
                        onEdit={() => !busy && go(1)}
                        rows={[
                          ['Name', title],
                          ['Size', `${len(h.site.width, units)} × ${len(h.site.depth, units)}`],
                          [
                            'Road',
                            `On the ${{ N: 'north', S: 'south', E: 'east', W: 'west', NE: 'north-east', NW: 'north-west', SE: 'south-east', SW: 'south-west' }[h.site.road]}`,
                          ],
                          [
                            'Setbacks',
                            `Front ${len(h.site.setbacks.front, units)}, back ${len(h.site.setbacks.rear, units)}, sides ${len(h.site.setbacks.left, units)} and ${len(h.site.setbacks.right, units)}`,
                          ],
                        ]}
                      />
                      <Summary
                        title="Rooms"
                        onEdit={() => !busy && go(2)}
                        rows={[
                          ['Floors', String(h.brief.floors)],
                          [
                            'Bedrooms',
                            `${h.brief.bedrooms}, with ${h.brief.groundBedrooms} on the ground floor`,
                          ],
                          ['Bathrooms', `${h.brief.bathrooms}, ${h.brief.sharedBaths} shared`],
                          [
                            'Parking',
                            h.brief.parking
                              ? `${h.brief.parking} ${h.brief.parking === 1 ? 'car' : 'cars'}`
                              : 'None',
                          ],
                        ]}
                      />
                      <p className="border-t border-line pt-4 text-[15px] text-muted">
                        This saves the project, then tries room arrangements and keeps up to three that meet
                        every requirement. A required room or setback is never dropped to make a plan fit.
                      </p>
                    </>
                  ) : (
                    <>
                      <Summary
                        title="Site"
                        onEdit={() => !busy && go(1)}
                        rows={[
                          ['Name', title],
                          ['Type', kindInfo(kind).title],
                          ['Location', details.location || 'Not entered'],
                          ['Survey numbers', details.surveyNos || 'Not entered'],
                          ['Authority', PROFILES[details.authority].short],
                          ['Area in title', `${details.acres} acres ${details.guntas} guntas`],
                          [
                            'Boundary',
                            details.boundary
                              ? `${details.boundary.source === 'import' ? 'Imported' : 'Traced'}${details.boundary.approachEdge !== undefined ? ', approach road marked' : ''}`
                              : 'Standard shape, not the real boundary',
                          ],
                        ]}
                      />
                      <Summary
                        title="Plan"
                        onEdit={() => !busy && go(2)}
                        rows={[
                          ...((type === 'apartments' && details.towers
                            ? [
                                [
                                  'Towers',
                                  `${details.towers.floors} floors, ${(details.towers.mix ?? []).map((m) => `${m.perFloor} × ${m.name}`).join(', ')} on each`,
                                ],
                                ['Selling rate', `₹${fmtInt(details.towers.ratePerSqft ?? 0)}/sq ft`],
                              ]
                            : [['Selling rate', `₹${fmtInt(details.baseRate)}/sq yd`]]) as [
                            string,
                            string,
                          ][]),
                          ['Development cost', `₹${fmtInt(details.devCost)}/sq yd`],
                          [
                            'Land cost',
                            details.landCostPerAcre
                              ? `₹${fmtInt(details.landCostPerAcre)}/acre`
                              : 'Not included',
                          ],
                          ['Standards', details.ruleAware ? 'GO 105 standards' : 'Simple spacing'],
                          [
                            'Parks',
                            details.vastu
                              ? 'By Vastu, north-east first'
                              : type === 'farm'
                                ? 'Spread out'
                                : 'One centre',
                          ],
                        ]}
                      />
                      <p className="border-t border-line pt-4 text-[15px] text-muted">
                        This saves the project first. It then draws {gen.total} layouts with different road
                        angles and block lengths, and keeps the one with the most{' '}
                        {type === 'apartments' ? 'built-up' : 'plotted'} area. It does not choose the one with
                        the fewest rule issues. You can compare that later in Optimize.
                      </p>
                    </>
                  )}
                  <div aria-live="polite" className="mt-5">
                    {busy && (
                      <div>
                        <div className="flex items-center justify-between gap-4 text-[15px]">
                          <span className="num">
                            {gen.phase === 'saving-details'
                              ? 'Saving the project…'
                              : gen.phase === 'saving'
                                ? 'Saving the result…'
                                : house
                                  ? 'Trying room arrangements…'
                                  : `Drawn ${gen.done} of ${gen.total}`}
                          </span>
                          {gen.phase === 'running' && (
                            <Button size="sm" variant="outline" onClick={cancel}>
                              Stop
                            </Button>
                          )}
                        </div>
                        {!house && (
                          <div
                            role="progressbar"
                            aria-label="Layouts drawn"
                            aria-valuemin={0}
                            aria-valuemax={gen.total}
                            aria-valuenow={gen.done}
                            className="mt-2 h-2 overflow-hidden rounded-full bg-sunken"
                          >
                            <div
                              className="h-full bg-action transition-[width] duration-150"
                              style={{ width: `${(gen.done / gen.total) * 100}%` }}
                            />
                          </div>
                        )}
                      </div>
                    )}
                    {gen.phase === 'stopped' && (
                      <Notice
                        action={
                          meta && (
                            <LinkButton size="sm" to={`/projects/${meta.id}`}>
                              Open project
                            </LinkButton>
                          )
                        }
                      >
                        Stopped. The project is saved with your answers
                        {house ? ' and no plan yet' : ' and the first-pass layout'}.
                      </Notice>
                    )}
                    {gen.phase === 'error' && (
                      <Notice
                        tone="fail"
                        action={
                          meta && !gen.remedies ? (
                            <LinkButton size="sm" to={`/projects/${meta.id}`}>
                              Open project
                            </LinkButton>
                          ) : undefined
                        }
                      >
                        <strong>
                          {saveFailed
                            ? 'The project was not saved.'
                            : gen.remedies
                              ? 'No plan fits this brief.'
                              : 'Generating stopped early.'}
                        </strong>{' '}
                        {gen.error}
                        {!saveFailed && meta && !gen.remedies && ' Your answers are saved.'}
                        {!!gen.remedies?.length && (
                          <span className="mt-3 flex flex-wrap gap-2">
                            {gen.remedies.map((r) => (
                              <Button
                                key={r.label}
                                size="sm"
                                variant="outline"
                                onClick={() => (
                                  setH({ ...h, brief: { ...h.brief, ...r.patch } }),
                                  setGen(FRESH)
                                )}
                              >
                                {r.label}
                              </Button>
                            ))}
                          </span>
                        )}
                      </Notice>
                    )}
                  </div>
                </>
              )}
            </div>
            {side}
          </div>
        )}
      </div>
      <div
        className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-surface"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        <div className="mx-auto flex max-w-[1320px] items-center justify-between gap-3 px-4 py-3 md:px-6">
          <Button
            disabled={busy}
            onClick={() => (step === 0 ? (touched ? setLeaving(true) : navigate('/projects')) : go(step - 1))}
          >
            {step === 0 ? 'Projects' : 'Back'}
          </Button>
          <p className="ml-auto text-[14px] text-muted">{stop}</p>
          {step < 3 ? (
            <Button variant="primary" size="lg" reason={stop} onClick={() => go(step + 1)}>
              {step === 0
                ? `Continue with ${(house ? HOUSE_INFO : kindInfo(kind)).short.toLowerCase()}`
                : 'Continue'}
            </Button>
          ) : (
            <Button variant="primary" size="lg" busy={busy} reason={stop} onClick={() => void generateAll()}>
              {gen.phase === 'error' || gen.phase === 'stopped'
                ? 'Try again'
                : house
                  ? 'Save and design'
                  : 'Save and generate'}
            </Button>
          )}
        </div>
      </div>
      <Confirm
        open={leaving}
        onClose={() => setLeaving(false)}
        title="Leave this project?"
        confirm="Leave"
        danger
        onConfirm={() => (cancel(), navigate('/projects'))}
      >
        {meta
          ? 'The project is saved. Work in progress on its layout stops.'
          : 'Nothing has been saved yet, so your answers will be lost.'}
      </Confirm>
    </PageChrome>
  );
}
