import { useMemo } from 'react';
import { Button, cx } from '@/components/ui/controls';
import { Icon } from '@/components/ui/Icon';
import { Facts, Lines, Page, Section } from '@/components/ui/page';
import { ACRE, bbox } from '@/engine/geometry';
import { apartmentKpis } from '@/engine/towers';
import { StaticPlan } from '@/features/compare/StaticPlan';
import { CheckRow, needsWork } from '@/features/feasibility/CheckList';
import { HouseFigure } from '@/features/projects/thumb';
import { kindInfo, TYPE_INFO, type ProjectType } from '@/features/projects/types';
import { LandBar } from '@/features/shell/BottomDock';
import { command } from '@/features/shell/nav';
import { openHouse } from '@/features/studio/houses';
import { t } from '@/i18n';
import { checkState } from '@/lib/checkState';
import { crore, pct } from '@/lib/format';
import { useDerived } from '@/state/derived';
import { useHouses } from '@/state/scenarios';
import { useUi } from '@/state/ui';
import { useWorkspace } from '@/state/workspace';
import { TypeDetails } from './TypeDetails';

export function OverviewView() {
  const { layout, fin, params, tally, checks } = useDerived();
  const meta = useWorkspace((s) => s.meta);
  const houses = useHouses();
  const view = useMemo(() => (layout ? bbox(layout.parcel) : null), [layout]);
  if (!layout || !fin || !params || !meta || !view)
    return <div className="skeleton m-6 h-64 rounded" role="status" aria-label="Working out the layout" />;
  const info = kindInfo(meta.type);
  const apt = apartmentKpis(layout);
  const d = meta.details;
  const state = checkState(tally);
  const todo = checks.filter(needsWork).slice(0, 3);
  const open = (tab: 'studio' | '3d' | 'feasibility' | 'financials') => useUi.setState({ tab });
  const place = [d?.location, d?.village, d?.surveyNos && `Survey ${d.surveyNos}`, params.site.authority]
    .filter(Boolean)
    .join(', ');
  return (
    <Page
      wide
      title={params.site.projectName || meta.name}
      lead={
        <>
          {info.title}
          {place && `. ${place}`}
        </>
      }
      actions={
        <>
          <Button variant="outline" onClick={() => open('3d')}>
            <Icon name="cube" /> Open in 3D
          </Button>
          <Button variant="primary" onClick={() => open('studio')}>
            Resume plan
          </Button>
        </>
      }
    >
      <div className="grid gap-x-10 gap-y-8 lg:grid-cols-[minmax(0,1.7fr)_minmax(300px,1fr)]">
        <button
          type="button"
          onClick={() => open('studio')}
          aria-label="Open the plan"
          className="drawing-ground group relative aspect-[16/11] w-full overflow-hidden rounded-lg border border-line text-left"
        >
          <StaticPlan layout={layout} view={view} label="Current layout" />
          <span className="absolute right-3 bottom-3 rounded bg-label px-3 py-1.5 text-[14px] font-medium text-ink opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100">
            Edit the plan
          </span>
        </button>
        <div>
          <h2 className="font-display text-[20px] font-semibold">What needs attention</h2>
          <p
            className={cx(
              'mt-1 flex items-center gap-1.5 text-[15px]',
              state.tone === 'red'
                ? 'text-fail-ink'
                : state.tone === 'warn'
                  ? 'text-warn-ink'
                  : state.tone === 'green'
                    ? 'text-pass-ink'
                    : 'text-muted',
            )}
          >
            <Icon name={state.icon} size={17} /> {state.label}
          </p>
          {todo.length > 0 && (
            <ul className="mt-3">
              {todo.map((c) => (
                <CheckRow key={c.id} c={c} brief />
              ))}
            </ul>
          )}
          <Button variant="outline" className="mt-4" onClick={() => open('feasibility')}>
            Open all checks
          </Button>
          <h3 className="mt-8 text-[15px] font-semibold">Next steps</h3>
          <ul className="mt-2 space-y-1 text-[15px]">
            {(
              [
                ['Search for a better layout', () => (open('studio'), command('opt').run())],
                params.money.landCost === 0 && [
                  'Enter the land cost for a full return estimate',
                  () => useUi.setState({ tab: 'financials', panel: 'money' }),
                ],
                !houses.length &&
                  meta.type !== 'farm' &&
                  meta.type !== 'apartments' && [
                    'Pick a plot and design a house on it',
                    () => open('studio'),
                  ],
                ['Export a drawing or schedule', () => useUi.setState({ drawer: 'export' })],
              ] as ([string, () => void] | false)[]
            )
              .filter((x): x is [string, () => void] => !!x)
              .map(([label, go]) => (
                <li key={label}>
                  <button
                    type="button"
                    onClick={go}
                    className="ctl text-left text-action-ink underline-offset-4 hover:underline"
                  >
                    {label}
                  </button>
                </li>
              ))}
          </ul>
        </div>
      </div>

      <Section title="The site" note={`${t('app.disclaimer')}.`}>
        <div className="grid gap-x-12 gap-y-8 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
          <Facts
            cols={3}
            big
            items={[
              { label: 'Site area', value: `${(layout.gross / ACRE).toFixed(2)} acres` },
              ...(apt
                ? [
                    {
                      label: 'Flats',
                      value: apt.units.toLocaleString('en-IN'),
                      note: `${apt.towers} towers`,
                    },
                    { label: 'FSI', value: apt.fsi.toFixed(2) },
                  ]
                : [
                    { label: 'Plots', value: layout.plots.length },
                    { label: 'Saleable land', value: pct((layout.plotted / layout.gross) * 100) },
                  ]),
            ]}
          />
          <LandBar />
        </div>
      </Section>

      <Section title={`${TYPE_INFO[meta.type as ProjectType]?.title ?? info.title} in detail`}>
        <TypeDetails
          type={meta.type as ProjectType}
          layout={layout}
          params={params}
          fin={fin}
          plantation={d?.plantation}
        />
      </Section>

      {houses.length > 0 && (
        <Section title="Houses" note="Their costs are kept separate from the land figures.">
          <ul className="grid grid-cols-2 gap-6 md:grid-cols-4">
            {houses.map((h) => (
              <li key={h.id}>
                <button
                  type="button"
                  onClick={() => openHouse(h.id)}
                  className="group block w-full text-left"
                >
                  <span className="drawing-ground flex aspect-[4/3] items-center justify-center overflow-hidden rounded border border-line p-3 group-hover:border-line-strong">
                    {h.plan ? (
                      <HouseFigure
                        plan={h.plan}
                        site={h.site}
                        className="h-full w-full"
                        label={`${h.name}, ground floor`}
                      />
                    ) : (
                      <Icon name="home" size={28} className="text-muted" />
                    )}
                  </span>
                  <span className="mt-2 block font-medium">{h.name}</span>
                  {h.review && (
                    <span className="block text-[13px] text-warn-ink">Its plot changed. Review it.</span>
                  )}
                </button>
              </li>
            ))}
          </ul>
        </Section>
      )}

      <div className="grid gap-12 md:grid-cols-2">
        <Section
          title="Money"
          actions={
            <Button size="sm" onClick={() => open('financials')} className="text-action-ink">
              Open financials
            </Button>
          }
        >
          <Lines
            rows={[
              ['Projected revenue', crore(fin.revenue)],
              ['Total cost', crore(fin.totalCost)],
              ['Profit', <span className={fin.profit < 0 ? 'text-fail-ink' : ''}>{crore(fin.profit)}</span>],
              ['Margin', pct(fin.marginPct)],
              ['Peak funding needed', crore(fin.peakFunding)],
              ['Sold out after', `${fin.salesMonths} months`],
            ]}
          />
        </Section>
        <Section title="Project record">
          <Lines
            rows={[
              [
                'Area in the title record',
                d?.acres ? `${d.acres} acres ${d.guntas ?? 0} guntas` : 'Not entered',
              ],
              ['Approach road', `${params.site.approachExisting} m now, ${params.site.approachMP} m planned`],
              ['Layout method', params.mode === 'rules' ? 'Follows rules' : 'Basic'],
              ['Authority', params.site.authority],
              [
                'Created',
                new Date(meta.createdAt).toLocaleDateString('en-IN', {
                  day: 'numeric',
                  month: 'short',
                  year: 'numeric',
                }),
              ],
              [
                'Last edited',
                new Date(meta.updatedAt).toLocaleDateString('en-IN', {
                  day: 'numeric',
                  month: 'short',
                  year: 'numeric',
                }),
              ],
            ]}
          />
        </Section>
      </div>
    </Page>
  );
}
