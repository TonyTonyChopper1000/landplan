import { useProject, setSection } from '@/state/project';
import { ROAD_TABLE } from '@/rules/regulations';
import { DIRS } from '@/engine/types';
import {
  Button,
  Caps,
  cx,
  Field,
  IconButton,
  NumberInput,
  Row,
  Segmented,
  Select,
  Toggle,
} from '@/components/ui/controls';
import { Icon } from '@/components/ui/Icon';
import { SQYD } from '@/engine/geometry';
import { facingName } from '@/lib/format';
import { blocksForTowers, floorPlate, type TowerSpec } from '@/engine/towers';
import { highRiseHint } from '@/engine/highrise';

const BASIC = 'Not used by the Basic layout method';

export function PlotsPanel() {
  const pl = useProject((s) => s.params.plots);
  const mode = useProject((s) => s.params.mode);
  return (
    <div>
      <Field
        label="Plot depth"
        unit="ft"
        value={pl.depthFt}
        min={30}
        max={100}
        step={1}
        onChange={(v) => setSection('plots', { depthFt: v })}
      />
      <Field
        label="Block length"
        unit="m"
        value={pl.blockLen}
        min={60}
        max={300}
        step={5}
        onChange={(v) => setSection('plots', { blockLen: v })}
      />
      <Caps className="mt-4 mb-1">Plot sizes</Caps>
      <p className="mb-2 text-[13px] text-muted">
        A higher share means more plots of that size. The width follows from the depth.
      </p>
      <div className="space-y-1.5">
        {pl.sizes.map((s, i) => {
          const w = (s.sqyd * SQYD) / (pl.depthFt * 0.3048);
          return (
            <div
              key={s.sqyd}
              className="grid grid-cols-[20px_1fr_auto_60px] items-center gap-2.5 text-[14px]"
            >
              <input
                type="checkbox"
                aria-label={`Use ${s.sqyd} sq yd plots`}
                checked={s.on}
                onChange={(e) =>
                  setSection('plots', {
                    sizes: pl.sizes.map((x, j) => (j === i ? { ...x, on: e.target.checked } : x)),
                  })
                }
                className="h-4.5 w-4.5 accent-[var(--action)]"
              />
              <span className={s.on ? '' : 'text-muted'}>
                <span className="num">{s.sqyd}</span> sq yd
              </span>
              <span className={`num text-[13px] ${w < 6 ? 'text-fail-ink' : 'text-muted'}`}>
                {w.toFixed(2)} m wide
              </span>
              <NumberInput
                label={`Share for ${s.sqyd} sq yd`}
                value={s.weight}
                min={0}
                max={9}
                step={1}
                onChange={(v) =>
                  setSection('plots', {
                    sizes: pl.sizes.map((x, j) => (j === i ? { ...x, weight: Math.round(v) } : x)),
                  })
                }
              />
            </div>
          );
        })}
      </div>
      <Field
        label="Smallest plot area"
        unit="m²"
        value={Math.round(pl.minPlotM2 * 10) / 10}
        min={20}
        max={200}
        step={0.5}
        onChange={(v) => setSection('plots', { minPlotM2: v })}
      />
      <Field
        label="Smallest plot width"
        unit="m"
        hint={mode === 'parity' ? BASIC : undefined}
        value={pl.minWidth}
        min={0}
        max={15}
        step={0.5}
        onChange={(v) => setSection('plots', { minWidth: v })}
      />
      <Toggle
        label="Allow two depths in a block"
        hint={mode === 'parity' ? BASIC : 'The top row of a block may be a quarter deeper'}
        checked={pl.mixedDepths}
        onChange={(v) => setSection('plots', { mixedDepths: v })}
      />
      <Caps className="mt-4 mb-1.5">Filling each row</Caps>
      <Segmented
        size="sm"
        label="Filling each row"
        value={pl.packing}
        onChange={(v) => setSection('plots', { packing: v })}
        options={[
          { value: 'cycle', label: 'Repeat sizes' },
          { value: 'dp', label: 'Best fit' },
        ]}
      />
      <p className="mt-1.5 text-[13px] text-muted">
        {pl.packing === 'dp'
          ? 'Finds the mix that wastes the least frontage, in whole feet.'
          : 'Places the chosen sizes in turn along the row.'}
      </p>
      <Caps className="mt-4 mb-1.5">Plot numbers</Caps>
      <Segmented
        size="sm"
        label="Plot numbers"
        value={pl.numbering}
        onChange={(v) => setSection('plots', { numbering: v })}
        options={[
          { value: 'v1', label: 'Block by block' },
          { value: 'serpentine', label: 'Along the roads' },
        ]}
      />
    </div>
  );
}

export function RoadsPanel() {
  const r = useProject((s) => s.params.roads);
  const mode = useProject((s) => s.params.mode);
  return (
    <div>
      <Field
        label="Frontage road"
        unit="m"
        value={r.frontage}
        min={6}
        max={30}
        step={0.1}
        onChange={(v) => setSection('roads', { frontage: v })}
      />
      <Field
        label="Main road"
        unit="m"
        value={r.spine}
        min={6}
        max={30}
        step={0.1}
        onChange={(v) => setSection('roads', { spine: v })}
      />
      <Field
        label="Road along the boundary"
        unit="m"
        value={r.boundary}
        min={0}
        max={18}
        step={0.5}
        onChange={(v) => setSection('roads', { boundary: v })}
      />
      <Toggle
        label="Cut back road corners"
        hint={mode === 'parity' ? BASIC : 'Splay sizes from the table below'}
        checked={r.splays}
        onChange={(v) => setSection('roads', { splays: v })}
      />
      <Toggle
        label="Widen roads longer than 600 m to 18 m"
        hint={mode === 'parity' ? BASIC : undefined}
        checked={r.hierarchy}
        onChange={(v) => setSection('roads', { hierarchy: v })}
      />
      <Caps className="mt-4 mb-1">Road widths by length</Caps>
      <table className="num w-full text-[13px]">
        <caption className="pb-1.5 text-left text-muted">GO Ms 105, Rule 5(3)</caption>
        <thead className="text-muted">
          <tr>
            <th className="text-left font-normal">Length</th>
            <th className="text-right font-normal">Road</th>
            <th className="text-right font-normal">Splay</th>
            <th className="text-right font-normal">Carriageway</th>
          </tr>
        </thead>
        <tbody>
          {ROAD_TABLE.map((b, i) => (
            <tr key={i} className="border-t border-line">
              <td className="py-1.5">{i === 0 ? 'Up to 600 m' : i === 1 ? 'Up to 1,000 m' : 'Longer'}</td>
              <td className="text-right">{b.row} m</td>
              <td className="text-right">{b.splay} m</td>
              <td className="text-right">{b.carriageway}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function OpenPanel() {
  const o = useProject((s) => s.params.open);
  return (
    <div>
      <Field
        label="Total set aside"
        unit="%"
        value={o.total}
        min={0}
        max={30}
        step={0.5}
        onChange={(v) => setSection('open', { total: v })}
      />
      <Field
        label="Parks"
        unit="%"
        value={o.park}
        min={0}
        max={30}
        step={0.5}
        onChange={(v) => setSection('open', { park: v })}
      />
      <Field
        label="Utilities"
        unit="%"
        value={o.util}
        min={0}
        max={5}
        step={0.5}
        onChange={(v) => setSection('open', { util: v })}
      />
      <Field
        label="Social infrastructure"
        unit="%"
        value={o.social}
        min={0}
        max={5}
        step={0.5}
        onChange={(v) => setSection('open', { social: v })}
      />
      <Caps className="mt-4 mb-1.5">Where parks go</Caps>
      <Select
        label="Where parks go"
        value={o.placement}
        onChange={(v) => setSection('open', { placement: v })}
        options={[
          { value: 'central', label: 'One centre' },
          { value: 'distributed', label: 'Spread out' },
          { value: 'buffer', label: 'By buffers' },
          { value: 'vastu', label: 'By Vastu, north-east first' },
        ]}
      />
      <Field
        label="Smallest park"
        unit="m²"
        value={o.minPocket}
        min={0}
        max={5000}
        step={50}
        onChange={(v) => setSection('open', { minPocket: v })}
      />
    </div>
  );
}

export function BuiltPanel() {
  const b = useProject((s) => s.params.built);
  return (
    <div>
      <Caps className="mb-1.5">Floors</Caps>
      <Segmented
        size="sm"
        label="Floors"
        value={String(b.floors)}
        onChange={(v) => setSection('built', { floors: Number(v) })}
        options={[
          { value: '1', label: 'G+1' },
          { value: '2', label: 'G+2' },
          { value: '3', label: 'G+3' },
        ]}
      />
      <Field
        label="Floor height"
        unit="m"
        value={b.floorHeight}
        min={2.8}
        max={4.5}
        step={0.1}
        onChange={(v) => setSection('built', { floorHeight: v })}
      />
      <Toggle
        label="Setbacks by plot size"
        hint="Front setbacks need checking with the authority. Rear and side are assumed."
        checked={b.setbacks}
        onChange={(v) => setSection('built', { setbacks: v })}
      />
    </div>
  );
}

export function MoneyPanel() {
  const m = useProject((s) => s.params.money);
  return (
    <div>
      <Field
        label="Base price"
        hint="₹ per sq yd"
        value={m.baseRate}
        min={5000}
        max={150000}
        step={500}
        onChange={(v) => setSection('money', { baseRate: v })}
      />
      <Field
        label="Development cost"
        hint="₹ per sq yd of all land"
        value={m.devCost}
        min={0}
        max={30000}
        step={100}
        onChange={(v) => setSection('money', { devCost: v })}
      />
      <Field
        label="Road cost"
        hint="₹ per metre of road"
        value={m.roadCostPerM}
        min={0}
        max={200000}
        step={500}
        onChange={(v) => setSection('money', { roadCostPerM: v })}
      />
      <Field
        label="Open space cost"
        hint="₹ per m²"
        value={m.openCostPerM2}
        min={0}
        max={20000}
        step={50}
        onChange={(v) => setSection('money', { openCostPerM2: v })}
      />
      <Field
        label="Land cost"
        hint="₹ per acre"
        value={m.landCost}
        min={0}
        max={200000000}
        step={500000}
        onChange={(v) => setSection('money', { landCost: v })}
      />
      <Field
        label="Approval fees"
        hint="₹ per m²"
        value={m.approvalFee}
        min={0}
        max={2000}
        step={10}
        onChange={(v) => setSection('money', { approvalFee: v })}
      />
      <Toggle
        label="Road impact fee"
        hint="Full development charge, or half when a 15 m road is planned to be 18 m"
        checked={m.roadImpactFee}
        onChange={(v) => setSection('money', { roadImpactFee: v })}
      />
      <Field
        label="Plots mortgaged"
        unit="%"
        value={m.mortPct}
        min={0}
        max={50}
        step={1}
        onChange={(v) => setSection('money', { mortPct: v })}
      />
      <Row label="Which plots">
        <Select
          label="Which plots are mortgaged"
          value={m.mortPolicy}
          onChange={(v) => setSection('money', { mortPolicy: v })}
          options={[
            { value: 'highest', label: 'Highest numbers' },
            { value: 'contiguous', label: 'Contiguous blocks' },
            { value: 'lowest-value', label: 'Lowest value' },
          ]}
        />
      </Row>
      <Field
        label="Released after"
        unit="months"
        value={m.releaseMonths}
        min={0}
        max={72}
        step={1}
        onChange={(v) => setSection('money', { releaseMonths: v })}
      />
      <Field
        label="Plots sold each month"
        value={m.velocity}
        min={1}
        max={60}
        step={1}
        onChange={(v) => setSection('money', { velocity: v })}
      />
      <Field
        label="Price rise each year"
        unit="%"
        value={m.escalation}
        min={0}
        max={20}
        step={0.5}
        onChange={(v) => setSection('money', { escalation: v })}
      />
      <Field
        label="Discount rate"
        hint="Used for present value"
        unit="%"
        value={m.discount}
        min={0}
        max={30}
        step={0.5}
        onChange={(v) => setSection('money', { discount: v })}
      />
      <Caps className="mt-4">Price adjustments</Caps>
      <p className="mt-0.5 mb-2 text-[13px] text-muted">Added to the base price for each plot.</p>
      <div className="grid grid-cols-2 gap-x-4 gap-y-2">
        {DIRS.map((d) => (
          <label key={d} className="text-[13px]">
            {facingName(d)}
            <NumberInput
              label={`${facingName(d)}-facing adjustment`}
              value={Math.round(m.premiums[d] * 100)}
              step={1}
              min={-30}
              max={30}
              unit="%"
              onChange={(v) => setSection('money', { premiums: { ...m.premiums, [d]: v / 100 } })}
            />
          </label>
        ))}
        <label className="text-[13px]">
          Corner plot, add
          <NumberInput
            label="Corner premium"
            value={Math.round(m.corner * 100)}
            step={1}
            min={0}
            max={40}
            unit="%"
            onChange={(v) => setSection('money', { corner: v / 100 })}
          />
        </label>
        <label className="text-[13px]">
          Irregular plot, take off
          <NumberInput
            label="Irregular discount"
            value={Math.round(m.irregular * 100)}
            step={1}
            min={0}
            max={40}
            unit="%"
            onChange={(v) => setSection('money', { irregular: v / 100 })}
          />
        </label>
      </div>
    </div>
  );
}

/** Gated apartments: floors, flat mix and tower placement, edited on the layout parameters. */
export function TowersPanel() {
  const t = useProject((s) => s.params.towers);
  const authority = useProject((s) => s.params.site.authority);
  const put = (patch: Partial<TowerSpec>) =>
    useProject.getState().update((p) => {
      const next = { ...p.towers, ...patch };
      // Keep blocks sized for a row of two towers whenever the floor plate or spacing changes.
      return { ...p, towers: next, plots: { ...p.plots, ...blocksForTowers(next) } };
    });
  const plate = floorPlate(t);
  const per = t.mix.reduce((s, m) => s + m.perFloor, 0);
  const flat = (i: number, p: Partial<TowerSpec['mix'][number]>) =>
    put({ mix: t.mix.map((x, j) => (j === i ? { ...x, ...p } : x)) });
  return (
    <div>
      <Caps>Flats on every floor</Caps>
      <p className="num text-[13px] text-muted">
        {per} flats on a floor of about {Math.round(plate.area)} m² ({Math.round(plate.width)} × {t.depth} m)
      </p>
      {t.mix.map((m, i) => (
        <div key={i} className={cx('pt-3', i > 0 && 'mt-2 border-t border-line')}>
          <div className="flex items-center gap-1">
            <input
              aria-label={`Name of flat type ${i + 1}`}
              value={m.name}
              onChange={(e) => flat(i, { name: e.target.value })}
              className="ctl h-9 min-w-0 flex-1 rounded border border-line-strong bg-surface px-2.5 text-[14px] font-medium"
            />
            <IconButton
              icon="trash"
              label={`Remove ${m.name}`}
              reason={t.mix.length <= 1 ? 'A tower needs at least one flat type' : undefined}
              onClick={() => put({ mix: t.mix.filter((_, j) => j !== i) })}
            />
          </div>
          <Field
            label="On each floor"
            value={m.perFloor}
            min={0}
            max={12}
            step={1}
            onChange={(v) => flat(i, { perFloor: v })}
          />
          <Field
            label="Carpet area"
            unit="sq ft"
            value={m.carpetSqft}
            min={300}
            max={6000}
            step={25}
            onChange={(v) => flat(i, { carpetSqft: v })}
          />
        </div>
      ))}
      <Button
        size="sm"
        variant="outline"
        className="mt-1"
        onClick={() => put({ mix: [...t.mix, { name: '4 BHK', perFloor: 1, carpetSqft: 2600 }] })}
      >
        <Icon name="plus" size={16} /> Add a flat type
      </Button>
      <Caps className="mt-5">Towers</Caps>
      <Field label="Floors" value={t.floors} min={1} max={80} step={1} onChange={(v) => put({ floors: v })} />
      <Field
        label="Floor height"
        unit="m"
        value={t.floorHeight}
        min={2.7}
        max={4.5}
        step={0.1}
        onChange={(v) => put({ floorHeight: v })}
      />
      <Field
        label="Setback from the boundary"
        unit="m"
        value={t.setback}
        min={3}
        max={40}
        step={0.5}
        onChange={(v) => put({ setback: v })}
      />
      <Field
        label="Gap between towers"
        unit="m"
        value={t.gap}
        min={3}
        max={60}
        step={0.5}
        onChange={(v) => put({ gap: v })}
      />
      <p className="text-[13px] text-muted">
        {highRiseHint(authority, t.floors, t.floorHeight)} Feasibility checks the setback, road and gap.
      </p>
      <Caps className="mt-5">Prices and sales</Caps>
      <Field
        label="Loading"
        hint="Super built-up area divided by carpet area"
        value={t.loading}
        min={1}
        max={2}
        step={0.01}
        onChange={(v) => put({ loading: v })}
      />
      <Field
        label="Price"
        hint="₹ per sq ft"
        value={t.ratePerSqft}
        min={1000}
        max={50000}
        step={100}
        onChange={(v) => put({ ratePerSqft: v })}
      />
      <Field
        label="Extra per floor up"
        hint="₹ per sq ft for each floor"
        value={t.floorRise ?? 0}
        min={0}
        max={500}
        step={5}
        onChange={(v) => put({ floorRise: v })}
      />
      <Field
        label="Extra starts from floor"
        value={t.floorRiseFrom ?? 0}
        min={0}
        max={80}
        step={1}
        onChange={(v) => put({ floorRiseFrom: v })}
      />
      <Field
        label="Building cost"
        hint="₹ per sq ft"
        value={t.buildCostPerSqft}
        min={500}
        max={20000}
        step={100}
        onChange={(v) => put({ buildCostPerSqft: v })}
      />
      <Field
        label="Flats sold each month"
        value={t.unitsPerMonth}
        min={1}
        max={500}
        step={1}
        onChange={(v) => put({ unitsPerMonth: v })}
      />
    </div>
  );
}
