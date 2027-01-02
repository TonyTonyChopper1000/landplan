import { useState } from 'react';
import { Figure, IconButton } from '@/components/ui/controls';
import { line, roadsTotal } from '@/engine/areas';
import { ACRE } from '@/engine/geometry';
import { apartmentKpis } from '@/engine/towers';
import { checkState } from '@/lib/checkState';
import { area as fmtArea, fmt1, fmt2, fmtInt, money, pct } from '@/lib/format';
import { t } from '@/i18n';
import { useDerived } from '@/state/derived';
import { useUi } from '@/state/ui';

export const LAND_SEGMENTS = [
  { key: 'plots', label: 'Plots', color: 'var(--band-2)' },
  { key: 'roads', label: 'Roads', color: 'var(--road-edge)' },
  { key: 'park', label: 'Parks', color: 'var(--park-edge)' },
  { key: 'util', label: 'Utilities', color: 'var(--util)' },
  { key: 'social', label: 'Social infrastructure', color: 'var(--social)' },
  { key: 'buffers', label: 'Buffers', color: 'var(--buffer)' },
  { key: 'slivers', label: 'Leftover strips', color: 'var(--unknown)' },
] as const;

/** Apartments: the land inside blocks is the tower site, not leftover. */
export const segmentLabel = (
  key: string,
  label: string,
  l: { params: { site: { projectType?: string } } },
) => (key === 'slivers' && l.params.site.projectType === 'apartments' ? 'Tower sites' : label);

export function landShares(l: NonNullable<ReturnType<typeof useDerived.getState>['layout']>) {
  const v: Record<string, number> = {
    plots: line(l, 'plots'),
    roads: l.params.mode === 'parity' && !l.buffers.length ? line(l, 'roads') : roadsTotal(l),
    park: line(l, 'park'),
    util: line(l, 'util'),
    social: line(l, 'social'),
    buffers: line(l, 'buffers'),
    slivers: line(l, 'slivers'),
  };
  return v;
}

export function LandBar() {
  const layout = useDerived((s) => s.layout);
  if (!layout) return <div className="skeleton h-3 rounded" />;
  const v = landShares(layout);
  const total = layout.gross || 1;
  const segs = LAND_SEGMENTS.filter((s) => v[s.key] > 0.5);
  return (
    <div>
      <div
        className="flex h-3 gap-px overflow-hidden rounded-sm"
        role="img"
        aria-label={segs
          .map((s) => `${segmentLabel(s.key, s.label, layout)} ${pct((v[s.key] / total) * 100)}`)
          .join(', ')}
      >
        {segs.map((s) => (
          <div key={s.key} style={{ background: s.color, width: `${(v[s.key] / total) * 100}%` }} />
        ))}
      </div>
      <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[13px]">
        {segs.map((s) => (
          <li key={s.key} className="flex items-center gap-1.5">
            <i aria-hidden className="h-2.5 w-2.5 rounded-[2px]" style={{ background: s.color }} />
            <span className="text-muted">{segmentLabel(s.key, s.label, layout)}</span>
            <span className="num">{pct((v[s.key] / total) * 100)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Three figures under the drawing, with the rest one press away. */
export function CanvasSummary() {
  const { layout, fin, tally } = useDerived();
  const units = useUi((s) => s.units);
  const [open, setOpen] = useState(false);
  if (!layout || !fin) return <div className="h-16 shrink-0 border-t border-line bg-surface" />;
  const g = layout.gross || 1;
  const v = landShares(layout);
  const apt = apartmentKpis(layout);
  const s = checkState(tally);
  const head: [string, string][] = apt
    ? [
        ['Flats', fmtInt(apt.units)],
        ['FSI', fmt2(apt.fsi)],
      ]
    : [
        [t('kpi.plots'), fmtInt(layout.plots.length)],
        [t('kpi.saleable'), pct((layout.plotted / g) * 100)],
      ];
  // The third figure is whatever most needs attention.
  head.push(s.key === 'fail' || s.key === 'conflict' ? ['Checks', s.label] : ['Margin', pct(fin.marginPct)]);
  const all: [string, string][] = [
    [t('kpi.gross'), `${fmt2(layout.gross / ACRE)} acres`],
    ...(apt
      ? ([
          ['Towers', fmtInt(apt.towers)],
          ['Saleable area', `${fmt1(apt.saleableSqft / 1e5)} lakh sq ft`],
          ['Built-up area', `${fmtInt(apt.builtUpM2)} m²`],
        ] as [string, string][])
      : ([
          [t('kpi.avg'), fmtArea(layout.plots.length ? layout.plotted / layout.plots.length : 0, units)],
          [t('kpi.sellable'), money(fin.sellableNow)],
          [t('kpi.mortgaged'), money(fin.mortgagedValue)],
        ] as [string, string][])),
    [t('kpi.roads'), pct((v.roads / g) * 100)],
    [t('kpi.open'), pct(((v.park + v.util + v.social) / g) * 100)],
    [t('kpi.margin'), pct(fin.marginPct)],
  ];
  return (
    <section aria-label="Layout summary" className="shrink-0 border-t border-line bg-surface px-3">
      <div className="flex min-h-16 items-center gap-x-5 max-md:min-h-14">
        <dl className="flex min-w-0 flex-1 flex-wrap items-end gap-x-10 gap-y-1 py-1.5 max-md:gap-x-5">
          {head.map(([k, x]) => (
            <div key={k}>
              <dt className="text-[13px] leading-tight text-muted">{k}</dt>
              <dd
                className={
                  k === 'Checks'
                    ? 'text-[15px] leading-[30px] font-semibold max-md:leading-6'
                    : 'num stone text-[26px] leading-[30px] max-md:text-[20px] max-md:leading-6'
                }
              >
                <Figure watch={x}>{x}</Figure>
              </dd>
            </div>
          ))}
        </dl>
        <p className="shrink-0 text-[13px] text-muted max-lg:hidden">{t('app.disclaimer')}</p>
        <IconButton
          icon="down"
          label={open ? 'Show less' : 'Show all figures'}
          expanded={open}
          onClick={() => setOpen(!open)}
          className={open ? '' : 'rotate-180'}
        />
      </div>
      <p className="pb-1.5 text-[12px] text-muted lg:hidden">{t('app.disclaimer')}</p>
      {open && (
        <div className="border-t border-line py-3">
          <dl className="mb-4 grid grid-cols-[repeat(auto-fill,minmax(128px,1fr))] gap-3">
            {all.map(([k, x]) => (
              <div key={k}>
                <dt className="text-[13px] text-muted">{k}</dt>
                <dd className="stone text-[19px]">
                  <Figure watch={x}>{x}</Figure>
                </dd>
              </div>
            ))}
          </dl>
          <LandBar />
        </div>
      )}
    </section>
  );
}
