import { useEffect, useRef, useState } from 'react';
import { Map as MlMap, type GeoJSONSource } from 'maplibre-gl';
import type { Feature } from 'geojson';
import 'maplibre-gl/dist/maplibre-gl.css';
import '@/lib/maplibre';
import { useProject, setSection } from '@/state/project';
import { useUi } from '@/state/ui';
import { centre } from '@/engine/parcel';
import { ensureCCW, area } from '@/engine/geometry';
import { lonLatToLocal } from '@/lib/geo';
import { Button, Notice } from '@/components/ui/controls';
import { themes } from '@/theme/tokens';
import { acres } from '@/lib/format';

type LL = [number, number];

export default function MapTrace() {
  const anchor = useProject((s) => s.params.site.anchor);
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<MlMap | null>(null);
  const [pts, setPts] = useState<LL[]>([]);
  const [failed, setFailed] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!box.current) return;
    const m = new MlMap({
      container: box.current,
      center: [anchor.lon, anchor.lat],
      zoom: 16,
      attributionControl: { compact: true },
      style: {
        version: 8,
        sources: {
          sat: {
            type: 'raster',
            tiles: [
              'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
            ],
            tileSize: 256,
            attribution: 'Imagery © Esri, Maxar, Earthstar Geographics',
          },
        },
        layers: [{ id: 'sat', type: 'raster', source: 'sat' }],
      },
    });
    m.on('load', () => setReady(true));
    m.on('styledata', () => setReady(true));
    m.on('error', () => setFailed(true));
    m.on('click', (e) => setPts((p) => [...p, [e.lngLat.lng, e.lngLat.lat]]));
    m.doubleClickZoom.disable();
    m.getCanvas().style.cursor = 'crosshair';
    map.current = m;
    return () => m.remove();
  }, [anchor.lat, anchor.lon]);

  useEffect(() => {
    const m = map.current;
    if (!m || !ready) return;
    const data: Feature = {
      type: 'Feature',
      properties: {},
      geometry:
        pts.length > 2
          ? { type: 'Polygon', coordinates: [[...pts, pts[0]]] }
          : { type: 'LineString', coordinates: pts },
    };
    const apply = () => {
      const src = m.getSource('trace') as GeoJSONSource | undefined;
      if (src) src.setData(data);
      else {
        m.addSource('trace', { type: 'geojson', data });
        m.addLayer({
          id: 'trace-fill',
          type: 'fill',
          source: 'trace',
          paint: { 'fill-color': themes.light.halo, 'fill-opacity': 0.25 },
        });
        m.addLayer({
          id: 'trace-under',
          type: 'line',
          source: 'trace',
          paint: { 'line-color': '#ffffff', 'line-width': 6 },
        });
        m.addLayer({
          id: 'trace-line',
          type: 'line',
          source: 'trace',
          paint: { 'line-color': themes.light.accent, 'line-width': 3 },
        });
        m.addLayer({
          id: 'trace-pt',
          type: 'circle',
          source: 'trace',
          paint: {
            'circle-radius': 5,
            'circle-color': '#ffffff',
            'circle-stroke-color': themes.light.accent,
            'circle-stroke-width': 2.5,
          },
        });
      }
    };
    if (ready) apply();
  }, [pts, ready]);

  const local =
    pts.length >= 3
      ? lonLatToLocal(
          pts,
          pts.reduce((a, p) => [a[0] + p[0] / pts.length, a[1] + p[1] / pts.length], [0, 0]),
        )
      : null;

  const use = () => {
    if (!local || pts.length < 3) return;
    const c = pts.reduce((a, p) => [a[0] + p[0] / pts.length, a[1] + p[1] / pts.length], [0, 0]);
    setSection('site', {
      polygon: centre(ensureCCW(local)),
      source: 'drawn',
      anchor: { lon: c[0], lat: c[1] },
      bearings: [],
    });
    useUi.setState({ mapTrace: false, tool: 'parcel' });
  };

  const close = () => useUi.setState({ mapTrace: false });
  return (
    <div
      role="region"
      aria-label="Trace the boundary on a map"
      onKeyDown={(e) => e.key === 'Escape' && close()}
      className="absolute inset-0 z-20 flex flex-col bg-ground"
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-line bg-surface px-3 py-2">
        <div className="min-w-0">
          <h2 className="font-display text-[16px] font-semibold">Trace the boundary</h2>
          <p className="num text-[13px] text-muted" role="status">
            {pts.length === 0
              ? 'Click each corner of the land in order.'
              : `${pts.length} ${pts.length === 1 ? 'corner' : 'corners'}${local ? `, ${acres(area(local))}` : ''}`}
          </p>
        </div>
        <div className="ml-auto flex gap-1.5">
          <Button
            onClick={() => setPts((p) => p.slice(0, -1))}
            reason={pts.length ? undefined : 'No corners yet'}
          >
            Remove last
          </Button>
          <Button variant="outline" onClick={close}>
            Cancel
          </Button>
          <Button
            variant="primary"
            onClick={use}
            reason={pts.length < 3 ? 'Mark at least three corners' : undefined}
          >
            Use this boundary
          </Button>
        </div>
      </div>
      <div ref={box} className="relative flex-1" />
      {failed && (
        <Notice tone="warn" className="absolute bottom-3 left-3 max-w-[min(420px,calc(100%-24px))]">
          Satellite pictures did not load, so there is nothing to trace over. Cancel and enter the survey,
          import a file, or try again when you are online.
        </Notice>
      )}
    </div>
  );
}
