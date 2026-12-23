import { useState } from 'react';
import { cx } from '@/components/ui/controls';
import { Icon } from '@/components/ui/Icon';
import { ensureCCW, type Pt } from '@/engine/geometry';
import { centre } from '@/engine/parcel';
import { parseParcelFile } from '@/features/reports/importers';
import { setSection, useProject } from '@/state/project';

export function ImportParcel() {
  const anchor = useProject((s) => s.params.site.anchor);
  const [msg, setMsg] = useState<{ text: string; bad?: boolean } | null>(null);
  const [over, setOver] = useState(false);
  const read = async (f: File | undefined) => {
    setOver(false);
    if (!f) return;
    try {
      const r = parseParcelFile(f.name, await f.text(), anchor);
      const poly: Pt[] = centre(ensureCCW(r.points));
      setSection('site', { polygon: poly, source: 'import', ...(r.anchor ? { anchor: r.anchor } : {}) });
      setMsg({
        text: `${f.name}: boundary with ${poly.length} corners${r.anchor ? ', placed at its map location' : ''}.`,
      });
    } catch (e) {
      setMsg({
        text: `${f.name} was not imported. ${e instanceof Error ? e.message : 'The file could not be read'}. Your boundary has not changed.`,
        bad: true,
      });
    }
  };
  return (
    <div className="mt-2">
      <label
        onDragOver={(e) => (e.preventDefault(), setOver(true))}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => (e.preventDefault(), void read(e.dataTransfer.files[0]))}
        className={cx(
          'flex cursor-pointer flex-col items-center gap-1 rounded border border-dashed border-line-strong px-3 py-4 text-center text-[14px] focus-within:outline-2 focus-within:outline-focus hover:bg-sunken',
          over && 'border-action bg-tint',
        )}
      >
        <Icon name="upload" />
        <span>Choose or drop a boundary file</span>
        <span className="text-[13px] text-muted">GeoJSON, KML or DXF. The first closed shape is used.</span>
        <input
          type="file"
          accept=".geojson,.json,.kml,.dxf"
          className="sr-only"
          onChange={(e) => (void read(e.target.files?.[0]), (e.target.value = ''))}
        />
      </label>
      {msg && (
        <p
          role={msg.bad ? 'alert' : 'status'}
          className={cx('mt-2 text-[13px]', msg.bad ? 'text-fail-ink' : 'text-muted')}
        >
          {msg.text}
        </p>
      )}
    </div>
  );
}
