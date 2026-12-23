import { useProject, setSection } from '@/state/project';
import { bearingsFromPolygon, polygonFromBearings, traverseMisclose, centre } from '@/engine/parcel';
import { Button, cx, IconButton, NumberInput } from '@/components/ui/controls';
import { Icon } from '@/components/ui/Icon';

export function BearingsEditor() {
  const site = useProject((s) => s.params.site);
  const rows = site.bearings.length ? site.bearings : site.polygon ? bearingsFromPolygon(site.polygon) : [];
  const commit = (next: { bearing: number; distance: number }[]) => {
    const poly = next.length >= 3 ? centre(polygonFromBearings(next)) : site.polygon;
    setSection('site', { bearings: next, polygon: poly, source: 'table' });
  };
  const err = traverseMisclose(rows);
  return (
    <div className="mt-2">
      <div className="grid grid-cols-[20px_1fr_1fr_36px] items-center gap-1.5 text-[13px] text-muted">
        <span className="sr-only">Side</span>
        <span className="col-start-2 text-right">Bearing, °</span>
        <span className="text-right">Length, m</span>
      </div>
      {rows.map((r, i) => (
        <div key={i} className="mt-1 grid grid-cols-[20px_1fr_1fr_36px] items-center gap-1.5">
          <span className="num text-[13px] text-muted">{i + 1}</span>
          <NumberInput
            label={`Bearing of side ${i + 1} in degrees`}
            value={r.bearing}
            step={0.01}
            min={0}
            max={360}
            onChange={(v) => commit(rows.map((x, j) => (j === i ? { ...x, bearing: v } : x)))}
          />
          <NumberInput
            label={`Length of side ${i + 1} in metres`}
            value={r.distance}
            step={0.01}
            min={0}
            onChange={(v) => commit(rows.map((x, j) => (j === i ? { ...x, distance: v } : x)))}
          />
          <IconButton
            icon="close"
            size={16}
            label={`Remove side ${i + 1}`}
            onClick={() => commit(rows.filter((_, j) => j !== i))}
          />
        </div>
      ))}
      <Button
        size="sm"
        variant="outline"
        className="mt-2"
        onClick={() => commit([...rows, { bearing: 0, distance: 50 }])}
      >
        <Icon name="plus" size={16} /> Add a side
      </Button>
      <p className={cx('num mt-2 text-[13px]', err > 0.5 ? 'text-fail-ink' : 'text-muted')} role="status">
        {err > 0.5
          ? `The sides miss each other by ${err.toFixed(2)} m. Check the last entries.`
          : `The boundary closes to within ${err.toFixed(2)} m.`}
      </p>
      <p className="mt-1 text-[13px] text-muted">
        Bearings run clockwise from north, 0 to 360°. The last side returns to the start.
      </p>
    </div>
  );
}
