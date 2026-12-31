import { useMemo } from 'react';
import { generate } from '@/engine/layout';
import type { ParamPatch } from '@/engine/checks';
import type { Params } from '@/engine/types';
import { applyPatch } from '@/lib/patch';
import { applyFix } from '@/state/actions';
import { Button } from '@/components/ui/controls';
import { t } from '@/i18n';

/** Try likely parameter changes and offer the three that yield the most plots. */
export function NoPlots({ params }: { params: Params }) {
  const fixes = useMemo(() => {
    const tries: { label: string; patch: ParamPatch }[] = [
      { label: 'Shorten blocks to 90 m', patch: { plots: { blockLen: 90 } } },
      { label: 'Set plot depth to 45 ft', patch: { plots: { depthFt: 45 } } },
      {
        label: 'Turn on all plot sizes',
        patch: {
          plots: {
            sizes: params.plots.sizes.map((s) => ({ ...s, on: true, weight: Math.max(1, s.weight) })),
          },
        },
      },
      { label: 'Remove the boundary road', patch: { roads: { boundary: 0 } } },
      { label: 'Narrow roads to 9 m', patch: { roads: { frontage: 9, spine: 9 } } },
      { label: 'Allow plots from 50 m²', patch: { plots: { minPlotM2: 50, minWidth: 0 } } },
      { label: 'Set open space to 10%', patch: { open: { total: 10, park: 10, util: 0, social: 0 } } },
    ];
    return tries
      .map((f) => ({ ...f, plots: generate(applyPatch(params, f.patch)).plots.length }))
      .filter((f) => f.plots > 0)
      .sort((a, b) => b.plots - a.plots)
      .slice(0, 3);
  }, [params]);
  return (
    <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-4">
      <div className="pointer-events-auto max-w-sm rounded-lg bg-surface p-5 shadow-[var(--shadow-pop)]">
        <h3 className="text-[18px] font-semibold">{t('empty.noPlots.title')}</h3>
        <p className="mt-1 text-[14px] text-muted">{t('empty.noPlots.body')}</p>
        <div className="mt-3 flex flex-col gap-1.5">
          {fixes.map((f) => (
            <Button
              key={f.label}
              variant="outline"
              className="justify-between"
              onClick={() => applyFix(f.patch, f.label)}
            >
              <span>{f.label}</span>
              <span className="num text-muted">{f.plots} plots</span>
            </Button>
          ))}
          {!fixes.length && (
            <p className="text-[14px] text-muted">
              None of the usual changes help. Try a larger site in Settings, Site.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
