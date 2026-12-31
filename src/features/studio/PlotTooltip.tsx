import { useProject } from '@/state/project';
import { useUi } from '@/state/ui';
import { plotPrice } from '@/engine/finance';
import type { Plot } from '@/engine/types';
import { area, facingName, money } from '@/lib/format';
import { len } from '@/house/drawing';

export function PlotTooltip({ plot, x, y, w }: { plot: Plot; x: number; y: number; w: number }) {
  const params = useProject((s) => s.params);
  const units = useUi((s) => s.units);
  return (
    <div
      className="num pointer-events-none absolute z-10 w-[212px] rounded bg-surface p-3 text-[13px] shadow-[var(--shadow-pop)]"
      style={{ left: x + 236 > w ? x - 228 : x + 16, top: Math.max(8, y - 20) }}
      role="tooltip"
    >
      <div className="text-[15px] font-semibold">Plot {plot.no}</div>
      <div className="mt-1 space-y-0.5 text-muted">
        <div>
          {len(plot.width, 'ft')} × {len(plot.depth, 'ft')}, {area(plot.area, units)}
        </div>
        <div>
          {facingName(plot.facing)} facing{plot.corner ? ', corner' : ''}
          {plot.irregular ? ', irregular' : ''}
          {plot.mortgaged ? ', mortgaged' : ''}
        </div>
        <div className="text-ink">{money(plotPrice(plot, params))}</div>
      </div>
    </div>
  );
}
