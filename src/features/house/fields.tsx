// Inputs shared by the New project wizard and the house editor, so both ask the same questions the same way.
import { useEffect, useId, useMemo, useState, type ReactNode } from 'react';
import { FT } from '@/engine/geometry';
import { parseParcelFile } from '@/features/reports/importers';
import { Button, cx, Notice, NumberInput, Segmented, Select, Toggle } from '@/components/ui/controls';
import { Icon } from '@/components/ui/Icon';
import { isRect, LIMIT_LABELS, rectSite, siteFromOutline } from '@/house/defaults';
import { ftIn, houseArea, len, type HouseUnits } from '@/house/drawing';
import { envelope, envelopeArea, largestRect, northOnDrawing, w, d } from '@/house/geom';
import type { HouseBrief, HouseSite, Limits, Side } from '@/house/types';
import { pathOf } from './PlanItems';

/** Accepts 13, 13.5, 13'6, 13' 6" in feet, or plain metres. */
export function parseLen(s: string, u: HouseUnits): number | null {
  const t = s.trim().replace(/[′’]/g, "'").replace(/[″”]/g, '"');
  if (u === 'm') {
    const v = Number(t.replace(/m$/, ''));
    return t && Number.isFinite(v) ? v : null;
  }
  const m = /^(\d+(?:\.\d+)?)\s*(?:'|ft)?\s*(?:(\d+(?:\.\d+)?)\s*(?:"|in)?)?$/.exec(t);
  if (!m) return null;
  return (Number(m[1]) + (m[2] ? Number(m[2]) / 12 : 0)) * FT;
}

export function LenInput({
  label,
  value,
  units,
  onChange,
  disabled,
  min = 0,
  max = 200,
}: {
  label: string;
  value: number;
  units: HouseUnits;
  onChange: (m: number) => void;
  disabled?: boolean;
  min?: number;
  max?: number;
}) {
  const show = (v: number) => (units === 'ft' ? ftIn(v) : v.toFixed(2));
  const [t, setT] = useState(show(value));
  const [bad, setBad] = useState<string | null>(null);
  useEffect(() => (setT(show(value)), setBad(null)), [value, units]); // eslint-disable-line react-hooks/exhaustive-deps
  const commit = () => {
    if (t === show(value)) return;
    const v = parseLen(t, units);
    if (v == null)
      return setBad(units === 'ft' ? 'Use feet and inches, such as 13\'6"' : 'Use metres, such as 4.1');
    if (v < min || v > max) return setBad(`Use ${len(min, units)} to ${len(max, units)}`);
    setBad(null);
    onChange(v);
    // A refused edit leaves the value alone, so show the true one again.
    setT(show(value));
  };
  return (
    <span className="block">
      <span className="flex items-center gap-1.5">
        <input
          aria-label={`${label}, ${units === 'ft' ? 'feet and inches' : 'metres'}`}
          aria-invalid={!!bad}
          disabled={disabled}
          value={t}
          onChange={(e) => setT(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => (e.key === 'Enter' ? commit() : e.key === 'Escape' && setT(show(value)))}
          className="ctl num h-9 w-full min-w-0 rounded border border-line-strong bg-surface px-2.5 text-right text-[14px] disabled:bg-sunken disabled:text-muted"
        />
        {units === 'm' && <span className="text-[13px] text-muted">m</span>}
      </span>
      {bad && (
        <span role="alert" className="mt-1 block text-[12px] text-fail-ink">
          {bad}
        </span>
      )}
    </span>
  );
}

export function Group({ title, children, note }: { title: string; children: ReactNode; note?: string }) {
  return (
    <fieldset className="border-t border-line py-4 first:border-0 first:pt-0">
      <legend className="float-left mb-1 w-full font-display text-[16px] font-semibold">{title}</legend>
      <div className="clear-both">
        {note && <p className="mb-2 text-[13px] text-muted">{note}</p>}
        {children}
      </div>
    </fieldset>
  );
}

const Line = ({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) => (
  <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,140px)] items-center gap-3 py-1.5 text-[14px]">
    <span>
      {label}
      {hint && <span className="block text-[13px] text-muted">{hint}</span>}
    </span>
    {children}
  </div>
);

const SIDES: { k: Side; label: string }[] = [
  { k: 'front', label: 'Front, road side' },
  { k: 'rear', label: 'Back' },
  { k: 'left', label: 'Left, seen from the road' },
  { k: 'right', label: 'Right, seen from the road' },
];
const ROADS: { value: HouseSite['road']; label: string }[] = [
  { value: 'N', label: 'North' },
  { value: 'NE', label: 'North-east' },
  { value: 'E', label: 'East' },
  { value: 'SE', label: 'South-east' },
  { value: 'S', label: 'South' },
  { value: 'SW', label: 'South-west' },
  { value: 'W', label: 'West' },
  { value: 'NW', label: 'North-west' },
];

export function SiteFields({
  site,
  onChange,
  units,
  linked,
}: {
  site: HouseSite;
  onChange: (s: HouseSite) => void;
  units: HouseUnits;
  linked?: boolean;
}) {
  const rect = isRect(site);
  const [mode, setMode] = useState<'rect' | 'outline'>(rect ? 'rect' : 'outline');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const resize = (width: number, depth: number, road = site.road) =>
    onChange({ ...rectSite(width, depth, road, site.setbacks), northOffset: site.northOffset });
  const corners = (pts: { x: number; y: number }[]) =>
    onChange({
      ...site,
      polygon: pts,
      width: Math.max(...pts.map((p) => p.x)),
      depth: Math.max(...pts.map((p) => p.y)),
    });
  return (
    <>
      {!linked && (
        <Group title="Site">
          <Segmented
            label="How to set the site"
            size="sm"
            className="mb-2"
            value={mode}
            onChange={(m) => {
              setMode(m);
              if (m === 'rect' && !rect) resize(site.width, site.depth);
            }}
            options={[
              { value: 'rect', label: 'Width and depth' },
              { value: 'outline', label: 'Corners or file' },
            ]}
          />
          {mode === 'rect' ? (
            <>
              <Line label="Width along the road">
                <LenInput
                  label="Site width"
                  value={site.width}
                  units={units}
                  min={3}
                  max={90}
                  onChange={(v) => resize(v, site.depth)}
                />
              </Line>
              <Line label="Depth">
                <LenInput
                  label="Site depth"
                  value={site.depth}
                  units={units}
                  min={5}
                  max={150}
                  onChange={(v) => resize(site.width, v)}
                />
              </Line>
              <Line label="Road is on the">
                <Select
                  label="Road side"
                  value={site.road}
                  options={ROADS}
                  onChange={(v) => resize(site.width, site.depth, v)}
                />
              </Line>
            </>
          ) : (
            <>
              <p className="mb-2 text-[13px] text-muted">
                Corners measured from the front left of the site, with the road along the bottom.
              </p>
              <div className="space-y-1.5">
                {site.polygon.map((p, i) => (
                  <div key={i} className="grid grid-cols-[22px_1fr_1fr_36px] items-start gap-1.5">
                    <span className="num pt-2 text-[13px] text-muted">{i + 1}</span>
                    <LenInput
                      label={`Corner ${i + 1}, across`}
                      value={p.x}
                      units={units}
                      max={150}
                      onChange={(v) => corners(site.polygon.map((q, k) => (k === i ? { ...q, x: v } : q)))}
                    />
                    <LenInput
                      label={`Corner ${i + 1}, back from the road`}
                      value={p.y}
                      units={units}
                      max={150}
                      onChange={(v) => corners(site.polygon.map((q, k) => (k === i ? { ...q, y: v } : q)))}
                    />
                    <Button
                      size="sm"
                      className="!h-9 w-9 !px-0"
                      reason={site.polygon.length <= 3 ? 'A site needs at least three corners' : null}
                      aria-label={`Remove corner ${i + 1}`}
                      onClick={() => corners(site.polygon.filter((_, k) => k !== i))}
                    >
                      <Icon name="close" size={16} />
                    </Button>
                  </div>
                ))}
              </div>
              <div className="mt-2 flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    const a = site.polygon.at(-1)!;
                    const b = site.polygon[0];
                    corners([...site.polygon, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }]);
                  }}
                >
                  <Icon name="plus" size={16} /> Add corner
                </Button>
                <label className="ctl inline-flex h-8 cursor-pointer items-center gap-2 rounded border border-line-strong bg-surface px-2.5 text-[14px] font-medium focus-within:outline-2 focus-within:outline-focus hover:bg-sunken">
                  <Icon name="upload" size={16} /> Import outline
                  <input
                    type="file"
                    accept=".geojson,.json,.kml,.dxf"
                    className="sr-only"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      e.target.value = '';
                      if (!f) return;
                      try {
                        const r = parseParcelFile(f.name, await f.text(), null as never);
                        const xs = r.points;
                        // Until a road edge is picked, use the longest one.
                        const long = xs.map((p, i) =>
                          Math.hypot(xs[(i + 1) % xs.length].x - p.x, xs[(i + 1) % xs.length].y - p.y),
                        );
                        onChange(siteFromOutline(xs, long.indexOf(Math.max(...long)), site.setbacks));
                        setMsg({
                          ok: true,
                          text: `${xs.length} corners read from ${f.name}. The road is set on the longest side. Change it below if that is wrong.`,
                        });
                      } catch (err) {
                        setMsg({
                          ok: false,
                          text: `${err instanceof Error ? err.message : 'That file could not be read.'} The site is unchanged.`,
                        });
                      }
                    }}
                  />
                </label>
              </div>
              {msg && (
                <Notice tone={msg.ok ? 'info' : 'fail'} className="mt-2">
                  {msg.text}
                </Notice>
              )}
              <Line label="Road edge">
                <Select
                  label="Road edge"
                  value="0"
                  options={site.polygon.map((p, i) => {
                    const q = site.polygon[(i + 1) % site.polygon.length];
                    return {
                      value: String(i),
                      label: `${i + 1} to ${((i + 1) % site.polygon.length) + 1}, ${len(Math.hypot(q.x - p.x, q.y - p.y), units)}`,
                    };
                  })}
                  onChange={(v) =>
                    onChange(
                      siteFromOutline(
                        site.polygon.map((p) => ({
                          x:
                            site.transform.x +
                            p.x * Math.cos(site.transform.rot) -
                            p.y * Math.sin(site.transform.rot),
                          y:
                            site.transform.y +
                            p.x * Math.sin(site.transform.rot) +
                            p.y * Math.cos(site.transform.rot),
                        })),
                        Number(v),
                        site.setbacks,
                      ),
                    )
                  }
                />
              </Line>
            </>
          )}
        </Group>
      )}
      <Group
        title="Setbacks"
        note={
          linked
            ? 'Started from the setbacks the development uses for a plot this size.'
            : 'Example distances. Enter the ones your local authority requires.'
        }
      >
        {SIDES.map((s) => (
          <Line key={s.k} label={s.label}>
            <LenInput
              label={`Setback, ${s.label}`}
              value={site.setbacks[s.k]}
              units={units}
              max={30}
              onChange={(v) =>
                onChange({ ...site, setbacks: { ...site.setbacks, [s.k]: Math.round(v * 1000) / 1000 } })
              }
            />
          </Line>
        ))}
      </Group>
    </>
  );
}

const Count = ({
  label,
  value,
  min,
  max,
  onChange,
  hint,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (v: number) => void;
  hint?: string;
}) => (
  <div className="flex items-center justify-between gap-3 py-1.5 text-[14px]">
    <span>
      {label}
      {hint && <span className="block text-[13px] text-muted">{hint}</span>}
    </span>
    <span className="flex items-center gap-1">
      <Button
        size="sm"
        variant="outline"
        className="w-9 !px-0"
        aria-label={`Fewer: ${label}`}
        disabled={value <= min}
        onClick={() => onChange(value - 1)}
      >
        <Icon name="minus" size={16} />
      </Button>
      <output className="num w-8 text-center text-[15px] font-medium" aria-label={label}>
        {value}
      </output>
      <Button
        size="sm"
        variant="outline"
        className="w-9 !px-0"
        aria-label={`More: ${label}`}
        disabled={value >= max}
        onClick={() => onChange(value + 1)}
      >
        <Icon name="plus" size={16} />
      </Button>
    </span>
  </div>
);

const WANTS: { k: 'utility' | 'puja' | 'study' | 'balcony' | 'courtyard'; label: string }[] = [
  { k: 'utility', label: 'Utility beside the kitchen' },
  { k: 'puja', label: 'Puja room' },
  { k: 'study', label: 'Study' },
  { k: 'balcony', label: 'Balcony' },
  { k: 'courtyard', label: 'Courtyard' },
];

export function BriefFields({
  brief,
  onChange,
  units,
  limits,
  onLimits,
}: {
  brief: HouseBrief;
  onChange: (b: HouseBrief) => void;
  units: HouseUnits;
  limits: Limits;
  onLimits: (l: Limits) => void;
}) {
  const set = (p: Partial<HouseBrief>) => onChange({ ...brief, ...p });
  const [more, setMore] = useState(false);
  const a = (m2: number) => (units === 'ft' ? Math.round(m2 / (FT * FT)) : Math.round(m2 * 10) / 10);
  const back = (v: number) => (units === 'ft' ? v * FT * FT : v);
  const u = units === 'ft' ? 'sq ft' : 'm²';
  return (
    <>
      <Group title="Floors and bedrooms">
        <Segmented
          label="Floors"
          value={String(brief.floors)}
          onChange={(v) =>
            set({
              floors: Number(v) as 1 | 2 | 3,
              ...(v === '1' ? { groundBedrooms: brief.bedrooms, lift: false } : {}),
            })
          }
          options={[
            { value: '1', label: 'Ground' },
            { value: '2', label: 'G+1' },
            { value: '3', label: 'G+2' },
          ]}
          className="mb-2"
        />
        <Count
          label="Bedrooms"
          value={brief.bedrooms}
          min={1}
          max={8}
          onChange={(v) =>
            set({ bedrooms: v, groundBedrooms: brief.floors === 1 ? v : Math.min(brief.groundBedrooms, v) })
          }
        />
        {brief.floors > 1 && (
          <Count
            label="On the ground floor"
            value={brief.groundBedrooms}
            min={0}
            max={brief.bedrooms}
            onChange={(v) => set({ groundBedrooms: v })}
          />
        )}
        <Count
          label="Bathrooms"
          value={brief.bathrooms}
          min={1}
          max={8}
          onChange={(v) => set({ bathrooms: v, sharedBaths: Math.min(brief.sharedBaths, v) })}
        />
        <Count
          label="Shared bathrooms"
          hint={`${brief.bathrooms - brief.sharedBaths} attached to bedrooms`}
          value={brief.sharedBaths}
          min={0}
          max={brief.bathrooms}
          onChange={(v) => set({ sharedBaths: v })}
        />
      </Group>
      <Group title="Parking and access">
        <Count
          label="Cars"
          value={brief.parking}
          min={0}
          max={2}
          onChange={(v) => set({ parking: v as 0 | 1 | 2 })}
        />
        {brief.parking > 0 && (
          <Toggle
            label="Car may stand partly in the front setback"
            checked={brief.carInSetback}
            onChange={(v) => set({ carInSetback: v })}
          />
        )}
        {brief.floors > 1 && <Toggle label="Lift" checked={brief.lift} onChange={(v) => set({ lift: v })} />}
        <Toggle
          label="Step-free ground floor"
          hint="Wider doors, with a bedroom and bathroom on the ground floor"
          checked={brief.accessible}
          onChange={(v) =>
            set({ accessible: v, ...(v ? { groundBedrooms: Math.max(1, brief.groundBedrooms) } : {}) })
          }
        />
      </Group>
      <Group
        title="Other rooms"
        note="“If it fits” rooms may be left out, and the plan says so. Required rooms are never dropped."
      >
        {WANTS.map((x) => (
          <Line key={x.k} label={x.label}>
            <Select
              label={x.label}
              value={!brief[x.k] ? 'no' : brief.preferred.includes(x.k) ? 'pref' : 'req'}
              onChange={(v) =>
                set({
                  [x.k]: v !== 'no',
                  preferred:
                    v === 'req'
                      ? brief.preferred.filter((q) => q !== x.k)
                      : [...new Set([...brief.preferred, x.k])],
                })
              }
              options={[
                { value: 'no', label: 'No' },
                { value: 'pref', label: 'If it fits' },
                { value: 'req', label: 'Required' },
              ]}
            />
          </Line>
        ))}
      </Group>
      <Group title="Room sizes to aim for">
        {(['living', 'bedroom', 'kitchen'] as const).map((k) => (
          <Line key={k} label={{ living: 'Living room', bedroom: 'Each bedroom', kitchen: 'Kitchen' }[k]}>
            <NumberInput
              label={`Target ${k} area`}
              value={a(brief.targets[k])}
              unit={u}
              min={units === 'ft' ? 40 : 4}
              max={units === 'ft' ? 900 : 80}
              onChange={(v) => set({ targets: { ...brief.targets, [k]: back(v) } })}
            />
          </Line>
        ))}
      </Group>
      <Group
        title="Vastu preferences"
        note="On by default. Used to rank plans, and each one is reported as met or not met. They never override a room you need or a setback."
      >
        <Toggle
          label="Kitchen in the south-east"
          checked={brief.vastu.kitchenSE}
          onChange={(v) => set({ vastu: { ...brief.vastu, kitchenSE: v } })}
        />
        <Toggle
          label="Puja in the north-east"
          checked={brief.vastu.pujaNE}
          onChange={(v) => set({ vastu: { ...brief.vastu, pujaNE: v } })}
        />
        <Toggle
          label="Main bedroom in the south-west"
          checked={brief.vastu.masterSW}
          onChange={(v) => set({ vastu: { ...brief.vastu, masterSW: v } })}
        />
        <Toggle
          label="No bathroom in the north-east"
          checked={!!brief.vastu.bathNotNE}
          onChange={(v) => set({ vastu: { ...brief.vastu, bathNotNE: v } })}
        />
        <Toggle
          label="Stairs clear of the north-east"
          checked={!!brief.vastu.stairsNotNE}
          onChange={(v) => set({ vastu: { ...brief.vastu, stairsNotNE: v } })}
        />
      </Group>
      <div className="border-t border-line pt-3">
        <Button size="sm" aria-expanded={more} onClick={() => setMore(!more)}>
          <Icon name="down" size={16} className={cx('transition-transform', more && 'rotate-180')} /> Planning
          sizes
        </Button>
        {more && (
          <div className="mt-2">
            <p className="mb-2 text-[13px] text-muted">
              Smallest sizes the planner accepts. These are design assumptions, not regulations.
            </p>
            <Line label="Floor to floor height">
              <LenInput
                label="Floor height"
                value={brief.floorHeight}
                units={units}
                min={2.6}
                max={4.5}
                onChange={(v) => set({ floorHeight: v })}
              />
            </Line>
            {(Object.keys(LIMIT_LABELS) as (keyof Limits)[]).map((k) =>
              LIMIT_LABELS[k].unit === 'm' ? (
                <Line key={k} label={LIMIT_LABELS[k].label}>
                  <LenInput
                    label={LIMIT_LABELS[k].label}
                    value={limits[k]}
                    units={units}
                    min={0.3}
                    max={12}
                    onChange={(v) => onLimits({ ...limits, [k]: v })}
                  />
                </Line>
              ) : (
                <Line key={k} label={LIMIT_LABELS[k].label}>
                  <NumberInput
                    label={LIMIT_LABELS[k].label}
                    value={a(limits[k])}
                    unit={u}
                    min={1}
                    max={units === 'ft' ? 600 : 60}
                    onChange={(v) => onLimits({ ...limits, [k]: back(v) })}
                  />
                </Line>
              ),
            )}
          </div>
        )}
      </div>
    </>
  );
}

/** Live drawing of the site, setbacks and the space left to build in. */
export function SiteSketch({
  site,
  units,
  className,
  floors,
}: {
  site: HouseSite;
  units: HouseUnits;
  className?: string;
  floors?: number;
}) {
  const env = useMemo(() => envelope(site), [site]);
  const best = useMemo(() => largestRect(env, 3), [env]);
  const id = useId().replace(/[^\w]/g, '');
  const m = Math.max(site.width, site.depth);
  const f = m * 0.038;
  const n = northOnDrawing(site);
  const pts = (p: { x: number; y: number }[]) =>
    pathOf(
      p.map((q) => [q.x, q.y]),
      true,
    );
  const pad = m * 0.2;
  return (
    <figure className={className}>
      <svg
        viewBox={`${-pad} ${-site.depth - pad * 0.6} ${site.width + pad * 1.7} ${site.depth + pad * 1.7}`}
        className="h-full max-h-[420px] w-full"
        role="img"
        aria-label={`Site ${len(site.width, units)} by ${len(site.depth, units)}, road on the ${ROADS.find((r) => r.value === site.road)?.label.toLowerCase()}`}
      >
        <defs>
          <pattern
            id={id}
            width={m / 45}
            height={m / 45}
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(45)"
          >
            <line x1="0" y1="0" x2="0" y2={m / 45} stroke="var(--buffer)" strokeWidth={m / 500} />
          </pattern>
        </defs>
        <rect x={-pad} y={pad * 0.12} width={site.width + pad * 1.7} height={pad * 0.65} fill="var(--road)" />
        <text
          x={site.width / 2}
          y={pad * 0.45}
          fontSize={f}
          textAnchor="middle"
          dominantBaseline="central"
          fill="var(--ink)"
        >
          Road, {ROADS.find((r) => r.value === site.road)?.label.toLowerCase()} side
        </text>
        <path d={pts(site.polygon)} fill={`url(#${id})`} stroke="var(--ink)" strokeWidth={m / 220} />
        {env.map((r, i) => (
          <path
            key={i}
            d={pts(r)}
            fill="var(--paper)"
            stroke="var(--muted)"
            strokeWidth={m / 400}
            strokeDasharray={`${m / 60} ${m / 90}`}
          />
        ))}
        {best && (
          <>
            <rect
              x={best.x0}
              y={-best.y1}
              width={w(best)}
              height={d(best)}
              fill="var(--tint)"
              stroke="var(--action)"
              strokeWidth={m / 300}
            />
            <text
              x={(best.x0 + best.x1) / 2}
              y={-(best.y0 + best.y1) / 2}
              fontSize={f}
              textAnchor="middle"
              dominantBaseline="central"
              className="num"
              fill="var(--ink)"
            >
              {len(w(best), units)} × {len(d(best), units)}
            </text>
          </>
        )}
        <text
          x={site.width / 2}
          y={-site.depth - pad * 0.18}
          fontSize={f}
          textAnchor="middle"
          className="num"
          fill="var(--muted)"
        >
          {len(site.width, units)}
        </text>
        <text
          x={-pad * 0.3}
          y={-site.depth / 2}
          fontSize={f}
          textAnchor="middle"
          transform={`rotate(-90 ${-pad * 0.3} ${-site.depth / 2})`}
          className="num"
          fill="var(--muted)"
        >
          {len(site.depth, units)}
        </text>
        <g transform={`translate(${site.width + pad * 0.35} ${-site.depth + pad * 0.2}) rotate(${n})`}>
          <path
            d={`M0 ${-pad * 0.22}L${pad * 0.09} ${pad * 0.12}L0 ${pad * 0.05}L${-pad * 0.09} ${pad * 0.12}Z`}
            fill="var(--ink)"
          />
          <text y={-pad * 0.32} fontSize={f} textAnchor="middle" fill="var(--ink)">
            N
          </text>
        </g>
      </svg>
      <figcaption className="num mt-2 text-[14px] text-muted">
        {best
          ? `Space to build after setbacks: ${houseArea(envelopeArea(env), units)} per floor${floors && floors > 1 ? `, ${houseArea(envelopeArea(env) * floors, units)} over ${floors} floors` : ''}. The green rectangle is the largest straight-sided house that fits.`
          : 'The setbacks leave no room to build. Reduce a setback or enlarge the site.'}
      </figcaption>
    </figure>
  );
}
