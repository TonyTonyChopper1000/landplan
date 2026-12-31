import { useDerived } from '@/state/derived';
import { unitsOf } from '../../engine/towers';
import { useProject } from '@/state/project';
import { toast } from '@/state/ui';
import { plotPrice } from '@/engine/finance';
import { SQYD } from '@/engine/geometry';
import type { Layout, Params } from '@/engine/types';
import { localToLonLat } from '@/lib/geo';
import { statusOf } from '@/features/studio/Inspector';
import { drawingSheet, planSvg } from './planSvg';
import { PRINT } from '@/theme/print';
import { checkState } from '@/lib/checkState';
import { toDxf } from './dxf';

export type ExportKind = 'pdf' | 'svg' | 'dxf' | 'xlsx' | 'csv' | 'geojson';
const DISCLAIMER = 'Yield study only - not a submission drawing.';

function save(blob: Blob, name: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

/** PDF's built-in fonts have no rupee or comparison signs. */
const plain = (t: string) =>
  t
    .replace(/₹\s?/g, 'Rs ')
    .replace(/≥\s?/g, 'at least ')
    .replace(/≤\s?/g, 'at most ')
    .replace(/→/g, 'to')
    .replace(/′/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'");

const slug = (p: Params) =>
  (p.site.projectName || 'layout')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'layout';

export function scheduleRows(layout: Layout) {
  const p = layout.params;
  return layout.plots.map((pl) => ({
    no: pl.no,
    size: pl.sizeSqYd,
    m2: Math.round(pl.area * 100) / 100,
    sqyd: Math.round((pl.area / SQYD) * 100) / 100,
    width: Math.round(pl.width * 100) / 100,
    depth: Math.round(pl.depth * 100) / 100,
    facing: pl.facing,
    corner: pl.corner ? 'Y' : '',
    irregular: pl.irregular ? 'Y' : '',
    mortgaged: pl.mortgaged ? 'Y' : '',
    status: statusOf(pl, p.inventory),
    multiplier: Math.round(pl.multiplier * 1000) / 1000,
    price: Math.round(plotPrice(pl, p)),
  }));
}

export function toCsv(layout: Layout): string {
  const rows = scheduleRows(layout);
  const head = [
    'Plot',
    'Nominal sq yd',
    'Area m2',
    'Area sq yd',
    'Width m',
    'Depth m',
    'Facing',
    'Corner',
    'Irregular',
    'Mortgaged',
    'Status',
    'Multiplier',
    'Price INR',
  ];
  return [`# ${DISCLAIMER}`, head.join(','), ...rows.map((r) => Object.values(r).join(','))].join('\n');
}

export function toGeoJson(layout: Layout): string {
  const a = layout.params.site.anchor;
  const ring = (r: { x: number; y: number }[]) => {
    const c = r.map((q) => localToLonLat(q, a));
    return [...c, c[0]];
  };
  const features = [
    {
      type: 'Feature',
      properties: { kind: 'parcel', name: layout.params.site.projectName, note: DISCLAIMER },
      geometry: { type: 'Polygon', coordinates: [ring(layout.parcel)] },
    },
    ...layout.plots.map((p) => ({
      type: 'Feature',
      properties: {
        kind: 'plot',
        no: p.no,
        area_m2: +p.area.toFixed(2),
        facing: p.facing,
        corner: p.corner,
        mortgaged: p.mortgaged,
      },
      geometry: { type: 'Polygon', coordinates: p.region.map(ring) },
    })),
    ...layout.open.map((o) => ({
      type: 'Feature',
      properties: { kind: o.use, id: o.id, area_m2: +o.area.toFixed(2) },
      geometry: { type: 'Polygon', coordinates: o.region.map(ring) },
    })),
    ...layout.buffers.map((b) => ({
      type: 'Feature',
      properties: { kind: 'buffer', rule: b.rule, label: b.label },
      geometry: { type: 'Polygon', coordinates: b.region.map(ring) },
    })),
    ...layout.roadRuns.map((r) => ({
      type: 'Feature',
      properties: { kind: 'road', id: r.id, axis: r.axis, width_m: r.width, length_m: +r.length.toFixed(1) },
      geometry: { type: 'LineString', coordinates: [localToLonLat(r.a, a), localToLonLat(r.b, a)] },
    })),
  ];
  return JSON.stringify({ type: 'FeatureCollection', features }, null, 1);
}

async function toXlsx(layout: Layout, name: string) {
  const { default: writeXlsxFile } = await import('write-excel-file/browser');
  const rows = scheduleRows(layout);
  const bold = (v: string) => ({ value: v, fontWeight: 'bold' as const });
  const head = [
    'Plot',
    'Nominal sq yd',
    'Area m²',
    'Area sq yd',
    'Width m',
    'Depth m',
    'Facing',
    'Corner',
    'Irregular',
    'Mortgaged',
    'Status',
    'Multiplier',
    'Price ₹',
  ].map(bold);
  const schedule = [
    [{ value: DISCLAIMER, fontWeight: 'bold' as const }],
    head,
    ...rows.map((r) => Object.values(r).map((v) => ({ value: v }))),
  ];
  const area = [
    [{ value: DISCLAIMER, fontWeight: 'bold' as const }],
    ['Use', 'm²', '% gross'].map(bold),
    ...layout.areaLines.map((l) => [
      { value: l.label },
      { value: Math.round(l.m2 * 100) / 100 },
      { value: Math.round((l.m2 / layout.gross) * 10000) / 100 },
    ]),
    [{ value: 'Gross' }, { value: Math.round(layout.gross * 100) / 100 }, { value: 100 }],
  ];
  const blob = await writeXlsxFile([
    {
      sheet: 'Schedule',
      data: schedule,
      columns: [
        { width: 7 },
        { width: 12 },
        { width: 10 },
        { width: 10 },
        { width: 9 },
        { width: 9 },
        { width: 8 },
        { width: 8 },
        { width: 9 },
        { width: 10 },
        { width: 11 },
        { width: 10 },
        { width: 14 },
      ],
      stickyRowsCount: 2,
    },
    { sheet: 'Area statement', data: area, columns: [{ width: 28 }, { width: 14 }, { width: 10 }] },
  ]).toBlob();
  save(blob, name);
}

const STATUS_TEXT: Record<string, string> = {
  pass: 'Pass',
  fail: 'Fail',
  warn: 'Needs action',
  conflict: 'Conflict',
  'not-checked': 'Not checked',
  overridden: 'Overridden',
  na: 'Not applicable',
};

async function toPdf(layout: Layout, name: string) {
  const [{ jsPDF }, { svg2pdf }] = await Promise.all([import('jspdf'), import('svg2pdf.js')]);
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a3' });
  const holder = document.createElement('div');
  holder.style.cssText = 'position:fixed;left:-9999px;top:0;width:420mm;height:297mm';
  holder.innerHTML = drawingSheet(layout);
  document.body.appendChild(holder);
  try {
    await svg2pdf(holder.querySelector('svg')!, doc, { x: 0, y: 0, width: 420, height: 297 });
  } finally {
    holder.remove();
  }
  const { checks, tally, fin } = useDerived.getState();
  doc.addPage('a4', 'portrait');
  let y = 18;
  const line = (t: string, size = 10, bold = false) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setFontSize(size);
    for (const l of doc.splitTextToSize(plain(t), 180) as string[]) {
      if (y > 280) {
        footer();
        doc.addPage('a4', 'portrait');
        y = 18;
        doc.setFont('helvetica', bold ? 'bold' : 'normal');
        doc.setFontSize(size);
      }
      doc.text(l, 15, y);
      y += size * 0.5 + 1.5;
    }
  };
  const footer = () => {
    doc.setFontSize(8);
    doc.setTextColor(PRINT.accent);
    doc.text(DISCLAIMER + ' Rules change by GO - verify each rule against the current text.', 15, 290);
    doc.setTextColor(PRINT.ink);
  };
  const p = layout.params;
  doc.setTextColor(PRINT.ink);
  line(`${p.site.projectName}, feasibility report`, 16, true);
  line(
    `${new Date().toISOString().slice(0, 10)} · ${p.site.authority} · revision ${p.site.revision} · ${p.mode === 'rules' ? 'layout follows rules' : 'basic layout method'}`,
    9,
  );
  y += 3;
  line('Area statement', 12, true);
  for (const l of layout.areaLines)
    line(
      `${l.label.padEnd(30, ' ')}  ${Math.round(l.m2).toLocaleString('en-IN')} m2  (${((l.m2 / layout.gross) * 100).toFixed(2)}%)`,
      9,
    );
  y += 3;
  line(`Checks: ${checkState(tally).label}`, 12, true);
  line(
    `${tally.verified} verified, ${tally.failing} failing, ${tally.conflict} in conflict, ${tally.notChecked} not checked`,
    9,
  );
  for (const c of checks)
    line(
      `${STATUS_TEXT[c.status]}: ${c.title} (${c.ruleIds.join(', ')}). Measured ${c.actual}, needs ${c.required}`,
      8.5,
    );
  if (fin) {
    y += 3;
    line('Financials', 12, true);
    const cr = (n: number) => `Rs ${(n / 1e7).toFixed(2)} Cr`;
    line(
      `Revenue ${cr(fin.revenue)} · Cost ${cr(fin.totalCost)} · Profit ${cr(fin.profit)} · Margin ${fin.marginPct.toFixed(1)}%`,
      9,
    );
    line(
      `NPV ${cr(fin.npv)} · IRR ${fin.irr === null || !fin.peakFunding ? 'not available' : fin.irr.toFixed(1) + '%'} · Peak funding ${cr(fin.peakFunding)}`,
      9,
    );
  }
  y += 3;
  line('Plot schedule', 12, true);
  for (const r of scheduleRows(layout))
    line(
      `${String(r.no).padStart(4)}  ${String(r.sqyd).padStart(8)} sq yd  ${r.width.toFixed(2)} x ${r.depth.toFixed(2)} m  ${r.facing.padEnd(2)} ${r.corner ? 'corner ' : ''}${r.mortgaged ? 'mortgaged ' : ''}Rs ${r.price.toLocaleString('en-IN')}`,
      8,
    );
  footer();
  doc.save(name);
}

/** Makes the file and starts the download. Returns the file name, or throws with a reason. */
export async function makeExport(kind: ExportKind, layoutArg?: Layout): Promise<string> {
  const layout = layoutArg ?? useDerived.getState().layout;
  if (!layout) throw new Error('There is no layout to export yet.');
  const base = slug(useProject.getState().params);
  const name = {
    svg: `${base}-plan.svg`,
    dxf: `${base}-plan.dxf`,
    csv: `${base}-schedule.csv`,
    geojson: `${base}.geojson`,
    xlsx: `${base}-schedule.xlsx`,
    pdf: `${base}-report.pdf`,
  }[kind];
  if (kind === 'svg') save(new Blob([planSvg(layout)], { type: 'image/svg+xml' }), name);
  else if (kind === 'dxf') save(new Blob([toDxf(layout)], { type: 'application/dxf' }), name);
  else if (kind === 'csv') save(new Blob([toCsv(layout)], { type: 'text/csv' }), name);
  else if (kind === 'geojson') save(new Blob([toGeoJson(layout)], { type: 'application/geo+json' }), name);
  else if (kind === 'xlsx') await toXlsx(layout, name);
  else await toPdf(layout, name);
  return name;
}

export async function runExport(kind: ExportKind, layoutArg?: Layout): Promise<void> {
  try {
    toast(`Downloaded ${await makeExport(kind, layoutArg)}`);
  } catch (e) {
    toast(`Nothing was downloaded. ${e instanceof Error ? e.message : String(e)}`);
  }
}

/** Flat-by-flat schedule export (apartments). */
export async function exportUnits(layout: Layout, kind: 'csv' | 'xlsx'): Promise<void> {
  const units = unitsOf(layout);
  const head = [
    'Flat',
    'Tower',
    'Floor',
    'Flat on floor',
    'Type',
    'Carpet sq ft',
    'Saleable sq ft',
    'Corner',
    'Status',
    'Price INR',
    'Price override',
  ];
  const rows = units.map((u) => [
    u.id,
    u.tower,
    u.floor,
    u.flat,
    u.type,
    Math.round(u.carpetSqft),
    Math.round(u.saleableSqft),
    u.corner ? 'Yes' : '',
    u.status,
    Math.round(u.price),
    u.override ? 'Yes' : '',
  ]);
  const base = (layout.params.site.projectName || 'landplan').replace(/[^\w-]+/g, '-').toLowerCase();
  if (kind === 'csv') {
    const esc = (v: unknown) => (/[,"\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
    save(
      new Blob([[`# ${DISCLAIMER}`, head.join(','), ...rows.map((r) => r.map(esc).join(','))].join('\n')], {
        type: 'text/csv',
      }),
      `${base}-flats.csv`,
    );
    return;
  }
  const { default: writeXlsxFile } = await import('write-excel-file/browser');
  const bold = (v: string) => ({ value: v, fontWeight: 'bold' as const });
  const data = [
    [{ value: DISCLAIMER, fontWeight: 'bold' as const }],
    head.map(bold),
    ...rows.map((r) => r.map((v) => ({ value: v }))),
  ];
  const blob = await writeXlsxFile([
    {
      sheet: 'Flats',
      data,
      columns: [
        { width: 10 },
        { width: 7 },
        { width: 7 },
        { width: 8 },
        { width: 9 },
        { width: 11 },
        { width: 12 },
        { width: 8 },
        { width: 10 },
        { width: 14 },
        { width: 10 },
      ],
      stickyRowsCount: 2,
    },
  ]).toBlob();
  save(blob, `${base}-flats.xlsx`);
}
