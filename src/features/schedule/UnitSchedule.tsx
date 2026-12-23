// Flat-by-flat schedule for gated apartments: every unit numbered (A-4002 = Tower A, floor 40,
// flat 02), with type, areas, floor-rise price, status and price overrides saved per flat.
import { useMemo, useRef } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { Button, cx, Empty, NumberInput, Select, useStored } from '@/components/ui/controls';
import { Icon } from '@/components/ui/Icon';
import { unitsOf, type Unit } from '@/engine/towers';
import type { PlotStatus } from '@/engine/types';
import { exportUnits } from '@/features/reports/exports';
import { fmtInt, rupees } from '@/lib/format';
import { useDerived } from '@/state/derived';
import { useProject } from '@/state/project';
import { useUi } from '@/state/ui';
import {
  PriceCell,
  rowHeight,
  ScheduleBar,
  STATUS_DOT,
  useKept,
  useKeptScroll,
  type Density,
} from './shared';

const STATUSES: PlotStatus[] = ['Available', 'Booked', 'Sold', 'Held'];
type Group = 'none' | 'tower' | 'floor' | 'type';
type Filters = { q: string; tower: string; type: string; status: string; from: number; to: number };
const NONE: Filters = { q: '', tower: '', type: '', status: '', from: 1, to: 999 };

function setUnit(id: string, patch: { status?: PlotStatus; price?: number | undefined }) {
  useProject.getState().update((p) => {
    const cur = p.unitInventory?.[id] ?? {};
    const next = { ...cur, ...patch };
    const inv = { ...(p.unitInventory ?? {}) };
    if (!next.price && (!next.status || next.status === 'Available')) delete inv[id];
    else inv[id] = next;
    return { ...p, unitInventory: inv };
  });
}

const COLS = 'grid-cols-[104px_72px_84px_96px_120px_128px_96px_132px_minmax(150px,1fr)]';

export function UnitSchedule() {
  const layout = useDerived((s) => s.layout);
  const spec = useProject((s) => s.params.towers);
  const units = useMemo(() => (layout ? unitsOf(layout) : []), [layout]);
  const [f, setF] = useKept<Filters>('units.filters', NONE);
  const [group, setGroup] = useKept<Group>('units.group', 'none');
  const [desc, setDesc] = useKept('units.desc', true);
  const [density, setDensity] = useStored<Density>('table-density', 'comfortable');
  const put = (p: Partial<Filters>) => setF((x) => ({ ...x, ...p }));
  const towers = useMemo(() => Array.from(new Set(units.map((u) => u.tower))), [units]);
  const types = useMemo(() => Array.from(new Set(units.map((u) => u.type))), [units]);
  const rows = useMemo(() => {
    const s = f.q.trim().toUpperCase();
    const list = units.filter(
      (u) =>
        (!f.tower || u.tower === f.tower) &&
        (!f.type || u.type === f.type) &&
        (!f.status || u.status === f.status) &&
        u.floor >= f.from &&
        u.floor <= f.to &&
        (!s || u.id.includes(s)),
    );
    // Top floors first by default, like a sales board.
    list.sort(
      (a, b) =>
        a.tower.localeCompare(b.tower) || (desc ? b.floor - a.floor : a.floor - b.floor) || a.flat - b.flat,
    );
    if (group === 'none') return list.map((u) => ({ kind: 'unit' as const, u }));
    const key = (u: Unit) =>
      group === 'tower' ? `Tower ${u.tower}` : group === 'type' ? u.type : `Floor ${u.floor}`;
    const by = new Map<string, Unit[]>();
    for (const u of list) {
      const k = key(u);
      const at = by.get(k);
      if (at) at.push(u);
      else by.set(k, [u]);
    }
    const out: ({ kind: 'group'; label: string; list: Unit[] } | { kind: 'unit'; u: Unit })[] = [];
    for (const [label, l] of by) {
      out.push({ kind: 'group', label, list: l });
      for (const u of l) out.push({ kind: 'unit', u });
    }
    return out;
  }, [units, f, group, desc]);
  const shown = useMemo(
    () => rows.filter((r): r is { kind: 'unit'; u: Unit } => r.kind === 'unit').map((r) => r.u),
    [rows],
  );
  const parent = useRef<HTMLDivElement>(null);
  const hgt = rowHeight(density);
  const v = useVirtualizer({
    count: rows.length,
    getScrollElement: () => parent.current,
    estimateSize: () => hgt,
    overscan: 14,
    getItemKey: (i) => `${i}-${hgt}`,
  });
  useKeptScroll('units.scroll', parent);

  if (!layout || !units.length)
    return (
      <div className="p-6">
        <Empty
          icon="table"
          title="No flats to list yet"
          action={
            <Button variant="outline" onClick={() => useUi.setState({ tab: 'studio', panel: 'plots' })}>
              Open towers and flats
            </Button>
          }
        >
          {spec.mix.some((m) => m.perFloor > 0)
            ? 'No tower fits in a block. Lower the tower setback or the gap between towers.'
            : 'Enter how many flats of each type go on a floor.'}
        </Empty>
      </div>
    );

  const total = shown.reduce((s, u) => s + u.price, 0);
  const sqft = shown.reduce((s, u) => s + u.saleableSqft, 0);
  const by = (s: string) => units.filter((u) => u.status === s).length;
  const active = [f.tower, f.type, f.status, f.from > 1 || f.to < 999].filter(Boolean).length;
  return (
    <div className="flex h-full flex-col">
      <ScheduleBar
        title="Flat schedule"
        count={`${shown.length === units.length ? `${fmtInt(units.length)} flats` : `${fmtInt(shown.length)} of ${fmtInt(units.length)} flats`}, ${fmtInt(sqft)} sq ft saleable, ${rupees(total)} at today's prices. ${fmtInt(by('Available'))} available, ${fmtInt(by('Booked'))} booked, ${fmtInt(by('Sold'))} sold.`}
        q={f.q}
        onQ={(q) => put({ q })}
        find="Find a flat number"
        group={group}
        onGroup={setGroup}
        groups={[
          { value: 'none', label: 'None' },
          { value: 'tower', label: 'Tower' },
          { value: 'floor', label: 'Floor' },
          { value: 'type', label: 'Type' },
        ]}
        density={density}
        onDensity={setDensity}
        active={active}
        onClear={() => setF({ ...NONE, q: f.q })}
        onExport={(k) => void exportUnits(layout, k)}
      >
        <Select
          label="Tower"
          className="w-32 max-md:w-full"
          value={f.tower}
          onChange={(tower) => put({ tower })}
          options={[
            { value: '', label: 'All towers' },
            ...towers.map((x) => ({ value: x, label: `Tower ${x}` })),
          ]}
        />
        <Select
          label="Type"
          className="w-32 max-md:w-full"
          value={f.type}
          onChange={(type) => put({ type })}
          options={[{ value: '', label: 'All types' }, ...types.map((x) => ({ value: x, label: x }))]}
        />
        <Select
          label="Status"
          className="w-36 max-md:w-full"
          value={f.status}
          onChange={(status) => put({ status })}
          options={[{ value: '', label: 'Any status' }, ...STATUSES.map((x) => ({ value: x, label: x }))]}
        />
        <span className="flex items-center gap-1.5 text-[14px] text-muted">
          Floors
          <NumberInput
            label="From floor"
            className="w-16"
            value={f.from}
            min={1}
            onChange={(from) => put({ from })}
          />
          to
          <NumberInput
            label="To floor"
            className="w-16"
            value={f.to === 999 ? spec.floors : f.to}
            min={1}
            onChange={(to) => put({ to: to >= spec.floors ? 999 : to })}
          />
        </span>
      </ScheduleBar>
      <div
        ref={parent}
        className="min-h-0 flex-1 overflow-auto bg-ground"
        role="table"
        aria-label="Flat schedule"
        aria-rowcount={rows.length + 1}
        tabIndex={0}
      >
        <div className="min-w-[1060px]">
          <div
            role="row"
            className={cx(
              'sticky top-0 z-20 grid h-10 items-center border-b border-line-strong bg-ground text-[14px] font-medium text-muted',
              COLS,
            )}
          >
            <span
              role="columnheader"
              className="sticky left-0 z-10 flex h-full items-center bg-ground pl-4 md:pl-6"
            >
              Flat
            </span>
            <span role="columnheader">Tower</span>
            <span role="columnheader" aria-sort={desc ? 'descending' : 'ascending'}>
              <button
                type="button"
                onClick={() => setDesc((d) => !d)}
                className="flex h-10 items-center gap-1 hover:text-ink"
              >
                Floor <Icon name="down" size={15} className={desc ? '' : 'rotate-180'} />
              </button>
            </span>
            <span role="columnheader">Type</span>
            <span role="columnheader" className="text-right">
              Carpet, sq ft
            </span>
            <span role="columnheader" className="text-right">
              Saleable, sq ft
            </span>
            <span role="columnheader" className="pl-4">
              Position
            </span>
            <span role="columnheader">Status</span>
            <span role="columnheader" className="pr-4 text-right md:pr-6">
              Price
            </span>
          </div>
          {!rows.length && (
            <p className="sticky left-0 max-w-[90vw] px-6 py-10 text-[15px] text-muted">
              No flat matches these filters.
            </p>
          )}
          <div role="rowgroup" style={{ height: v.getTotalSize(), position: 'relative' }}>
            {v.getVirtualItems().map((vi) => {
              const r = rows[vi.index];
              const style = { height: vi.size, transform: `translateY(${vi.start}px)` };
              if (r.kind === 'group')
                return (
                  <div
                    key={vi.key}
                    role="row"
                    className={cx(
                      'num absolute inset-x-0 grid items-center border-b border-line bg-sunken text-[14px] font-semibold',
                      COLS,
                    )}
                    style={style}
                  >
                    <span role="rowheader" className="sticky left-0 col-span-4 bg-sunken pl-4 md:pl-6">
                      {r.label} <span className="font-normal text-muted">{r.list.length} flats</span>
                    </span>
                    <span className="text-right">{fmtInt(r.list.reduce((s, u) => s + u.carpetSqft, 0))}</span>
                    <span className="text-right">
                      {fmtInt(r.list.reduce((s, u) => s + u.saleableSqft, 0))}
                    </span>
                    <span />
                    <span className="font-normal text-muted">
                      {r.list.filter((u) => u.status === 'Sold').length} sold
                    </span>
                    <span className="pr-4 text-right md:pr-6">
                      {rupees(r.list.reduce((s, u) => s + u.price, 0))}
                    </span>
                  </div>
                );
              const u = r.u;
              return (
                <div
                  key={vi.key}
                  role="row"
                  aria-rowindex={vi.index + 2}
                  className={cx(
                    'num group absolute inset-x-0 grid items-center border-b border-line bg-ground text-[14px] hover:bg-sunken',
                    COLS,
                  )}
                  style={style}
                >
                  <span
                    role="rowheader"
                    className="sticky left-0 z-10 flex h-full items-center bg-ground pl-4 font-semibold group-hover:bg-sunken md:pl-6"
                  >
                    {u.id}
                  </span>
                  <span role="cell">{u.tower}</span>
                  <span role="cell">{u.floor}</span>
                  <span role="cell">{u.type}</span>
                  <span role="cell" className="text-right">
                    {fmtInt(u.carpetSqft)}
                  </span>
                  <span role="cell" className="text-right">
                    {fmtInt(u.saleableSqft)}
                  </span>
                  <span role="cell" className="pl-4 text-muted">
                    {u.corner ? 'Corner' : ''}
                  </span>
                  <span role="cell" className="flex items-center gap-1.5">
                    <i
                      aria-hidden
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ background: STATUS_DOT[u.status] }}
                    />
                    <select
                      aria-label={`Status of ${u.id}`}
                      value={u.status}
                      onChange={(e) => setUnit(u.id, { status: e.target.value as PlotStatus })}
                      className="h-8 rounded border border-transparent bg-transparent pr-1 text-ink group-hover:border-line-strong"
                    >
                      {STATUSES.map((k) => (
                        <option key={k} className="bg-surface">
                          {k}
                        </option>
                      ))}
                    </select>
                  </span>
                  <span role="cell" className="pr-3 md:pr-5">
                    <PriceCell
                      price={u.price}
                      own={!!u.override}
                      label={`Price of flat ${u.id}`}
                      onSave={(x) =>
                        setUnit(u.id, { price: x > 0 && Math.abs(x - u.basePrice) > 1 ? x : undefined })
                      }
                    />
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
      <p className="border-t border-line px-4 py-2 text-[13px] text-muted md:px-6">
        Price is saleable area × ₹{fmtInt(spec.ratePerSqft)} per sq ft
        {spec.floorRise
          ? `, plus ₹${spec.floorRise} per sq ft for each floor above floor ${spec.floorRiseFrom ?? 0}`
          : ''}
        . The first and last flats on a floor are corner flats.
      </p>
    </div>
  );
}
