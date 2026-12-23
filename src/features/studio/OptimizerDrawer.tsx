import { useMemo } from 'react';
import {
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from 'recharts';
import { Button, cx, Notice } from '@/components/ui/controls';
import { DataTable, ShowData } from '@/components/ui/page';
import { BL_FACTORS, THETAS, type Candidate } from '@/engine/optimize';
import { t } from '@/i18n';
import { fmtInt, pct } from '@/lib/format';
import {
  applyCandidate,
  cancelOptimizer,
  returnToStart,
  startOptimizer,
  useOptimizer,
} from '@/state/optimizer';
import { useProject } from '@/state/project';

const AXIS = { fill: 'var(--chart-axis)', fontSize: 12 };
const TIP = {
  background: 'var(--surface)',
  border: '1px solid var(--line)',
  borderRadius: 8,
  fontSize: 13,
  color: 'var(--ink)',
};
const factors = [...BL_FACTORS].sort((a, b) => a - b);

/** Best result for each road angle and block length. Buttons, so the keyboard reaches every one. */
function Heatmap({
  results,
  best,
  on,
}: {
  results: Candidate[];
  best: Candidate | null;
  on: (c: Candidate) => boolean;
}) {
  const cells = useMemo(() => {
    const m = new Map<string, Candidate>();
    for (const r of results) {
      const k = `${r.theta}|${r.blFactor}`;
      const cur = m.get(k);
      if (!cur || r.plotted > cur.plotted) m.set(k, r);
    }
    return m;
  }, [results]);
  const vals = [...cells.values()].map((c) => c.plotted);
  const lo = Math.min(...vals);
  const hi = Math.max(...vals);
  return (
    <div>
      {factors.map((f) => (
        <div key={f} className="mb-1 grid grid-cols-[44px_repeat(18,minmax(0,1fr))] items-center gap-[2px]">
          <span className="num text-[13px] text-muted">{f === 1 ? 'Set' : `× ${f}`}</span>
          {THETAS.map((th) => {
            const c = cells.get(`${th}|${f}`);
            const k = c && hi > lo ? (c.plotted - lo) / (hi - lo) : 0;
            return (
              <button
                key={th}
                type="button"
                disabled={!c}
                onClick={() => c && applyCandidate(c)}
                aria-pressed={c ? on(c) : false}
                aria-label={
                  c
                    ? `Roads at ${th} degrees, block length times ${f}: ${c.plots} plots, ${c.failing} checks failing`
                    : `Roads at ${th} degrees, not tried yet`
                }
                title={c ? `${th}°, ${fmtInt(c.plotted)} m², ${c.plots} plots` : undefined}
                className={cx(
                  'h-8 rounded-[3px] outline-offset-1',
                  c && on(c) && 'outline-2 outline-select',
                  best && c === best && !on(c) && 'outline-1 outline-ink',
                )}
                style={{
                  background: c
                    ? `color-mix(in oklab, var(--action) ${Math.round(8 + k * 92)}%, var(--sunken))`
                    : 'var(--sunken)',
                }}
              />
            );
          })}
        </div>
      ))}
      <div
        className="num grid grid-cols-[44px_repeat(18,minmax(0,1fr))] gap-[2px] text-[12px] text-muted"
        aria-hidden
      >
        <span />
        {THETAS.map((th, i) => (
          <span key={th} className="whitespace-nowrap">
            {i % 3 === 0 ? `${th}°` : ''}
          </span>
        ))}
      </div>
    </div>
  );
}

const failColour = (n: number) => (n === 0 ? 'var(--pass)' : n <= 2 ? 'var(--warn)' : 'var(--fail)');
function Trade({ results }: { results: Candidate[] }) {
  return (
    <ResponsiveContainer width="100%" height={210}>
      <ScatterChart margin={{ top: 8, right: 8, bottom: 20, left: 0 }}>
        <CartesianGrid stroke="var(--line)" />
        <XAxis
          type="number"
          dataKey="plotted"
          name="Plotted area"
          tick={AXIS}
          tickFormatter={(v: number) => fmtInt(v)}
          domain={['auto', 'auto']}
          tickCount={4}
          label={{ value: 'Plotted area, m²', position: 'insideBottom', offset: -12, ...AXIS }}
        />
        <YAxis
          type="number"
          dataKey="margin"
          name="Margin"
          tick={AXIS}
          tickFormatter={(v: number) => `${v.toFixed(0)}%`}
          domain={['auto', 'auto']}
          width={42}
        />
        <ZAxis range={[26, 26]} />
        <Tooltip
          cursor={{ stroke: 'var(--line-strong)' }}
          contentStyle={TIP}
          formatter={(v, n) => (n === 'Margin' ? pct(Number(v)) : `${fmtInt(Number(v))} m²`)}
        />
        <Scatter
          data={results}
          onClick={(d: unknown) => applyCandidate(d as Candidate)}
          cursor="pointer"
          isAnimationActive={false}
        >
          {results.map((d) => (
            <Cell key={d.idx} fill={failColour(d.failing)} fillOpacity={0.8} />
          ))}
        </Scatter>
      </ScatterChart>
    </ResponsiveContainer>
  );
}

const diff = (a: number, b: number, f: (n: number) => string) =>
  Math.abs(a - b) < 1e-9 ? 'same' : `${a > b ? '+' : '−'}${f(Math.abs(a - b))}`;

export function OptimizerDrawer() {
  const { running, done, total, results, best, ms, error, where, start, cancelled } = useOptimizer();
  const grid = useProject((s) => s.params.grid);
  const apt = useProject((s) => s.params.site.projectType === 'apartments');
  const unit = apt ? 'flats' : 'plots';
  const area = apt ? 'built-up' : 'plotted';
  const on = (c: Pick<Candidate, 'theta' | 'blFactor' | 'offX' | 'offY'>) =>
    !!grid &&
    c.theta === grid.theta &&
    c.blFactor === grid.blockLenFactor &&
    c.offX === grid.offX &&
    c.offY === grid.offY;
  // Fewest failing checks first, then the most area.
  const safest = useMemo(
    () =>
      results.reduce<Candidate | null>(
        (a, c) =>
          !a || c.failing < a.failing || (c.failing === a.failing && c.plotted > a.plotted + 1e-9) ? c : a,
        null,
      ),
    [results],
  );
  const picks = [
    best && { title: 'Most area', c: best },
    safest && best && safest.idx !== best.idx && { title: 'Fewest failing checks', c: safest },
  ].filter((x): x is { title: string; c: Candidate } => !!x);
  const ran = running || results.length > 0 || done > 0;
  return (
    <div className="space-y-8 p-4 text-[14px]">
      <div>
        <p className="text-muted">
          Tries {total} road grids by turning the roads, changing block length and shifting the start point.
          It keeps the one with the most {area} area. Your site, plot sizes and road widths stay as set.
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          {running ? (
            <Button variant="outline" onClick={cancelOptimizer}>
              Stop search
            </Button>
          ) : (
            <Button variant="primary" onClick={() => void startOptimizer()}>
              {ran ? 'Search again' : 'Start search'}
            </Button>
          )}
          {start && !running && ran && (
            <Button
              variant="outline"
              onClick={returnToStart}
              reason={
                grid && start.grid && JSON.stringify(grid) === JSON.stringify(start.grid)
                  ? 'You are on the starting layout'
                  : null
              }
            >
              Return to start
            </Button>
          )}
        </div>
        {ran && (
          <div className="mt-4">
            <div
              className="h-1.5 overflow-hidden rounded-full bg-sunken"
              role="progressbar"
              aria-label="Layouts tried"
              aria-valuemin={0}
              aria-valuemax={total}
              aria-valuenow={done}
            >
              <div className="h-full rounded-full bg-action" style={{ width: `${(done / total) * 100}%` }} />
            </div>
            <p className="num mt-1.5 text-muted" role="status">
              {done} of {total} tried in {(ms / 1000).toFixed(1)} s
              {where === 'server' ? ' on the server, because this is a large site' : ''}.{' '}
              {cancelled ? 'Stopped. The plan is unchanged.' : running ? '' : 'Finished.'}
            </p>
          </div>
        )}
      </div>
      {error && <Notice tone="warn">{error}</Notice>}
      {start && picks.length > 0 && (
        <section aria-label="Best results">
          <h3 className="mb-1 text-[16px] font-semibold">Best results</h3>
          <ul>
            {picks.map(({ title, c }) => (
              <li key={title} className="border-b border-line py-3">
                <div className="flex items-center justify-between gap-3">
                  <span className="font-medium">{title}</span>
                  <Button size="sm" variant="outline" aria-pressed={on(c)} onClick={() => applyCandidate(c)}>
                    {on(c) ? 'On the plan' : 'Show on plan'}
                  </Button>
                </div>
                <p className="num mt-1">
                  {fmtInt(c.plots)} {unit}{' '}
                  <span className="text-muted">({diff(c.plots, start.plots, fmtInt)})</span>,{' '}
                  {fmtInt(c.plotted)} m²{' '}
                  <span className="text-muted">({diff(c.plotted, start.plotted, fmtInt)})</span>
                </p>
                <p className="num text-muted">
                  {c.failing} failing {c.failing === 1 ? 'check' : 'checks'} (
                  {diff(c.failing, start.failing, String)}), margin {pct(c.margin)}, roads at {c.theta}°
                </p>
              </li>
            ))}
          </ul>
          <p className="num mt-2 text-[13px] text-muted">
            Differences are from your starting layout: {fmtInt(start.plots)} {unit}, {fmtInt(start.plotted)}{' '}
            m², {start.failing} failing.
          </p>
        </section>
      )}
      {results.length > 0 && (
        <>
          <section aria-label="Road angles">
            <h3 className="text-[16px] font-semibold">By road angle and block length</h3>
            <p className="mt-1 mb-3 text-muted">
              Darker means more {area} area. Choose any cell to see that layout.
            </p>
            <Heatmap results={results} best={best} on={on} />
          </section>
          <section aria-label="Area against margin">
            <h3 className="mb-3 text-[16px] font-semibold">
              {apt ? 'Built-up area against margin' : t('optimizer.pareto')}
            </h3>
            {/* The chart waits for the search to end: redrawing hundreds of points per batch would block the Stop button. */}
            {running ? (
              <p className="flex h-[210px] items-center justify-center rounded bg-sunken text-muted">
                The chart appears when the search ends.
              </p>
            ) : (
              <Trade results={results} />
            )}
            <ul className="mt-2 flex flex-wrap gap-x-4 text-[13px] text-muted">
              {(
                [
                  ['No failing checks', 0],
                  ['1 or 2', 1],
                  ['3 or more', 3],
                ] as const
              ).map(([l, n]) => (
                <li key={l} className="flex items-center gap-1.5">
                  <i aria-hidden className="h-2.5 w-2.5 rounded-full" style={{ background: failColour(n) }} />{' '}
                  {l}
                </li>
              ))}
            </ul>
            <ShowData label="Show the ten largest as a table">
              <DataTable
                caption="Ten layouts with the most area"
                rows={[...results].sort((a, b) => b.plotted - a.plotted).slice(0, 10)}
                keyOf={(r) => r.idx}
                cols={[
                  { head: 'Angle', cell: (r) => `${r.theta}°` },
                  { head: apt ? 'Flats' : 'Plots', end: true, cell: (r) => r.plots },
                  { head: 'Area, m²', end: true, cell: (r) => fmtInt(r.plotted) },
                  { head: 'Failing', end: true, cell: (r) => r.failing },
                  { head: 'Margin', end: true, cell: (r) => pct(r.margin) },
                ]}
              />
            </ShowData>
          </section>
        </>
      )}
    </div>
  );
}
