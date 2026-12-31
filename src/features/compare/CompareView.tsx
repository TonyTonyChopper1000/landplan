import { useMemo, useRef, useState } from 'react';
import { Button, Empty, Segmented, Select } from '@/components/ui/controls';
import { Icon } from '@/components/ui/Icon';
import { Page, Section } from '@/components/ui/page';
import { roadsTotal } from '@/engine/areas';
import { bbox, type Rect } from '@/engine/geometry';
import { apartmentKpis } from '@/engine/towers';
import { fmtInt } from '@/lib/format';
import { computeCached } from '@/state/derived';
import { useProject } from '@/state/project';
import { useScenarios } from '@/state/scenarios';
import { StaticPlan } from './StaticPlan';

type D = ReturnType<typeof computeCached>;
type K = { label: string; get: (d: D) => number; fmt: (n: number) => string; better: 'up' | 'down' };
const share = (d: D, n: number) => (d.layout ? (n / d.layout.gross) * 100 : 0);
const pc = (n: number) => `${n.toFixed(1)}%`;
const cr = (n: number) => `₹${(n / 1e7).toFixed(2)} Cr`;
const LAND: K[] = [
  { label: 'Plots', get: (d) => d.layout?.plots.length ?? 0, fmt: fmtInt, better: 'up' },
  { label: 'Plotted area, m²', get: (d) => d.layout?.plotted ?? 0, fmt: fmtInt, better: 'up' },
  { label: 'Saleable land', get: (d) => share(d, d.layout?.plotted ?? 0), fmt: pc, better: 'up' },
];
const TOWERS: K[] = [
  {
    label: 'Flats',
    get: (d) => (d.layout && apartmentKpis(d.layout)?.units) || 0,
    fmt: fmtInt,
    better: 'up',
  },
  {
    label: 'FSI',
    get: (d) => (d.layout && apartmentKpis(d.layout)?.fsi) || 0,
    fmt: (n) => n.toFixed(2),
    better: 'up',
  },
];
const REST: K[] = [
  { label: 'Roads', get: (d) => share(d, d.layout ? roadsTotal(d.layout) : 0), fmt: pc, better: 'down' },
  { label: 'Open space', get: (d) => share(d, d.layout?.openArea ?? 0), fmt: pc, better: 'up' },
  { label: 'Projected revenue', get: (d) => d.fin?.revenue ?? 0, fmt: cr, better: 'up' },
  { label: 'Margin', get: (d) => d.fin?.marginPct ?? 0, fmt: pc, better: 'up' },
  { label: 'Net present value', get: (d) => d.fin?.npv ?? 0, fmt: cr, better: 'up' },
  { label: 'Checks failing', get: (d) => d.tally.failing, fmt: String, better: 'down' },
  { label: 'Rule conflicts', get: (d) => d.tally.conflict, fmt: String, better: 'down' },
  { label: 'Not checked', get: (d) => d.tally.notChecked, fmt: String, better: 'down' },
];

function Swipe({ a, b, view, names }: { a: D; b: D; view: Rect; names: [string, string] }) {
  const [split, setSplit] = useState(50);
  const box = useRef<HTMLDivElement>(null);
  const drag = (e: React.PointerEvent) => {
    const r = box.current!.getBoundingClientRect();
    setSplit(Math.min(100, Math.max(0, ((e.clientX - r.left) / r.width) * 100)));
  };
  return (
    <div
      ref={box}
      className="drawing-ground relative aspect-[4/3] max-h-[62vh] w-full touch-pan-y overflow-hidden rounded-lg border border-line select-none md:aspect-[16/9]"
      onPointerMove={(e) => e.buttons === 1 && drag(e)}
      onPointerDown={(e) => (e.currentTarget.setPointerCapture(e.pointerId), drag(e))}
    >
      <div className="absolute inset-0">
        <StaticPlan layout={b.layout!} view={view} label={`${names[1]} plan`} />
      </div>
      <div className="drawing-ground absolute inset-0" style={{ clipPath: `inset(0 ${100 - split}% 0 0)` }}>
        <StaticPlan layout={a.layout!} view={view} label={`${names[0]} plan`} />
      </div>
      <div
        role="slider"
        aria-label={`Divider: ${names[0]} on the left, ${names[1]} on the right`}
        aria-valuenow={Math.round(split)}
        aria-valuemin={0}
        aria-valuemax={100}
        tabIndex={0}
        onKeyDown={(e) => {
          const d = e.key === 'ArrowLeft' ? -5 : e.key === 'ArrowRight' ? 5 : 0;
          if (!d) return;
          e.preventDefault();
          setSplit((s) => Math.min(100, Math.max(0, s + d)));
        }}
        className="absolute inset-y-0 w-0.5 -translate-x-1/2 cursor-ew-resize bg-ink"
        style={{ left: `${split}%` }}
      >
        <span className="absolute top-1/2 left-1/2 flex h-11 w-11 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-ink text-ground">
          <Icon name="chevron" size={16} className="-mr-1 rotate-180" />
          <Icon name="chevron" size={16} className="-ml-1" />
        </span>
      </div>
      <span className="absolute bottom-3 left-3 max-w-[40%] truncate rounded bg-label px-2.5 py-1 text-[14px] font-medium">
        {names[0]}
      </span>
      <span className="absolute right-3 bottom-3 max-w-[40%] truncate rounded bg-label px-2.5 py-1 text-[14px] font-medium">
        {names[1]}
      </span>
    </div>
  );
}

export function CompareView() {
  const { scenarios, activeId, compare, setCompare, duplicate } = useScenarios();
  const live = useProject((s) => s.params);
  const [mode, setMode] = useState<'swipe' | 'side'>('swipe');
  const paramsOf = (id: string) =>
    id === activeId ? live : (scenarios.find((s) => s.id === id)?.params ?? live);
  const a = computeCached(paramsOf(compare[0]));
  const b = computeCached(paramsOf(compare[1]));
  const view = useMemo(
    () => (a.layout && b.layout ? bbox([...a.layout.parcel, ...b.layout.parcel]) : null),
    [a.layout, b.layout],
  );
  if (scenarios.length < 2)
    return (
      <Page title="Compare">
        <Empty
          icon="compare"
          title="There is one scenario so far"
          action={
            <Button variant="primary" onClick={() => duplicate()}>
              Create comparison
            </Button>
          }
        >
          This makes a copy of {scenarios[0]?.name ?? 'the current scenario'}. Change the copy, then come back
          to see both plans and their figures together. The original stays as it is.
        </Empty>
      </Page>
    );
  const nameOf = (id: string) => scenarios.find((s) => s.id === id)?.name ?? '';
  const names: [string, string] = [nameOf(compare[0]), nameOf(compare[1])];
  const opts = scenarios.map((s) => ({ value: s.id, label: s.name }));
  const apt = [a, b].some((d) => d.layout?.params.site.projectType === 'apartments');
  const rows = [...(apt ? TOWERS : LAND), ...REST];
  const same = rows.every((k) => Math.abs(k.get(a) - k.get(b)) < 1e-9);
  return (
    <Page
      wide
      title="Compare"
      actions={
        <Button variant="outline" onClick={() => duplicate()}>
          <Icon name="plus" /> New copy of this scenario
        </Button>
      }
    >
      <div>
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <Select
            label="First scenario"
            className="w-52 max-sm:w-full"
            value={compare[0]}
            options={opts}
            onChange={(v) => setCompare(v, compare[1])}
          />
          <span className="text-[14px] text-muted">with</span>
          <Select
            label="Second scenario"
            className="w-52 max-sm:w-full"
            value={compare[1]}
            options={opts}
            onChange={(v) => setCompare(compare[0], v)}
          />
          <Segmented
            size="sm"
            className="ml-auto max-md:hidden"
            label="How to compare"
            value={mode}
            onChange={setMode}
            options={[
              { value: 'swipe', label: 'Swipe' },
              { value: 'side', label: 'Side by side' },
            ]}
          />
        </div>
        {a.layout && b.layout && view ? (
          mode === 'swipe' ? (
            <Swipe a={a} b={b} view={view} names={names} />
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {[a, b].map((d, i) => (
                <figure key={i}>
                  <div className="drawing-ground aspect-[4/3] overflow-hidden rounded-lg border border-line">
                    <StaticPlan layout={d.layout!} view={view} label={`${names[i]} plan`} />
                  </div>
                  <figcaption className="mt-2 text-[14px] font-medium">{names[i]}</figcaption>
                </figure>
              ))}
            </div>
          )
        ) : (
          <Empty icon="alert" title="One of these scenarios has no layout">
            Open it on the plan and correct its site first.
          </Empty>
        )}
      </div>
      <Section
        title="Figures"
        note={
          same
            ? 'Both scenarios give the same figures. Change one of them on the plan to see a difference.'
            : undefined
        }
      >
        <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Figures for both scenarios">
          <table className="num w-full min-w-[460px] text-[15px]">
            <thead>
              <tr className="border-b border-line-strong text-[14px]">
                <th scope="col" className="py-2 text-left font-medium text-muted">
                  Figure
                </th>
                <th scope="col" className="py-2 pl-4 text-right font-medium">
                  {names[0]}
                </th>
                <th scope="col" className="py-2 pl-4 text-right font-medium">
                  {names[1]}
                </th>
                <th scope="col" className="py-2 pl-4 text-right font-medium text-muted">
                  Difference
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((k) => {
                const d = k.get(b) - k.get(a);
                const none = Math.abs(d) < 1e-9;
                const good = d > 0 === (k.better === 'up');
                return (
                  <tr key={k.label} className="border-b border-line">
                    <th scope="row" className="py-2 text-left font-normal">
                      {k.label}
                    </th>
                    <td className="py-2 pl-4 text-right">{k.fmt(k.get(a))}</td>
                    <td className="py-2 pl-4 text-right">{k.fmt(k.get(b))}</td>
                    <td
                      className={`py-2 pl-4 text-right ${none ? 'text-muted' : good ? 'text-pass-ink' : 'text-fail-ink'}`}
                    >
                      {none
                        ? 'Same'
                        : `${d > 0 ? '+' : '−'}${k.fmt(Math.abs(d))}, ${good ? 'better' : 'worse'}`}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Section>
    </Page>
  );
}
