// Minimal ASCII DXF (R12-style) writer: LWPOLYLINE-free POLYLINE entities on named layers, metres.
import type { Layout } from '../../engine/types';
import type { Poly } from '../../engine/geometry';
import { dimLine, type CadEntity } from '../../engine/cad';

function poly(layer: string, p: Poly, closed = true): string {
  const out = ['0', 'POLYLINE', '8', layer, '66', '1', '70', closed ? '1' : '0'];
  for (const q of p) out.push('0', 'VERTEX', '8', layer, '10', q.x.toFixed(4), '20', q.y.toFixed(4), '30', '0');
  out.push('0', 'SEQEND', '8', layer);
  return out.join('\n');
}
function text(layer: string, x: number, y: number, h: number, s: string): string {
  return ['0', 'TEXT', '8', layer, '10', x.toFixed(3), '20', y.toFixed(3), '30', '0', '40', h.toFixed(2), '1', s, '72', '1', '11', x.toFixed(3), '21', y.toFixed(3), '31', '0'].join('\n');
}

/** DXF-safe layer name for a CAD layer. */
export const cadLayerName = (name: string) => `CAD-${name.toUpperCase().replace(/[^A-Z0-9_-]+/g, '_')}`.slice(0, 60);

function cadEntity(layer: string, e: CadEntity): string[] {
  const n = (v: number) => v.toFixed(4);
  switch (e.kind) {
    case 'line':
      return [['0', 'LINE', '8', layer, '10', n(e.a.x), '20', n(e.a.y), '30', '0', '11', n(e.b.x), '21', n(e.b.y), '31', '0'].join('\n')];
    case 'poly':
      return e.pts.length >= 2 ? [poly(layer, e.pts, e.closed)] : [];
    case 'circle':
      return [['0', 'CIRCLE', '8', layer, '10', n(e.c.x), '20', n(e.c.y), '30', '0', '40', n(e.r)].join('\n')];
    case 'text':
      return [['0', 'TEXT', '8', layer, '10', n(e.p.x), '20', n(e.p.y), '30', '0', '40', e.h.toFixed(3), '1', e.text.replace(/[\r\n]+/g, ' '), '50', e.rot.toFixed(3)].join('\n')];
    case 'dim': {
      // Exploded: two extension lines, the dimension line and its value (portable across CAD programs).
      const [a, b] = dimLine(e);
      const L = Math.hypot(e.b.x - e.a.x, e.b.y - e.a.y);
      const ang = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
      const up = ang > 90 || ang < -90 ? ang + 180 : ang;
      const line = (p: { x: number; y: number }, q: { x: number; y: number }) => ['0', 'LINE', '8', layer, '10', n(p.x), '20', n(p.y), '30', '0', '11', n(q.x), '21', n(q.y), '31', '0'].join('\n');
      const m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      const h = Math.max(0.5, L / 40);
      return [line(e.a, a), line(e.b, b), line(a, b), text(layer, m.x, m.y + h * 0.4, h, L.toFixed(2)).replace(/\n50\n[^\n]*$/, '') + `\n50\n${up.toFixed(3)}`];
    }
  }
}

export function toDxf(layout: Layout): string {
  const cad = layout.params.cad;
  const cadLayers = cad?.layers ?? [];
  const cadNames = new Map(cadLayers.map((l) => [l.id, cadLayerName(l.name)]));
  const layers = ['PARCEL', 'BOUNDARY_ROAD', 'PLOTS', 'PLOT_NOS', 'OPEN_SPACE', 'UTILITIES', 'SOCIAL_INFRA', 'ROAD_CL', 'BUFFERS', 'SPLAYS', 'NOTES'];
  const ent: string[] = [];
  ent.push(poly('PARCEL', layout.parcel));
  if (layout.params.roads.boundary > 0) for (const r of layout.inset) ent.push(poly('BOUNDARY_ROAD', r));
  for (const p of layout.plots) {
    for (const r of p.region) ent.push(poly('PLOTS', r));
    ent.push(text('PLOT_NOS', p.centroid.x, p.centroid.y, 1.2, String(p.no)));
  }
  for (const o of layout.open) for (const r of o.region) ent.push(poly(o.use === 'park' ? 'OPEN_SPACE' : o.use === 'util' ? 'UTILITIES' : 'SOCIAL_INFRA', r));
  for (const r of layout.roadRuns) ent.push(poly('ROAD_CL', [r.a, r.b], false));
  for (const b of layout.buffers) for (const r of b.region) ent.push(poly('BUFFERS', r));
  for (const r of layout.splays) ent.push(poly('SPLAYS', r));
  const b0 = layout.parcel.reduce((a, q) => ({ x: Math.min(a.x, q.x), y: Math.min(a.y, q.y) }), { x: Infinity, y: Infinity });
  ent.push(text('NOTES', b0.x, b0.y - 8, 3, 'YIELD STUDY ONLY - NOT A SUBMISSION DRAWING'));
  // Hand-drafted CAD entities, each on its own CAD-<layer> layer.
  for (const e of cad?.entities ?? []) ent.push(...cadEntity(cadNames.get(e.layer) ?? 'CAD-NOTES', e));
  for (const name of new Set(cadNames.values())) if (!layers.includes(name)) layers.push(name);
  if ((cad?.entities ?? []).some((e) => !cadNames.has(e.layer)) && !layers.includes('CAD-NOTES')) layers.push('CAD-NOTES');
  const table = ['0', 'SECTION', '2', 'TABLES', '0', 'TABLE', '2', 'LAYER', '70', String(layers.length)];
  layers.forEach((l, i) => table.push('0', 'LAYER', '2', l, '70', '0', '62', String((i % 7) + 1), '6', 'CONTINUOUS'));
  table.push('0', 'ENDTAB', '0', 'ENDSEC');
  return [
    '0', 'SECTION', '2', 'HEADER', '9', '$INSUNITS', '70', '6', '0', 'ENDSEC',
    ...table,
    '0', 'SECTION', '2', 'ENTITIES', ent.join('\n'), '0', 'ENDSEC', '0', 'EOF',
  ].join('\n');
}
