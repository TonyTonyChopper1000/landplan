import { lazy, Suspense, useState, type ReactNode } from 'react';
import { PRESETS, PRESET_LABELS } from '@/engine/parcel';
import { authorityOptions } from '@/rules/profiles';
import type { Authority, Params, PresetId } from '@/engine/types';
import { ACRE, area as polyArea } from '@/engine/geometry';
import {
  Button,
  IconButton,
  Notice,
  NumberInput,
  Segmented,
  Select,
  Toggle,
  cx,
} from '@/components/ui/controls';
import type { ProjectDetails, ProjectType } from './types';
import { DEFAULT_TOWERS, floorPlate, type TowerSpec } from '@/engine/towers';
import { highRiseHint } from '@/engine/highrise';
import { fmtInt } from '@/lib/format';

const BoundaryMap = lazy(() => import('./BoundaryMap'));

export function L({
  label,
  hint,
  children,
  wide,
  className,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
  wide?: boolean;
  className?: string;
}) {
  return (
    <label className={cx('flex flex-col justify-end gap-1.5', wide && 'sm:col-span-2', className)}>
      <span className="text-[14px] font-medium">
        {label}
        {hint && <span className="block text-[13px] font-normal text-muted">{hint}</span>}
      </span>
      {children}
    </label>
  );
}

const input = 'ctl h-10 w-full rounded border border-line-strong bg-surface px-3 text-[15px] text-ink';

export function Part({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <fieldset className="border-t border-line pt-5 first:border-0 first:pt-0">
      <legend className="float-left mb-4 w-full font-display text-[18px] font-semibold">
        {title}
        {note && <span className="mt-0.5 block font-sans text-[14px] font-normal text-muted">{note}</span>}
      </legend>
      <div className="clear-both grid gap-x-5 gap-y-4 sm:grid-cols-2">{children}</div>
    </fieldset>
  );
}

export function SiteStep({
  name,
  setName,
  d,
  set,
  params,
}: {
  name: string;
  setName: (v: string) => void;
  d: ProjectDetails;
  set: (p: Partial<ProjectDetails>) => void;
  params?: Params;
}) {
  const title = d.acres + d.guntas / 40;
  const traced = d.boundary ? polyArea(d.boundary.polygon) / ACRE : null;
  const off = traced && title ? (traced - title) / title : 0;
  return (
    <div className="space-y-7">
      <Part title="Project">
        <L label="Project name" wide>
          <input
            autoFocus
            className={input}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Shamshabad Greens, phase 1"
            maxLength={200}
          />
        </L>
        <L label="Location" hint="Mandal and district">
          <input
            className={input}
            value={d.location}
            onChange={(e) => set({ location: e.target.value })}
            placeholder="Shamshabad, Rangareddy"
          />
        </L>
        <L label="Village">
          <input
            className={input}
            value={d.village}
            onChange={(e) => set({ village: e.target.value })}
            placeholder="Kothwalguda"
          />
        </L>
        <L label="Survey numbers">
          <input
            className={input}
            value={d.surveyNos}
            onChange={(e) => set({ surveyNos: e.target.value })}
            placeholder="112/A, 113, 114/1"
          />
        </L>
        <L label="Authority" hint="Sets which rules are checked">
          <Select
            label="Authority"
            value={d.authority}
            onChange={(v) => set({ authority: v as Authority })}
            options={authorityOptions()}
          />
        </L>
      </Part>
      <Part title="Land">
        <L label="Area in the title: acres">
          <NumberInput
            label="Acres"
            unit="acres"
            value={d.acres}
            min={0.5}
            max={2000}
            step={0.5}
            onChange={(v) => set({ acres: v })}
          />
        </L>
        <L label="and guntas">
          <NumberInput
            label="Guntas"
            unit="guntas"
            value={d.guntas}
            min={0}
            max={39}
            step={1}
            onChange={(v) => set({ guntas: v })}
          />
        </L>
        <L label="Approach road today">
          <NumberInput
            label="Existing approach road"
            unit="m wide"
            value={d.approachExisting}
            min={0}
            max={60}
            step={0.5}
            onChange={(v) => set({ approachExisting: v })}
          />
        </L>
        <L label="Approach road in the master plan">
          <NumberInput
            label="Master-plan road"
            unit="m wide"
            value={d.approachMP}
            min={0}
            max={60}
            step={0.5}
            onChange={(v) => set({ approachMP: v })}
          />
        </L>
        {d.approachMP > d.approachExisting && (
          <Notice className="sm:col-span-2">
            The master plan widens this road by {(d.approachMP - d.approachExisting).toFixed(1)} m. The layout
            gives up your share of that strip.
          </Notice>
        )}
        <BoundaryChoice d={d} set={set} params={params} />
        {Math.abs(off) > 0.02 && (
          <Notice tone="warn" className="sm:col-span-2">
            The boundary encloses {traced!.toFixed(2)} acres, {Math.abs(off * 100).toFixed(1)}%{' '}
            {off > 0 ? 'more' : 'less'} than the {title.toFixed(2)} acres in the title. The layout uses the
            boundary. Check its corners or the title before relying on the yield.
          </Notice>
        )}
      </Part>
    </div>
  );
}

function BoundaryChoice({
  d,
  set,
  params,
}: {
  d: ProjectDetails;
  set: (p: Partial<ProjectDetails>) => void;
  params?: Params;
}) {
  const [mode, setMode] = useState<'shape' | 'map'>(d.boundary ? 'map' : 'shape');
  return (
    <div className="sm:col-span-2">
      <span className="mb-2 block text-[14px] font-medium">Boundary</span>
      <Segmented
        label="Boundary"
        className="mb-3"
        value={mode}
        onChange={(k) => {
          setMode(k);
          if (k === 'shape') set({ boundary: undefined });
        }}
        options={[
          { value: 'shape', label: 'Standard shape' },
          { value: 'map', label: 'Trace or import' },
        ]}
      />
      {mode === 'map' ? (
        <Suspense fallback={<div className="skeleton h-[420px] rounded" />}>
          <BoundaryMap value={d.boundary} onChange={(b) => set({ boundary: b })} params={params} />
        </Suspense>
      ) : (
        <ShapePicker d={d} set={set} />
      )}
    </div>
  );
}

function ShapePicker({ d, set }: { d: ProjectDetails; set: (p: Partial<ProjectDetails>) => void }) {
  return (
    <div>
      <span className="text-[14px] text-muted">
        A simple shape scaled to the area above, good for a first look. Trace or import the real boundary
        before relying on the layout.
      </span>
      <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-5">
        {(Object.keys(PRESETS) as PresetId[]).map((id) => {
          const pts = PRESETS[id];
          const w = Math.max(...pts.map((q) => q[0]));
          const h = Math.max(...pts.map((q) => q[1]));
          const on = d.shape === id;
          return (
            <button
              key={id}
              type="button"
              aria-pressed={on}
              onClick={() => set({ shape: id })}
              className={cx(
                'flex flex-col items-center gap-1 rounded border p-2 text-[13px]',
                on
                  ? 'border-2 border-action bg-tint font-medium text-ink'
                  : 'border-line-strong text-ink hover:bg-sunken',
              )}
            >
              <svg viewBox={`-0.1 -0.1 ${w + 0.2} ${h + 0.2}`} className="h-10 w-10" aria-hidden>
                <polygon
                  points={pts.map(([x, y]) => `${x},${h - y}`).join(' ')}
                  fill="none"
                  stroke={on ? 'var(--action)' : 'var(--muted)'}
                  strokeWidth={0.05}
                />
              </svg>
              {PRESET_LABELS[id]}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function PlanStep({
  type,
  d,
  set,
}: {
  type: ProjectType;
  d: ProjectDetails;
  set: (p: Partial<ProjectDetails>) => void;
}) {
  return (
    <div className="space-y-7">
      {type === 'apartments' && <TowerFields d={d} set={set} />}
      {type === 'villas' && (
        <Part title="Villas">
          <L label="Villa height">
            <Select
              label="Floors"
              value={String(d.floors ?? 1)}
              onChange={(v) => set({ floors: Number(v) })}
              options={[
                { value: '1', label: 'Ground and first floor' },
                { value: '2', label: 'Ground and two floors' },
                { value: '3', label: 'Ground and three floors' },
              ]}
            />
          </L>
          <div className="sm:col-span-2">
            <Toggle
              label="Land for a clubhouse"
              hint="Sets aside 1% of the site for it"
              checked={!!d.clubhouse}
              onChange={(v) => set({ clubhouse: v })}
            />
          </div>
        </Part>
      )}
      {type === 'farm' && (
        <Part title="Farm">
          <L label="Plantation" hint="Shown in 3D">
            <input
              className={input}
              value={d.plantation ?? ''}
              onChange={(e) => set({ plantation: e.target.value })}
              placeholder="Mango, sandalwood"
            />
          </L>
        </Part>
      )}
      <Part
        title={type === 'apartments' ? 'Land costs' : 'Prices and costs'}
        note="Used for the schedule and the financials. You can change them at any time."
      >
        {type !== 'apartments' && (
          <L
            label="Selling rate"
            hint={
              type === 'farm'
                ? `About ₹${fmtInt((d.baseRate * 4840) / 1e5)} lakh an acre`
                : 'Before corner and facing premiums'
            }
          >
            <NumberInput
              label="Base rate"
              unit="₹/sq yd"
              value={d.baseRate}
              min={100}
              max={300000}
              step={500}
              onChange={(v) => set({ baseRate: v })}
            />
          </L>
        )}
        <L label="Development cost" hint="Roads and services, over the whole site">
          <NumberInput
            label="Development cost"
            unit="₹/sq yd"
            value={d.devCost}
            min={0}
            max={50000}
            step={100}
            onChange={(v) => set({ devCost: v })}
          />
        </L>
        <L label="Land cost" hint="0 if you already own it">
          <NumberInput
            label="Land cost"
            unit="₹/acre"
            value={d.landCostPerAcre}
            min={0}
            max={500000000}
            step={500000}
            onChange={(v) => set({ landCostPerAcre: v })}
          />
        </L>
      </Part>
      <Part title="Layout standards">
        <div className="sm:col-span-2">
          <Toggle
            label="Follow GO 105 standards while drawing"
            hint="Junction splays, open space split 9% and 1%, plots of at least 50 m² and 6 m wide, and 15% mortgaged. When this is off, the layout uses simple spacing and the same checks still run."
            checked={d.ruleAware}
            onChange={(v) => set({ ruleAware: v })}
          />
          <Toggle
            label="Place parks by Vastu"
            hint="Parks start at the north-east and stay out of the south-west. Vastu is custom, not a government rule."
            checked={!!d.vastu}
            onChange={(v) => set({ vastu: v })}
          />
        </div>
        <L label="Layout permission number" hint="Optional, once approved. Printed on exports.">
          <input
            className={input}
            value={d.lpNumber ?? ''}
            onChange={(e) => set({ lpNumber: e.target.value.slice(0, 60) })}
            placeholder="000123/LO/Plg/HMDA/2026"
          />
        </L>
      </Part>
    </div>
  );
}

/** Gated apartments: towers, floors and the flat mix on every floor. */
function TowerFields({ d, set }: { d: ProjectDetails; set: (p: Partial<ProjectDetails>) => void }) {
  const t = { ...DEFAULT_TOWERS, ...d.towers, mix: d.towers?.mix ?? DEFAULT_TOWERS.mix };
  const put = (patch: Partial<TowerSpec>) => set({ towers: { ...t, ...patch } });
  const mix = t.mix;
  const perFloor = mix.reduce((s, m) => s + m.perFloor, 0);
  const plate = floorPlate(t);
  return (
    <>
      <Part
        title="Flats on each floor"
        note={`${perFloor} flats a floor, on a floor plate of about ${Math.round(plate.area)} m² (${Math.round(plate.width)} × ${t.depth} m)`}
      >
        <div className="space-y-3 sm:col-span-2">
          {mix.map((m, i) => (
            <div
              key={i}
              className="grid grid-cols-[1fr_1fr_auto] items-end gap-3 border-b border-line pb-3 sm:grid-cols-[1.2fr_1fr_1.2fr_auto]"
            >
              <L label="Type" className="max-sm:col-span-2">
                <input
                  className={input}
                  aria-label={`Flat type ${i + 1}`}
                  value={m.name}
                  onChange={(e) =>
                    put({ mix: mix.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)) })
                  }
                />
              </L>
              <L label="On each floor" className="max-sm:row-start-2">
                <NumberInput
                  label={`${m.name} per floor`}
                  value={m.perFloor}
                  min={0}
                  max={20}
                  step={1}
                  onChange={(v) => put({ mix: mix.map((x, j) => (j === i ? { ...x, perFloor: v } : x)) })}
                />
              </L>
              <L label="Carpet area" className="max-sm:row-start-2">
                <NumberInput
                  label={`${m.name} carpet`}
                  unit="sq ft"
                  value={m.carpetSqft}
                  min={200}
                  max={10000}
                  step={50}
                  onChange={(v) => put({ mix: mix.map((x, j) => (j === i ? { ...x, carpetSqft: v } : x)) })}
                />
              </L>
              <IconButton
                icon="trash"
                label={`Remove ${m.name}`}
                reason={mix.length <= 1 ? 'Keep at least one flat type' : null}
                onClick={() => put({ mix: mix.filter((_, j) => j !== i) })}
              />
            </div>
          ))}
          <Button
            size="sm"
            variant="outline"
            onClick={() => put({ mix: [...mix, { name: '4 BHK', perFloor: 1, carpetSqft: 2600 }] })}
          >
            Add flat type
          </Button>
        </div>
      </Part>
      <Part title="Towers" note={highRiseHint(d.authority, t.floors, t.floorHeight)}>
        <L label="Floors in a tower" hint={`${(t.floors * t.floorHeight).toFixed(0)} m tall`}>
          <NumberInput
            label="Floors"
            unit="floors"
            value={t.floors}
            min={1}
            max={120}
            step={1}
            onChange={(v) => put({ floors: v })}
          />
        </L>
        <L label="Floor height">
          <NumberInput
            label="Floor height"
            unit="m"
            value={t.floorHeight}
            min={2.7}
            max={4.5}
            step={0.1}
            onChange={(v) => put({ floorHeight: v })}
          />
        </L>
        <L label="Tower setback" hint="From the block edge, all round">
          <NumberInput
            label="Tower setback"
            unit="m"
            value={t.setback}
            min={3}
            max={40}
            step={0.5}
            onChange={(v) => put({ setback: v })}
          />
        </L>
        <L label="Gap between towers">
          <NumberInput
            label="Tower gap"
            unit="m"
            value={t.gap}
            min={3}
            max={60}
            step={0.5}
            onChange={(v) => put({ gap: v })}
          />
        </L>
      </Part>
      <Part title="Flat prices and building cost">
        <L label="Selling rate" hint="On super built-up area">
          <NumberInput
            label="Rate per sq ft"
            unit="₹/sq ft"
            value={t.ratePerSqft}
            min={1000}
            max={50000}
            step={100}
            onChange={(v) => put({ ratePerSqft: v })}
          />
        </L>
        <L label="Construction cost" hint="On built-up area">
          <NumberInput
            label="Construction cost"
            unit="₹/sq ft"
            value={t.buildCostPerSqft}
            min={500}
            max={20000}
            step={100}
            onChange={(v) => put({ buildCostPerSqft: v })}
          />
        </L>
        <L label="Loading" hint="Super built-up area divided by carpet area">
          <NumberInput
            label="Loading"
            unit="×"
            value={t.loading}
            min={1}
            max={2}
            step={0.01}
            onChange={(v) => put({ loading: v })}
          />
        </L>
        <L label="Sales pace" hint={`${t.buildMonths} months to handover`}>
          <NumberInput
            label="Units sold per month"
            unit="a month"
            value={t.unitsPerMonth}
            min={1}
            max={500}
            step={1}
            onChange={(v) => put({ unitsPerMonth: v })}
          />
        </L>
      </Part>
    </>
  );
}
