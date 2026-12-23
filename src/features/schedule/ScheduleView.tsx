import { useMemo, useRef } from 'react';
import {
  createColumnHelper,
  flexRender,
  getCoreRowModel,
  getExpandedRowModel,
  getFilteredRowModel,
  getGroupedRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnFiltersState,
  type GroupingState,
  type SortingState,
} from '@tanstack/react-table';
import { useVirtualizer } from '@tanstack/react-virtual';
import { Button, cx, Empty, IconButton, Select, useStored } from '@/components/ui/controls';
import { Icon } from '@/components/ui/Icon';
import { plotPrice } from '@/engine/finance';
import { SQYD } from '@/engine/geometry';
import type { PlotStatus } from '@/engine/types';
import { runExport } from '@/features/reports/exports';
import { statusOf } from '@/features/studio/Inspector';
import { facingName, fmtInt, rupees } from '@/lib/format';
import { useDerived } from '@/state/derived';
import { setParam, useProject } from '@/state/project';
import { useUi } from '@/state/ui';
import {
  PriceCell,
  rowHeight,
  ScheduleBar,
  StatusText,
  useKept,
  useKeptScroll,
  type Density,
} from './shared';
import { UnitSchedule } from './UnitSchedule';

export type Row = {
  no: number;
  size: number;
  m2: number;
  sqyd: number;
  width: number;
  depth: number;
  facing: string;
  corner: boolean;
  irregular: boolean;
  status: PlotStatus;
  mult: number;
  price: number;
  override: boolean;
};

const h = createColumnHelper<Row>();
const exact = (r: { getValue: (id: string) => unknown }, id: string, v: string) =>
  !v || String(r.getValue(id)) === v;
const setPrice = (no: number, v: number) => {
  const inv = useProject.getState().params.inventory;
  setParam('inventory', { ...inv, [no]: { ...inv[no], price: v > 0 ? v : undefined } });
};
const locate = (no: number) =>
  useUi.setState({ tab: 'studio', selected: [no], locate: { no, at: Date.now() } });

const columns = [
  h.accessor('no', {
    header: 'Plot',
    size: 96,
    filterFn: (r, id, v: string) => !v || String(r.getValue(id)).startsWith(v),
    aggregatedCell: () => null,
  }),
  h.accessor('size', { header: 'Size', size: 104, filterFn: exact, cell: (c) => `${c.getValue()} sq yd` }),
  h.accessor('sqyd', {
    header: 'Area, sq yd',
    size: 104,
    cell: (c) => fmtInt(c.getValue()),
    aggregationFn: 'sum',
    aggregatedCell: (c) => fmtInt(c.getValue() as number),
  }),
  h.accessor('m2', {
    header: 'Area, m²',
    size: 96,
    cell: (c) => c.getValue().toFixed(1),
    aggregationFn: 'sum',
    aggregatedCell: (c) => fmtInt(c.getValue() as number),
  }),
  h.accessor('width', {
    header: 'Width, m',
    size: 92,
    cell: (c) => c.getValue().toFixed(2),
    aggregatedCell: () => null,
  }),
  h.accessor('depth', {
    header: 'Depth, m',
    size: 92,
    cell: (c) => c.getValue().toFixed(2),
    aggregatedCell: () => null,
  }),
  h.accessor('facing', {
    header: 'Facing',
    size: 112,
    filterFn: exact,
    cell: (c) => facingName(c.getValue()),
  }),
  h.accessor((r) => [r.corner && 'Corner', r.irregular && 'Irregular'].filter(Boolean).join(', '), {
    id: 'shape',
    header: 'Shape',
    size: 128,
    aggregatedCell: () => null,
  }),
  h.accessor('status', {
    header: 'Status',
    size: 116,
    filterFn: exact,
    cell: (c) => <StatusText s={c.getValue()} />,
    aggregatedCell: () => null,
  }),
  h.accessor('mult', {
    header: 'Premium',
    size: 92,
    cell: (c) => `× ${c.getValue().toFixed(3)}`,
    aggregatedCell: () => null,
  }),
  h.accessor('price', {
    header: 'Price',
    size: 140,
    cell: (c) => (
      <PriceCell
        price={c.getValue()}
        own={c.row.original.override}
        label={`Price of plot ${c.row.original.no}`}
        onSave={(v) => setPrice(c.row.original.no, v)}
      />
    ),
    aggregationFn: 'sum',
    aggregatedCell: (c) => rupees(c.getValue() as number),
  }),
];
const END = new Set(['sqyd', 'm2', 'width', 'depth', 'mult', 'price']);

/** Apartments get the flat-by-flat schedule; every other type keeps the plot schedule. */
export function ScheduleView() {
  const apt = useProject((s) => s.params.site.projectType === 'apartments');
  return apt ? <UnitSchedule /> : <PlotSchedule />;
}

function PlotSchedule() {
  const layout = useDerived((s) => s.layout);
  const params = useProject((s) => s.params);
  const selected = useUi((s) => s.selected);
  const [sorting, setSorting] = useKept<SortingState>('plots.sort', []);
  const [filters, setFilters] = useKept<ColumnFiltersState>('plots.filters', []);
  const [group, setGroup] = useKept<'none' | 'size' | 'facing' | 'status'>('plots.group', 'none');
  const [density, setDensity] = useStored<Density>('table-density', 'comfortable');
  const grouping = useMemo<GroupingState>(() => (group === 'none' ? [] : [group]), [group]);
  const data = useMemo<Row[]>(
    () =>
      (layout?.plots ?? []).map((p) => ({
        no: p.no,
        size: p.sizeSqYd,
        m2: p.area,
        sqyd: p.area / SQYD,
        width: p.width,
        depth: p.depth,
        facing: p.facing,
        corner: p.corner,
        irregular: p.irregular,
        status: statusOf(p, params.inventory),
        mult: p.multiplier,
        price: plotPrice(p, params),
        override: !!params.inventory[p.no]?.price,
      })),
    [layout, params],
  );
  const table = useReactTable({
    data,
    columns,
    // The plot number stays first and pinned, whatever the grouping.
    groupedColumnMode: false,
    state: { sorting, columnFilters: filters, grouping, expanded: true },
    autoResetExpanded: false,
    autoResetPageIndex: false,
    onSortingChange: setSorting,
    onColumnFiltersChange: setFilters,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getGroupedRowModel: getGroupedRowModel(),
    getExpandedRowModel: getExpandedRowModel(),
  });
  const rows = table.getRowModel().rows;
  const parent = useRef<HTMLDivElement>(null);
  const hgt = rowHeight(density);
  const v = useVirtualizer({
    count: rows.length,
    getScrollElement: () => parent.current,
    estimateSize: () => hgt,
    overscan: 12,
    getItemKey: (i) => `${rows[i].id}-${hgt}`,
  });
  useKeptScroll('plots.scroll', parent);
  const val = (id: string) => (filters.find((f) => f.id === id)?.value as string) ?? '';
  const put = (id: string, x: string) => table.getColumn(id)?.setFilterValue(x || undefined);
  const uniq = (k: 'size' | 'facing' | 'status') =>
    Array.from(new Set(data.map((d) => String(d[k])))).sort(
      (a, b) => Number(a) - Number(b) || a.localeCompare(b),
    );
  const pick = (id: 'size' | 'facing' | 'status', label: string, any: string, show = (s: string) => s) => (
    <Select
      label={label}
      className="w-40 max-md:w-full"
      value={val(id)}
      onChange={(x) => put(id, x)}
      options={[{ value: '', label: any }, ...uniq(id).map((o) => ({ value: o, label: show(o) }))]}
    />
  );
  const filtered = table.getFilteredRowModel().rows;
  const total = filtered.reduce((s, r) => s + r.original.price, 0);
  const cols = table.getVisibleLeafColumns();
  const template = [...cols.map((c) => `minmax(${c.getSize()}px, 1fr)`), '52px'].join(' ');
  const active = filters.filter((f) => f.id !== 'no').length;
  if (!layout?.plots.length)
    return (
      <div className="p-6">
        <Empty
          icon="table"
          title="No plots to list yet"
          action={
            <Button variant="outline" onClick={() => useUi.setState({ tab: 'studio', panel: 'plots' })}>
              Open plot sizes
            </Button>
          }
        >
          No plot fits this site with the current sizes and roads.
        </Empty>
      </div>
    );
  return (
    <div className="flex h-full flex-col">
      <ScheduleBar
        title="Plot schedule"
        count={`${filtered.length === data.length ? `${fmtInt(data.length)} plots` : `${fmtInt(filtered.length)} of ${fmtInt(data.length)} plots`}, ${rupees(total)} at today's prices`}
        q={val('no')}
        onQ={(x) => put('no', x.replace(/\D/g, ''))}
        find="Find a plot number"
        group={group}
        onGroup={setGroup}
        groups={[
          { value: 'none', label: 'None' },
          { value: 'size', label: 'Size' },
          { value: 'facing', label: 'Facing' },
          { value: 'status', label: 'Status' },
        ]}
        density={density}
        onDensity={setDensity}
        active={active}
        onClear={() => setFilters((f) => f.filter((x) => x.id === 'no'))}
        onExport={(k) => void runExport(k)}
      >
        {pick('size', 'Size', 'All sizes', (s) => `${s} sq yd`)}
        {pick('facing', 'Facing', 'Any facing', facingName)}
        {pick('status', 'Status', 'Any status')}
      </ScheduleBar>
      <div
        ref={parent}
        className="min-h-0 flex-1 overflow-auto bg-ground"
        role="table"
        aria-label="Plot schedule"
        aria-rowcount={rows.length + 1}
        tabIndex={0}
      >
        <div className="min-w-[1240px]">
          <div
            role="row"
            className="sticky top-0 z-20 grid border-b border-line-strong bg-ground text-[14px]"
            style={{ gridTemplateColumns: template }}
          >
            {table.getHeaderGroups()[0].headers.map((hd) => {
              const dir = hd.column.getIsSorted();
              const end = END.has(hd.column.id);
              return (
                <div
                  key={hd.id}
                  role="columnheader"
                  aria-sort={dir === 'asc' ? 'ascending' : dir === 'desc' ? 'descending' : 'none'}
                  className={cx('px-3', hd.column.id === 'no' && 'sticky left-0 z-10 bg-ground pl-4 md:pl-6')}
                >
                  <button
                    type="button"
                    onClick={hd.column.getToggleSortingHandler()}
                    className={cx(
                      'flex h-10 w-full items-center gap-1 font-medium whitespace-nowrap text-muted hover:text-ink',
                      end && 'justify-end',
                    )}
                  >
                    {flexRender(hd.column.columnDef.header, hd.getContext())}
                    {dir && <Icon name="down" size={15} className={dir === 'asc' ? 'rotate-180' : ''} />}
                  </button>
                </div>
              );
            })}
            <div role="columnheader">
              <span className="sr-only">Show on plan</span>
            </div>
          </div>
          {!rows.length && (
            <p className="sticky left-0 max-w-[90vw] px-6 py-10 text-[15px] text-muted">
              No plot matches these filters.
            </p>
          )}
          <div role="rowgroup" style={{ height: v.getTotalSize(), position: 'relative' }}>
            {v.getVirtualItems().map((vi) => {
              const r = rows[vi.index];
              const g = r.getIsGrouped();
              const sel = !g && selected.includes(r.original.no);
              const bg = g ? 'bg-sunken' : sel ? 'bg-tint' : 'bg-ground group-hover:bg-sunken';
              return (
                <div
                  key={vi.key}
                  role="row"
                  aria-rowindex={vi.index + 2}
                  className={cx(
                    'num group absolute inset-x-0 grid items-center border-b border-line text-[14px]',
                    bg,
                    g && 'font-semibold',
                  )}
                  style={{
                    height: vi.size,
                    transform: `translateY(${vi.start}px)`,
                    gridTemplateColumns: template,
                  }}
                  onClick={() => !g && useUi.setState({ selected: [r.original.no] })}
                >
                  {r.getVisibleCells().map((c) => (
                    <div
                      key={c.id}
                      role={c.column.id === 'no' ? 'rowheader' : 'cell'}
                      className={cx(
                        'flex h-full items-center px-3',
                        c.column.id === 'no'
                          ? cx('sticky left-0 z-10 pl-4 font-semibold md:pl-6', bg)
                          : 'truncate',
                        END.has(c.column.id) && 'justify-end',
                      )}
                    >
                      {g && c.column.id === 'no' ? (
                        <span className="whitespace-nowrap">{r.subRows.length} plots</span>
                      ) : c.getIsGrouped() ? (
                        <span>{flexRender(c.column.columnDef.cell, c.getContext())}</span>
                      ) : c.getIsAggregated() ? (
                        flexRender(c.column.columnDef.aggregatedCell ?? (() => null), c.getContext())
                      ) : (
                        flexRender(c.column.columnDef.cell, c.getContext())
                      )}
                    </div>
                  ))}
                  <div role="cell">
                    {!g && (
                      <IconButton
                        icon="target"
                        label={`Show plot ${r.original.no} on the plan`}
                        onClick={() => locate(r.original.no)}
                        className={density === 'compact' ? '!h-8' : ''}
                      />
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
