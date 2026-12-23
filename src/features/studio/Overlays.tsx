import { useState } from 'react';
import { Button, cx, IconButton } from '@/components/ui/controls';
import type { IconName } from '@/components/ui/Icon';
import type { Pt } from '@/engine/geometry';
import { useMobile } from '@/lib/useMedia';
import { useUi, type Tool } from '@/state/ui';
import { BAND_LEGEND } from './style';

// Reserved places on the drawing: top left layers, top centre drawing help, top right north and tools,
// bottom left legend and scale, bottom right coordinates.
const plate = 'rounded bg-surface shadow-[var(--shadow-pop)]';

export function NorthArrow({ offset }: { offset: number }) {
  return (
    <div
      className="pointer-events-none absolute top-3 right-3 flex h-12 w-11 items-center justify-center"
      role="img"
      aria-label={`North, ${offset}° from the top of the drawing`}
    >
      <svg width="40" height="48" viewBox="-20 -26 40 50" style={{ transform: `rotate(${-offset}deg)` }}>
        <path
          d="M0 -10 7 16 0 10 -7 16z"
          fill="var(--paper)"
          stroke="var(--ink)"
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
        <path d="M0 -10 0 10 -7 16z" fill="var(--ink)" />
        <text y="-14" textAnchor="middle" fontSize="12" fontWeight="600" fill="var(--ink)">
          N
        </text>
      </svg>
    </div>
  );
}

const NICE = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000];
export function ScaleBar({ s }: { s: number }) {
  const m = NICE.find((n) => n >= (110 / s) * 0.6) ?? 1000;
  const px = m * s;
  return (
    <div
      className="pointer-events-none absolute bottom-3 left-3 flex items-center gap-2 rounded-sm bg-label px-2 py-1"
      role="img"
      aria-label={`Scale bar, ${m} metres`}
    >
      <svg width={px + 2} height="8">
        {[0, 1, 2, 3].map((i) => (
          <rect
            key={i}
            x={1 + (i * px) / 4}
            y="2"
            width={px / 4}
            height="4"
            fill={i % 2 ? 'var(--paper)' : 'var(--ink)'}
            stroke="var(--ink)"
            strokeWidth="0.75"
          />
        ))}
      </svg>
      <span className="num text-[12px]">{m} m</span>
    </div>
  );
}

export function Coords({ p }: { p: Pt | null }) {
  if (!p) return null;
  return (
    <div className="code pointer-events-none absolute right-3 bottom-3 rounded-sm bg-label px-2 py-1 text-[12px] max-lg:hidden">
      {p.x.toFixed(1)}, {p.y.toFixed(1)} m
    </div>
  );
}

export function Legend() {
  const [open, setOpen] = useState(false);
  return (
    <div className="absolute bottom-11 left-3 max-md:hidden" onPointerDown={(e) => e.stopPropagation()}>
      {open && (
        <ul className={cx(plate, 'mb-2 space-y-1.5 p-3 text-[13px]')}>
          <li className="label">Plot size, sq yd</li>
          {BAND_LEGEND.map((b) => (
            <li key={b.label} className="flex items-center gap-2">
              <i
                aria-hidden
                className="h-3 w-4 rounded-[2px] border"
                style={{
                  borderColor: `color-mix(in srgb, ${b.color} 55%, var(--ink))`,
                  background: `color-mix(in srgb, ${b.color} 34%, var(--paper))`,
                }}
              />
              {b.label}
            </li>
          ))}
          <li className="flex items-center gap-2">
            <svg width="16" height="12" aria-hidden>
              <rect width="16" height="12" fill="url(#hatch-mort)" stroke="var(--mortgage)" />
            </svg>
            Mortgaged to the authority
          </li>
          <li className="flex items-center gap-2">
            <svg width="16" height="12" aria-hidden>
              <rect
                width="16"
                height="12"
                fill="url(#hatch-buffer)"
                stroke="var(--buffer)"
                strokeDasharray="3 2"
              />
            </svg>
            Buffer, no plots
          </li>
        </ul>
      )}
      <Button size="sm" className={plate} aria-expanded={open} onClick={() => setOpen(!open)}>
        Legend
      </Button>
    </div>
  );
}

const TOOLS: { id: Tool; icon: IconName; label: string; key?: string }[] = [
  { id: 'select', icon: 'cursor', label: 'Select', key: 'V' },
  { id: 'lasso', icon: 'lasso', label: 'Lasso, or hold Shift and drag', key: 'L' },
  { id: 'parcel', icon: 'draw', label: 'Edit the site boundary' },
];

export function Toolbar({ onZoom, onFit }: { onZoom: (f: number) => void; onFit: () => void }) {
  const tool = useUi((s) => s.tool);
  const mobile = useMobile();
  return (
    <div
      className={cx(plate, 'absolute top-16 right-3 flex flex-col gap-0.5 p-1')}
      role="toolbar"
      aria-label="Drawing tools"
      onPointerDown={(e) => e.stopPropagation()}
    >
      {!mobile && (
        <>
          {TOOLS.map((x) => (
            <IconButton
              key={x.id}
              icon={x.icon}
              label={x.label}
              shortcut={x.key}
              pressed={tool === x.id}
              onClick={() => useUi.setState({ tool: tool === x.id && x.id !== 'select' ? 'select' : x.id })}
            />
          ))}
          <span className="mx-1 my-0.5 h-px bg-line" />
        </>
      )}
      <IconButton icon="zoomin" label="Zoom in" onClick={() => onZoom(1.3)} />
      <IconButton icon="zoomout" label="Zoom out" onClick={() => onZoom(1 / 1.3)} />
      <IconButton icon="fit" label="Fit the site" onClick={onFit} />
    </div>
  );
}

const HOW: Partial<Record<Tool, { text: string; min?: number }>> = {
  lake: { text: 'Tap around the lake’s full tank level.', min: 3 },
  nala: { text: 'Tap along the stream.', min: 2 },
  ht: { text: 'Tap along the power line.', min: 2 },
  rail: { text: 'Tap along the railway edge.', min: 2 },
  heritage: { text: 'Tap the monument.' },
  parcel: { text: 'Drag a corner to move it. Tap a midpoint to add one. Alt-click a corner to remove it.' },
  lasso: { text: 'Draw around the plots you want.' },
};

export function DrawBar({
  tool,
  count,
  onFinish,
  onCancel,
}: {
  tool: Tool;
  count: number;
  onFinish: () => void;
  onCancel: () => void;
}) {
  const h = HOW[tool];
  if (!h) return null;
  const short = h.min ? h.min - count : 0;
  return (
    <div
      role="status"
      onPointerDown={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
      className={cx(
        plate,
        'absolute top-3 left-1/2 z-20 flex w-max max-w-[calc(100%-120px)] -translate-x-1/2 flex-wrap items-center gap-x-3 gap-y-1 py-2 pr-2 pl-3 text-[14px] max-md:top-auto max-md:bottom-12 max-md:max-w-[calc(100%-24px)]',
      )}
    >
      <span>
        {h.text}
        {h.min && count > 0 && short > 0 ? ` ${short} more ${short === 1 ? 'point' : 'points'} needed.` : ''}
      </span>
      <span className="flex gap-1.5">
        <Button size="sm" onClick={onCancel}>
          {tool === 'parcel' ? 'Done' : 'Cancel'}
        </Button>
        {h.min && (
          <Button
            size="sm"
            variant="primary"
            reason={short > 0 ? `Add ${short} more ${short === 1 ? 'point' : 'points'}` : null}
            onClick={onFinish}
          >
            Finish
          </Button>
        )}
      </span>
    </div>
  );
}
