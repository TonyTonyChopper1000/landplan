import { useMemo } from 'react';
import { floorDrawing } from '@/house/drawing';
import type { HouseRecord } from '@/house/types';
import { PlanItems } from './PlanItems';

/** The floor plan as a drawing, street at the bottom. */
export function FlatPlan({
  house,
  floor,
  className,
  dimensions = true,
  labels = true,
  units = 'ft',
}: {
  house: HouseRecord;
  floor: number;
  className?: string;
  dimensions?: boolean;
  labels?: boolean;
  units?: 'ft' | 'm';
}) {
  const p = house.plan!;
  const items = useMemo(
    () => floorDrawing(p, house.site, floor, { units, dimensions, labels, site: false }),
    [p, house.site, floor, dimensions, labels, units],
  );
  const f = p.footprint;
  const l = dimensions ? 1.6 : 0.3;
  return (
    <svg
      viewBox={`${f.x0 - l} ${-f.y1 - 0.3} ${f.x1 - f.x0 + l + 0.3} ${f.y1 - f.y0 + 0.3 + l}`}
      className={className}
      role="img"
      aria-label={`${p.floors[floor].name} plan`}
    >
      <PlanItems items={items} />
    </svg>
  );
}
