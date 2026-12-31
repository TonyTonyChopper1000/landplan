import { useDeferredValue, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { cx, Field, LinkButton, Segmented } from '@/components/ui/controls';
import { Icon } from '@/components/ui/Icon';
import { generate } from '@/engine/layout';
import type { PresetId, ProjectType } from '@/engine/types';
import { FlatPlan } from '@/features/house/FlatPlan';
import { SiteFooter, SiteHeader, useHashScroll } from '@/features/projects/PageChrome';
import {
  DEV_TYPES,
  defaultDetails,
  HOUSE_INFO,
  kindInfo,
  paramsFor,
  type ProjectKind,
} from '@/features/projects/types';
import { fmtInt, pct } from '@/lib/format';
import { link } from '@/router';
import { RULES_BY_ID } from '@/rules/regulations';
import '@/styles/landing.css';
import { PlanFigure } from './PlanFigure';
import { SAMPLE_PLOT, useSampleHouse } from './sample';

const WRAP = 'mx-auto max-w-[1320px] px-4 md:px-6';

/** Holds back work until the reader is close to it. */
function Near({ children, className }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    if (!ref.current) return;
    const o = new IntersectionObserver(([e]) => e.isIntersecting && (setNear(true), o.disconnect()), {
      rootMargin: '400px 0px',
    });
    o.observe(ref.current);
    return () => o.disconnect();
  }, []);
  return (
    <div ref={ref} className={className}>
      {near && children}
    </div>
  );
}

const study = (type: ProjectType, over: { shape?: PresetId; acres?: number } = {}) =>
  generate(paramsFor(type, 'Study', { ...defaultDetails(type), vastu: true, ...over }));

const SHAPES: { value: PresetId; label: string }[] = [
  { value: 'rect', label: 'Rectangle' },
  { value: 'L', label: 'L-shape' },
  { value: 'trap', label: 'Tapered' },
  { value: 'irr', label: 'Irregular' },
];
type Yield = 'plots' | 'villas';

/** The visitor's own land: the real layout engine redraws the plan on every change. */
function Hero() {
  const [type, setType] = useState<Yield>('plots');
  const [shape, setShape] = useState<PresetId>('L');
  const [acres, setAcres] = useState(12);
  const input = useMemo(() => ({ type, shape, acres }), [type, shape, acres]);
  const shown = useDeferredValue(input);
  const layout = useMemo(() => study(shown.type, shown), [shown]);
  const park = layout.open.filter((o) => o.use === 'park').reduce((s, o) => s + o.area, 0);
  const figures: [string, string][] = [
    [shown.type === 'villas' ? 'Villa plots' : 'Plots', fmtInt(layout.plots.length)],
    ['Saleable land', pct((layout.plotted / layout.gross) * 100)],
    ['Park', `${fmtInt(park)} m²`],
  ];
  return (
    <section
      className={cx(
        WRAP,
        'grid items-center gap-x-16 gap-y-10 pt-10 pb-16 md:pt-14 lg:min-h-[min(820px,calc(100svh-4rem))] lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:py-10',
      )}
    >
      <div>
        <h1 className="lead">See what your land can yield before you pay for drawings</h1>
        <p className="mt-5 max-w-[52ch] text-[18px] leading-relaxed text-muted">
          LandPlan lays out roads, plots and parks on your site, checks them against Telangana layout rules,
          and works out what the plots are worth.
        </p>
        <div className="mt-7 flex flex-wrap gap-3">
          <LinkButton
            to={`/projects/new?type=${type}&shape=${shape}&acres=${acres}`}
            variant="primary"
            size="lg"
          >
            Plan this site
          </LinkButton>
          <LinkButton to="/projects/new?type=house" size="lg">
            Design a house
          </LinkButton>
        </div>
        <div className="mt-9 max-w-[480px] border-t border-line pt-6">
          <h2 className="text-[17px] font-semibold">Try it with your site</h2>
          <Segmented
            label="What to build"
            value={type}
            onChange={setType}
            options={[
              { value: 'plots', label: 'House plots' },
              { value: 'villas', label: 'Gated villas' },
            ]}
            className="mt-4"
          />
          <Segmented label="Site shape" value={shape} onChange={setShape} options={SHAPES} className="mt-3" />
          <div className="mt-2">
            <Field
              label="Land area"
              value={acres}
              min={3}
              max={40}
              step={1}
              unit="acres"
              onChange={setAcres}
            />
          </div>
        </div>
      </div>
      <figure className="min-w-0">
        <PlanFigure
          layout={layout}
          className="h-[min(62svh,580px)] w-full max-lg:h-[440px] max-sm:h-[300px]"
        />
        <figcaption>
          <dl className="num mt-5 grid grid-cols-3 border-t border-line pt-4" aria-live="polite">
            {figures.map(([k, v]) => (
              <div key={k}>
                <dt className="text-[14px] text-muted">{k}</dt>
                <dd className="mt-0.5 font-display text-[clamp(20px,2vw,28px)] font-semibold">{v}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-3 text-[14px] text-muted">
            A first pass on a standard shape. Your traced or surveyed boundary will give different figures.
          </p>
        </figcaption>
      </figure>
    </section>
  );
}

const STEPS = [
  {
    title: 'Set the boundary',
    text: 'Trace the land on a map, type survey bearings, or import a KML, GeoJSON or DXF file.',
  },
  {
    title: 'Choose what to sell',
    text: 'Pick plot sizes, road widths and park share. Mark lakes, streams and power lines so their buffers stay clear.',
  },
  {
    title: 'Compare layouts',
    text: 'The optimizer tries hundreds of road grids. Keep the ones you like as scenarios and put them side by side.',
  },
  {
    title: 'Check and export',
    text: 'Resolve what fails, then hand over the plan, the schedule and the numbers behind them.',
  },
];

const OUTPUTS = [
  ['Layout plan', 'Roads, numbered plots, parks and utilities, drawn to scale', 'PDF, DXF, SVG, GeoJSON'],
  ['Plot schedule', 'Size, facing, area and price for every plot', 'Excel, CSV'],
  ['Rule checks', 'What was measured, what is required, and the order it comes from', 'PDF'],
  ['Costs and returns', 'Development cost, revenue, cash flow and margin', 'PDF'],
  ['3D view', 'Aerial and walking views, with a link you can send to buyers', 'PNG, video, link'],
];

function House() {
  const { house, error } = useSampleHouse(SAMPLE_PLOT);
  if (error) return null;
  if (!house?.plan)
    return <div className="skeleton h-[340px] rounded" role="status" aria-label="Drawing a floor plan" />;
  return (
    <div className="grid gap-8 sm:grid-cols-2">
      {house.plan.floors.slice(0, 2).map((f) => (
        <figure key={f.level}>
          <FlatPlan house={house} floor={f.level} dimensions={false} className="h-auto w-full" />
          <figcaption className="mt-3 text-center text-[15px] text-muted">{f.name}</figcaption>
        </figure>
      ))}
    </div>
  );
}

function Types() {
  const plans = useMemo(
    () => DEV_TYPES.map((t) => ({ t, layout: study(t, t === 'plots' ? { shape: 'trap' } : {}) })),
    [],
  );
  return (
    <ul className="border-t border-line">
      {[...plans, { t: 'house' as ProjectKind, layout: null }].map(({ t, layout }) => {
        const k = kindInfo(t);
        return (
          <li key={t} className="border-b border-line">
            <a
              {...link(`/projects/new?type=${t}`)}
              className="group grid grid-cols-[88px_minmax(0,1fr)] items-center gap-x-5 gap-y-1 py-5 sm:grid-cols-[132px_minmax(0,1fr)_76px] md:gap-x-10 lg:grid-cols-[132px_minmax(0,4fr)_minmax(0,6fr)_76px]"
            >
              <span aria-hidden className="row-span-2 flex h-20 items-center justify-center lg:row-span-1">
                {layout ? (
                  <PlanFigure layout={layout} className="h-full w-full" />
                ) : (
                  <Icon name="home" size={40} className="text-action-ink" />
                )}
              </span>
              <span className="font-display text-[clamp(20px,2vw,26px)] font-semibold tracking-[-0.02em] underline-offset-4 group-hover:underline">
                {k.title}
              </span>
              <span className="text-[16px] leading-relaxed text-muted max-lg:col-start-2">{k.blurb}</span>
              <span className="text-[15px] font-medium text-action-ink max-lg:col-start-2 max-sm:pt-1 sm:max-lg:col-start-3 sm:max-lg:row-span-2 sm:max-lg:row-start-1">
                {t === 'house' ? 'Design it' : 'Plan it'}
              </span>
            </a>
          </li>
        );
      })}
    </ul>
  );
}

const SHOWN = ['OS-10', 'RD-APPROACH', 'PL-MIN', 'MG-15', 'BF-RAIL', 'HER-ASI'];
/** Plainer wording where the short label is not enough on its own. */
const NOTE: Record<string, string> = {
  'RD-APPROACH': 'At least 9 m today, 18 m required',
  'MG-15': '15% of plotted area. HMDA’s own FAQ says 25%, so you choose',
  'HER-ASI': 'No building within 100 m, permission needed to 200 m',
};
const FAQ = [
  [
    'Can I submit this to HMDA or DTCP?',
    'No. It is a yield study. Use it to decide whether a site works and to brief your surveyor, architect or licensed technical person, who prepares the submission drawings.',
  ],
  [
    'Do I need a survey to start?',
    'No. Start from a standard shape and an area, or trace the land on a map. Replace it with the survey when you have one and the plan refits.',
  ],
  [
    'What happens when two rules disagree?',
    'Both are shown with their sources. You choose which one the project follows, and the choice is recorded in the report.',
  ],
  [
    'Does it cover land outside Telangana?',
    'Telangana has the full rule set. Andhra Pradesh is partly covered. Elsewhere the layout tools work, but the rule checks do not apply.',
  ],
];

export function Landing() {
  useHashScroll();
  return (
    <div className="flex min-h-full flex-col bg-ground">
      <SiteHeader />
      <main id="main">
        <Hero />

        <section id="how" className="scroll-mt-16 bg-sunken">
          <div className={cx(WRAP, 'py-16 md:py-24')}>
            <h2 className="head max-w-[22ch]">From a boundary to a priced layout</h2>
            <ol className="mt-10 grid gap-x-10 gap-y-9 sm:grid-cols-2 lg:grid-cols-4">
              {STEPS.map((s, i) => (
                <li key={s.title} className="border-t-2 border-ink pt-4">
                  <h3 className="text-[19px] font-semibold">
                    {i + 1}. {s.title}
                  </h3>
                  <p className="mt-2 text-[16px] leading-relaxed text-muted">{s.text}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <img
          src="/landing-site.webp"
          srcSet="/landing-site-1200.webp 1200w, /landing-site.webp 2400w"
          sizes="100vw"
          width={2400}
          height={1160}
          loading="lazy"
          alt="Aerial 3D view of a villa layout made in LandPlan, with homes, roads, a park and a water tank"
          className="h-[min(74svh,760px)] w-full object-cover max-md:h-[320px]"
        />

        <section className={cx(WRAP, 'py-16 md:py-24')}>
          <div className="grid gap-x-16 gap-y-8 lg:grid-cols-[minmax(0,4fr)_minmax(0,8fr)]">
            <div>
              <h2 className="head">What you take away</h2>
              <p className="mt-4 max-w-[44ch] text-[17px] leading-relaxed text-muted">
                Every document is built from the same layout, so the plan, the schedule and the money always
                agree.
              </p>
            </div>
            <dl className="border-t border-line">
              {OUTPUTS.map(([name, what, as]) => (
                <div
                  key={name}
                  className="grid gap-x-8 gap-y-1 border-b border-line py-4 text-[16px] md:grid-cols-[180px_minmax(0,1fr)_190px]"
                >
                  <dt className="font-semibold">{name}</dt>
                  <dd className="text-muted">{what}</dd>
                  <dd className="md:text-right">{as}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        <section className="border-t border-line">
          <div
            className={cx(
              WRAP,
              'grid items-center gap-x-16 gap-y-10 py-16 md:py-24 lg:grid-cols-[minmax(0,4fr)_minmax(0,8fr)]',
            )}
          >
            <div>
              <h2 className="head">Then design the house that goes on it</h2>
              <p className="mt-4 max-w-[46ch] text-[17px] leading-relaxed text-muted">{HOUSE_INFO.blurb}</p>
              <p className="mt-3 max-w-[46ch] text-[17px] leading-relaxed text-muted">
                You get up to three plans to compare. Move walls and doors, furnish the rooms, then walk
                through the house in 3D.
              </p>
              <LinkButton to="/projects/new?type=house" size="lg" className="mt-7">
                Design a house
              </LinkButton>
            </div>
            <Near className="min-h-[340px] min-w-0">
              <House />
            </Near>
          </div>
        </section>

        <section id="types" className="scroll-mt-16 border-t border-line">
          <div className={cx(WRAP, 'py-16 md:py-24')}>
            <h2 className="head">What are you planning?</h2>
            <Near className="mt-8 min-h-[600px]">
              <Types />
            </Near>
          </div>
        </section>

        <section id="rules" className="scroll-mt-16 bg-sunken">
          <div
            className={cx(
              WRAP,
              'grid gap-x-16 gap-y-8 py-16 md:py-24 lg:grid-cols-[minmax(0,4fr)_minmax(0,8fr)]',
            )}
          >
            <div>
              <h2 className="head">Checks that show their source</h2>
              <p className="mt-4 max-w-[44ch] text-[17px] leading-relaxed text-muted">
                Rules for HMDA, DTCP and municipal layouts, each linked to the document it comes from. These
                are a few of them. Orders change, so confirm the current text before you rely on one.
              </p>
            </div>
            <ul className="border-t border-line-strong">
              {SHOWN.map((id) => {
                const r = RULES_BY_ID[id];
                return (
                  <li
                    key={id}
                    className="grid gap-x-8 gap-y-1 border-b border-line-strong py-4 text-[16px] md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_170px]"
                  >
                    <span className="font-semibold">{r.title}</span>
                    <span className="num">{NOTE[id] ?? r.valueLabel.replaceAll(' · ', ', ')}</span>
                    <a
                      href={r.sourceUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="ctl inline-flex items-center text-[15px] text-action-ink underline underline-offset-4 md:justify-end"
                    >
                      {r.reference}
                    </a>
                  </li>
                );
              })}
            </ul>
          </div>
        </section>

        <section
          className={cx(
            WRAP,
            'grid gap-x-16 gap-y-8 py-16 md:py-24 lg:grid-cols-[minmax(0,4fr)_minmax(0,8fr)]',
          )}
        >
          <h2 className="head">Common questions</h2>
          <div className="faq border-t border-line">
            {FAQ.map(([q, a]) => (
              <details key={q} className="border-b border-line">
                <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 py-3 text-[17px] font-semibold">
                  {q}
                  <Icon name="down" size={20} className="shrink-0 text-muted" />
                </summary>
                <p className="max-w-[68ch] pb-5 text-[16px] leading-relaxed text-muted">{a}</p>
              </details>
            ))}
          </div>
        </section>

        <section className="closing">
          <div className={cx(WRAP, 'flex flex-wrap items-center justify-between gap-8 py-16 md:py-20')}>
            <h2 className="head max-w-[20ch]">Start with the land you have</h2>
            <div className="flex flex-wrap gap-3">
              <LinkButton to="/projects/new" variant="primary" size="lg">
                Plan a site
              </LinkButton>
              <LinkButton to="/projects/new?type=house" size="lg">
                Design a house
              </LinkButton>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
