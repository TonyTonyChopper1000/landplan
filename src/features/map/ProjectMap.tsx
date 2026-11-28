// Project on a real map: OpenStreetMap (OpenFreeMap vector tiles, 3D buildings) or Esri satellite,
// tilt and rotate like Google Earth, with the layout overlaid and villas / towers extruded to their
// real heights. Address search (Nominatim) and "Place project here" for standard-shape sites.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Map as MlMap, NavigationControl, ScaleControl, type GeoJSONSource, type StyleSpecification } from 'maplibre-gl';
import type { Feature, FeatureCollection } from 'geojson';
import 'maplibre-gl/dist/maplibre-gl.css';
import '@/lib/maplibre';
import { difference, union } from '@/engine/clip';
import { rotate, type Pt, type Region } from '@/engine/geometry';
import { footprint } from '@/engine/massing';
import { placeTowers } from '@/engine/towers';
import type { Layout } from '@/engine/types';
import { localToLonLat, siteIsGeoreferenced } from '@/lib/geo';
import { geocode, GEOCODE_ATTRIBUTION, type Place } from '@/lib/geocode';
import { setSection } from '@/state/project';

const OSM_STYLE = 'https://tiles.openfreemap.org/styles/liberty';
const GLYPHS = 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf';
const ESRI = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';
const ESRI_LABELS = 'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}';
const ESRI_ROADS = 'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}';

const SATELLITE: StyleSpecification = {
  version: 8,
  glyphs: GLYPHS,
  sources: {
    sat: { type: 'raster', tiles: [ESRI], tileSize: 256, maxzoom: 19, attribution: 'Imagery © Esri, Maxar, Earthstar Geographics' },
    roads: { type: 'raster', tiles: [ESRI_ROADS], tileSize: 256, maxzoom: 19 },
    places: { type: 'raster', tiles: [ESRI_LABELS], tileSize: 256, maxzoom: 19 },
  },
  layers: [
    { id: 'bg', type: 'background', paint: { 'background-color': '#1b2027' } },
    { id: 'sat', type: 'raster', source: 'sat' },
    { id: 'ref-roads', type: 'raster', source: 'roads', paint: { 'raster-opacity': 0.65 } },
    { id: 'ref-places', type: 'raster', source: 'places' },
  ],
};

const STATUS_FILL: Record<string, string> = { Available: '#2fae5a', Booked: '#f2b632', Sold: '#d94848', Held: '#8c939c', Mortgaged: '#6f86b0' };

/** The layout as lon/lat features, with heights for extrusion. */
export function projectGeo(layout: Layout): FeatureCollection {
  const p = layout.params;
  const anchor = p.site.anchor;
  const ll = (r: Pt[]) => [...r, r[0]].map((q) => localToLonLat(q, anchor));
  const poly = (reg: Region, props: Record<string, unknown>): Feature[] => reg.filter((r) => r.length >= 3).map((r) => ({ type: 'Feature', properties: props, geometry: { type: 'Polygon', coordinates: [ll(r)] } }));
  const out: Feature[] = [];
  const blocks = union(layout.blocks.flatMap((b) => b.region));
  out.push(...poly(difference([layout.parcel], blocks), { kind: 'road' }));
  for (const o of layout.open) out.push(...poly(o.region, { kind: o.use === 'park' ? 'open' : 'util' }));
  for (const b of layout.buffers) out.push(...poly(b.region, { kind: 'buffer' }));
  const type = p.site.projectType ?? 'plots';
  for (const q of layout.plots) {
    const st = p.inventory[q.no]?.status ?? (q.mortgaged ? 'Mortgaged' : 'Available');
    out.push(...poly(q.region, { kind: 'plot', no: q.no, fill: type === 'farm' ? '#7d8f4a' : STATUS_FILL[st] ?? '#2fae5a' }));
  }
  // Built form: villas from their setbacks; towers from the engine's placement.
  const theta = (layout.theta * Math.PI) / 180;
  let a = 0;
  let cx = 0;
  let cy = 0;
  const ps = layout.parcel;
  for (let i = 0; i < ps.length; i++) {
    const q = ps[i];
    const r = ps[(i + 1) % ps.length];
    const f = q.x * r.y - r.x * q.y;
    a += f;
    cx += (q.x + r.x) * f;
    cy += (q.y + r.y) * f;
  }
  const origin = { x: cx / (3 * a), y: cy / (3 * a) };
  if (type === 'villas' || type === 'plots') {
    const h = (p.built.floors + 1) * p.built.floorHeight;
    for (const q of layout.plots) {
      if (q.irregular) continue;
      const f = footprint(q, p.built.setbacks);
      const r = q.rect;
      const y0 = q.row === -1 ? r.y0 + f.sb.front : r.y0 + f.sb.rear;
      const y1 = q.row === -1 ? r.y1 - f.sb.rear : r.y1 - f.sb.front;
      const ring = [
        { x: r.x0 + f.sb.side, y: y0 },
        { x: r.x1 - f.sb.side, y: y0 },
        { x: r.x1 - f.sb.side, y: y1 },
        { x: r.x0 + f.sb.side, y: y1 },
      ].map((v) => rotate(v, theta, origin));
      out.push({ type: 'Feature', properties: { kind: type === 'villas' ? 'villa' : 'ghost', height: h, no: q.no }, geometry: { type: 'Polygon', coordinates: [ll(ring)] } });
    }
  }
  if (type === 'apartments')
    for (const t of placeTowers(layout, p.towers)) {
      const ta = (t.theta * Math.PI) / 180;
      const u = { x: Math.cos(ta), y: Math.sin(ta) };
      const v = { x: -u.y, y: u.x };
      const P = (x: number, y: number) => ({ x: t.centre.x + u.x * x + v.x * y, y: t.centre.y + u.y * x + v.y * y });
      const ring = [P(-t.w / 2, -t.d / 2), P(t.w / 2, -t.d / 2), P(t.w / 2, t.d / 2), P(-t.w / 2, t.d / 2)];
      out.push({ type: 'Feature', properties: { kind: 'tower', height: t.height + 5, name: t.name }, geometry: { type: 'Polygon', coordinates: [ll(ring)] } });
      out.push({ type: 'Feature', properties: { kind: 'tower-label', name: `${t.name} · ${t.floors}F` }, geometry: { type: 'Point', coordinates: localToLonLat(t.centre, anchor) } });
    }
  out.push({ type: 'Feature', properties: { kind: 'parcel' }, geometry: { type: 'Polygon', coordinates: [ll(layout.parcel)] } });
  return { type: 'FeatureCollection', features: out };
}

function addProjectLayers(m: MlMap, data: FeatureCollection) {
  if (m.getSource('project')) {
    (m.getSource('project') as GeoJSONSource).setData(data);
    return;
  }
  m.addSource('project', { type: 'geojson', data });
  const k = (v: string) => ['==', ['get', 'kind'], v] as ['==', ['get', string], string];
  m.addLayer({ id: 'p-road', type: 'fill', source: 'project', filter: k('road'), paint: { 'fill-color': '#2b2f36', 'fill-opacity': 0.85 } });
  m.addLayer({ id: 'p-open', type: 'fill', source: 'project', filter: k('open'), paint: { 'fill-color': '#3e9b4f', 'fill-opacity': 0.85 } });
  m.addLayer({ id: 'p-util', type: 'fill', source: 'project', filter: k('util'), paint: { 'fill-color': '#b08a3e', 'fill-opacity': 0.85 } });
  m.addLayer({ id: 'p-buffer', type: 'fill', source: 'project', filter: k('buffer'), paint: { 'fill-color': '#3fc1d9', 'fill-opacity': 0.35 } });
  m.addLayer({ id: 'p-plot', type: 'fill', source: 'project', filter: k('plot'), paint: { 'fill-color': ['get', 'fill'], 'fill-opacity': 0.55 } });
  m.addLayer({ id: 'p-plot-line', type: 'line', source: 'project', filter: k('plot'), paint: { 'line-color': '#ffffff', 'line-width': 0.6, 'line-opacity': 0.8 } });
  m.addLayer({ id: 'p-parcel', type: 'line', source: 'project', filter: k('parcel'), paint: { 'line-color': '#ff6b1a', 'line-width': 2.5 } });
  m.addLayer({
    id: 'p-built',
    type: 'fill-extrusion',
    source: 'project',
    filter: ['in', ['get', 'kind'], ['literal', ['villa', 'tower', 'ghost']]],
    paint: {
      'fill-extrusion-color': ['match', ['get', 'kind'], 'tower', '#e7e2d8', 'villa', '#efe6d6', '#ffffff'],
      'fill-extrusion-height': ['get', 'height'],
      'fill-extrusion-base': 0,
      'fill-extrusion-opacity': 0.92,
      'fill-extrusion-vertical-gradient': true,
    },
  });
  // Text needs the style's glyphs; the plain fallback background has none.
  if (!m.getStyle().glyphs) return;
  m.addLayer({
    id: 'p-tower-label',
    type: 'symbol',
    source: 'project',
    filter: k('tower-label'),
    layout: { 'text-field': ['get', 'name'], 'text-font': ['Noto Sans Regular'], 'text-size': 12, 'text-offset': [0, -1.2] },
    paint: { 'text-color': '#ffffff', 'text-halo-color': '#111', 'text-halo-width': 1.4 },
  });
}

export default function ProjectMap({ layout }: { layout: Layout }) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<MlMap | null>(null);
  const [base, setBase] = useState<'map' | 'satellite'>('map');
  const [tilt, setTilt] = useState(true);
  const [q, setQ] = useState('');
  const [results, setResults] = useState<Place[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const site = layout.params.site;
  const located = siteIsGeoreferenced(site);
  const movable = site.source === 'preset' || site.source === 'table';
  const data = useMemo(() => projectGeo(layout), [layout]);
  const dataRef = useRef(data);
  dataRef.current = data;
  const bounds = useMemo((): [[number, number], [number, number]] => {
    const pts = layout.parcel.map((p) => localToLonLat(p, site.anchor));
    return [
      [Math.min(...pts.map((p) => p[0])), Math.min(...pts.map((p) => p[1]))],
      [Math.max(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[1]))],
    ];
  }, [layout.parcel, site.anchor]);

  useEffect(() => {
    if (!box.current) return;
    const m = new MlMap({ container: box.current, style: OSM_STYLE, bounds, fitBoundsOptions: { padding: 80 }, pitch: 60, bearing: -20, maxPitch: 80, attributionControl: { compact: true } });
    m.addControl(new NavigationControl({ visualizePitch: true }), 'top-right');
    m.addControl(new ScaleControl({ unit: 'metric' }), 'bottom-left');
    m.on('style.load', () => addProjectLayers(m, dataRef.current));
    // If the base map cannot load, fall back to a plain background so the project still shows.
    let fellBack = false;
    m.on('error', (e) => {
      const src = (e as unknown as { sourceId?: string }).sourceId;
      if (src === 'project' || fellBack) return;
      if (!m.isStyleLoaded() || !src) {
        fellBack = true;
        setFailed(true);
        m.setStyle({ version: 8, sources: {}, layers: [{ id: 'bg', type: 'background', paint: { 'background-color': '#20262e' } }] });
      }
    });
    map.current = m;
    return () => m.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const m = map.current;
    if (m?.isStyleLoaded()) addProjectLayers(m, data);
  }, [data]);

  const switchBase = (b: 'map' | 'satellite') => {
    setBase(b);
    map.current?.setStyle(b === 'map' ? OSM_STYLE : SATELLITE);
  };
  const toggleTilt = () => {
    const next = !tilt;
    setTilt(next);
    map.current?.easeTo({ pitch: next ? 60 : 0, bearing: next ? -20 : 0, duration: 700 });
  };
  // Tall towers need headroom above the site when tilted.
  const tall = layout.params.site.projectType === 'apartments' && tilt;
  const pad = tall ? { top: 220, bottom: 80, left: 80, right: 80 } : 80;
  const fit = () => map.current?.fitBounds(bounds, { padding: pad, pitch: tilt ? 60 : 0, bearing: tilt ? -20 : 0, duration: 900 });

  const search = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const r = await geocode(q);
      setResults(r);
      if (!r.length) setMsg('No match. Try the village, mandal and district, or paste coordinates.');
      else if (r.length === 1) go(r[0]);
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Search failed');
    } finally {
      setBusy(false);
    }
  };
  const go = (p: Place) => {
    const m = map.current;
    if (!m) return;
    if (p.bbox && p.kind !== 'coordinates') m.fitBounds([[p.bbox[0], p.bbox[1]], [p.bbox[2], p.bbox[3]]], { padding: 40, maxZoom: 17, pitch: tilt ? 55 : 0, duration: 1400 });
    else m.flyTo({ center: [p.lon, p.lat], zoom: 16.5, pitch: tilt ? 55 : 0, duration: 1400 });
    setResults(null);
    setMsg(`Showing ${p.name.split(',').slice(0, 3).join(',')}.`);
  };
  const placeHere = () => {
    const c = map.current?.getCenter();
    if (!c) return;
    setSection('site', { anchor: { lat: Math.round(c.lat * 1e6) / 1e6, lon: Math.round(c.lng * 1e6) / 1e6 } });
    setMsg('Project placed at the map centre. Satellite context, sun path and 3D surroundings now use this location.');
  };

  return (
    <div className="relative h-full">
      <div ref={box} className="h-full w-full" aria-label="Project on the map" />
      <div className="absolute top-3 left-3 z-10 w-[min(380px,calc(100%-90px))] space-y-2">
        <form
          className="flex gap-1.5"
          onSubmit={(e) => {
            e.preventDefault();
            void search();
          }}
        >
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search an address, village or coordinates"
            aria-label="Search an address"
            className="h-9 min-w-0 flex-1 rounded-[4px] border border-line bg-asphalt-2/95 px-3 text-[13px] shadow backdrop-blur outline-none focus:border-signal"
          />
          <button type="submit" disabled={busy || !q.trim()} className="h-9 rounded-[4px] bg-signal px-3 text-[13px] font-medium text-[#140800] disabled:opacity-50">
            {busy ? '…' : 'Search'}
          </button>
        </form>
        {results && results.length > 1 && (
          <ul className="max-h-64 overflow-auto rounded-[4px] border border-line bg-asphalt-2/95 text-[12.5px] shadow backdrop-blur" role="listbox" aria-label="Search results">
            {results.map((r, i) => (
              <li key={i}>
                <button type="button" onClick={() => go(r)} className="block w-full px-3 py-2 text-left hover:bg-asphalt-3">
                  {r.name}
                </button>
              </li>
            ))}
          </ul>
        )}
        {msg && <div className="rounded-[4px] bg-asphalt-2/95 px-3 py-2 text-[12px] shadow backdrop-blur" role="status">{msg}</div>}
        {!located && (
          <div className="rounded-[4px] border border-signal/50 bg-asphalt-2/95 px-3 py-2 text-[12px] shadow backdrop-blur">
            This project has no real location yet, so it is shown in Hyderabad. Search the site&apos;s address, centre the map on the land, then press <b>Place project here</b>.
          </div>
        )}
      </div>
      <div className="absolute bottom-8 left-1/2 z-10 flex -translate-x-1/2 flex-wrap items-center gap-1 rounded-full border border-line bg-asphalt-2/95 p-1 text-[12.5px] shadow backdrop-blur">
        {(['map', 'satellite'] as const).map((b) => (
          <button key={b} type="button" aria-pressed={base === b} onClick={() => switchBase(b)} className={`rounded-full px-3 py-1 ${base === b ? 'bg-lane text-asphalt' : 'text-lane-dim hover:text-lane'}`}>
            {b === 'map' ? 'Map · 3D buildings' : 'Satellite'}
          </button>
        ))}
        <span className="mx-1 h-4 w-px bg-line" />
        <button type="button" onClick={toggleTilt} className="rounded-full px-3 py-1 text-lane-dim hover:text-lane">
          {tilt ? '2D' : '3D tilt'}
        </button>
        <button type="button" onClick={fit} className="rounded-full px-3 py-1 text-lane-dim hover:text-lane">
          Fit project
        </button>
        {movable && (
          <button type="button" onClick={placeHere} className="rounded-full bg-signal/15 px-3 py-1 text-signal-ink hover:bg-signal/25" title="Move this standard-shape project to the centre of the map">
            Place project here
          </button>
        )}
      </div>
      <div className="pointer-events-none absolute right-2 bottom-1 z-10 text-[10px] text-white/80 [text-shadow:0_1px_2px_#000]">
        {GEOCODE_ATTRIBUTION} · Map © OpenFreeMap, OpenStreetMap contributors
      </div>
      {failed && (
        <div className="absolute inset-x-0 top-1/2 z-10 mx-auto w-[min(420px,90%)] -translate-y-1/2 rounded-[6px] border border-line bg-asphalt-2 p-4 text-center text-[13px] shadow-lg">
          The map tiles could not load (offline or blocked), so the project is shown on a plain background. Check the connection and pick a base map to retry.
        </div>
      )}
    </div>
  );
}
