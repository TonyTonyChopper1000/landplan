import { useMemo } from 'react';
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Notice } from '@/components/ui/controls';
import { DataTable, Facts, Lines, Page, Section, ShowData } from '@/components/ui/page';
import { plotPrice, tornado } from '@/engine/finance';
import { unitsOf } from '@/engine/towers';
import { crore, fmtInt, money, pct, rupees } from '@/lib/format';
import { useDerived } from '@/state/derived';
import { useProject } from '@/state/project';

const AXIS = { fill: 'var(--chart-axis)', fontSize: 12 };
const TIP = {
  background: 'var(--surface)',
  border: '1px solid var(--line)',
  borderRadius: 8,
  fontSize: 13,
  color: 'var(--ink)',
};

function Key({ items }: { items: [string, string][] }) {
  return (
    <ul className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-[14px] text-muted">
      {items.map(([l, c]) => (
        <li key={l} className="flex items-center gap-1.5">
          <i aria-hidden className="h-2.5 w-2.5 rounded-[2px]" style={{ background: c }} />
          {l}
        </li>
      ))}
    </ul>
  );
}

function CashFlow() {
  const fin = useDerived((s) => s.fin);
  const m = useProject((s) => s.params.money);
  const apt = useProject((s) => s.params.site.projectType === 'apartments');
  const data = useMemo(
    () =>
      (fin?.months ?? []).map((x) => ({ m: x.m, sales: x.sales, spend: -x.spend, cumulative: x.cumulative })),
    [fin],
  );
  if (!fin) return null;
  const release = !apt && m.mortPct > 0 && m.releaseMonths > 0 && m.releaseMonths + 1 <= fin.months.length;
  return (
    <figure>
      <div className="text-[13px] text-muted">₹ crore in each month</div>
      <ResponsiveContainer width="100%" height={300}>
        <ComposedChart data={data} margin={{ top: 12, right: 8, bottom: 20, left: 0 }}>
          <CartesianGrid stroke="var(--line)" vertical={false} />
          <XAxis
            dataKey="m"
            tick={AXIS}
            tickLine={false}
            axisLine={{ stroke: 'var(--line-strong)' }}
            interval="preserveStartEnd"
            minTickGap={28}
            label={{ value: 'Month from launch', position: 'insideBottom', offset: -12, ...AXIS }}
          />
          <YAxis
            tick={AXIS}
            tickFormatter={(n: number) => (n / 1e7).toFixed(0)}
            width={44}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip
            contentStyle={TIP}
            cursor={{ fill: 'var(--sunken)', opacity: 0.6 }}
            labelFormatter={(x) => `Month ${x}`}
            formatter={(v, n) => [money(Number(v)), String(n)]}
          />
          <ReferenceLine y={0} stroke="var(--line-strong)" />
          {release && (
            <ReferenceLine
              x={m.releaseMonths + 1}
              stroke="var(--ink)"
              strokeDasharray="4 4"
              label={{
                value: 'Mortgage released',
                fill: 'var(--ink)',
                fontSize: 12,
                position: 'insideTopRight',
              }}
            />
          )}
          <Bar dataKey="sales" name="Sales" fill="var(--chart-3)" isAnimationActive={false} />
          <Bar dataKey="spend" name="Spending" fill="var(--chart-2)" isAnimationActive={false} />
          <Line
            dataKey="cumulative"
            name="Running total"
            stroke="var(--chart-1)"
            dot={false}
            strokeWidth={2}
            isAnimationActive={false}
          />
        </ComposedChart>
      </ResponsiveContainer>
      <Key
        items={[
          ['Sales', 'var(--chart-3)'],
          ['Spending', 'var(--chart-2)'],
          ['Running total', 'var(--chart-1)'],
        ]}
      />
      <figcaption className="mt-3 text-[14px]">
        The running total is lowest at{' '}
        <strong className="num font-semibold">
          {crore(Math.min(0, ...fin.months.map((x) => x.cumulative)))}
        </strong>
        , so that is the most funding needed at any time. The last sale is in month {fin.salesMonths}.
      </figcaption>
      <ShowData>
        <DataTable
          tall
          caption="Cash flow by month"
          rows={fin.months}
          keyOf={(r) => r.m}
          cols={[
            { head: 'Month', cell: (r) => r.m },
            { head: 'Sales', end: true, cell: (r) => rupees(r.sales) },
            { head: 'Spending', end: true, cell: (r) => rupees(r.spend) },
            { head: 'Released from mortgage', end: true, cell: (r) => (r.release ? rupees(r.release) : '') },
            { head: 'Running total', end: true, cell: (r) => rupees(r.cumulative) },
          ]}
        />
      </ShowData>
    </figure>
  );
}

const FACTOR: Record<string, string> = {
  'Base rate': 'Selling rate',
  'Dev cost': 'Development cost',
  'Sales velocity': 'Sales pace',
  'Mortgage %': 'Mortgaged share',
};

function Sensitivity() {
  const layout = useDerived((s) => s.layout);
  const x = useMemo(() => (layout ? tornado(layout) : null), [layout]);
  if (!x) return null;
  // The engine's mortgage case has no effect on apartments, which have no mortgaged plots.
  const bars = x.bars.filter((b) => b.low || b.high);
  const max = Math.max(1, ...bars.flatMap((b) => [Math.abs(b.low), Math.abs(b.high)]));
  return (
    <figure>
      <ul className="space-y-4">
        {bars.map((b) => {
          const [bad, good] =
            b.low < b.high
              ? [
                  { v: b.low, l: b.lowLabel },
                  { v: b.high, l: b.highLabel },
                ]
              : [
                  { v: b.high, l: b.highLabel },
                  { v: b.low, l: b.lowLabel },
                ];
          const side = (e: { v: number; l: string }) => ({
            left: e.v < 0 ? `${50 + (e.v / max) * 50}%` : '50%',
            width: `${(Math.abs(e.v) / max) * 50}%`,
            background: e.v < 0 ? 'var(--chart-2)' : 'var(--chart-1)',
          });
          return (
            <li key={b.factor} className="text-[14px]">
              <span className="font-medium">{FACTOR[b.factor] ?? b.factor}</span>
              <div className="relative mt-1 h-4 bg-sunken" aria-hidden>
                <span className="absolute inset-y-0" style={side(bad)} />
                <span className="absolute inset-y-0" style={side(good)} />
                <span className="absolute inset-y-[-3px] left-1/2 w-px bg-ink" />
              </div>
              <div className="num mt-1 flex justify-between text-[13px] text-muted">
                <span>
                  {bad.l}: {crore(bad.v)}
                </span>
                <span>
                  {good.l}: +{crore(Math.max(0, good.v))}
                </span>
              </div>
            </li>
          );
        })}
      </ul>
      <figcaption className="num mt-4 text-[14px] text-muted">
        Change in net present value from {crore(x.base)}. One input changes at a time.
      </figcaption>
    </figure>
  );
}

export function FinancialsView() {
  const fin = useDerived((s) => s.fin);
  const layout = useDerived((s) => s.layout);
  const params = useProject((s) => s.params);
  const m = params.money;
  const spec = params.towers;
  const apt = params.site.projectType === 'apartments';
  // What the schedule adds up to: every plot or flat at today's price, whatever its status.
  const list = useMemo(
    () =>
      !layout
        ? 0
        : apt
          ? unitsOf(layout).reduce((s, u) => s + u.price, 0)
          : layout.plots.reduce((s, p) => s + plotPrice(p, layout.params), 0),
    [layout, apt],
  );
  if (!fin) return <Page title="Financials">There is no layout to price yet.</Page>;
  // With no money ever at risk the search for a rate has no meaningful answer, so none is shown.
  const irr = fin.peakFunding > 0 ? fin.irr : null;
  const thing = apt ? 'flat' : 'plot';
  return (
    <Page
      title="Financials"
      lead="Worked out from the current layout and the rates and costs you entered. Houses you design are not included."
    >
      <Section title="Return">
        <Facts
          big
          items={[
            { label: 'Profit', value: crore(fin.profit), tone: fin.profit < 0 ? 'fail' : undefined },
            { label: 'Margin', value: pct(fin.marginPct), note: 'Profit as a share of projected revenue' },
            { label: 'Yearly return (IRR)', value: irr === null ? 'Not available' : pct(irr) },
            {
              label: 'Net present value',
              value: crore(fin.npv),
              note: `Future cash discounted at ${m.discount}% a year`,
            },
          ]}
        />
        {irr === null && (
          <Notice className="mt-5">
            IRR needs money going out before it comes in.{' '}
            {m.landCost === 0 ? 'The land cost is zero, so' : 'Here'} sales cover spending from the start
            {m.landCost === 0
              ? '. Enter a land cost to get a yearly return.'
              : ', and there is no yearly return to work out.'}
          </Notice>
        )}
      </Section>
      <Section title="Revenue">
        <Facts
          cols={3}
          items={[
            {
              label: 'Schedule value',
              value: crore(list),
              note: `Every ${thing} at today's price. This is the total in Schedule.`,
            },
            {
              label: 'Sellable now',
              value: crore(fin.sellableNow),
              note: apt
                ? 'Flats marked Available, at today’s price.'
                : `Available plots that are not mortgaged, at today's price.${fin.mortgagedValue ? ` Another ${crore(fin.mortgagedValue)} is mortgaged.` : ''}`,
            },
            {
              label: 'Projected revenue',
              value: crore(fin.revenue),
              note: `Each sale at the price in its month, rising ${m.escalation}% a year.${apt ? ' Flats marked Held are left out.' : ''}`,
            },
          ]}
        />
      </Section>
      <Section title="Cash flow">
        <CashFlow />
      </Section>
      <div className="grid gap-x-12 gap-y-12 lg:grid-cols-2">
        <Section title="Costs">
          <Lines
            rows={[
              ['Land', fin.landCost ? crore(fin.landCost) : 'Not entered'],
              [apt ? 'Site works and construction' : 'Development', crore(fin.devCost)],
              ['Approval fees', crore(fin.fees)],
              ['Road impact fee', fin.roadImpact ? crore(fin.roadImpact) : 'None'],
              ['Total cost', <strong key="t">{crore(fin.totalCost)}</strong>],
              ['Most funding needed at once', crore(fin.peakFunding)],
            ]}
          />
        </Section>
        <Section title="What moves the result most">
          <Sensitivity />
        </Section>
      </div>
      <Section
        title="Assumptions"
        note={
          apt
            ? 'Construction is spread evenly over the build period. Flats sell from the lowest floor up.'
            : 'Development spending is spread evenly up to the mortgage release, 24 months at most. Mortgaged plots join the sales queue after release.'
        }
      >
        <div className="grid gap-x-12 md:grid-cols-2">
          <Lines
            rows={
              apt
                ? [
                    ['Selling rate', `₹${fmtInt(spec.ratePerSqft)} per sq ft`],
                    ['Construction', `₹${fmtInt(spec.buildCostPerSqft)} per sq ft`],
                    ['Build period', `${Math.max(6, spec.buildMonths)} months`],
                    ['Sales pace', `${spec.unitsPerMonth} flats a month`],
                    ['Site works', `₹${fmtInt(m.devCost)} per sq yd of site`],
                  ]
                : [
                    ['Selling rate', `₹${fmtInt(m.baseRate)} per sq yd`],
                    ['Development', `₹${fmtInt(m.devCost)} per sq yd of site`],
                    ['Sales pace', `${m.velocity} plots a month`],
                    ['Mortgaged', `${m.mortPct}%, released after ${m.releaseMonths} months`],
                  ]
            }
          />
          <Lines
            rows={[
              ['Land cost', `${rupees(m.landCost)} per acre`],
              ['Approval fees', `₹${fmtInt(m.approvalFee)} per m²`],
              ['Price rise', `${m.escalation}% a year`],
              ['Discount rate', `${m.discount}% a year`],
            ]}
          />
        </div>
      </Section>
    </Page>
  );
}
