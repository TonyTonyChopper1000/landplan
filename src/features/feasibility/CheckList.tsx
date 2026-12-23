import { useMemo } from 'react';
import { Button, Badge, cx } from '@/components/ui/controls';
import { Icon } from '@/components/ui/Icon';
import type { Check, CheckStatus, Fix } from '@/engine/checks';
import { applyPatch } from '@/lib/patch';
import { applyFix } from '@/state/actions';
import { computeCached, useDerived } from '@/state/derived';
import { useProject } from '@/state/project';
import { useUi } from '@/state/ui';
import { StatusChip } from './StatusChip';

export const needsWork = (c: Check) => c.status === 'fail' || c.status === 'warn' || c.status === 'conflict';

export function focusCheck(c: Check) {
  if (!c.highlight) return;
  useUi.setState({ highlight: { checkId: c.id, h: c.highlight }, tab: 'studio' });
}

const affects = (c: Check) => {
  const h = c.highlight;
  const n = (k: number | undefined, one: string, many: string) => (k ? `${k} ${k === 1 ? one : many}` : '');
  return h
    ? [
        n(h.plots?.length, 'plot', 'plots'),
        n(h.runs?.length, 'road', 'roads'),
        n(h.open?.length, 'open space', 'open spaces'),
        n(h.buffers?.length, 'buffer', 'buffers'),
      ]
        .filter(Boolean)
        .join(', ')
    : '';
};

/** Runs the fix on a copy of the layout and says what would change, before anything is applied. */
function FixPreview({ c, f }: { c: Check; f: Fix }) {
  const params = useProject((s) => s.params);
  const now = useDerived((s) => s.layout);
  const line = useMemo(() => {
    const d = computeCached(applyPatch(params, f.patch));
    if (!d.layout || !now) return 'This would leave no layout.';
    const dp = d.layout.plots.length - now.plots.length;
    const st = d.checks.find((x) => x.id === c.id)?.status;
    const other = d.tally.failing;
    return `${st === 'pass' ? 'This check passes' : st === 'fail' ? 'This check still fails' : 'This check changes'}, ${dp === 0 ? 'the plot count stays the same' : `${Math.abs(dp)} ${dp > 0 ? 'more' : 'fewer'} plots`}, ${other} ${other === 1 ? 'check fails' : 'checks fail'} in total.`;
  }, [params, f, c.id, now]);
  return (
    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
      <Button size="sm" variant="outline" onClick={() => applyFix(f.patch, f.label)}>
        {f.label}
      </Button>
      <span className="text-[13px] text-muted">{line}</span>
    </div>
  );
}

export function CheckRow({ c, brief }: { c: Check; brief?: boolean }) {
  const active = useUi((s) => s.highlight?.checkId === c.id);
  const where = affects(c);
  const next = needsWork(c);
  if (brief)
    return (
      <li className="flex items-start justify-between gap-3 border-b border-line py-2.5">
        <span className="min-w-0">
          <span className="block text-[15px]">{c.title}</span>
          <span className="num block text-[13px] text-muted">
            {c.actual === '—'
              ? c.note || 'No measurement for this layout'
              : `${c.actual}, needs ${c.required}`}
          </span>
        </span>
        {where && (
          <Button
            size="sm"
            className="-mr-2 text-action-ink"
            onClick={() => focusCheck(c)}
            aria-label={`Show ${where} on the plan`}
          >
            Show
          </Button>
        )}
      </li>
    );
  return (
    <li
      className={cx(
        'grid gap-x-6 gap-y-2 border-b border-line py-4 md:grid-cols-[150px_minmax(0,1fr)_auto]',
        active && 'bg-tint',
      )}
    >
      <div>
        <StatusChip status={c.status} />
      </div>
      <div className="min-w-0">
        <h4 className="text-[16px] font-medium">{c.title}</h4>
        <dl className="num mt-1 flex flex-wrap gap-x-6 gap-y-0.5 text-[14px]">
          <div className="flex gap-1.5">
            <dt className="text-muted">Measured</dt>
            <dd>{c.actual === '—' ? 'Not measured' : c.actual}</dd>
          </div>
          <div className="flex gap-1.5">
            <dt className="text-muted">Required</dt>
            <dd>{c.required === '—' ? 'No value in the rule pack' : c.required}</dd>
          </div>
          {next && where && (
            <div className="flex gap-1.5">
              <dt className="text-muted">Affects</dt>
              <dd>{where}</dd>
            </div>
          )}
        </dl>
        {c.note && <p className="mt-1 max-w-[70ch] text-[14px] text-muted">{c.note}</p>}
        <p className="mt-1 flex flex-wrap items-center gap-x-3 text-[13px] text-muted">
          <span>Source</span>
          {c.ruleIds.map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => useUi.setState({ tab: 'regulations' })}
              title="Open in Regulations"
              className="code text-action-ink underline-offset-4 hover:underline"
            >
              {r.replace(':LRS', ' (LRS)')}
            </button>
          ))}
          {c.verify && <Badge tone="warn">Verify the source</Badge>}
        </p>
        {c.fixes?.map((f) => (
          <FixPreview key={f.label} c={c} f={f} />
        ))}
      </div>
      {next && where ? (
        <Button size="sm" variant="outline" onClick={() => focusCheck(c)} className="justify-self-start">
          <Icon name="target" size={16} /> Show on plan
        </Button>
      ) : c.status === 'conflict' ? (
        <Button
          size="sm"
          variant="outline"
          onClick={() => useUi.setState({ tab: 'regulations' })}
          className="justify-self-start"
        >
          Choose a rule
        </Button>
      ) : null}
    </li>
  );
}

const GROUPS: { title: string; note?: string; of: CheckStatus[]; open: boolean }[] = [
  { title: 'Fix these', of: ['fail', 'warn'], open: true },
  {
    title: 'Settle these conflicts',
    note: 'Two sources give different values. Nothing is assumed until you choose one.',
    of: ['conflict'],
    open: true,
  },
  {
    title: 'Not checked',
    note: 'There is no rule on file to check these against, so they are neither passed nor failed.',
    of: ['not-checked'],
    open: true,
  },
  { title: 'Overridden by you', of: ['overridden'], open: true },
  { title: 'Passing', of: ['pass'], open: false },
  { title: 'Not applicable here', of: ['na'], open: false },
];

export function CheckList({ checks }: { checks: Check[] }) {
  return (
    <div className="space-y-8">
      {GROUPS.map((g) => {
        const list = checks.filter((c) => g.of.includes(c.status));
        if (!list.length) return null;
        return (
          <details key={g.title} open={g.open} className="group">
            <summary className="ctl flex cursor-pointer list-none items-center gap-2 border-b border-line-strong pb-2 [&::-webkit-details-marker]:hidden">
              <Icon
                name="chevron"
                size={18}
                className="text-muted transition-transform duration-150 group-open:rotate-90"
              />
              <h3 className="text-[17px] font-semibold">{g.title}</h3>
              <span className="num text-[15px] text-muted">{list.length}</span>
            </summary>
            {g.note && <p className="mt-2 max-w-[70ch] text-[14px] text-muted">{g.note}</p>}
            <ul>
              {list.map((c) => (
                <CheckRow key={c.id} c={c} />
              ))}
            </ul>
          </details>
        );
      })}
    </div>
  );
}
