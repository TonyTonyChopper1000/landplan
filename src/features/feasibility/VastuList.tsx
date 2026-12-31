import { useMemo } from 'react';
import { Badge, Button } from '@/components/ui/controls';
import { Icon } from '@/components/ui/Icon';
import type { Layout } from '@/engine/types';
import { VASTU_SOURCES, favouredFacing, vastuSite, type VastuItem } from '@/rules/vastu';
import { applyFix } from '@/state/actions';
import { useUi } from '@/state/ui';

const ORDER = { 'not-met': 0, met: 1, na: 2 };
const show = (v: VastuItem) =>
  useUi.setState({
    highlight: { checkId: `vastu-${v.id}`, h: { plots: v.plots, open: v.open } },
    tab: 'studio',
  });

export function VastuList({ layout }: { layout: Layout }) {
  const items = useMemo(
    () => [...vastuSite(layout)].sort((a, b) => ORDER[a.status] - ORDER[b.status]),
    [layout],
  );
  const met = items.filter((v) => v.status === 'met').length;
  const not = items.filter((v) => v.status === 'not-met');
  return (
    <>
      <p className="num text-[15px]">
        {met} met, {not.length} not met.{' '}
        {layout.plots.length > 0 &&
          `${Math.round(favouredFacing(layout) * 100)}% of plots face north, north-east or east.`}
      </p>
      {not.some((v) => v.fix) && (
        <Button
          size="sm"
          variant="outline"
          className="mt-3"
          onClick={() => applyFix({ open: { placement: 'vastu' } }, 'Parks placed by Vastu')}
        >
          Place parks by Vastu
        </Button>
      )}
      <ul className="mt-3 border-t border-line-strong">
        {items.map((v) => (
          <li
            key={v.id}
            className="grid gap-x-6 gap-y-1 border-b border-line py-3 md:grid-cols-[150px_minmax(0,1fr)_auto]"
          >
            <div>
              <Badge
                tone={v.status === 'met' ? 'green' : v.status === 'not-met' ? 'warn' : 'dim'}
                icon={v.status === 'met' ? 'check' : 'info'}
              >
                {v.status === 'met' ? 'Met' : v.status === 'not-met' ? 'Not met' : 'Not applicable'}
              </Badge>
            </div>
            <div className="min-w-0">
              <h3 className="text-[16px] font-medium">{v.title}</h3>
              <p className="num text-[14px]">{v.actual}</p>
              <p className="text-[14px] text-muted">{v.why}</p>
            </div>
            {v.status === 'not-met' && !!(v.plots?.length || v.open?.length) && (
              <Button size="sm" variant="outline" className="justify-self-start" onClick={() => show(v)}>
                Show on plan
              </Button>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}

export function VastuSources() {
  return (
    <div>
      <h3 className="text-[15px] font-semibold">Vastu, custom and not law</h3>
      <p className="mt-1 max-w-[70ch] text-[14px] text-muted">
        Practices differ between consultants. These pages were read through search results, not opened in
        full, so confirm with the Vastu consultant you work with.
      </p>
      <ul className="mt-1 !list-none !pl-0">
        {VASTU_SOURCES.map((s) => (
          <li key={s.url} className="!my-0 border-b border-line py-3 text-[14px]">
            <a
              href={s.url}
              target="_blank"
              rel="noreferrer noopener"
              className="inline-flex max-w-full items-start gap-1.5 text-[15px] font-medium text-action-ink underline underline-offset-3"
            >
              <Icon name="link" size={16} className="mt-1 shrink-0" />
              <span className="min-w-0">{s.name}</span>
            </a>
            <p className="!mt-1 !mb-0 text-muted">
              {s.says}.{s.local ? ' Telugu source.' : ''}
            </p>
          </li>
        ))}
      </ul>
    </div>
  );
}
