// Wizard "Land boundary": trace corners on Esri satellite imagery, import KML / GeoJSON / DXF,
// or jump to a place from coordinates or a maps link. Once closed, corners can be dragged,
// inserted (midpoint handles) and removed (right-click); an edge can be marked as the approach
// road. Returns a local polygon centred on its centroid, anchored at that centroid.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Map as MlMap, Marker, type GeoJSONSource, type MapMouseEvent } from 'maplibre-gl';
import type { Feature, FeatureCollection } from 'geojson';
import { generate } from '@/engine/layout';
import { difference, union } from '@/engine/clip';
import type { Params, Layout } from '@/engine/types';
import type { Region } from '@/engine/geometry';
import 'maplibre-gl/dist/maplibre-gl.css';
import '@/lib/maplibre';
import { centre } from '@/engine/parcel';
import { area, centroid, signedArea, type Pt } from '@/engine/geometry';
import { lonLatToLocal, localToLonLat } from '@/lib/geo';
import { cornerAngles, crossingEdges, parseLocation, snapSquare } from '@/lib/coords';
import { geocode, GEOCODE_ATTRIBUTION, type Place } from '@/lib/geocode';
import { acres as fmtAcres } from '@/lib/format';
import { Button, buttonClass, Notice } from '@/components/ui/controls';
import { themes } from '@/theme/tokens';
import { parseParcelFile } from '@/features/reports/importers';
import type { Boundary } from './types';

type LL = [number, number];
type Mode = 'draw' | 'edit' | 'road';
const ESRI = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';
const ESRI_LABELS =
  'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}';
const ESRI_ROADS =
  'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}';
const chip = 'bg-surface shadow-[var(--shadow-pop)]';
const T = themes.light;
const HIT = 12; // px

function layoutGeo(l: Layout, anchor: { lat: number; lon: number }): FeatureCollection {
  const ll = (r: Region) => r.map((ring) => [...ring, ring[0]].map((p) => localToLonLat(p, anchor)));
  const blocks = union(l.blocks.flatMap((b) => b.region));
  return {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        properties: { kind: 'road' },
        geometry: { type: 'Polygon', coordinates: ll(difference([l.parcel], blocks)) },
      },
      ...l.open.map((o) => ({
        type: 'Feature' as const,
        properties: { kind: 'open' },
        geometry: { type: 'Polygon' as const, coordinates: ll(o.region) },
      })),
      ...l.plots.map((p) => ({
        type: 'Feature' as const,
        properties: { kind: 'plot' },
        geometry: { type: 'Polygon' as const, coordinates: ll(p.region) },
      })),
    ],
  };
}

const mean = (p: LL[]): LL => p.reduce((a, q) => [a[0] + q[0] / p.length, a[1] + q[1] / p.length], [0, 0]);
const fmtLen = (m: number) => (m >= 1000 ? `${(m / 1000).toFixed(2)} km` : `${m.toFixed(m < 100 ? 1 : 0)} m`);

/** Local metres for a lon/lat ring around a reference point. */
function toLocal(pts: LL[], ref: LL = mean(pts)): Pt[] {
  return lonLatToLocal(pts, ref);
}

/** The point on segment a–b nearest p (pixels), and its distance. */
function segDist(p: { x: number; y: number }, a: { x: number; y: number }, b: { x: number; y: number }) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(p.x - a.x - dx * t, p.y - a.y - dy * t);
}

export default function BoundaryMap({
  value,
  onChange,
  params,
}: {
  value?: Boundary;
  onChange: (b: Boundary | undefined) => void;
  params?: Params;
}) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<MlMap | null>(null);
  const start = value?.anchor ?? { lat: 17.385, lon: 78.4867 };
  const [pts, setPts] = useState<LL[]>(() =>
    value ? value.polygon.map((p) => localToLonLat(p, value.anchor)) : [],
  );
  const [approach, setApproach] = useState<number | null>(value?.approachEdge ?? null);
  const [mode, setMode] = useState<Mode>(value ? 'edit' : 'draw');
  const [cursor, setCursor] = useState<LL | null>(null);
  const [square, setSquare] = useState(false);
  const [labels, setLabels] = useState(true);
  const [msg, setMsg] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [ready, setReady] = useState(false);
  // Refs so map event handlers (bound once) always see current state.
  const st = useRef({ pts, mode, square, approach });
  st.current = { pts, mode, square, approach };
  const drag = useRef<number | null>(null);
  const [picked, setPicked] = useState<number | null>(null);
  const moved = useRef(false);
  // Where the ring came from. Any hand edit turns an import into a drawn boundary.
  const origin = useRef<{ source: Boundary['source']; located: boolean }>({
    source: value?.source ?? 'drawn',
    located: value?.located ?? true,
  });
  const edited = () => {
    origin.current = { source: 'drawn', located: true };
  };
  const removeRef = useRef<(i: number) => void>(() => undefined);
  const finishRef = useRef<() => void>(() => undefined);
  const commitRef = useRef<(p: LL[], a: number | null, fit?: boolean) => void>(() => undefined);

  // --- Derived geometry -------------------------------------------------------------------
  const closed = mode !== 'draw' && pts.length >= 3;
  const local = useMemo(() => (pts.length >= 3 ? toLocal(pts) : null), [pts]);
  const crossing = useMemo(() => (local ? crossingEdges(local) : []), [local]);
  const spikes = useMemo(
    () =>
      local
        ? cornerAngles(local)
            .map((a, i) => [a, i] as const)
            .filter(([a]) => a < 12)
            .map(([, i]) => i)
        : [],
    [local],
  );
  const edgeLens = useMemo(() => {
    if (pts.length < 2) return [];
    const L = toLocal(pts);
    const n = closed ? L.length : L.length - 1;
    return Array.from({ length: n }, (_, i) => {
      const a = L[i];
      const b = L[(i + 1) % L.length];
      return Math.hypot(b.x - a.x, b.y - a.y);
    });
  }, [pts, closed]);

  /** Save a closed ring: made counter-clockwise (so edge indices match the engine), centred on its centroid. */
  const commit = useCallback(
    (ring: LL[], edge: number | null, fit = false) => {
      if (ring.length < 3) return;
      const ref = mean(ring);
      let L = toLocal(ring, ref);
      let r = ring;
      let e = edge;
      if (signedArea(L) < 0) {
        L = [...L].reverse();
        r = [...ring].reverse();
        // Edge i (r[i]→r[i+1]) of the reversed ring is edge n-2-i of the original.
        if (e !== null) e = (r.length * 2 - 2 - e) % r.length;
      }
      // Anchor on the true area centroid, the same point centre() moves to the origin.
      const c = centroid(L);
      const [lon, lat] = localToLonLat(c, { lon: ref[0], lat: ref[1] });
      onChange({ polygon: centre(L), anchor: { lon, lat }, ...origin.current, approachEdge: e ?? undefined });
      setPts(r);
      setApproach(e);
      // Re-frame only when part of the boundary is off-screen; otherwise keep the user's view.
      const vb = map.current?.getBounds();
      if (fit && vb && !r.every((p) => vb.contains(p))) {
        const lons = r.map((p) => p[0]);
        const lats = r.map((p) => p[1]);
        map.current?.fitBounds(
          [
            [Math.min(...lons), Math.min(...lats)],
            [Math.max(...lons), Math.max(...lats)],
          ],
          { padding: 50, duration: 400 },
        );
      }
    },
    [onChange],
  );
  commitRef.current = commit;

  const finish = () => {
    if (pts.length < 3) return;
    if (crossingEdges(toLocal(pts)).length) {
      setMsg('Two edges cross. Drag or remove the corner that is out of order, then finish again.');
      return;
    }
    commit(pts, approach, true);
    setMode('edit');
    setCursor(null);
    setMsg(
      `Boundary set: ${fmtAcres(area(toLocal(pts)))}. Drag corners to adjust, or mark the approach road edge.`,
    );
  };
  finishRef.current = finish;

  const addPoint = (p: LL) => {
    const cur = st.current.pts;
    if (st.current.square && cur.length >= 2) {
      const ref = cur[0];
      const [a, b, c] = lonLatToLocal([cur[cur.length - 2], cur[cur.length - 1], p], ref);
      const s = snapSquare(a, b, c);
      p = localToLonLat(s, { lon: ref[0], lat: ref[1] });
    }
    edited();
    setPts([...cur, p]);
  };

  // --- Map setup (once) ------------------------------------------------------------------
  useEffect(() => {
    if (!box.current) return;
    const m = new MlMap({
      container: box.current,
      center: [start.lon, start.lat],
      zoom: value ? 16 : 12,
      attributionControl: { compact: true },
      style: {
        version: 8,
        sources: {
          sat: {
            type: 'raster',
            tiles: [ESRI],
            tileSize: 256,
            maxzoom: 19,
            attribution: 'Imagery © Esri, Maxar, Earthstar Geographics',
          },
          roads: { type: 'raster', tiles: [ESRI_ROADS], tileSize: 256, maxzoom: 19 },
          places: {
            type: 'raster',
            tiles: [ESRI_LABELS],
            tileSize: 256,
            maxzoom: 19,
            attribution: 'Labels © Esri',
          },
        },
        layers: [
          { id: 'sat', type: 'raster', source: 'sat' },
          { id: 'ref-roads', type: 'raster', source: 'roads', paint: { 'raster-opacity': 0.7 } },
          { id: 'ref-places', type: 'raster', source: 'places' },
        ],
      },
    });
    m.on('load', () => setReady(true));
    m.on('styledata', () => setReady(true));
    m.on('error', (e) => {
      // Only a failing base layer means imagery is unavailable; label overlays are optional.
      const src = (e as unknown as { sourceId?: string }).sourceId;
      if (!src || src === 'sat') setFailed(true);
    });
    const hitVertex = (e: Pick<MapMouseEvent, 'point'>) => {
      const P = st.current.pts;
      for (let i = 0; i < P.length; i++) {
        const q = m.project(P[i]);
        if (Math.hypot(q.x - e.point.x, q.y - e.point.y) < HIT) return i;
      }
      return -1;
    };
    const hitEdge = (e: MapMouseEvent) => {
      const P = st.current.pts;
      let best = -1;
      let bd = HIT;
      for (let i = 0; i < P.length; i++) {
        const d = segDist(e.point, m.project(P[i]), m.project(P[(i + 1) % P.length]));
        if (d < bd) {
          bd = d;
          best = i;
        }
      }
      return best;
    };
    const hitMid = (e: MapMouseEvent) => {
      const P = st.current.pts;
      for (let i = 0; i < P.length; i++) {
        const a = m.project(P[i]);
        const b = m.project(P[(i + 1) % P.length]);
        if (Math.hypot((a.x + b.x) / 2 - e.point.x, (a.y + b.y) / 2 - e.point.y) < HIT) return i;
      }
      return -1;
    };
    m.on('click', (e) => {
      const { mode: md, pts: P } = st.current;
      if (md === 'draw') {
        // Clicking the first corner again closes the shape.
        if (P.length >= 3) {
          const first = m.project(P[0]);
          if (Math.hypot(first.x - e.point.x, first.y - e.point.y) < 14) return finishRef.current();
        }
        addPoint([e.lngLat.lng, e.lngLat.lat]);
      } else if (md === 'road') {
        const i = hitEdge(e);
        if (i >= 0) {
          commitRef.current(P, i);
          setMode('edit');
          setMsg('Approach road set. The entrance, give-up strip and facing premiums now use this edge.');
        }
      } else if (md === 'edit') {
        const i = hitMid(e);
        if (i >= 0 && hitVertex(e) < 0) {
          const a = P[i];
          const b = P[(i + 1) % P.length];
          const next = [
            ...P.slice(0, i + 1),
            [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] as LL,
            ...P.slice(i + 1),
          ];
          const ap = st.current.approach;
          edited();
          commitRef.current(next, ap !== null && ap > i ? ap + 1 : ap);
        }
      }
    });
    m.on('dblclick', () => st.current.mode === 'draw' && st.current.pts.length >= 3 && finishRef.current());
    removeRef.current = (i: number) => {
      const P = st.current.pts;
      if (i < 0 || P.length <= 3) return;
      const ap = st.current.approach;
      edited();
      commitRef.current(
        P.filter((_, k) => k !== i),
        ap === null || ap === i || ap === (i + P.length - 1) % P.length ? null : ap > i ? ap - 1 : ap,
      );
      setPicked(null);
    };
    m.on('contextmenu', (e) => st.current.mode === 'edit' && removeRef.current(hitVertex(e)));
    const move = (e: MapMouseEvent) => {
      const { mode: md } = st.current;
      if (drag.current !== null) return;
      if (md === 'draw') setCursor([e.lngLat.lng, e.lngLat.lat]);
      const c = m.getCanvas();
      if (md === 'edit') c.style.cursor = hitVertex(e) >= 0 ? 'grab' : hitMid(e) >= 0 ? 'copy' : '';
      else if (md === 'road') c.style.cursor = hitEdge(e) >= 0 ? 'pointer' : '';
    };
    m.on('mousemove', move);
    // Corner dragging runs outside MapLibre: a capture-phase press on the container that lands on a
    // corner is stopped before the map's pan handler sees it, then tracked on the window.
    const el = box.current;
    const rel = (cx: number, cy: number) => {
      const r = el.getBoundingClientRect();
      return { x: cx - r.left, y: cy - r.top };
    };
    const pointAt = (cx: number, cy: number) => {
      const p = rel(cx, cy);
      return { point: p, lngLat: m.unproject([p.x, p.y]) } as unknown as MapMouseEvent;
    };
    const onMove = (cx: number, cy: number) => {
      if (drag.current === null) return;
      const ll = m.unproject([rel(cx, cy).x, rel(cx, cy).y]);
      moved.current = true;
      const next = st.current.pts.slice();
      next[drag.current] = [ll.lng, ll.lat];
      st.current.pts = next;
      setPts(next);
    };
    const mm = (e: MouseEvent) => onMove(e.clientX, e.clientY);
    const tm = (e: TouchEvent) => {
      if (drag.current === null) return;
      e.preventDefault();
      onMove(e.touches[0].clientX, e.touches[0].clientY);
    };
    const end = () => {
      window.removeEventListener('mousemove', mm);
      window.removeEventListener('mouseup', end);
      window.removeEventListener('touchmove', tm);
      window.removeEventListener('touchend', end);
      if (drag.current === null) return;
      const i = drag.current;
      drag.current = null;
      m.getCanvas().style.cursor = '';
      // A press without a drag picks the corner, so touch screens can remove one too.
      if (!moved.current) return setPicked(i);
      edited();
      commitRef.current(st.current.pts, st.current.approach);
    };
    const beginDrag = (cx: number, cy: number, ev: Event) => {
      if (st.current.mode !== 'edit') return;
      const i = hitVertex(pointAt(cx, cy));
      if (i < 0) return;
      ev.stopPropagation();
      ev.preventDefault();
      drag.current = i;
      moved.current = false;
      m.getCanvas().style.cursor = 'grabbing';
      window.addEventListener('mousemove', mm);
      window.addEventListener('mouseup', end);
      window.addEventListener('touchmove', tm, { passive: false });
      window.addEventListener('touchend', end);
    };
    const md = (e: MouseEvent) => e.button === 0 && beginDrag(e.clientX, e.clientY, e);
    const ts = (e: TouchEvent) =>
      e.touches.length === 1 && beginDrag(e.touches[0].clientX, e.touches[0].clientY, e);
    el.addEventListener('mousedown', md, true);
    el.addEventListener('touchstart', ts, { capture: true, passive: false });
    m.on('mouseout', () => setCursor(null));
    m.doubleClickZoom.disable();
    map.current = m;
    return () => {
      el.removeEventListener('mousedown', md, true);
      el.removeEventListener('touchstart', ts, true);
      end();
      m.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keyboard: Enter finishes, Backspace undoes the last corner, Escape stops drawing.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (st.current.mode !== 'draw' || (e.target as HTMLElement)?.closest('input, textarea')) return;
      if (e.key === 'Enter' && st.current.pts.length >= 3) {
        e.preventDefault();
        finishRef.current();
      } else if (e.key === 'Backspace' && st.current.pts.length) {
        e.preventDefault();
        setPts((p) => p.slice(0, -1));
      } else if (e.key === 'Escape') {
        setCursor(null);
        setMode(st.current.pts.length >= 3 ? 'edit' : 'draw');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    const m = map.current;
    if (!m || !ready) return;
    for (const id of ['ref-roads', 'ref-places'])
      if (m.getLayer(id)) m.setLayoutProperty(id, 'visibility', labels ? 'visible' : 'none');
  }, [labels, ready]);

  // --- Trace layers ------------------------------------------------------------------------
  useEffect(() => {
    const m = map.current;
    if (!m || !ready) return;
    const ring = closed ? [...pts, pts[0]] : pts;
    const features: Feature[] = [];
    if (closed)
      features.push({
        type: 'Feature',
        properties: { kind: 'fill' },
        geometry: { type: 'Polygon', coordinates: [ring] },
      });
    if (pts.length >= 2)
      features.push({
        type: 'Feature',
        properties: { kind: 'edge' },
        geometry: { type: 'LineString', coordinates: ring },
      });
    if (mode === 'draw' && cursor && pts.length)
      features.push({
        type: 'Feature',
        properties: { kind: 'rubber' },
        geometry: {
          type: 'LineString',
          coordinates: [pts[pts.length - 1], cursor, ...(pts.length >= 2 ? [pts[0]] : [])],
        },
      });
    if (closed && approach !== null && approach < pts.length)
      features.push({
        type: 'Feature',
        properties: { kind: 'approach' },
        geometry: { type: 'LineString', coordinates: [pts[approach], pts[(approach + 1) % pts.length]] },
      });
    for (const i of crossing)
      if (pts[i])
        features.push({
          type: 'Feature',
          properties: { kind: 'bad' },
          geometry: { type: 'LineString', coordinates: [pts[i], pts[(i + 1) % pts.length]] },
        });
    pts.forEach((p, i) =>
      features.push({
        type: 'Feature',
        properties: {
          kind: 'vertex',
          first: i === 0 && mode === 'draw' ? 1 : 0,
          spike: spikes.includes(i) ? 1 : 0,
        },
        geometry: { type: 'Point', coordinates: p },
      }),
    );
    if (mode === 'edit' && closed)
      pts.forEach((p, i) => {
        const q = pts[(i + 1) % pts.length];
        features.push({
          type: 'Feature',
          properties: { kind: 'mid' },
          geometry: { type: 'Point', coordinates: [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2] },
        });
      });
    const data: FeatureCollection = { type: 'FeatureCollection', features };
    const src = m.getSource('trace') as GeoJSONSource | undefined;
    if (src) {
      src.setData(data);
      return;
    }
    const k = (v: string) => ['==', ['get', 'kind'], v] as ['==', ['get', string], string];
    m.addSource('trace', { type: 'geojson', data });
    m.addLayer({
      id: 'fill',
      type: 'fill',
      source: 'trace',
      filter: k('fill'),
      paint: { 'fill-color': T.halo, 'fill-opacity': 0.16 },
    });
    m.addLayer({
      id: 'line-halo',
      type: 'line',
      source: 'trace',
      filter: k('edge'),
      paint: { 'line-color': T.ink, 'line-width': 5, 'line-opacity': 0.35 },
    });
    m.addLayer({
      id: 'line',
      type: 'line',
      source: 'trace',
      filter: k('edge'),
      paint: { 'line-color': T.accent, 'line-width': 2.5 },
    });
    m.addLayer({
      id: 'rubber',
      type: 'line',
      source: 'trace',
      filter: k('rubber'),
      paint: { 'line-color': '#ffffff', 'line-width': 1.5, 'line-dasharray': [2, 2] },
    });
    m.addLayer({
      id: 'approach',
      type: 'line',
      source: 'trace',
      filter: k('approach'),
      paint: { 'line-color': T.warn, 'line-width': 7 },
    });
    m.addLayer({
      id: 'bad',
      type: 'line',
      source: 'trace',
      filter: k('bad'),
      paint: { 'line-color': T.fail, 'line-width': 4 },
    });
    m.addLayer({
      id: 'mids',
      type: 'circle',
      source: 'trace',
      filter: k('mid'),
      paint: {
        'circle-radius': 4,
        'circle-color': T.accent,
        'circle-opacity': 0.75,
        'circle-stroke-color': '#fff',
        'circle-stroke-width': 1,
      },
    });
    m.addLayer({
      id: 'pts',
      type: 'circle',
      source: 'trace',
      filter: k('vertex'),
      paint: {
        'circle-radius': ['case', ['==', ['get', 'first'], 1], 7, 5.5],
        'circle-color': ['case', ['==', ['get', 'spike'], 1], T.fail, '#ffffff'],
        'circle-stroke-color': T.accent,
        'circle-stroke-width': 2,
      },
    });
  }, [pts, ready, closed, mode, cursor, approach, crossing, spikes]);

  // Edge length tags (HTML markers: the raster style has no glyphs for symbol layers).
  const markers = useRef<Marker[]>([]);
  useEffect(() => {
    const m = map.current;
    markers.current.forEach((k) => k.remove());
    markers.current = [];
    if (!m || !ready || pts.length < 2) return;
    const ring = closed ? pts.length : pts.length - 1;
    for (let i = 0; i < ring; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      const el = document.createElement('div');
      el.className =
        'rounded-sm bg-surface text-ink px-1.5 py-0.5 text-[13px] font-medium pointer-events-none whitespace-nowrap';
      el.textContent = `${fmtLen(edgeLens[i] ?? 0)}${approach === i && closed ? ', road' : ''}`;
      // Sit the tag beside the edge, clear of the midpoint handle.
      markers.current.push(
        new Marker({ element: el, offset: [0, -16] })
          .setLngLat([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2])
          .addTo(m),
      );
    }
    if (mode === 'draw' && cursor && pts.length) {
      const [a, c] = toLocal([pts[pts.length - 1], cursor]);
      const el = document.createElement('div');
      el.className =
        'rounded-sm bg-ink text-ground px-1.5 py-0.5 text-[13px] font-semibold pointer-events-none whitespace-nowrap';
      el.textContent = fmtLen(Math.hypot(c.x - a.x, c.y - a.y));
      markers.current.push(new Marker({ element: el, offset: [0, -16] }).setLngLat(cursor).addTo(m));
    }
    return () => {
      markers.current.forEach((k) => k.remove());
      markers.current = [];
    };
  }, [pts, edgeLens, closed, approach, ready, mode, cursor]);

  // Once a boundary is set, generate the layout on it and draw it over the imagery.
  const preview = useMemo(() => {
    if (!value || mode === 'draw' || !params || params.site.source === 'preset') return null;
    if (area(value.polygon) > 600 * 4046.8564224) return null; // too large to preview live
    try {
      return generate(params);
    } catch {
      return null;
    }
  }, [value, mode, params]);
  useEffect(() => {
    const m = map.current;
    if (!m || !ready) return;
    const empty: FeatureCollection = { type: 'FeatureCollection', features: [] };
    const data = preview && value ? layoutGeo(preview, value.anchor) : empty;
    const src = m.getSource('preview') as GeoJSONSource | undefined;
    if (src) {
      src.setData(data);
      return;
    }
    m.addSource('preview', { type: 'geojson', data });
    const before = m.getLayer('fill') ? 'fill' : undefined;
    m.addLayer(
      {
        id: 'pv-road',
        type: 'fill',
        source: 'preview',
        filter: ['==', ['get', 'kind'], 'road'],
        paint: { 'fill-color': T.road, 'fill-opacity': 0.75 },
      },
      before,
    );
    m.addLayer(
      {
        id: 'pv-open',
        type: 'fill',
        source: 'preview',
        filter: ['==', ['get', 'kind'], 'open'],
        paint: { 'fill-color': T.park, 'fill-opacity': 0.7 },
      },
      before,
    );
    m.addLayer(
      {
        id: 'pv-plot',
        type: 'fill',
        source: 'preview',
        filter: ['==', ['get', 'kind'], 'plot'],
        paint: { 'fill-color': T['band-2'], 'fill-opacity': 0.55 },
      },
      before,
    );
    m.addLayer(
      {
        id: 'pv-line',
        type: 'line',
        source: 'preview',
        filter: ['==', ['get', 'kind'], 'plot'],
        paint: { 'line-color': '#ffffff', 'line-width': 0.8 },
      },
      before,
    );
  }, [preview, value, ready]);

  useEffect(() => {
    const c = map.current?.getCanvas();
    if (c) c.style.cursor = mode === 'draw' ? 'crosshair' : '';
  }, [mode]);

  const [places, setPlaces] = useState<Place[] | null>(null);
  const flyTo = (p: Place) => {
    const m = map.current;
    if (p.bbox && p.kind !== 'coordinates')
      m?.fitBounds(
        [
          [p.bbox[0], p.bbox[1]],
          [p.bbox[2], p.bbox[3]],
        ],
        { padding: 40, maxZoom: 17, duration: 1000 },
      );
    else m?.jumpTo({ center: [p.lon, p.lat], zoom: 17 });
    setPlaces(null);
    setMsg(
      p.kind === 'coordinates'
        ? null
        : `Showing ${p.name.split(',').slice(0, 3).join(',')}. Zoom in to the land and trace its corners.`,
    );
  };
  /** Coordinates and map links jump straight there; anything else is an address search (Nominatim). */
  const goTo = async (raw: string) => {
    if (!raw.trim()) return;
    const ll = parseLocation(raw);
    if (ll) return flyTo({ name: raw, lat: ll.lat, lon: ll.lon, kind: 'coordinates' });
    setMsg('Searching…');
    try {
      const r = await geocode(raw);
      if (!r.length)
        return setMsg('No match. Try the village, mandal and district, or paste coordinates or a maps link.');
      if (r.length === 1) return flyTo(r[0]);
      setPlaces(r);
      setMsg(null);
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Address search failed');
    }
  };
  const locate = () => {
    if (!navigator.geolocation) return setMsg('This browser cannot share its location.');
    setMsg('Finding your location…');
    navigator.geolocation.getCurrentPosition(
      (p) => {
        map.current?.jumpTo({ center: [p.coords.longitude, p.coords.latitude], zoom: 18 });
        setMsg(
          `Centred on your location (±${Math.round(p.coords.accuracy)} m). Walk the corners or click them on the map.`,
        );
      },
      () => setMsg('Location permission was refused or unavailable.'),
      { enableHighAccuracy: true, timeout: 12000 },
    );
  };
  /** On site: drop a corner where you are standing. */
  const cornerHere = () => {
    if (!navigator.geolocation) return setMsg('This browser cannot share its location.');
    navigator.geolocation.getCurrentPosition(
      (p) => {
        if (st.current.mode !== 'draw') setMode('draw');
        addPoint([p.coords.longitude, p.coords.latitude]);
        map.current?.easeTo({
          center: [p.coords.longitude, p.coords.latitude],
          zoom: Math.max(map.current.getZoom(), 18),
        });
        setMsg(
          `Corner added at your position (±${Math.round(p.coords.accuracy)} m). Walk to the next corner.`,
        );
      },
      () => setMsg('Location permission was refused or unavailable.'),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
    );
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <form
          className="relative flex min-w-0 flex-1 basis-64 gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void goTo(String(new FormData(e.currentTarget).get('ll') ?? ''));
          }}
        >
          <input
            name="ll"
            placeholder="Village, address or maps link"
            aria-label="Search an address, coordinates or a maps link"
            className="ctl h-10 min-w-0 flex-1 rounded border border-line-strong bg-surface px-3 text-[15px]"
          />
          <Button type="submit" variant="outline">
            Search
          </Button>
          {places && (
            <ul
              className="absolute top-11 left-0 z-30 max-h-64 w-full overflow-auto rounded border border-line bg-surface text-[14px] shadow-[var(--shadow-pop)]"
              aria-label="Address results"
            >
              {places.map((p, i) => (
                <li key={i}>
                  <button
                    type="button"
                    onClick={() => flyTo(p)}
                    className="ctl block w-full px-3 py-2 text-left hover:bg-sunken"
                  >
                    {p.name}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </form>
        <label className={buttonClass('outline', 'md', 'cursor-pointer')}>
          Import KML, GeoJSON or DXF
          <input
            type="file"
            accept=".kml,.geojson,.json,.dxf"
            className="sr-only"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              try {
                const r = parseParcelFile(f.name, await f.text(), start);
                const anchor = r.anchor ?? start;
                const ring = r.points.map((p) => localToLonLat(p, anchor));
                // Through commit() so the anchor sits on the true centroid.
                origin.current = { source: 'import', located: !!r.anchor };
                commit(ring, null, !!r.anchor);
                setMode('edit');
                setMsg(
                  crossingEdges(r.points).length
                    ? `${f.name}: the boundary crosses itself; check the corner order.`
                    : `Imported ${ring.length} corners from ${f.name}: ${fmtAcres(area(r.points))}${r.anchor ? '' : ' (DXF has no location, so satellite context is off)'}`,
                );
              } catch (err) {
                setMsg(err instanceof Error ? err.message : 'Could not read that file');
              }
              e.target.value = '';
            }}
          />
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {mode === 'draw' ? (
          <>
            <Button
              size="sm"
              variant="primary"
              reason={
                pts.length < 3
                  ? `Place ${3 - pts.length} more ${pts.length === 2 ? 'corner' : 'corners'}`
                  : null
              }
              onClick={finish}
            >
              Finish boundary
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={!pts.length}
              onClick={() => setPts((p) => p.slice(0, -1))}
            >
              Remove last corner
            </Button>
            <Button size="sm" aria-pressed={square} onClick={() => setSquare(!square)}>
              Square corners
            </Button>
            <Button size="sm" onClick={cornerHere} title="On site: add a corner at your position">
              Corner where I stand
            </Button>
          </>
        ) : (
          <>
            <Button
              size="sm"
              variant="outline"
              aria-pressed={mode === 'road'}
              onClick={() => setMode(mode === 'road' ? 'edit' : 'road')}
            >
              {mode === 'road' ? 'Cancel' : approach !== null ? 'Change approach road' : 'Mark approach road'}
            </Button>
            {picked !== null && pts[picked] && mode === 'edit' && (
              <Button
                size="sm"
                variant="outline"
                reason={pts.length <= 3 ? 'A boundary needs three corners' : null}
                onClick={() => removeRef.current(picked)}
              >
                Remove corner {picked + 1}
              </Button>
            )}
            <Button
              size="sm"
              onClick={() => (
                edited(),
                setPts([]),
                setApproach(null),
                onChange(undefined),
                setMsg(null),
                setPicked(null),
                setMode('draw')
              )}
            >
              Draw again
            </Button>
          </>
        )}
        <Button size="sm" onClick={locate}>
          Go to my location
        </Button>
        <Button size="sm" aria-pressed={labels} onClick={() => setLabels(!labels)}>
          Place names
        </Button>
      </div>
      <div className="relative">
        <div
          ref={box}
          className="h-[min(460px,60vh)] overflow-hidden rounded-md border border-line bg-sunken"
          aria-label="Map. Click the corners of your land in order."
        />
        <p
          role="status"
          className={`${chip} pointer-events-none absolute top-2 left-2 z-10 max-w-[calc(100%-16px)] rounded px-3 py-2 text-[14px]`}
        >
          {mode === 'road'
            ? 'Click the boundary edge beside the approach road.'
            : mode === 'draw'
              ? pts.length === 0
                ? 'Zoom to your land, then click its first corner.'
                : pts.length < 3
                  ? `${pts.length} placed. Click the next corner.`
                  : 'Click the first corner again, or press Finish boundary.'
              : 'Drag a corner to move it. Click a midpoint to add one.'}
        </p>
        {failed && (
          <p
            className={`${chip} absolute right-2 bottom-8 left-2 z-10 rounded px-3 py-2 text-[14px]`}
            role="alert"
          >
            Satellite images did not load. You can still draw on the blank map with coordinates, or import a
            KML, GeoJSON or DXF file.
          </p>
        )}
      </div>
      {closed && (crossing.length > 0 || spikes.length > 0) && (
        <Notice tone="fail">
          {crossing.length > 0
            ? 'Two edges cross, shown in red. Move the corner that is out of order.'
            : 'One corner is very sharp, shown in red. It is usually a mis-click. Pick it, then remove it.'}
        </Notice>
      )}
      {mode !== 'draw' && value && (
        <p className="num text-[14px]" role="status">
          {pts.length} corners, {fmtAcres(area(value.polygon))}, {fmtLen(edgeLens.reduce((s, x) => s + x, 0))}{' '}
          around.{preview ? ` A first layout fits ${preview.plots.length} plots.` : ''}{' '}
          {approach !== null
            ? `The approach road is beside edge ${approach + 1}, ${fmtLen(edgeLens[approach] ?? 0)} long.`
            : 'No approach road marked, so the southern edge is assumed.'}
        </p>
      )}
      {msg && <p className="text-[14px] font-medium">{msg}</p>}
      <p className="text-[13px] text-muted">
        {GEOCODE_ATTRIBUTION}. A traced boundary is accurate to a few metres. For exact land, import the
        surveyor’s KML or DXF.
      </p>
    </div>
  );
}
