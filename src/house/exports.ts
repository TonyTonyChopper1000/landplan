// Floor drawings as SVG sheets and layered DXF. Both are built from floorDrawing(), the same list the editor draws.
import { bbox, FT } from '@/engine/geometry';
import { PRINT } from '@/theme/print';
import { areaSchedule, floorDrawing, houseArea, len, type HouseUnits, type Item } from './drawing';
import { northOnDrawing } from './geom';
import type { HousePlan, HouseRecord } from './types';

export const HOUSE_NOTICE =
  'Concept study. Not approved, not for construction. Have an architect and a structural engineer review it.';
const esc = (s: string) =>
  s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] ?? c);

const STYLE: Record<string, string> = {
  site: `fill="none" stroke="${PRINT.ink}" stroke-width="0.03" stroke-dasharray="0.3 0.12"`,
  wall: `fill="${PRINT.ink}" stroke="none"`,
  rail: `fill="${PRINT.paper}" stroke="${PRINT.ink}" stroke-width="0.02"`,
  'open-edge': `fill="none" stroke="${PRINT.ink}" stroke-width="0.02" stroke-dasharray="0.2 0.12"`,
  window: `fill="${PRINT.paper}" stroke="${PRINT.ink}" stroke-width="0.02"`,
  'window-line': `fill="none" stroke="${PRINT.ink}" stroke-width="0.02"`,
  door: `fill="none" stroke="${PRINT.ink}" stroke-width="0.045"`,
  tread: `fill="none" stroke="${PRINT.muted}" stroke-width="0.015"`,
  'stair-arrow': `fill="none" stroke="${PRINT.ink}" stroke-width="0.02"`,
  furniture: `fill="${PRINT.paper}" stroke="${PRINT.muted}" stroke-width="0.012"`,
  'furniture-line': `fill="none" stroke="${PRINT.muted}" stroke-width="0.01"`,
  dim: `fill="none" stroke="${PRINT.muted}" stroke-width="0.015"`,
};
const ROOM_FILL = PRINT.rooms as Record<string, string>;
const f = (n: number) => n.toFixed(3);

export function itemsToSvg(items: Item[]): string {
  return items
    .map((i) => {
      if (i.t === 'poly') {
        const d =
          i.pts.map(([x, y], k) => `${k ? 'L' : 'M'}${f(x)} ${f(-y)}`).join('') + (i.closed ? 'Z' : '');
        const st = i.style.startsWith('room-')
          ? `fill="${ROOM_FILL[i.style.slice(5)] ?? PRINT.paper}" stroke="none"`
          : (STYLE[i.style] ?? STYLE.door);
        return `<path data-layer="${i.layer}" d="${d}" ${st}/>`;
      }
      if (i.t === 'arc') {
        const p = (a: number) => `${f(i.cx + Math.cos(a) * i.r)} ${f(-(i.cy + Math.sin(a) * i.r))}`;
        return `<path data-layer="${i.layer}" d="M${p(i.a0)}A${f(i.r)} ${f(i.r)} 0 0 0 ${p(i.a1)}" fill="none" stroke="${PRINT.muted}" stroke-width="0.018"/>`;
      }
      const w = i.style === 'room-name' ? 'font-weight="bold"' : '';
      const turn = i.rot ? ` transform="rotate(${-i.rot} ${f(i.x)} ${f(-i.y)})"` : '';
      // Room labels sit on a plate, so furniture behind them does not cut through the words.
      const pw = i.s.length * i.size * (w ? 0.58 : 0.52);
      const plate =
        i.style === 'room-name' || i.style === 'room-dim'
          ? `<rect data-layer="${i.layer}" x="${f(i.x - pw / 2)}" y="${f(-i.y - i.size * 0.6)}" width="${f(pw)}" height="${f(i.size * 1.2)}" fill="${PRINT.paper}" fill-opacity="0.85"${turn}/>`
          : '';
      return `${plate}<text data-layer="${i.layer}" x="${f(i.x)}" y="${f(-i.y)}" font-size="${f(i.size)}" text-anchor="${i.anchor}" dominant-baseline="central" ${w} fill="${i.style === 'dim-text' || i.style === 'room-dim' ? PRINT.muted : PRINT.ink}"${turn}>${esc(i.s)}</text>`;
    })
    .join('\n');
}

const SIDE: Record<string, string> = {
  N: 'north',
  NE: 'north-east',
  E: 'east',
  SE: 'south-east',
  S: 'south',
  SW: 'south-west',
  W: 'west',
  NW: 'north-west',
};
/** The PDF's built-in font has no prime marks: it would print 30′0″ as stray digits. */
const plainMarks = (s: string) => s.replace(/′/g, "'").replace(/″/g, '"');

const SCALES = [50, 75, 100, 125, 150, 200, 250, 300, 400, 500];

/** A3 landscape sheet for one floor, in millimetres. */
export function houseSheet(
  h: HouseRecord,
  plan: HousePlan,
  level: number,
  units: HouseUnits,
  date = new Date(),
): string {
  const W = 420;
  const H = 297;
  const m = 12;
  const tb = 104;
  const fw = W - 2 * m - tb - 6;
  const fh = H - 2 * m;
  const pts = [...h.site.polygon, { x: plan.footprint.x0 - 1.8, y: plan.footprint.y0 - 1.8 }];
  const b = bbox(pts);
  const need = Math.max((b.x1 - b.x0) / (fw - 24), (b.y1 - b.y0) / (fh - 24)) * 1000;
  const N = SCALES.find((s) => s >= need) ?? Math.ceil(need / 100) * 100;
  const k = 1000 / N;
  const cx = m + fw / 2 - ((b.x0 + b.x1) / 2) * k;
  const cy = m + fh / 2 + ((b.y0 + b.y1) / 2) * k;
  const tx = W - m - tb;
  const s = areaSchedule(plan);
  const fl = plan.floors[level];
  const rows = s.rows.filter((r) => r.floor === fl.name);
  const t = s.totals;
  const per = t.perFloor[level];
  const info: [string, string][] = [
    ['Project', h.name],
    ['Drawing', `${fl.name} plan`],
    [
      'Site',
      h.link
        ? `Plot ${h.link.plotNo}`
        : `${len(h.site.width, units)} × ${len(h.site.depth, units)}, road on the ${SIDE[h.site.road]}`,
    ],
    ['Scale', `1:${N} at A3`],
    ['Units', units === 'ft' ? 'Feet and inches' : 'Metres'],
    ['Date', date.toISOString().slice(0, 10)],
    ['Revision', String(h.revision)],
  ];
  const bar = (units === 'ft' ? 5 * FT : 2) * k;
  const y0 = m + 26 + info.length * 9.5 + 8;
  return plainMarks(`<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}mm" height="${H}mm" font-family="Helvetica, Arial, sans-serif" data-scale="${N}" data-units="${units}">
<title>${esc(h.name)}, ${fl.name}. ${HOUSE_NOTICE}</title>
<rect width="${W}" height="${H}" fill="${PRINT.paper}"/>
<rect x="${m / 2}" y="${m / 2}" width="${W - m}" height="${H - m}" fill="none" stroke="${PRINT.ink}" stroke-width="0.5"/>
<g transform="translate(${cx.toFixed(3)} ${cy.toFixed(3)}) scale(${k})" data-plan="${level}">
${itemsToSvg(floorDrawing(plan, h.site, level, { units }))}
</g>
<text x="${(cx + (plan.footprint.x0 + plan.footprint.x1) * 0.5 * k).toFixed(1)}" y="${Math.min(H - m - 3, cy + 1.75 * k).toFixed(1)}" font-size="3.4" text-anchor="middle" fill="${PRINT.muted}">Road on the ${SIDE[h.site.road]}</text>
<g transform="translate(${m + fw - 14} ${m + 20}) rotate(${northOnDrawing(h.site).toFixed(2)})"><circle r="8" fill="none" stroke="${PRINT.ink}" stroke-width="0.3"/><path d="M0 -11 3.6 5 0 2.6 -3.6 5z" fill="${PRINT.ink}"/><text y="-12.4" font-size="4" text-anchor="middle" fill="${PRINT.ink}">N</text></g>
<g transform="translate(${m + 6} ${m + fh - 6})"><rect width="${bar / 2}" height="1.6" fill="${PRINT.ink}"/><rect x="${bar / 2}" width="${bar / 2}" height="1.6" fill="${PRINT.paper}" stroke="${PRINT.ink}" stroke-width="0.2"/><text y="-1.4" font-size="2.8" fill="${PRINT.ink}">0</text><text x="${bar}" y="-1.4" font-size="2.8" text-anchor="end" fill="${PRINT.ink}">${units === 'ft' ? '5 ft' : '2 m'}</text></g>
<line x1="${tx - 3}" x2="${tx - 3}" y1="${m / 2}" y2="${H - m / 2}" stroke="${PRINT.ink}" stroke-width="0.3"/>
<text x="${tx + 3}" y="${m + 8}" font-size="6" font-weight="bold" fill="${PRINT.brand}">LandPlan Studio</text>
<text x="${tx + 3}" y="${m + 14}" font-size="3" fill="${PRINT.muted}">House concept drawing</text>
${info.map(([a, v], i) => `<text x="${tx + 3}" y="${m + 24 + i * 9.5}" font-size="2.6" fill="${PRINT.muted}">${a}</text><text x="${tx + 3}" y="${m + 28.4 + i * 9.5}" font-size="3.6" fill="${PRINT.ink}">${esc(v)}</text>`).join('\n')}
<text x="${tx + 3}" y="${y0}" font-size="3.4" font-weight="bold" fill="${PRINT.ink}">Area schedule, inside faces</text>
${rows.map((r, i) => `<text x="${tx + 3}" y="${y0 + 6 + i * 5}" font-size="3" fill="${PRINT.ink}">${esc(r.room)}</text><text x="${tx + 70}" y="${y0 + 6 + i * 5}" font-size="2.7" text-anchor="end" fill="${PRINT.muted}">${len(r.width, units)} × ${len(r.depth, units)}</text><text x="${tx + tb - 3}" y="${y0 + 6 + i * 5}" font-size="3" text-anchor="end" fill="${PRINT.ink}">${houseArea(r.area, units)}</text>`).join('\n')}
<line x1="${tx + 3}" x2="${tx + tb - 3}" y1="${y0 + 4.5 + rows.length * 5}" y2="${y0 + 4.5 + rows.length * 5}" stroke="${PRINT.ink}" stroke-width="0.2"/>
<text x="${tx + 3}" y="${y0 + 9 + rows.length * 5}" font-size="3" fill="${PRINT.ink}">Built-up, this floor</text><text x="${tx + tb - 3}" y="${y0 + 9 + rows.length * 5}" font-size="3" text-anchor="end" font-weight="bold" fill="${PRINT.ink}">${houseArea(per.builtUp, units)}</text>
<text x="${tx + 3}" y="${y0 + 14 + rows.length * 5}" font-size="3" fill="${PRINT.ink}">Built-up, all floors</text><text x="${tx + tb - 3}" y="${y0 + 14 + rows.length * 5}" font-size="3" text-anchor="end" font-weight="bold" fill="${PRINT.ink}">${houseArea(t.builtUp, units)}</text>
<rect x="${tx + 2}" y="${H - m - 23}" width="${tb - 4}" height="20" fill="none" stroke="${PRINT.accent}" stroke-width="0.5"/>
<text x="${tx + 6}" y="${H - m - 16}" font-size="3.8" font-weight="bold" fill="${PRINT.accent}">Concept study only</text>
<text x="${tx + 6}" y="${H - m - 11}" font-size="2.7" fill="${PRINT.accent}">Not approved and not for construction.</text>
<text x="${tx + 6}" y="${H - m - 7}" font-size="2.7" fill="${PRINT.accent}">Needs an architect and a structural engineer.</text>
</svg>`);
}

/** R12 DXF in metres. Each floor has its own layers and sits beside the last one. */
export function houseDxf(h: HouseRecord, plan: HousePlan, units: HouseUnits = 'm'): string {
  const ent: string[] = [];
  const layers = new Set<string>();
  const b = bbox(h.site.polygon);
  const gap = Math.ceil(b.x1 - b.x0 + 6);
  const n = (v: number) => v.toFixed(4);
  const txt = (layer: string, x: number, y: number, s: number, t: string, rot = 0) => {
    layers.add(layer);
    ent.push(
      [
        '0',
        'TEXT',
        '8',
        layer,
        '10',
        n(x),
        '20',
        n(y),
        '30',
        '0',
        '40',
        s.toFixed(3),
        '1',
        t.replace(/′/g, "'").replace(/″/g, '"').replace(/×/g, 'x').replace(/²/g, '2'),
        '50',
        String(rot),
        '72',
        '1',
        '11',
        n(x),
        '21',
        n(y),
        '31',
        '0',
      ].join('\n'),
    );
  };
  plan.floors.forEach((fl, i) => {
    const dx = i * gap;
    const pre = `F${i}-`;
    for (const it of floorDrawing(plan, h.site, i, { units })) {
      const layer = pre + it.layer;
      layers.add(layer);
      if (it.t === 'poly') {
        const o = ['0', 'POLYLINE', '8', layer, '66', '1', '70', it.closed ? '1' : '0'];
        for (const [x, y] of it.pts)
          o.push('0', 'VERTEX', '8', layer, '10', n(x + dx), '20', n(y), '30', '0');
        ent.push([...o, '0', 'SEQEND', '8', layer].join('\n'));
      } else if (it.t === 'arc')
        ent.push(
          [
            '0',
            'ARC',
            '8',
            layer,
            '10',
            n(it.cx + dx),
            '20',
            n(it.cy),
            '30',
            '0',
            '40',
            n(it.r),
            '50',
            ((it.a0 * 180) / Math.PI).toFixed(3),
            '51',
            ((it.a1 * 180) / Math.PI).toFixed(3),
          ].join('\n'),
        );
      else txt(layer, it.x + dx, it.y, it.size, it.s, it.rot);
    }
    txt(`${pre}NOTES`, dx + (b.x0 + b.x1) / 2, b.y1 + 1.4, 0.35, `${fl.name}, revision ${h.revision}`);
    const rows = areaSchedule(plan).rows.filter((r) => r.floor === fl.name);
    rows.forEach((r, k) =>
      txt(
        `${pre}SCHEDULE`,
        dx + (b.x0 + b.x1) / 2,
        b.y0 - 3 - k * 0.4,
        0.22,
        `${r.room}  ${len(r.width, units)} x ${len(r.depth, units)}  ${houseArea(r.area, units)}`,
      ),
    );
  });
  txt(
    'NOTES',
    (b.x0 + b.x1) / 2,
    b.y1 + 2.4,
    0.35,
    `${h.name}. Drawn in metres, 1 unit = 1 m. ${HOUSE_NOTICE}`,
  );
  const table = ['0', 'SECTION', '2', 'TABLES', '0', 'TABLE', '2', 'LAYER', '70', String(layers.size)];
  [...layers].forEach((l, i) =>
    table.push('0', 'LAYER', '2', l, '70', '0', '62', String((i % 7) + 1), '6', 'CONTINUOUS'),
  );
  table.push('0', 'ENDTAB', '0', 'ENDSEC');
  return [
    '0',
    'SECTION',
    '2',
    'HEADER',
    '9',
    '$INSUNITS',
    '70',
    '6',
    '0',
    'ENDSEC',
    ...table,
    '0',
    'SECTION',
    '2',
    'ENTITIES',
    ent.join('\n'),
    '0',
    'ENDSEC',
    '0',
    'EOF',
  ].join('\n');
}
