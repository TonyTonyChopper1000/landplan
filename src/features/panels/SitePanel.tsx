import { useProject, setSection, setParam } from '@/state/project';
import { useUi } from '@/state/ui';
import { go105 } from '@/state/actions';
import { PRESETS, PRESET_LABELS, parcelFor, presetParcel } from '@/engine/parcel';
import { reconcile } from '@/engine/reconcile';
import { authorityOptions } from '@/rules/profiles';
import { ACRE, GUNTA, area as polyArea } from '@/engine/geometry';
import type { Authority, PresetId } from '@/engine/types';
import { Button, Caps, cx, Field, NumberInput, Row, Segmented, Select } from '@/components/ui/controls';
import { Icon } from '@/components/ui/Icon';
import { fmtInt } from '@/lib/format';
import { BearingsEditor } from './BearingsEditor';
import { ImportParcel } from './ImportParcel';

const text = 'ctl mt-1 h-9 w-full rounded border border-line-strong bg-surface px-2.5 text-[14px]';

export function SitePanel() {
  const site = useProject((s) => s.params.site);
  const mode = useProject((s) => s.params.mode);
  const custom = site.source !== 'preset' && site.polygon && site.polygon.length >= 3;
  const a = custom ? polyArea(site.polygon!) : site.acres * ACRE;
  const startDraw = () => {
    if (!site.polygon) setSection('site', { polygon: presetParcel(site.preset, site.acres) });
    setSection('site', { source: 'drawn' });
    useUi.setState({ tool: 'parcel', tab: 'studio' });
  };
  const r = reconcile(a, site.recordAcres, site.recordGuntas);
  return (
    <div>
      <p className="num text-[14px]">
        <span className="stone text-[30px] leading-tight">{(a / ACRE).toFixed(2)} acres</span>
        <span className="block text-[13px] text-muted">
          {fmtInt(a)} m², or {(a / GUNTA).toFixed(1)} guntas
        </span>
      </p>
      <Caps className="mt-4 mb-1.5">Boundary</Caps>
      <Segmented
        size="sm"
        label="Boundary"
        value={site.source}
        onChange={(v) => {
          if (v !== 'preset' && !site.polygon)
            setSection('site', { polygon: presetParcel(site.preset, site.acres) });
          setSection('site', { source: v });
          if (v === 'drawn') useUi.setState({ tool: 'parcel' });
        }}
        options={[
          { value: 'preset', label: 'Shape' },
          { value: 'drawn', label: 'Draw' },
          { value: 'table', label: 'Survey' },
          { value: 'import', label: 'File' },
        ]}
        className="[&>button]:px-1.5"
      />
      {site.source === 'preset' && (
        <>
          <div className="mt-2 grid grid-cols-5 gap-1.5" role="group" aria-label="Standard shapes">
            {(Object.keys(PRESETS) as PresetId[]).map((id) => {
              const pts = PRESETS[id];
              const w = Math.max(...pts.map((q) => q[0]));
              const h = Math.max(...pts.map((q) => q[1]));
              const on = site.preset === id;
              return (
                <button
                  key={id}
                  type="button"
                  aria-pressed={on}
                  title={PRESET_LABELS[id]}
                  aria-label={PRESET_LABELS[id]}
                  onClick={() => setSection('site', { preset: id })}
                  className={cx(
                    'flex aspect-square items-center justify-center rounded border',
                    on ? 'border-action bg-tint' : 'border-line hover:bg-sunken',
                  )}
                >
                  <svg viewBox={`-0.1 -0.1 ${w + 0.2} ${h + 0.2}`} className="h-7 w-7" aria-hidden>
                    <polygon
                      points={pts.map(([x, y]) => `${x},${h - y}`).join(' ')}
                      fill="none"
                      stroke={on ? 'var(--action)' : 'var(--muted)'}
                      strokeWidth={0.07}
                      strokeLinejoin="round"
                    />
                  </svg>
                </button>
              );
            })}
          </div>
          <Field
            label="Land area"
            unit="acres"
            value={site.acres}
            min={1}
            max={120}
            step={0.5}
            onChange={(v) => setSection('site', { acres: v })}
          />
        </>
      )}
      {site.source === 'drawn' && (
        <div className="mt-2 space-y-2">
          <div className="flex flex-wrap gap-1.5">
            <Button variant="outline" size="sm" onClick={startDraw}>
              <Icon name="edit" size={16} /> Edit on plan
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => useUi.setState({ mapTrace: true, tab: 'studio' })}
            >
              <Icon name="map" size={16} /> Trace on map
            </Button>
          </div>
          <p className="text-[13px] text-muted">
            Drag a corner to move it. Click the middle of an edge to add one, or Alt-click a corner to remove
            it. Corners snap to 1 m.
          </p>
        </div>
      )}
      {site.source === 'table' && <BearingsEditor />}
      {site.source === 'import' && <ImportParcel />}
      <Field
        label="Rotate north"
        unit="°"
        value={site.northOffset}
        min={-180}
        max={180}
        step={1}
        onChange={(v) => setSection('site', { northOffset: v })}
      />

      <Caps className="mt-4 mb-1.5">Authority</Caps>
      <Select
        label="Authority"
        className="w-full"
        value={site.authority}
        onChange={(v) => setSection('site', { authority: v as Authority })}
        options={authorityOptions()}
      />
      <Button variant="outline" className="mt-2 w-full" onClick={go105}>
        <Icon name="shield" /> Apply GO 105 standards
      </Button>
      <p className="mt-1.5 text-[13px] text-muted">
        Sets roads, open space, plot minimums and mortgage to the GO Ms 105 values. You can undo it.
      </p>

      <Caps className="mt-4 mb-1.5">Layout method</Caps>
      <Segmented
        size="sm"
        label="Layout method"
        value={mode}
        onChange={(v) => setParam('mode', v)}
        options={[
          { value: 'rules', label: 'Follows rules' },
          { value: 'parity', label: 'Basic' },
        ]}
      />
      <p className="mt-1.5 text-[13px] text-muted">
        {mode === 'rules'
          ? 'Applies minimum plot width, corner splays, wider roads on long runs and mixed depths while placing plots.'
          : 'The original method. It repeats older studies exactly, but ignores minimum width, corner splays and wider roads on long runs.'}
      </p>

      <Caps className="mt-4">Approach road</Caps>
      <Field
        label="Width today"
        unit="m"
        value={site.approachExisting}
        min={0}
        max={60}
        step={0.5}
        onChange={(v) => setSection('site', { approachExisting: v })}
      />
      <Field
        label="Master plan width"
        unit="m"
        value={site.approachMP}
        min={0}
        max={60}
        step={0.5}
        onChange={(v) => setSection('site', { approachMP: v })}
      />
      <Row label="Which side it is on">
        <Select
          label="Which side the approach road is on"
          value={site.approachEdge === null ? 'auto' : String(site.approachEdge)}
          onChange={(v) => setSection('site', { approachEdge: v === 'auto' ? null : Number(v) })}
          options={[
            { value: 'auto', label: 'South side' },
            ...parcelFor({ ...useProject.getState().params }).map((_, i) => ({
              value: String(i),
              label: `Edge ${i + 1}`,
            })),
          ]}
        />
      </Row>
      <Field
        label="Land lost to road widening"
        unit="m²"
        value={site.roadAffected}
        min={0}
        max={10000}
        step={10}
        onChange={(v) => setSection('site', { roadAffected: v })}
      />

      <Caps className="mt-4 mb-1.5">Title record</Caps>
      <div className="grid grid-cols-2 gap-2">
        <NumberInput
          label="Area on record"
          unit="acres"
          value={site.recordAcres}
          min={0}
          step={1}
          onChange={(v) => setSection('site', { recordAcres: v })}
        />
        <NumberInput
          label="Area on record"
          unit="guntas"
          value={site.recordGuntas}
          min={0}
          max={39.99}
          step={1}
          onChange={(v) => setSection('site', { recordGuntas: v })}
        />
      </div>
      {r.areaMismatchPct !== null && (
        <p className={cx('num mt-1.5 text-[13px]', r.warning ? 'text-fail-ink' : 'text-muted')} role="status">
          {Math.abs(r.areaMismatchPct) < 0.005
            ? 'The boundary matches the record.'
            : `The boundary is ${Math.abs(r.areaMismatchPct).toFixed(2)}% ${r.areaMismatchPct >= 0 ? 'larger' : 'smaller'} than the record${r.warning ? ', more than the 2% allowed. Check the survey.' : ', within the 2% allowed.'}`}
        </p>
      )}
      <label className="mt-3 block text-[14px]">
        Survey numbers
        <input
          className={text}
          value={site.surveyNos}
          onChange={(e) => setSection('site', { surveyNos: e.target.value })}
          placeholder="112/A, 113"
        />
      </label>
      <label className="mt-3 block text-[14px]">
        Drawing revision
        <input
          className={text}
          value={site.revision}
          onChange={(e) => setSection('site', { revision: e.target.value })}
        />
      </label>
    </div>
  );
}
