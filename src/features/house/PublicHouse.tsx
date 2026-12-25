// A shared house, read-only: its plan, its 3D model and a walkthrough. Nothing here can change the record.
import { useEffect, type ReactNode } from 'react';
import { Segmented } from '@/components/ui/controls';
import type { Layout } from '@/engine/types';
import { FlatPlan } from '@/features/landing/SampleStage';
import { areaSchedule, houseArea, len } from '@/house/drawing';
import type { HouseRecord } from '@/house/types';
import { House3D } from './House3D';
import { WalkView } from './WalkView';
import { useHouse, type View } from './store';

export default function PublicHouse({
  house,
  layout,
  header,
}: {
  house: HouseRecord;
  layout?: Layout | null;
  header: ReactNode;
}) {
  const { house: open, view, floor, units, set } = useHouse();
  useEffect(() => useHouse.getState().open(house, () => undefined, '3d'), [house]);
  if (open?.id !== house.id || !open.plan) return null;
  const plan = open.plan;
  const rows = areaSchedule(plan).rows.filter((r) => r.floor === plan.floors[floor].name);
  return (
    <div className="flex h-full flex-col bg-ground">
      {header}
      <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-line bg-surface px-3 py-2">
        <Segmented
          size="sm"
          label="House view"
          value={view === 'compare' ? 'plan' : view}
          options={[
            { value: '3d', label: '3D' },
            { value: 'plan', label: 'Floor plan' },
            { value: 'walk', label: 'Walk' },
          ]}
          onChange={(v) => set({ view: v as View })}
        />
        {plan.floors.length > 1 && (
          <Segmented
            size="sm"
            label="Floor"
            value={String(floor)}
            options={plan.floors.map((f) => ({ value: String(f.level), label: f.name }))}
            onChange={(v) => set({ floor: Number(v), sel: null })}
          />
        )}
        <Segmented
          size="sm"
          className="ml-auto"
          label="Units"
          value={units}
          options={[
            { value: 'ft', label: 'ft' },
            { value: 'm', label: 'm' },
          ]}
          onChange={(u) => set({ units: u })}
        />
      </div>
      <div className="min-h-0 flex-1">
        {view === '3d' ? (
          <House3D layout={layout} />
        ) : view === 'walk' ? (
          <WalkView layout={layout} />
        ) : (
          <div className="grid h-full overflow-y-auto md:grid-cols-[minmax(0,1fr)_320px]">
            <div className="flex min-h-[60vh] items-center justify-center bg-paper p-4">
              <FlatPlan house={open} floor={floor} units={units} className="h-full max-h-[80vh] w-full" />
            </div>
            <div className="border-line p-5 md:border-l">
              <h2 className="font-display text-[20px] font-semibold">{plan.floors[floor].name}</h2>
              <table className="num mt-3 w-full text-[14px]">
                <caption className="sr-only">Rooms on this floor</caption>
                <thead>
                  <tr className="border-b border-line text-left text-[13px] text-muted">
                    <th className="py-1.5 font-normal">Room</th>
                    <th className="py-1.5 text-right font-normal">Size</th>
                    <th className="py-1.5 text-right font-normal">Area</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r, i) => (
                    <tr key={i} className="border-b border-line">
                      <td className="py-2">{r.room}</td>
                      <td className="py-2 text-right whitespace-nowrap">
                        {len(r.width, units)} × {len(r.depth, units)}
                      </td>
                      <td className="py-2 text-right whitespace-nowrap">{houseArea(r.area, units)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
      <p className="shrink-0 border-t border-line bg-surface px-4 py-2 text-[13px] text-muted">
        Conceptual plan. It needs review by an architect and a structural engineer before use.
      </p>
    </div>
  );
}
