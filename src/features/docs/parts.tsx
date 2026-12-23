import type { ReactNode } from 'react';
import { cx } from '@/components/ui/controls';
import { Icon } from '@/components/ui/Icon';
import { link } from '@/router';

export function Fig({ src, alt, caption }: { src: string; alt: string; caption?: string }) {
  return (
    <figure className="my-7">
      <img
        src={`/docs/${src}.webp`}
        alt={alt}
        loading="lazy"
        width={1440}
        height={900}
        className="h-auto w-full rounded-lg border border-line"
      />
      {caption && <figcaption className="mt-2 text-[14px] text-muted">{caption}</figcaption>}
    </figure>
  );
}

export function Steps({ children }: { children: ReactNode }) {
  return <ol className="docs-steps my-4 space-y-2.5">{children}</ol>;
}

export function Kbd({ children }: { children: ReactNode }) {
  return (
    <kbd className="rounded border border-line-strong bg-surface px-1.5 py-0.5 text-[0.85em] whitespace-nowrap">
      {children}
    </kbd>
  );
}

export function A({ to, children }: { to: string; children: ReactNode }) {
  return (
    <a {...link(to)} className="text-action-ink underline underline-offset-3">
      {children}
    </a>
  );
}

export function Note({ children, tone = 'info' }: { children: ReactNode; tone?: 'info' | 'warn' }) {
  return (
    <div className="my-5 flex gap-3 rounded-lg bg-sunken px-4 py-3">
      <Icon
        name={tone === 'warn' ? 'alert' : 'info'}
        className={cx('mt-1 shrink-0', tone === 'warn' ? 'text-warn-ink' : 'text-info')}
      />
      <div className="min-w-0 [&>p]:!my-0">{children}</div>
    </div>
  );
}

/** A table on wide screens. On a phone each row stacks, so nothing scrolls sideways. */
export function T({ head, rows }: { head: string[]; rows: ReactNode[][] }) {
  return (
    <table className="my-5 w-full border-collapse text-[16px] max-sm:block">
      <thead className="max-sm:sr-only">
        <tr>
          {head.map((h) => (
            <th
              key={h}
              scope="col"
              className="border-b border-line-strong py-2 pr-4 text-left text-[14px] font-semibold"
            >
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody className="max-sm:block">
        {rows.map((r, i) => (
          <tr key={i} className="border-b border-line align-top max-sm:block max-sm:py-2.5">
            {r.map((c, j) => (
              <td
                key={j}
                className={cx(
                  'py-2.5 pr-4 last:pr-0 max-sm:block max-sm:py-0.5',
                  j === 0 && 'font-medium sm:min-w-[8.5rem]',
                )}
              >
                {c}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export type DocSection = { id: string; title: string; group: string; body: ReactNode };
