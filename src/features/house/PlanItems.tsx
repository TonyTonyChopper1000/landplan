// Draws the shared floor-drawing list with theme colours. The editor, the miniatures, the homepage and the viewer use it.
import { Fragment, memo } from 'react';
import type { Item } from '@/house/drawing';
import type { RoomKind } from '@/house/types';

const line = (stroke: string, width: number, extra = {}) => ({
  fill: 'none',
  stroke,
  strokeWidth: width,
  ...extra,
});
const STYLE: Record<string, React.SVGProps<SVGPathElement>> = {
  site: line('var(--ink)', 0.03, { strokeDasharray: '0.3 0.12' }),
  wall: { fill: 'var(--ink)' },
  rail: { fill: 'var(--paper)', stroke: 'var(--ink)', strokeWidth: 0.02 },
  'open-edge': line('var(--muted)', 0.02, { strokeDasharray: '0.2 0.12' }),
  window: { fill: 'var(--paper)', stroke: 'var(--ink)', strokeWidth: 0.02 },
  'window-line': line('var(--ink)', 0.02),
  door: line('var(--ink)', 0.05),
  tread: line('var(--muted)', 0.015),
  'stair-arrow': line('var(--ink)', 0.022),
  furniture: { fill: 'var(--paper)', fillOpacity: 0.72, stroke: 'var(--muted)', strokeWidth: 0.012 },
  'furniture-line': line('var(--muted)', 0.01),
  dim: line('var(--muted)', 0.015),
};
const n = (v: number) => v.toFixed(3);
export const pathOf = (pts: [number, number][], closed: boolean) =>
  pts.map(([x, y], k) => `${k ? 'L' : 'M'}${n(x)} ${n(-y)}`).join('') + (closed ? 'Z' : '');

export const PlanItems = memo(function PlanItems({ items, text = true }: { items: Item[]; text?: boolean }) {
  return (
    <>
      {items.map((i, k) => {
        if (i.t === 'poly') {
          if (i.style.startsWith('room-'))
            return (
              <path
                key={k}
                d={pathOf(i.pts, true)}
                fill={`var(--room-${i.style.slice(5) as RoomKind})`}
                data-room={i.id}
              />
            );
          return (
            <path
              key={k}
              d={pathOf(i.pts, i.closed)}
              {...(STYLE[i.style] ?? STYLE.door)}
              pointerEvents="none"
            />
          );
        }
        if (i.t === 'arc') {
          const p = (a: number) => `${n(i.cx + Math.cos(a) * i.r)} ${n(-(i.cy + Math.sin(a) * i.r))}`;
          return (
            <path
              key={k}
              d={`M${p(i.a0)}A${n(i.r)} ${n(i.r)} 0 0 0 ${p(i.a1)}`}
              {...line('var(--muted)', 0.018)}
              pointerEvents="none"
            />
          );
        }
        if (!text) return null;
        const quiet = i.style === 'dim-text' || i.style === 'room-dim';
        const named = i.style === 'room-name' || i.style === 'room-dim';
        const pw = i.s.length * i.size * (i.style === 'room-name' ? 0.56 : 0.5) + i.size * 0.5;
        return (
          <Fragment key={k}>
            {named && (
              // Names sit on a plate, so furniture behind them never cuts through the words.
              <rect
                x={n(i.x - pw / 2)}
                y={n(-i.y - i.size * 0.62)}
                width={n(pw)}
                height={n(i.size * 1.24)}
                rx={n(i.size * 0.25)}
                fill="var(--paper)"
                fillOpacity="0.82"
                transform={i.rot ? `rotate(${-i.rot} ${n(i.x)} ${n(-i.y)})` : undefined}
                pointerEvents="none"
              />
            )}
            <text
              x={n(i.x)}
              y={n(-i.y)}
              fontSize={n(i.size)}
              textAnchor={i.anchor}
              dominantBaseline="central"
              fontWeight={i.style === 'room-name' ? 650 : 450}
              fill={quiet ? 'var(--muted)' : 'var(--ink)'}
              transform={i.rot ? `rotate(${-i.rot} ${n(i.x)} ${n(-i.y)})` : undefined}
              pointerEvents="none"
              className="num select-none"
            >
              {i.s}
            </text>
          </Fragment>
        );
      })}
    </>
  );
});
