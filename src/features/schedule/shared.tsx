// Parts both schedules use: the title bar, row height choice, price editing, and what to remember while away.
import { useEffect, useState, type ReactNode, type RefObject } from 'react';
import { Button, cx, IconButton, Segmented } from '@/components/ui/controls';
import { Icon } from '@/components/ui/Icon';
import { MenuButton } from '@/components/ui/overlays';
import type { PlotStatus } from '@/engine/types';
import { rupees } from '@/lib/format';

/** Filters, grouping and scroll position, kept while another view is open so coming back lands in the same place. */
const kept = new Map<string, unknown>();
export function useKept<T>(key: string, initial: T): [T, (v: T | ((p: T) => T)) => void] {
  const [v, setV] = useState<T>(() => (kept.has(key) ? (kept.get(key) as T) : initial));
  useEffect(() => void kept.set(key, v), [key, v]);
  return [v, setV];
}
export function useKeptScroll(key: string, ref: RefObject<HTMLDivElement | null>) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const at = kept.get(key);
    if (typeof at === 'number') requestAnimationFrame(() => (el.scrollTop = at));
    const save = () => kept.set(key, el.scrollTop);
    el.addEventListener('scroll', save, { passive: true });
    return () => el.removeEventListener('scroll', save);
  }, [key, ref]);
}

export type Density = 'comfortable' | 'compact';
export const rowHeight = (d: Density) => (d === 'compact' ? 34 : 44);

export const STATUS_DOT: Record<string, string> = {
  Available: 'var(--st-available)',
  Booked: 'var(--st-booked)',
  Sold: 'var(--st-sold)',
  Held: 'var(--st-held)',
  Mortgaged: 'var(--st-mortgaged)',
};
export function StatusText({ s }: { s: PlotStatus }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <i aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: STATUS_DOT[s] }} />
      {s}
    </span>
  );
}

export function PriceCell({
  price,
  own,
  label,
  onSave,
}: {
  price: number;
  own: boolean;
  label: string;
  onSave: (v: number) => void;
}) {
  const [edit, setEdit] = useState(false);
  if (!edit)
    return (
      <button
        type="button"
        onClick={(e) => (e.stopPropagation(), setEdit(true))}
        aria-label={`${label}, ${rupees(price)}${own ? ', set by you' : ''}. Change it.`}
        title={own ? 'Set by you. Clear it to use the worked-out price.' : 'Set a price for this one'}
        className="w-full rounded-sm px-1 text-right underline-offset-4 hover:underline"
      >
        {own && <Icon name="edit" size={13} className="mr-1 inline text-muted" />}
        {rupees(price)}
      </button>
    );
  return (
    <input
      autoFocus
      type="number"
      defaultValue={Math.round(price)}
      aria-label={label}
      onClick={(e) => e.stopPropagation()}
      className="num h-8 w-full rounded border border-action bg-surface px-1.5 text-right"
      onBlur={(e) => {
        onSave(Number(e.target.value));
        setEdit(false);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur();
        if (e.key === 'Escape') setEdit(false);
      }}
    />
  );
}

export function ScheduleBar<G extends string>({
  title,
  count,
  q,
  onQ,
  find,
  group,
  groups,
  onGroup,
  density,
  onDensity,
  active,
  onClear,
  onExport,
  children,
}: {
  title: string;
  count: ReactNode;
  q: string;
  onQ: (v: string) => void;
  find: string;
  group: G;
  groups: { value: G; label: string }[];
  onGroup: (g: G) => void;
  density: Density;
  onDensity: (d: Density) => void;
  active: number;
  onClear: () => void;
  onExport: (k: 'xlsx' | 'csv') => void;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="border-b border-line bg-ground px-4 pt-5 pb-3 md:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="font-display text-[24px] leading-tight font-semibold md:text-[28px]">{title}</h1>
          <p className="num mt-1 text-[14px] text-muted" role="status">
            {count}
          </p>
        </div>
        <MenuButton
          label="Export schedule"
          items={[
            {
              label: 'Excel workbook',
              hint: 'XLSX, with the area statement',
              icon: 'table',
              onSelect: () => onExport('xlsx'),
            },
            { label: 'Plain text table', hint: 'CSV', icon: 'file', onSelect: () => onExport('csv') },
          ]}
        >
          <Button variant="outline">
            <Icon name="download" /> Export
          </Button>
        </MenuButton>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <label className="ctl flex h-9 min-w-0 flex-1 items-center gap-2 rounded border border-line-strong bg-surface px-2.5 focus-within:outline-2 focus-within:outline-focus md:max-w-52">
          <Icon name="search" size={16} className="text-muted" />
          <input
            type="search"
            value={q}
            onChange={(e) => onQ(e.target.value)}
            placeholder={find}
            aria-label={find}
            className="w-full min-w-0 bg-transparent text-[14px] outline-none"
          />
        </label>
        <Button variant="outline" className="md:hidden" aria-expanded={open} onClick={() => setOpen(!open)}>
          Filters{active ? ` (${active})` : ''}
        </Button>
        <div className={cx('contents', !open && 'max-md:hidden')}>
          {children}
          {active > 0 && (
            <Button className="text-action-ink" onClick={onClear}>
              Clear {active === 1 ? 'filter' : `${active} filters`}
            </Button>
          )}
          <span className="ml-auto text-[14px] text-muted max-xl:hidden">Group by</span>
          <Segmented
            size="sm"
            className="max-md:w-full"
            label="Group by"
            value={group}
            onChange={onGroup}
            options={groups}
          />
          <IconButton
            icon="list"
            label={density === 'compact' ? 'Use taller rows' : 'Use shorter rows'}
            pressed={density === 'compact'}
            onClick={() => onDensity(density === 'compact' ? 'comfortable' : 'compact')}
          />
        </div>
      </div>
    </div>
  );
}
