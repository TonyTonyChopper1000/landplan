// A still plan in theme colours, for pages, cards and comparisons.
import { memo } from 'react';
import { bbox, polyToPath, regionToPath } from '@/engine/geometry';
import { apartmentKpis } from '@/engine/towers';
import type { Layout } from '@/engine/types';
import { bandColor, OPEN_FILL } from '@/features/studio/style';

export const PlanFigure = memo(function PlanFigure({
  layout,
  emphasis = 'all',
  className,
  label,
}: {
  layout: Layout;
  emphasis?: 'all' | 'boundary' | 'roads' | 'plots';
  className?: string;
  label?: string;
}) {
  const b = bbox(layout.parcel);
  const pad = Math.max(b.x1 - b.x0, b.y1 - b.y0) * 0.03;
  const stroke = Math.max(b.x1 - b.x0, b.y1 - b.y0) / 700;
  const k = {
    boundary: { plots: 0.25, open: 0.35 },
    roads: { plots: 0.3, open: 1 },
    plots: { plots: 1, open: 0.45 },
    all: { plots: 1, open: 1 },
  }[emphasis];
  const towers = apartmentKpis(layout)?.list ?? [];
  const id = `h${Math.round(b.x1 * 10)}${layout.plots.length}`;
  return (
    <svg
      viewBox={`${b.x0 - pad} ${-b.y1 - pad} ${b.x1 - b.x0 + pad * 2} ${b.y1 - b.y0 + pad * 2}`}
      className={className}
      role="img"
      aria-label={label ?? `Site plan with ${layout.plots.length} plots`}
    >
      <defs>
        <pattern
          id={id}
          width={stroke * 7}
          height={stroke * 7}
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(-35)"
        >
          <line x1="0" y1="0" x2="0" y2={stroke * 7} stroke="var(--buffer)" strokeWidth={stroke} />
        </pattern>
      </defs>
      <path d={polyToPath(layout.parcel)} fill="var(--road)" />
      {layout.buffers.map((q) => (
        <path
          key={q.id}
          d={regionToPath(q.region)}
          fill={`url(#${id})`}
          stroke="var(--buffer)"
          strokeWidth={stroke}
          strokeDasharray={`${stroke * 4} ${stroke * 3}`}
        />
      ))}
      {layout.params.constraints.map((c) =>
        c.kind === 'lake' ? <path key={c.id} d={polyToPath(c.pts)} fill="var(--water)" /> : null,
      )}
      <g opacity={k.open}>
        {layout.open.map((o) => (
          <path key={o.id} d={regionToPath(o.region)} fill={OPEN_FILL[o.use]} fillRule="evenodd" />
        ))}
      </g>
      <g opacity={k.plots}>
        {layout.plots.map((p) => (
          <path
            key={p.no}
            d={regionToPath(p.region)}
            fill={`color-mix(in srgb, ${bandColor(p)} 45%, var(--paper))`}
            stroke={`color-mix(in srgb, ${bandColor(p)} 60%, var(--ink))`}
            strokeWidth={stroke * 0.8}
          />
        ))}
      </g>
      {towers.map((t) => (
        <rect
          key={t.id}
          x={t.centre.x - t.w / 2}
          y={-t.centre.y - t.d / 2}
          width={t.w}
          height={t.d}
          transform={`rotate(${-t.theta} ${t.centre.x} ${-t.centre.y})`}
          fill="var(--ink)"
          fillOpacity={0.75}
        />
      ))}
      <path
        d={polyToPath(layout.parcel)}
        fill="none"
        stroke={emphasis === 'boundary' ? 'var(--accent)' : 'var(--ink)'}
        strokeWidth={stroke * (emphasis === 'boundary' ? 4 : 2)}
        strokeLinejoin="round"
      />
    </svg>
  );
});
