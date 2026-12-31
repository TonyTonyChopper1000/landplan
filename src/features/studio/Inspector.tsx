import { useDerived } from '@/state/derived';
import { useProject, setParam } from '@/state/project';
import { useUi } from '@/state/ui';
import { rotateGrid } from '@/state/actions';
import { plotPrice } from '@/engine/finance';
import type { Plot, PlotStatus } from '@/engine/types';
import { Badge, Button, IconButton, NumberInput, Select } from '@/components/ui/controls';
import { Icon } from '@/components/ui/Icon';
import { area as fmtArea, facingName, fmt2, fmtInt, rupees, money } from '@/lib/format';
import { houseBlocked, plotKey } from '@/house/link';
import { len } from '@/house/drawing';
import { t } from '@/i18n';
import { useHouses } from '@/state/scenarios';
import { bandColor } from './style';
import { designHouse, openHouse } from './houses';

export const STATUSES: PlotStatus[] = ['Available', 'Held', 'Booked', 'Sold', 'Mortgaged'];
export const statusOf = (p: Plot, inv: Record<number, { status?: PlotStatus }>): PlotStatus =>
  inv[p.no]?.status ?? (p.mortgaged ? 'Mortgaged' : 'Available');

function setStatus(nos: number[], status: PlotStatus) {
  const inv = { ...useProject.getState().params.inventory };
  for (const n of nos) inv[n] = { ...inv[n], status };
  setParam('inventory', inv);
}

const Rows = ({ rows }: { rows: [string, string][] }) => (
  <dl className="num text-[14px]">
    {rows.map(([k, v]) => (
      <div key={k} className="flex justify-between gap-4 border-b border-line py-2 last:border-0">
        <dt className="text-muted">{k}</dt>
        <dd className="text-right">{v}</dd>
      </div>
    ))}
  </dl>
);

function HouseBlock({ p }: { p: Plot }) {
  const layout = useDerived((s) => s.layout);
  const houses = useHouses();
  if (!layout) return null;
  const key = plotKey(p);
  const house = houses.find((h) => h.link?.plotKey === key && !h.review);
  const why = houseBlocked(layout, p);
  if (house)
    return (
      <div className="rounded-lg bg-sunken p-3 text-[14px]">
        <p className="font-medium">{house.name}</p>
        <p className="num mt-0.5 text-muted">
          {house.plan
            ? `${house.brief.bedrooms} bedrooms on ${house.plan.floors.length} ${house.plan.floors.length === 1 ? 'floor' : 'floors'}`
            : 'No plan yet'}
        </p>
        <Button variant="primary" className="mt-3 w-full" onClick={() => openHouse(house.id)}>
          Open house
        </Button>
      </div>
    );
  return (
    <div>
      <Button variant="primary" className="w-full" reason={why} onClick={() => designHouse(p)}>
        <Icon name="home" /> Design house on this plot
      </Button>
      {why && <p className="mt-2 text-[13px] text-muted">{why}</p>}
    </div>
  );
}

function PlotCard({ p }: { p: Plot }) {
  const params = useProject((s) => s.params);
  const units = useUi((s) => s.units);
  const inv = params.inventory[p.no];
  return (
    <div className="space-y-4">
      <div>
        <div className="flex items-center gap-2.5">
          <i
            aria-hidden
            className="h-4 w-4 rounded-sm border border-line-strong"
            style={{ background: `color-mix(in srgb, ${bandColor(p)} 45%, var(--paper))` }}
          />
          <h3 className="num text-[22px] font-bold">Plot {p.no}</h3>
        </div>
        <p className="num mt-1 text-[14px] text-muted">
          {len(p.width, 'ft')} × {len(p.depth, 'ft')}, {facingName(p.facing).toLowerCase()} facing
        </p>
        {(p.corner || p.irregular || p.mortgaged) && (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {p.corner && <Badge>Corner, {Math.round(params.money.corner * 100)}% more</Badge>}
            {p.irregular && <Badge>Irregular, {Math.round(params.money.irregular * 100)}% less</Badge>}
            {p.mortgaged && <Badge tone="warn">Mortgaged</Badge>}
          </div>
        )}
      </div>
      <HouseBlock p={p} />
      <Rows
        rows={[
          ['Area', fmtArea(p.area, units)],
          ['In metres', `${p.width.toFixed(2)} × ${p.depth.toFixed(2)} m, ${fmt2(p.area)} m²`],
          ['Price', rupees(plotPrice(p, params))],
          ['Rate factor', `× ${p.multiplier.toFixed(3)}`],
        ]}
      />
      <label className="block text-[14px]">
        Status
        <Select
          label={`Status of plot ${p.no}`}
          className="mt-1.5"
          value={statusOf(p, params.inventory)}
          onChange={(v) => setStatus([p.no], v)}
          options={STATUSES.map((s) => ({ value: s, label: s }))}
        />
      </label>
      <label className="block text-[14px]">
        Set price
        <NumberInput
          label="Set price"
          unit="₹"
          className="mt-1.5 w-full"
          value={inv?.price ?? 0}
          step={10000}
          min={0}
          onChange={(v) =>
            setParam('inventory', { ...params.inventory, [p.no]: { ...inv, price: v || undefined } })
          }
        />
        <span className="mt-1 block text-[13px] text-muted">Leave at 0 to use rate, area and premiums.</span>
      </label>
    </div>
  );
}

function Bulk({ plots }: { plots: Plot[] }) {
  const params = useProject((s) => s.params);
  const units = useUi((s) => s.units);
  const same = new Set(plots.map((p) => statusOf(p, params.inventory)));
  return (
    <div className="space-y-4">
      <h3 className="num text-[20px] font-bold">{plots.length} plots selected</h3>
      <Rows
        rows={[
          [
            'Total area',
            fmtArea(
              plots.reduce((s, p) => s + p.area, 0),
              units,
            ),
          ],
          ['Total price', money(plots.reduce((s, p) => s + plotPrice(p, params), 0))],
        ]}
      />
      <label className="block text-[14px]">
        Status for all of them
        <Select
          label="Status for all selected plots"
          className="mt-1.5"
          value={same.size === 1 ? [...same][0] : ('mixed' as PlotStatus)}
          onChange={(v) =>
            (v as string) !== 'mixed' &&
            setStatus(
              plots.map((p) => p.no),
              v,
            )
          }
          options={[
            ...(same.size > 1 ? [{ value: 'mixed' as PlotStatus, label: 'Mixed' }] : []),
            ...STATUSES.map((s) => ({ value: s, label: s })),
          ]}
        />
      </label>
      <Button variant="outline" onClick={() => useUi.setState({ selected: [] })}>
        Clear selection
      </Button>
    </div>
  );
}

function LayoutSummary() {
  const layout = useDerived((s) => s.layout);
  const grid = useProject((s) => s.params.grid);
  if (!layout) return null;
  return (
    <div className="space-y-5">
      <p className="text-[14px] text-muted">{t('inspector.empty')}</p>
      <div>
        <h3 className="mb-1 text-[16px] font-semibold">Road grid</h3>
        <Rows
          rows={[
            ['Angle', `${grid.theta}°`],
            ['Block length', `${layout.blockLen.toFixed(1)} m`],
            ['Blocks', fmtInt(layout.blocks.length)],
            ['Road widths', `${layout.frontage} m and ${layout.spine} m`],
          ]}
        />
        <div className="mt-2 flex gap-2">
          <Button size="sm" variant="outline" onClick={() => rotateGrid(-5)} title="Turn 5° left ([)">
            Turn 5° left
          </Button>
          <Button size="sm" variant="outline" onClick={() => rotateGrid(5)} title="Turn 5° right (])">
            Turn 5° right
          </Button>
        </div>
      </div>
      <div>
        <h3 className="mb-1 text-[16px] font-semibold">Area statement</h3>
        <Rows rows={layout.areaLines.filter((l) => l.m2 > 0.5).map((l) => [l.label, `${fmtInt(l.m2)} m²`])} />
      </div>
    </div>
  );
}

export function Inspector() {
  const layout = useDerived((s) => s.layout);
  const selected = useUi((s) => s.selected);
  if (!layout) return null;
  const sel = layout.plots.filter((p) => selected.includes(p.no));
  return (
    <div className="p-4">
      {sel.length === 1 ? (
        <PlotCard key={sel[0].no} p={sel[0]} />
      ) : sel.length > 1 ? (
        <Bulk plots={sel} />
      ) : (
        <LayoutSummary />
      )}
    </div>
  );
}

/** The desktop panel: appears with a selection, or stays when pinned. */
export function InspectorPanel() {
  const { selected, pinned } = useUi();
  if (!selected.length && !pinned) return null;
  return (
    <aside
      className="flex w-[304px] shrink-0 flex-col border-l border-line bg-surface"
      aria-label="Inspector"
    >
      <div className="flex h-12 shrink-0 items-center justify-between border-b border-line pr-1.5 pl-4">
        <span className="font-display text-[16px] font-semibold">
          {selected.length ? 'Selection' : 'Layout'}
        </span>
        <span className="flex">
          <IconButton
            icon={pinned ? 'unpin' : 'pin'}
            label={pinned ? 'Unpin this panel' : 'Keep this panel open'}
            pressed={pinned}
            onClick={() => useUi.setState({ pinned: !pinned })}
          />
          <IconButton
            icon="close"
            label="Close inspector"
            onClick={() => useUi.setState({ selected: [], pinned: false })}
          />
        </span>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <Inspector />
      </div>
    </aside>
  );
}
