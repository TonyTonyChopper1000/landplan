// Flat-by-flat schedule for gated apartments: every unit numbered (A-4002 = Tower A, floor 40,
// flat 02), with type, areas, floor-rise price, status and price overrides saved per flat.
import { useMemo, useRef, useState } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { useDerived } from '@/state/derived';
import { useProject } from '@/state/project';
import { useUi } from '@/state/ui';
import { unitsOf, type Unit } from '@/engine/towers';
import type { PlotStatus } from '@/engine/types';
import { Button, Segmented } from '@/components/ui/controls';
import { Icon } from '@/components/ui/Icon';
import { crore, fmtInt, rupees } from '@/lib/format';
import { exportUnits } from '@/features/reports/exports';

const STATUSES: PlotStatus[] = ['Available', 'Booked', 'Sold', 'Held'];
const TONE: Record<string, string> = { Available: 'text-green-ink', Booked: 'text-[var(--band-1)]', Sold: 'text-brake-ink', Held: 'text-lane-dim', Mortgaged: 'text-lane-dim' };
type Group = 'none' | 'tower' | 'floor' | 'type';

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

function PriceCell({ u }: { u: Unit }) {
  const [edit, setEdit] = useState(false);
  if (!edit)
    return (
      <button type="button" onClick={() => setEdit(true)} className={`w-full text-right hover:text-signal-ink ${u.override ? 'text-signal-ink' : ''}`} title="Click to override the price">
        {rupees(u.price)}
      </button>
    );
  return (
    <input
      autoFocus
      type="number"
      defaultValue={Math.round(u.price)}
      aria-label={`Price for flat ${u.id}`}
      className="num h-6 w-full rounded-[3px] border border-signal bg-asphalt px-1 text-right text-[12px] outline-none"
      onBlur={(e) => {
        const v = Number(e.target.value);
        setUnit(u.id, { price: v > 0 && Math.abs(v - u.basePrice) > 1 ? v : undefined });
        setEdit(false);
      }}
      onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
    />
  );
}

export function UnitSchedule() {
  const layout = useDerived((s) => s.layout);
  const spec = useProject((s) => s.params.towers);
  const units = useMemo(() => (layout ? unitsOf(layout) : []), [layout]);
  const [tower, setTower] = useState('');
  const [type, setType] = useState('');
  const [status, setStatus] = useState('');
  const [fromF, setFromF] = useState(1);
  const [toF, setToF] = useState(999);
  const [q, setQ] = useState('');
  const [group, setGroup] = useState<Group>('none');
  const [desc, setDesc] = useState(true);
  const towers = useMemo(() => Array.from(new Set(units.map((u) => u.tower))), [units]);
  const types = useMemo(() => Array.from(new Set(units.map((u) => u.type))), [units]);
  const rows = useMemo(() => {
    const s = q.trim().toUpperCase();
    const f = units.filter((u) => (!tower || u.tower === tower) && (!type || u.type === type) && (!status || u.status === status) && u.floor >= fromF && u.floor <= toF && (!s || u.id.includes(s)));
    // Top floors first by default, like a sales board.
    f.sort((a, b) => a.tower.localeCompare(b.tower) || (desc ? b.floor - a.floor : a.floor - b.floor) || a.flat - b.flat);
    if (group === 'none') return f.map((u) => ({ kind: 'unit' as const, u }));
    const key = (u: Unit) => (group === 'tower' ? `Tower ${u.tower}` : group === 'type' ? u.type : `Floor ${u.floor}`);
    const by = new Map<string, Unit[]>();
    for (const u of f) by.set(key(u), [...(by.get(key(u)) ?? []), u]);
    const out: ({ kind: 'group'; label: string; list: Unit[] } | { kind: 'unit'; u: Unit })[] = [];
    for (const [label, list] of by) {
      out.push({ kind: 'group', label, list });
      for (const u of list) out.push({ kind: 'unit', u });
    }
    return out;
  }, [units, tower, type, status, fromF, toF, q, group, desc]);
  const shown = rows.filter((r): r is { kind: 'unit'; u: Unit } => r.kind === 'unit').map((r) => r.u);
  const tally = useMemo(() => {
    const t: Record<string, number> = {};
    for (const u of units) t[u.status] = (t[u.status] ?? 0) + 1;
    return t;
  }, [units]);
  const parent = useRef<HTMLDivElement>(null);
  const v = useVirtualizer({ count: rows.length, getScrollElement: () => parent.current, estimateSize: () => 30, overscan: 14 });

  if (!layout) return null;
  if (!units.length)
    return (
      <div className="flex h-full items-center justify-center p-6 text-center">
        <div className="max-w-md">
          <h1 className="text-[16px] font-semibold">Flat schedule</h1>
          <p className="mt-2 text-[13px] text-lane-dim">
            No flats yet. Enter the floors and the flats on each floor in the <b>Towers &amp; flats</b> panel ({spec.mix.map((m) => `${m.perFloor} × ${m.name}`).join(' + ') || 'no flat types'}), and make sure at least one tower fits in a block: lower the tower setback or gap if none fit.
          </p>
          <Button size="sm" variant="outline" className="mt-3" onClick={() => useUi.setState({ panel: 'plots' })}>
            Open Towers &amp; flats
          </Button>
        </div>
      </div>
    );

  const total = shown.reduce((s, u) => s + u.price, 0);
  const sqft = shown.reduce((s, u) => s + u.saleableSqft, 0);
  const sel2 = 'h-7 rounded-[3px] border border-line bg-asphalt px-1.5 text-[12px] outline-none';
  const cols = 'grid-cols-[92px_60px_56px_76px_100px_112px_84px_112px_minmax(130px,1fr)] gap-x-2';
  return (
    <div className="flex h-full flex-col">
      <div className="flex flex-wrap items-center gap-2 border-b border-line px-3 py-2">
        <h1 className="mr-1 text-[15px] font-semibold">Flat schedule</h1>
        <span className="num text-[12px] text-lane-dim">
          {fmtInt(shown.length)} of {fmtInt(units.length)} flats · {fmtInt(sqft)} sq ft · {crore(total)}
        </span>
        <span className="num text-[11.5px]">
          {STATUSES.filter((k) => tally[k]).map((k) => (
            <span key={k} className={`ml-2 ${TONE[k]}`}>
              {tally[k]} {k.toLowerCase()}
            </span>
          ))}
        </span>
        <div className="flex-1" />
        <Button size="sm" variant="outline" onClick={() => void exportUnits(layout, 'xlsx')}>
          <Icon name="download" size={13} /> XLSX
        </Button>
        <Button size="sm" variant="outline" onClick={() => void exportUnits(layout, 'csv')}>
          CSV
        </Button>
      </div>
      <div className="flex flex-wrap items-center gap-2 border-b border-line px-3 py-2 text-[12px]">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find flat (A-4002)" aria-label="Find a flat by number" className={`${sel2} w-36`} />
        <select aria-label="Tower" value={tower} onChange={(e) => setTower(e.target.value)} className={sel2}>
          <option value="">All towers</option>
          {towers.map((t) => (
            <option key={t} value={t}>
              Tower {t}
            </option>
          ))}
        </select>
        <select aria-label="Flat type" value={type} onChange={(e) => setType(e.target.value)} className={sel2}>
          <option value="">All types</option>
          {types.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
        <select aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)} className={sel2}>
          <option value="">Any status</option>
          {STATUSES.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
        <label className="flex items-center gap-1 text-lane-dim">
          Floors
          <input type="number" aria-label="From floor" value={fromF} min={1} onChange={(e) => setFromF(Number(e.target.value) || 1)} className={`${sel2} w-14`} />–
          <input type="number" aria-label="To floor" value={toF === 999 ? spec.floors : toF} min={1} onChange={(e) => setToF(Number(e.target.value) || 999)} className={`${sel2} w-14`} />
        </label>
        <div className="flex-1" />
        <span className="text-[11px] text-lane-dim">Group by</span>
        <div className="w-72">
          <Segmented label="Group by" value={group} onChange={setGroup} options={[{ value: 'none', label: 'None' }, { value: 'tower', label: 'Tower' }, { value: 'floor', label: 'Floor' }, { value: 'type', label: 'Type' }]} />
        </div>
      </div>
      <div ref={parent} className="min-h-0 flex-1 overflow-auto" role="table" aria-label="Flat schedule" aria-rowcount={rows.length}>
        <div className="min-w-[860px]">
          <div role="row" className={`caps sticky top-0 z-10 grid ${cols} border-b border-line bg-asphalt-2 px-3 py-1.5 text-[10.5px] text-lane-dim`}>
            <span role="columnheader">Flat</span>
            <span role="columnheader">Tower</span>
            <button type="button" role="columnheader" onClick={() => setDesc((d) => !d)} className="text-left hover:text-lane">
              Floor {desc ? '↓' : '↑'}
            </button>
            <span role="columnheader">Type</span>
            <span role="columnheader" className="text-right">Carpet sq ft</span>
            <span role="columnheader" className="text-right">Saleable sq ft</span>
            <span role="columnheader" className="pl-3">Corner</span>
            <span role="columnheader">Status</span>
            <span role="columnheader" className="text-right">Price ₹</span>
          </div>
          <div style={{ height: v.getTotalSize(), position: 'relative' }}>
            {v.getVirtualItems().map((vi) => {
              const r = rows[vi.index];
              const style = { height: vi.size, transform: `translateY(${vi.start}px)` };
              if (r.kind === 'group') {
                const sum = r.list.reduce((s, u) => s + u.price, 0);
                return (
                  <div key={`g${r.label}`} role="row" className={`num absolute inset-x-0 grid ${cols} items-center border-b border-line bg-asphalt-3 px-3 text-[12px] font-semibold`} style={style}>
                    <span className="col-span-4">
                      {r.label} <span className="font-normal text-lane-dim">({r.list.length})</span>
                    </span>
                    <span className="text-right">{fmtInt(r.list.reduce((s, u) => s + u.carpetSqft, 0))}</span>
                    <span className="text-right">{fmtInt(r.list.reduce((s, u) => s + u.saleableSqft, 0))}</span>
                    <span />
                    <span className="font-normal text-lane-dim">{r.list.filter((u) => u.status === 'Sold').length} sold</span>
                    <span className="text-right">{rupees(sum)}</span>
                  </div>
                );
              }
              const u = r.u;
              return (
                <div key={u.id} role="row" className={`num absolute inset-x-0 grid ${cols} items-center border-b border-line/50 px-3 text-[12px] hover:bg-asphalt-2`} style={style}>
                  <span role="cell" className="font-semibold">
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
                  <span role="cell" className="pl-3 text-lane-dim">{u.corner ? 'Corner' : ''}</span>
                  <span role="cell">
                    <select aria-label={`Status of ${u.id}`} value={u.status} onChange={(e) => setUnit(u.id, { status: e.target.value as PlotStatus })} className={`h-6 rounded-[3px] border border-line bg-asphalt px-1 text-[11.5px] ${TONE[u.status]}`}>
                      {STATUSES.map((k) => (
                        <option key={k}>{k}</option>
                      ))}
                    </select>
                  </span>
                  <span role="cell">
                    <PriceCell u={u} />
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
      <p className="border-t border-line px-3 py-1.5 text-[11px] text-lane-dim">
        Price = saleable sq ft × (₹{fmtInt(spec.ratePerSqft)} + ₹{spec.floorRise ?? 0}/sq ft per floor above floor {spec.floorRiseFrom ?? 0}). Flat 01 and the last flat on each floor are the corner flats. Status and price changes save with the project.
      </p>
    </div>
  );
}
