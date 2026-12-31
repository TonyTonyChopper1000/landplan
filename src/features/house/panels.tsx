import { useMemo, useState } from 'react';
import { Badge, Button, cx, IconButton, Notice, NumberInput, Toggle } from '@/components/ui/controls';
import { Icon } from '@/components/ui/Icon';
import { FT } from '@/engine/geometry';
import { renameRoom, resizeRoom, toggleLock, type EditCtx } from '@/house/edit';
import { houseArea, len } from '@/house/drawing';
import { clearArea, clearBox, d, quantities, w } from '@/house/geom';
import { vastuResults } from '@/house/generate';
import { metrics, validatePlan } from '@/house/validate';
import type { HousePlan, HouseRecord } from '@/house/types';
import { fmtInt, money, pct } from '@/lib/format';
import { FlatPlan } from '@/features/landing/SampleStage';
import { BriefFields, LenInput, SiteFields, SiteSketch } from './fields';
import { useHouse } from './store';

export function BriefPanel() {
  const { house: h, units, brief } = useHouse();
  return (
    <div className="p-4">
      <SiteSketch site={h!.site} units={units} floors={h!.brief.floors} className="mb-4" />
      <SiteFields site={h!.site} units={units} linked={!!h!.link} onChange={(site) => brief({ site })} />
      <BriefFields
        brief={h!.brief}
        limits={h!.limits}
        units={units}
        onChange={(b) => brief({ brief: b })}
        onLimits={(limits) => brief({ limits })}
      />
    </div>
  );
}

/** The seed option may have been edited since; the live plan is shown wherever the ids match. */
const live = (h: HouseRecord, o: HousePlan) => (h.plan?.id === o.id ? h.plan : o);

export function OptionsPanel() {
  const { house: h, choose, set, view } = useHouse();
  if (!h!.options.length)
    return <p className="p-4 text-[14px] text-muted">Generate a plan to see up to three options here.</p>;
  return (
    <div className="space-y-3 p-4">
      <div role="radiogroup" aria-label="Plan option" className="space-y-3">
        {h!.options.map((o) => {
          const on = h!.plan?.id === o.id;
          const p = live(h!, o);
          return (
            <button
              key={o.id}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => choose(o)}
              className={cx(
                'block w-full rounded-lg border p-3 text-left transition-colors duration-150',
                on ? 'border-action bg-tint' : 'border-line hover:bg-sunken',
              )}
            >
              <span className="flex items-center justify-between gap-2 font-display text-[16px] font-semibold">
                {o.title}
                {on && <Icon name="check" className="text-action-ink" />}
              </span>
              <span className="mt-2 flex items-end gap-2 rounded bg-paper p-2">
                {p.floors.map((f) => (
                  <FlatPlan
                    key={f.level}
                    house={{ ...h!, plan: p }}
                    floor={f.level}
                    dimensions={false}
                    labels={false}
                    className="h-28 min-w-0 flex-1"
                  />
                ))}
              </span>
              <span className="num mt-2 block text-[13px] text-muted">{p.tradeoffs.join('. ')}</span>
            </button>
          );
        })}
      </div>
      {h!.options.length > 1 && (
        <Button
          variant="outline"
          className="w-full"
          onClick={() => set({ view: view === 'compare' ? 'plan' : 'compare' })}
        >
          <Icon name="compare" /> {view === 'compare' ? 'Back to the plan' : 'Compare side by side'}
        </Button>
      )}
      {h!.options.length < 3 && (
        <p className="text-[13px] text-muted">
          Only {h!.options.length} clearly different {h!.options.length === 1 ? 'plan' : 'plans'} met every
          requirement.
        </p>
      )}
    </div>
  );
}

export function CompareOptions() {
  const { house: h, units, choose, set } = useHouse();
  const list = h!.options.map((o) => ({ o, p: live(h!, o), m: metrics(live(h!, o)) }));
  const bed = (p: HousePlan) => {
    const b = p.floors
      .flatMap((f) => f.rooms.filter((r) => r.kind === 'bedroom'))
      .sort((x, y) => clearArea(y, p) - clearArea(x, p))[0];
    return b ? `${len(w(clearBox(b, p)), units)} × ${len(d(clearBox(b, p)), units)}` : 'None';
  };
  const wants = h!.brief;
  const missing = (p: HousePlan) => {
    const kinds = new Set(p.floors.flatMap((f) => f.rooms.map((r) => r.kind)));
    const out = (['utility', 'puja', 'study', 'balcony', 'courtyard'] as const)
      .filter((k) => wants[k] && !kinds.has(k))
      .map((k) => k[0].toUpperCase() + k.slice(1));
    vastuResults(p, h!.site, wants).forEach((v) => !v.met && out.push(v.label));
    return out.length ? out.join(', ') : 'None';
  };
  const rows: [string, (x: (typeof list)[number]) => string][] = [
    ['Built-up area', (x) => houseArea(x.m.builtUp, units)],
    ['Rooms, inside walls', (x) => houseArea(x.m.usable, units)],
    [
      'Halls and stairs',
      (x) => `${houseArea(x.m.circulation, units)}, ${pct((x.m.circulation / x.m.builtUp) * 100, 0)}`,
    ],
    ['Living room', (x) => houseArea(x.m.living, units)],
    ['Largest bedroom', (x) => bed(x.p)],
    ['Smallest bedroom', (x) => houseArea(x.m.smallestBedroom, units)],
    ['Balcony and terrace', (x) => houseArea(x.m.outdoor, units)],
    ['Main rooms with a window', (x) => pct(x.m.daylight * 100, 0)],
    ['Preferences not met', (x) => missing(x.p)],
  ];
  // One scale for every drawing, so sizes can be compared by eye.
  const maxW = Math.max(...list.map((x) => w(x.p.footprint)));
  return (
    <div className="h-full overflow-auto bg-ground p-4 md:p-6">
      <table className="w-full min-w-[640px] text-[14px]">
        <thead>
          <tr>
            <td className="w-44" />
            {list.map((x) => (
              <th key={x.o.id} scope="col" className="p-3 text-left align-bottom font-normal">
                <span className="mb-2 flex gap-3 rounded bg-paper p-3">
                  {x.p.floors.map((f) => (
                    <span key={f.level} className="min-w-0 flex-1">
                      <span className="block" style={{ width: `${(w(x.p.footprint) / maxW) * 100}%` }}>
                        <FlatPlan
                          house={{ ...h!, plan: x.p }}
                          floor={f.level}
                          dimensions={false}
                          className="w-full"
                        />
                      </span>
                    </span>
                  ))}
                </span>
                <span className="font-display text-[17px] font-semibold">{x.o.title}</span>
                <Button
                  className="mt-2 w-full"
                  variant={h!.plan?.id === x.o.id ? 'outline' : 'primary'}
                  onClick={() => (choose(x.o), set({ view: 'plan' }))}
                >
                  {h!.plan?.id === x.o.id ? 'Keep this one' : 'Use this one'}
                </Button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="num">
          {rows.map(([k, f]) => (
            <tr key={k} className="border-t border-line">
              <th scope="row" className="py-2.5 pr-3 text-left font-normal text-muted">
                {k}
              </th>
              {list.map((x) => (
                <td key={x.o.id} className="p-3 align-top">
                  {f(x)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function RoomsPanel() {
  const { house: h, floor, sel, units, set, edit, commit, rearrange, busy } = useHouse();
  const plan = h!.plan;
  const issues = useMemo(() => (plan ? validatePlan(plan, h!.site, h!.brief, h!.limits) : []), [plan, h]);
  if (!plan) return <p className="p-4 text-[14px] text-muted">Rooms appear here once you have a plan.</p>;
  const f = plan.floors[floor];
  const ctx: EditCtx = h!;
  const room = sel?.level === floor ? f.rooms.find((r) => r.id === sel.id) : undefined;
  const locks = plan.floors.flatMap((x) => x.rooms).filter((r) => r.locked).length;
  return (
    <div className="p-4">
      {room && (
        <div className="mb-4 rounded-lg bg-sunken p-3">
          <div className="flex items-center gap-1">
            <input
              aria-label="Room name"
              key={room.id + room.name}
              defaultValue={room.name}
              maxLength={40}
              onBlur={(e) =>
                e.target.value.trim() &&
                e.target.value !== room.name &&
                commit({ plan: renameRoom(plan, floor, room.id, e.target.value.trim()) })
              }
              onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
              className="ctl h-9 min-w-0 flex-1 rounded border border-transparent bg-transparent px-2 font-display text-[17px] font-semibold hover:border-line-strong focus:border-line-strong focus:bg-surface"
            />
            <IconButton
              icon={room.locked ? 'lock' : 'unlock'}
              label={room.locked ? `Unlock ${room.name}` : `Lock ${room.name}`}
              pressed={!!room.locked}
              onClick={() => commit({ plan: toggleLock(plan, floor, room.id) })}
            />
            <IconButton icon="close" label="Clear selection" onClick={() => set({ sel: null })} />
          </div>
          <div className="mt-2 grid grid-cols-2 gap-3">
            <label className="text-[13px] text-muted">
              Along the road
              <LenInput
                key={room.id}
                label={`${room.name} width`}
                value={w(clearBox(room, plan))}
                units={units}
                min={0.6}
                max={30}
                disabled={room.locked}
                onChange={(v) => edit(resizeRoom(plan, floor, room.id, 'w', v, ctx))}
              />
            </label>
            <label className="text-[13px] text-muted">
              Back from the road
              <LenInput
                key={room.id}
                label={`${room.name} depth`}
                value={d(clearBox(room, plan))}
                units={units}
                min={0.6}
                max={30}
                disabled={room.locked}
                onChange={(v) => edit(resizeRoom(plan, floor, room.id, 'd', v, ctx))}
              />
            </label>
          </div>
          <p className="num mt-2 text-[13px] text-muted">
            {houseArea(clearArea(room, plan), units)} inside the walls.{' '}
            {room.locked
              ? `Locked rooms keep their size and place.${['stairs', 'lift', 'courtyard'].includes(room.kind) ? ' It is locked on every floor.' : ''}`
              : 'Neighbouring rooms give or take the difference.'}
          </p>
        </div>
      )}
      <ul aria-label={`Rooms on the ${f.name.toLowerCase()}`} className="-mx-2">
        {f.rooms.map((r) => (
          <li key={r.id}>
            <button
              type="button"
              aria-pressed={room?.id === r.id}
              onClick={() => set({ sel: room?.id === r.id ? null : { level: floor, id: r.id } })}
              className="ctl flex w-full items-center gap-2.5 rounded px-2 py-1.5 text-left text-[14px] hover:bg-sunken aria-pressed:bg-tint"
            >
              <i
                aria-hidden
                className="h-3.5 w-3.5 shrink-0 rounded-sm border border-line-strong"
                style={{ background: `var(--room-${r.kind})` }}
              />
              <span className="min-w-0 flex-1 truncate">{r.name}</span>
              {r.locked && <Icon name="lock" size={14} className="text-muted" />}
              <span className="num text-[13px] text-muted">
                {len(w(clearBox(r, plan)), units)} × {len(d(clearBox(r, plan)), units)}
              </span>
            </button>
          </li>
        ))}
      </ul>
      <Button
        variant="outline"
        className="mt-3 w-full"
        busy={busy === 'rearrange'}
        reason={locks ? null : 'Lock the rooms you want to keep first'}
        onClick={() => void rearrange()}
      >
        Rearrange unlocked rooms
      </Button>
      {issues.length > 0 && (
        <div className="mt-5">
          <h3 className="text-[15px] font-semibold">To look at</h3>
          <ul className="mt-2 space-y-2">
            {issues.slice(0, 8).map((i, k) => (
              <li key={k}>
                <Notice tone={i.level === 'error' ? 'fail' : 'warn'}>{i.message}</Notice>
              </li>
            ))}
          </ul>
        </div>
      )}
      <Areas />
    </div>
  );
}

function Areas() {
  const { house: h, units, commit } = useHouse();
  const q = quantities(h!.plan!);
  const vastu = vastuResults(h!.plan!, h!.site, h!.brief);
  const [open, setOpen] = useState(false);
  const rate = h!.estimateRate ?? 0;
  return (
    <div className="mt-6 border-t border-line pt-4">
      <h3 className="text-[15px] font-semibold">Areas</h3>
      <table className="num mt-2 w-full text-[14px]">
        <thead className="text-left text-[13px] text-muted">
          <tr>
            <th className="py-1 font-normal">Floor</th>
            <th className="py-1 text-right font-normal">Built-up</th>
            <th className="py-1 text-right font-normal">Rooms</th>
          </tr>
        </thead>
        <tbody>
          {q.perFloor.map((f) => (
            <tr key={f.level} className="border-t border-line">
              <td className="py-1.5">{f.name}</td>
              <td className="text-right">{houseArea(f.builtUp, units)}</td>
              <td className="text-right">{houseArea(f.carpet, units)}</td>
            </tr>
          ))}
          <tr className="border-t border-line-strong font-medium">
            <td className="py-1.5">Total</td>
            <td className="text-right">{houseArea(q.builtUp, units)}</td>
            <td className="text-right">{houseArea(q.carpet, units)}</td>
          </tr>
        </tbody>
      </table>
      {vastu.length > 0 && (
        <ul className="mt-3 space-y-1.5">
          {vastu.map((v) => (
            <li key={v.label} className="flex items-center justify-between gap-2 text-[14px]">
              {v.label}
              <Badge tone={v.met ? 'green' : 'warn'} icon={v.met ? 'check' : 'info'}>
                {v.met ? 'Met' : 'Not met'}
              </Badge>
            </li>
          ))}
        </ul>
      )}
      <Button size="sm" className="mt-3 -ml-2" aria-expanded={open} onClick={() => setOpen(!open)}>
        <Icon name="down" size={16} className={cx('transition-transform', open && 'rotate-180')} /> Rough
        building cost
      </Button>
      {open && (
        <div className="mt-1 text-[14px]">
          <NumberInput
            label="Building rate"
            unit="₹ per sq ft"
            value={rate}
            min={0}
            max={20000}
            step={50}
            onChange={(v) => commit({ estimateRate: v })}
          />
          <p className="num mt-2">
            {rate
              ? `About ${money((q.builtUp / (FT * FT)) * rate)} for ${fmtInt(q.builtUp / (FT * FT))} sq ft.`
              : 'Enter a rate from your builder to see a total.'}
          </p>
          <p className="mt-1 text-[13px] text-muted">
            {h!.link ? 'Kept apart from the development’s costs and revenue.' : 'Not a quotation.'}
          </p>
        </div>
      )}
    </div>
  );
}

export function ShareChoice() {
  const { house: h, commit } = useHouse();
  return (
    <>
      <Toggle
        label="Include this house in buyer links"
        hint={h!.plan ? 'Off by default' : 'Generate a plan first'}
        disabled={!h!.plan || !!h!.review}
        checked={h!.shared}
        onChange={(shared) => commit({ shared })}
      />
      <div className="mt-3 rounded-lg bg-sunken p-3 text-[14px]">
        {h!.shared ? (
          <>
            <p className="font-medium">Anyone with the project’s buyer link will see:</p>
            <ul className="mt-1.5 list-disc space-y-1 pl-5 text-muted">
              <li>
                The plan and 3D of {h!.name}
                {h!.link ? ` on plot ${h!.link.plotNo}` : ''}, with room names and sizes
              </li>
              <li>Not the brief, other options, earlier versions or your cost rate</li>
            </ul>
          </>
        ) : (
          <p>Buyer links show this plot without its rooms, sizes or 3D interior.</p>
        )}
      </div>
    </>
  );
}
