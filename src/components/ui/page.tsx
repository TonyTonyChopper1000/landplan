// Layout pieces shared by every report-like workspace: a page, plain sections, facts and tables.
import type { ReactNode } from 'react';
import { cx } from './controls';

export function Page({
  title,
  lead,
  actions,
  children,
  wide,
}: {
  title: ReactNode;
  lead?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  wide?: boolean;
}) {
  return (
    <div className="h-full overflow-y-auto" data-scroll>
      <div
        className={cx('mx-auto px-4 pt-6 pb-16 md:px-8 md:pt-8', wide ? 'max-w-[1360px]' : 'max-w-[1160px]')}
      >
        <header className="flex flex-wrap items-start justify-between gap-x-6 gap-y-4">
          <div className="min-w-0">
            <h1 className="font-display text-[28px] leading-tight font-semibold break-words md:text-[32px]">
              {title}
            </h1>
            {lead && <div className="mt-2 max-w-[70ch] text-[15px] text-muted">{lead}</div>}
          </div>
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </header>
        <div className="mt-8 space-y-12">{children}</div>
      </div>
    </div>
  );
}

export function Section({
  title,
  note,
  actions,
  children,
  id,
  className,
}: {
  title: string;
  note?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  id?: string;
  className?: string;
}) {
  return (
    <section id={id} aria-label={title} className={cx('min-w-0 scroll-mt-6', className)}>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-[20px] font-semibold">{title}</h2>
          {note && <p className="mt-1 max-w-[70ch] text-[14px] text-muted">{note}</p>}
        </div>
        {actions}
      </div>
      {children}
    </section>
  );
}

export type Fact = { label: string; value: ReactNode; note?: ReactNode; tone?: 'pass' | 'fail' | 'action' };
/** Figures in rows of label and value. Big sets the size of the value, for the few that matter most. */
export function Facts({
  items,
  big,
  cols = 4,
}: {
  items: (Fact | null | false | undefined)[];
  big?: boolean;
  cols?: 2 | 3 | 4;
}) {
  return (
    <dl
      className={cx(
        'grid grid-cols-2 gap-x-6 gap-y-5',
        cols === 3 && 'md:grid-cols-3',
        cols === 4 && 'md:grid-cols-4',
      )}
    >
      {items
        .filter((x): x is Fact => !!x)
        .map((f) => (
          <div key={f.label} className="min-w-0">
            <dt className="text-[13px] text-muted">{f.label}</dt>
            <dd>
              <span
                className={cx(
                  'num block leading-tight font-semibold break-words',
                  big ? 'mt-1 text-[22px] md:text-[26px]' : 'mt-0.5 text-[17px]',
                  f.tone === 'pass' && 'text-pass-ink',
                  f.tone === 'fail' && 'text-fail-ink',
                  f.tone === 'action' && 'text-action-ink',
                )}
              >
                {f.value}
              </span>
              {f.note && <span className="mt-0.5 block text-[13px] text-muted">{f.note}</span>}
            </dd>
          </div>
        ))}
    </dl>
  );
}

/** Label on the left, value on the right, one per line. */
export function Lines({ rows, className }: { rows: [string, ReactNode][]; className?: string }) {
  return (
    <dl className={cx('text-[14px]', className)}>
      {rows.map(([k, v]) => (
        <div
          key={k}
          className="flex items-baseline justify-between gap-6 border-b border-line py-2 last:border-0"
        >
          <dt className="text-muted">{k}</dt>
          <dd className="num text-right font-medium">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

export type Col<T> = { head: string; cell: (r: T) => ReactNode; end?: boolean };
/** Plain table. Numbers sit on the right so the digits line up. */
export function DataTable<T>({
  caption,
  cols,
  rows,
  keyOf,
  foot,
  tall,
}: {
  caption: string;
  cols: Col<T>[];
  rows: T[];
  keyOf: (r: T, i: number) => string | number;
  foot?: ReactNode[];
  tall?: boolean;
}) {
  const side = (c: Col<T>) => (c.end ? 'text-right' : 'text-left');
  return (
    <div className={cx('overflow-auto', tall && 'max-h-80')} tabIndex={0} role="region" aria-label={caption}>
      <table className="num w-full text-[14px] whitespace-nowrap">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="border-b border-line-strong">
            {cols.map((c) => (
              <th
                key={c.head}
                scope="col"
                className={cx('sticky top-0 bg-ground py-2 pr-4 font-medium text-muted last:pr-0', side(c))}
              >
                {c.head}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={keyOf(r, i)} className="border-b border-line">
              {cols.map((c) => (
                <td key={c.head} className={cx('py-2 pr-4 last:pr-0', side(c))}>
                  {c.cell(r)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
        {foot && (
          <tfoot>
            <tr className="font-semibold">
              {foot.map((f, i) => (
                <td key={i} className={cx('py-2 pr-4 last:pr-0', side(cols[i]))}>
                  {f}
                </td>
              ))}
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  );
}

/** Horizontal bars with the value written beside each one. */
export function BarList({
  rows,
  color = 'var(--chart-1)',
  label,
}: {
  rows: { label: string; n: number; text?: string }[];
  color?: string;
  label: string;
}) {
  const max = Math.max(1, ...rows.map((r) => r.n));
  return (
    <ul aria-label={label} className="space-y-2">
      {rows.map((r) => (
        <li
          key={r.label}
          className="num grid grid-cols-[104px_minmax(0,1fr)_64px] items-center gap-3 text-[14px]"
        >
          <span className="truncate">{r.label}</span>
          <span
            aria-hidden
            className="h-2.5 rounded-sm"
            style={{ width: `${(r.n / max) * 100}%`, background: color, minWidth: r.n ? 3 : 0 }}
          />
          <span className="text-right">{r.text ?? r.n}</span>
        </li>
      ))}
    </ul>
  );
}

/** The data behind a chart, one press away. */
export function ShowData({
  children,
  label = 'Show the figures as a table',
}: {
  children: ReactNode;
  label?: string;
}) {
  return (
    <details className="mt-4 text-[14px]">
      <summary className="ctl w-fit cursor-pointer rounded py-1 text-action-ink underline-offset-4 hover:underline">
        {label}
      </summary>
      <div className="mt-2">{children}</div>
    </details>
  );
}
