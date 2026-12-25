// "You are here": the drawn floor plan beside every 3D view, with your position, the way you face, and exactly what
// is in sight, so the model can be checked against the plan as you move.
import { useEffect, useMemo, useRef, type RefObject } from 'react';
import { cx, IconButton } from '@/components/ui/controls';
import type { Pt } from '@/engine/geometry';
import { floorDrawing, len } from '@/house/drawing';
import { clearBox, d, roomOf, w } from '@/house/geom';
import { Sight } from '@/house/nav';
import type { HousePlan, HouseSite } from '@/house/types';
import { PlanItems } from './PlanItems';
import { useHouse } from './store';

export type Here = { x: number; y: number; level: number; yaw: number; fov: number };

export function planFrame(plan: HousePlan) {
  const f = plan.footprint;
  const m = 0.9;
  return { x: f.x0 - m, y: -(f.y1 + m), w: w(f) + m * 2, h: d(f) + m * 2 };
}
/** The eye, kept on the drawing when the camera is further out than the paper. */
export function onPaper(plan: HousePlan, p: Here): Pt {
  const v = planFrame(plan);
  return {
    x: Math.min(v.x + v.w - 0.35, Math.max(v.x + 0.35, p.x)),
    y: Math.min(-v.y - 0.35, Math.max(-(v.y + v.h) + 0.35, p.y)),
  };
}

export function MiniPlan({
  plan,
  site,
  here,
  room,
  onJump,
}: {
  plan: HousePlan;
  site: HouseSite;
  here: RefObject<Here>;
  /** Room you are in or have picked. */
  room?: string | null;
  onJump: (level: number, p: Pt) => void;
}) {
  const { mini, floor, units, set } = useHouse();
  const half = mini === 'half';
  const items = useMemo(
    () => floorDrawing(plan, site, floor, { units, dimensions: false, labels: half, site: false }),
    [plan, site, floor, units, half],
  );
  const sight = useMemo(() => new Sight(plan), [plan]);
  const cone = useRef<SVGPathElement>(null);
  const dot = useRef<SVGGElement>(null);
  const v = planFrame(plan);
  useEffect(() => {
    let id = 0;
    let was = '';
    const tick = () => {
      id = requestAnimationFrame(tick);
      const h = here.current;
      const key = `${h.x.toFixed(2)}|${h.y.toFixed(2)}|${h.yaw.toFixed(2)}|${h.level}`;
      if (key === was || !cone.current || !dot.current) return;
      was = key;
      const p = onPaper(plan, h);
      const on = h.level === floor;
      const F = plan.footprint;
      const inside = h.x > F.x0 && h.x < F.x1 && h.y > F.y0 && h.y < F.y1;
      const pts = inside
        ? sight.cone(h.level, h.x, h.y, h.yaw, h.fov, 14)
        : [0, 1, 2].map((i) =>
            i
              ? {
                  x: p.x + Math.cos(h.yaw + (i - 1.5) * h.fov) * 3.4,
                  y: p.y + Math.sin(h.yaw + (i - 1.5) * h.fov) * 3.4,
                }
              : p,
          );
      cone.current.setAttribute(
        'd',
        `M${pts.map((q) => `${q.x.toFixed(3)} ${(-q.y).toFixed(3)}`).join('L')}Z`,
      );
      cone.current.style.opacity = on ? '1' : '0';
      dot.current.setAttribute(
        'transform',
        `translate(${p.x.toFixed(3)} ${(-p.y).toFixed(3)}) rotate(${((-h.yaw * 180) / Math.PI).toFixed(1)})`,
      );
      dot.current.style.opacity = on ? '1' : '0.25';
    };
    tick();
    return () => cancelAnimationFrame(id);
  }, [here, plan, sight, floor]);
  if (mini === 'off')
    return (
      <div className="absolute right-3 bottom-16 z-10 rounded bg-surface p-1 shadow-[var(--shadow-pop)]">
        <IconButton icon="map" label="Show where I am on the plan" onClick={() => set({ mini: 'small' })} />
      </div>
    );
  const r = room ? roomOf(plan.floors[floor], room) : null;
  const c = r && clearBox(r, plan);
  const title = r ? r.name : plan.floors[floor].name;
  return (
    <section
      aria-label="Where you are on the plan"
      className={cx(
        'z-10 flex flex-col overflow-hidden bg-surface',
        half
          ? 'absolute inset-y-0 right-0 w-[44%] border-l border-line max-md:inset-x-0 max-md:top-auto max-md:h-[44%] max-md:w-full max-md:border-t max-md:border-l-0'
          : 'absolute right-3 bottom-16 w-[232px] rounded-md shadow-[var(--shadow-pop)] max-md:top-[104px] max-md:bottom-auto max-md:w-[148px]',
      )}
    >
      <header className="flex items-center gap-0.5 border-b border-line py-1 pr-1 pl-3">
        <p className="min-w-0 flex-1 leading-tight">
          <span className="block truncate text-[13px] font-medium">{title}</span>
          <span className="num block truncate text-[12px] text-muted">
            {r
              ? `${half ? `${plan.floors[floor].name}, ` : ''}${len(w(c!), units)} × ${len(d(c!), units)}`
              : 'You are here'}
          </span>
        </p>
        <IconButton
          icon={half ? 'shrink' : 'beside'}
          label={half ? 'Make the plan small' : 'Plan and 3D side by side'}
          onClick={() => set({ mini: half ? 'small' : 'half' })}
        />
        <IconButton icon="close" label="Hide the plan" onClick={() => set({ mini: 'off' })} />
      </header>
      <svg
        viewBox={`${v.x} ${v.y} ${v.w} ${v.h}`}
        className={cx('w-full cursor-pointer bg-paper', half ? 'min-h-0 flex-1 p-3' : 'max-h-[260px]')}
        role="img"
        aria-label={`${plan.floors[floor].name} plan with your position. Click a room to go there.`}
        onClick={(e) => {
          const m = e.currentTarget.getScreenCTM();
          if (!m) return;
          const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
          onJump(floor, { x: p.x, y: -p.y });
        }}
      >
        <PlanItems items={items} />
        {r && (
          <rect
            x={c!.x0}
            y={-c!.y1}
            width={w(c!)}
            height={d(c!)}
            fill="none"
            stroke="var(--action)"
            strokeWidth={half ? 0.07 : 0.11}
          />
        )}
        <path
          ref={cone}
          fill="var(--action)"
          fillOpacity="0.26"
          stroke="var(--action)"
          strokeWidth="0.03"
          strokeLinejoin="round"
        />
        <g ref={dot}>
          <circle
            r={half ? 0.24 : 0.36}
            fill="var(--action)"
            stroke="var(--paper)"
            strokeWidth={half ? 0.06 : 0.09}
          />
          <path
            d={half ? 'M0.14 0 L-0.09 -0.1 L-0.09 0.1Z' : 'M0.21 0 L-0.13 -0.15 L-0.13 0.15Z'}
            fill="var(--paper)"
          />
        </g>
      </svg>
    </section>
  );
}
/** Space the 3D view gives up when the plan stands beside it. */
export const besidePlan = 'md:right-[44%] max-md:bottom-[44%]';
