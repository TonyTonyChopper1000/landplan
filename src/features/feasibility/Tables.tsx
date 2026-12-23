import { BarList, DataTable } from '@/components/ui/page';
import { SQYD } from '@/engine/geometry';
import { DIRS, type Layout } from '@/engine/types';
import { area as fmtArea, facingName, fmtInt } from '@/lib/format';
import { useUi } from '@/state/ui';

const metre = (n: number | null | undefined) => (n === null || n === undefined ? 'Not set' : `${n} m`);

export function RoadRuns({ layout }: { layout: Layout }) {
  return (
    <DataTable
      tall
      caption="Roads"
      rows={layout.roadRuns}
      keyOf={(r) => r.id}
      cols={[
        { head: 'Road', cell: (r) => r.id },
        { head: 'Type', cell: (r) => r.axis[0].toUpperCase() + r.axis.slice(1) },
        { head: 'Length', end: true, cell: (r) => `${r.length.toFixed(1)} m` },
        {
          head: 'Width',
          end: true,
          cell: (r) => {
            const bad = r.requiredRow !== null && r.width + 0.01 < r.requiredRow;
            return (
              <span
                className={bad ? 'font-semibold text-fail-ink' : ''}
              >{`${r.width.toFixed(1)} m${bad ? ', too narrow' : ''}`}</span>
            );
          },
        },
        { head: 'Required', end: true, cell: (r) => metre(r.requiredRow) },
        { head: 'Splay', end: true, cell: (r) => metre(r.splay) },
        { head: 'Carriageway', cell: (r) => r.carriageway },
      ]}
    />
  );
}

export function AreaStatement({ layout }: { layout: Layout }) {
  const units = useUi((s) => s.units);
  const sum = layout.areaLines.reduce((s, l) => s + l.m2, 0);
  const share = (n: number) => `${((n / layout.gross) * 100).toFixed(2)}%`;
  return (
    <>
      <DataTable
        caption="Area statement"
        rows={layout.areaLines}
        keyOf={(l) => l.key}
        cols={[
          { head: 'Use', cell: (l) => l.label },
          ...(units === 'm2'
            ? []
            : [{ head: 'Area', end: true, cell: (l: Layout['areaLines'][number]) => fmtArea(l.m2, units) }]),
          { head: 'm²', end: true, cell: (l) => fmtInt(l.m2) },
          { head: 'Share of site', end: true, cell: (l) => share(l.m2) },
        ]}
        foot={[
          'Whole site',
          ...(units === 'm2' ? [] : [fmtArea(layout.gross, units)]),
          fmtInt(sum),
          share(sum),
        ]}
      />
      {layout.netLayout !== layout.gross && (
        <p className="num mt-2 text-[14px] text-muted">
          {fmtInt(layout.netLayout)} m² remains after land given up for the master-plan road.
        </p>
      )}
    </>
  );
}

export function PlotMix({ layout }: { layout: Layout }) {
  const bySize = new Map<number, { n: number; a: number }>();
  for (const p of layout.plots) {
    const e = bySize.get(p.sizeSqYd) ?? { n: 0, a: 0 };
    e.n++;
    e.a += p.area;
    bySize.set(p.sizeSqYd, e);
  }
  if (!layout.plots.length) return <p className="text-muted">No plots in this layout.</p>;
  return (
    <div className="grid gap-x-12 gap-y-8 md:grid-cols-2">
      <DataTable
        caption="Plots by size"
        rows={[...bySize.entries()].sort((a, b) => a[0] - b[0])}
        keyOf={(r) => r[0]}
        cols={[
          { head: 'Size', cell: ([s]) => `${s} sq yd` },
          { head: 'Plots', end: true, cell: ([, e]) => e.n },
          { head: 'Actual area, sq yd', end: true, cell: ([, e]) => fmtInt(e.a / SQYD) },
        ]}
      />
      <div>
        <h3 className="mb-3 text-[15px] font-semibold">Plots by facing</h3>
        <BarList
          label="Plots by facing"
          rows={DIRS.map((d) => ({
            label: facingName(d),
            n: layout.plots.filter((p) => p.facing === d).length,
          })).filter((r) => r.n)}
        />
      </div>
    </div>
  );
}
