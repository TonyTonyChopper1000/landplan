// Furnishing by hand: the catalogue, the piece you have picked, and the look of the whole house.
import { useMemo, useState } from 'react';
import { Button, cx, IconButton, Notice } from '@/components/ui/controls';
import { Icon } from '@/components/ui/Icon';
import { clearBox, d, roomOf, w } from '@/house/geom';
import { len } from '@/house/drawing';
import {
  addPiece,
  copyPiece,
  furnishable,
  pieceAt,
  problemOf,
  removePiece,
  turnPiece,
  widenPiece,
  withFloor,
  withStyle,
  type Arranged,
} from '@/house/furniture/arrange';
import {
  CATALOG,
  CATEGORIES,
  FLOOR_FINISHES,
  itemOf,
  STYLES,
  THUMB,
  type KitItem,
  type StyleId,
} from '@/house/furniture/catalog';
import { furnitureOf, roomKey, sizeOf, withRoom } from '@/house/furniture/place';
import { symbolOf } from '@/house/furniture/symbols';
import type { HousePlan } from '@/house/types';
import { LenInput } from './fields';
import { pathOf } from './PlanItems';
import { useHouse } from './store';

const MOST = 60;
/** Keep a change made by hand: one undo step, with the piece still picked. */
export function keep(r: Arranged) {
  const s = useHouse.getState();
  if (r.plan !== s.house?.plan) s.commit({ plan: r.plan });
  s.set({ piece: r.piece, ...(r.piece ? { sel: { level: r.piece.level, id: r.piece.room } } : {}) });
}

function Thumb({ item }: { item: KitItem }) {
  const i = THUMB.index(item.id);
  if (i < 0) {
    const [a, b] = item.size;
    const m = Math.max(a, b) * 0.62;
    return (
      <svg viewBox={`${-m} ${-m} ${m * 2} ${m * 2}`} className="aspect-square w-full" aria-hidden>
        {symbolOf({ k: item.id, x: 0, y: 0, rot: 0 }).map((l, k) => (
          <path key={k} d={pathOf(l.pts, l.closed)} fill="none" stroke="var(--ink)" strokeWidth={m / 40} />
        ))}
      </svg>
    );
  }
  return (
    <span
      aria-hidden
      className="block aspect-square w-full bg-no-repeat"
      style={{
        backgroundImage: 'url(/models/house/thumbs.webp)',
        backgroundSize: `${THUMB.cols * 100}% ${THUMB.rows * 100}%`,
        backgroundPosition: `${((i % THUMB.cols) / (THUMB.cols - 1)) * 100}% ${(Math.floor(i / THUMB.cols) / Math.max(1, THUMB.rows - 1)) * 100}%`,
      }}
    />
  );
}

/** What suits each room comes first in its catalogue. */
const FIRST: Record<string, string> = {
  living: 'Living',
  bedroom: 'Bedroom',
  kitchen: 'Kitchen',
  dining: 'Dining',
  bath: 'Bathroom',
  terrace: 'Outdoor',
  courtyard: 'Outdoor',
};

export function FurnishPanel({ onAdded }: { onAdded?: () => void }) {
  const { house: h, floor, sel, piece, units, commit, set } = useHouse();
  const plan = h!.plan;
  const [find, setFind] = useState('');
  const [cat, setCat] = useState<string | null>(null);
  const f = plan?.floors[floor];
  const room =
    f &&
    ((sel?.level === floor && f.rooms.find((r) => r.id === sel.id && furnishable(r))) ||
      f.rooms.find((r) => r.kind === 'living' || r.kind === 'hall') ||
      f.rooms.find(furnishable));
  const suits = room ? FIRST[room.kind] : undefined;
  const shown = cat ?? (suits && CATEGORIES.includes(suits) ? suits : CATEGORIES[0]);
  const list = useMemo(() => {
    const q = find.trim().toLowerCase();
    return CATALOG.filter((i) =>
      i.category === 'Hidden'
        ? false
        : q
          ? `${i.name} ${i.category}`.toLowerCase().includes(q)
          : i.category === shown,
    );
  }, [find, shown]);
  if (!plan || !f || !room)
    return <p className="p-4 text-[14px] text-muted">Furniture appears here once you have a plan.</p>;
  const items = furnitureOf(plan, floor, room);
  const key = roomKey(floor, room.id);
  const own = !!plan.decor?.rooms?.[key];
  const finish = plan.decor?.floors?.[key];
  const style = plan.decor?.style ?? 'coastal';
  return (
    <div className="p-4">
      <h3 className="text-[15px] font-semibold">Look</h3>
      <div role="group" aria-label="Look of the house" className="mt-2 grid grid-cols-2 gap-2">
        {(Object.keys(STYLES) as StyleId[]).map((id) => {
          const s = STYLES[id];
          return (
            <button
              key={id}
              type="button"
              aria-pressed={style === id}
              onClick={() => style !== id && commit({ plan: withStyle(plan, id) })}
              className="ctl flex flex-col justify-start rounded-md border border-line p-2 text-left hover:border-line-strong aria-pressed:border-action aria-pressed:bg-tint"
            >
              <span aria-hidden className="flex h-6 w-full overflow-hidden rounded-sm border border-line">
                {[s.wall, s.wood, s.fabric, s.accent, s.woodDark].map((c, i) => (
                  <i key={i} className="flex-1" style={{ background: c }} />
                ))}
              </span>
              <span className="mt-1.5 block text-[13px] font-medium">{s.name}</span>
              <span className="block text-[12px] text-muted">{s.note}</span>
            </button>
          );
        })}
      </div>

      <div className="mt-5 flex items-center gap-2">
        <label className="flex min-w-0 flex-1 items-center gap-2 text-[15px] font-semibold">
          Room
          <select
            value={room.id}
            onChange={(e) => (setCat(null), set({ sel: { level: floor, id: e.target.value }, piece: null }))}
            className="ctl h-9 min-w-0 flex-1 rounded border border-line-strong bg-surface px-2 text-[14px] font-normal"
          >
            {f.rooms.filter(furnishable).map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      {items.length > 0 ? (
        <ul aria-label={`In the ${room.name}`} className="-mx-1 mt-2">
          {items.map((p, i) => {
            const on = piece?.level === floor && piece.room === room.id && piece.index === i;
            const bad = problemOf(plan, { level: floor, room: room.id, index: i });
            return (
              <li key={i}>
                <button
                  type="button"
                  aria-pressed={on}
                  onClick={() =>
                    set({
                      piece: on ? null : { level: floor, room: room.id, index: i },
                      sel: { level: floor, id: room.id },
                    })
                  }
                  className="ctl flex w-full items-center gap-2 rounded px-2 py-1 text-left text-[14px] hover:bg-sunken aria-pressed:bg-tint"
                >
                  <span className="min-w-0 flex-1 truncate">{itemOf(p.k)?.name}</span>
                  {bad ? (
                    <span className="flex items-center gap-1 text-[12px] text-warn-ink">
                      <Icon name="error" size={13} />
                      {bad}
                    </span>
                  ) : (
                    <span className="num text-[13px] text-muted">
                      {len(sizeOf(p)[0], units)} × {len(sizeOf(p)[1], units)}
                    </span>
                  )}
                </button>
                {on && itemOf(p.k)?.stretch && (
                  <label className="mx-2 mb-2 block text-[13px] text-muted">
                    Width
                    <LenInput
                      key={`${room.id}|${i}`}
                      label={`${itemOf(p.k)!.name} width`}
                      value={sizeOf(p)[0]}
                      units={units}
                      min={0.3}
                      max={Math.max(w(clearBox(room, plan)), d(clearBox(room, plan)))}
                      onChange={(v) => keep(widenPiece(plan, { level: floor, room: room.id, index: i }, v))}
                    />
                  </label>
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="mt-2 text-[14px] text-muted">
          Nothing in this room yet. Add pieces from the list below.
        </p>
      )}
      <div className="mt-2 flex flex-wrap gap-2">
        <Button
          size="sm"
          variant="outline"
          reason={own ? null : 'This is already the suggested furniture'}
          onClick={() => (set({ piece: null }), commit({ plan: withRoom(plan, floor, room, null) }))}
        >
          Suggested furniture
        </Button>
        <Button
          size="sm"
          variant="outline"
          reason={items.length ? null : 'The room is empty'}
          onClick={() => (set({ piece: null }), commit({ plan: withRoom(plan, floor, room, []) }))}
        >
          Empty the room
        </Button>
      </div>
      <fieldset className="mt-4">
        <legend className="text-[14px] font-medium">Floor</legend>
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {FLOOR_FINISHES.map((x) => (
            <button
              key={x.id}
              type="button"
              aria-pressed={finish === x.id}
              aria-label={x.name}
              title={x.name}
              onClick={() => commit({ plan: withFloor(plan, floor, room, finish === x.id ? null : x.id) })}
              className="ctl h-8 w-8 rounded border-2 border-line aria-pressed:border-action"
              style={{ background: x.swatch }}
            />
          ))}
        </div>
        <p className="mt-1 text-[13px] text-muted">
          {finish ? FLOOR_FINISHES.find((x) => x.id === finish)?.name : 'Follows the look of the house.'}
        </p>
      </fieldset>

      <h3 className="mt-5 text-[15px] font-semibold">Add to the {room.name.toLowerCase()}</h3>
      <input
        type="search"
        value={find}
        onChange={(e) => setFind(e.target.value)}
        placeholder="Find a piece"
        aria-label="Find a piece of furniture"
        className="ctl mt-2 h-9 w-full rounded border border-line-strong bg-surface px-3 text-[14px]"
      />
      {!find && (
        <div role="group" aria-label="Kind of furniture" className="mt-2 flex flex-wrap gap-1">
          {CATEGORIES.map((c) => (
            <button
              key={c}
              type="button"
              aria-pressed={shown === c}
              onClick={() => setCat(c)}
              className="ctl rounded px-2 py-1 text-[13px] hover:bg-sunken aria-pressed:bg-tint aria-pressed:font-medium"
            >
              {c}
            </button>
          ))}
        </div>
      )}
      {items.length >= MOST && (
        <Notice tone="info" className="mt-2">
          This room is full. Remove a piece to add another.
        </Notice>
      )}
      <ul className="mt-2 grid grid-cols-3 gap-2">
        {list.map((i) => (
          <li key={i.id}>
            <button
              type="button"
              disabled={items.length >= MOST}
              onClick={() => {
                keep(addPiece(plan, floor, room, i.id));
                set({
                  note: `${i.name} added to the ${room.name.toLowerCase()}. Drag it where you want it.`,
                });
                onAdded?.();
              }}
              className="ctl h-full w-full rounded-md border border-line bg-surface p-1.5 text-left hover:border-action disabled:opacity-50"
            >
              <span className="block rounded-sm bg-[#eef3f6]">
                <Thumb item={i} />
              </span>
              <span className="mt-1 block text-[12px] leading-tight">{i.name}</span>
              <span className="num block text-[11px] text-muted">
                {len(i.size[0], units)} × {len(i.size[1], units)}
              </span>
            </button>
          </li>
        ))}
      </ul>
      {list.length === 0 && <p className="mt-2 text-[14px] text-muted">No piece is called that.</p>}
    </div>
  );
}

/** The picked piece, on the drawing itself, so it works on a phone and beside either view. */
export function PieceBar({ plan, className }: { plan: HousePlan; className?: string }) {
  const { piece } = useHouse();
  const p = piece && pieceAt(plan, piece);
  if (!piece || !p) return null;
  const bad = problemOf(plan, piece);
  const room = roomOf(plan.floors[piece.level], piece.room)!;
  return (
    <div
      role="group"
      aria-label="Picked piece"
      className={cx(
        'absolute left-1/2 z-10 flex max-w-[94%] -translate-x-1/2 items-center gap-0.5 rounded bg-surface py-1 pr-1 pl-3 shadow-[var(--shadow-pop)]',
        className,
      )}
    >
      <p className="mr-2 min-w-0 leading-tight">
        <span className="block truncate text-[13px] font-medium">{itemOf(p.k)?.name}</span>
        <span className={cx('block truncate text-[12px]', bad ? 'text-warn-ink' : 'text-muted')}>
          {bad ?? room.name}
        </span>
      </p>
      <IconButton
        icon="rotate"
        label="Turn a quarter"
        shortcut="R"
        onClick={() => keep(turnPiece(plan, piece))}
      />
      <IconButton icon="copy" label="Add another" onClick={() => keep(copyPiece(plan, piece))} />
      <IconButton icon="trash" label="Remove" shortcut="Del" onClick={() => keep(removePiece(plan, piece))} />
      <IconButton icon="close" label="Done" onClick={() => useHouse.getState().set({ piece: null })} />
    </div>
  );
}
