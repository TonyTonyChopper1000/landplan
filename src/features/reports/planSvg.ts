// Pure SVG string for exports (paper styling regardless of UI theme).
import { bbox, regionToPath, polyToPath } from '../../engine/geometry';
import { drawingOf } from '../../engine/drawing';
import type { Layout, Plot } from '../../engine/types';
import { ACRE } from '../../engine/geometry';
import { profileOf } from '../../rules/profiles';
import { STATES } from '../../rules/regulations';
import { PRINT } from '../../theme/print';
import { siteIsGeoreferenced } from '../../lib/geo';

const INK = PRINT.ink;
const BAND = (p: Plot) =>
  PRINT.bands[p.irregular ? 4 : p.sizeSqYd <= 200 ? 0 : p.sizeSqYd <= 300 ? 1 : p.sizeSqYd <= 450 ? 2 : 3];
/** Plots and their key share it, so the key always matches. */
const BAND_OPACITY = 0.5;
const OPEN: Record<string, string> = { park: PRINT.park, util: PRINT.util, social: PRINT.social };
export const YIELD_NOTICE = 'Yield study only, not a submission drawing';
const esc = (s: string) =>
  s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] ?? c);

/** The plan drawn in world metres (y flipped). */
export function planGroup(layout: Layout, numbers = true): string {
  const parts: string[] = [];
  const d = drawingOf(layout);
  const text = (x: number, y: number, angle: number, size: number, fill: string, words: string) =>
    `<text transform="translate(${x.toFixed(2)} ${(-y).toFixed(2)}) rotate(${(-angle).toFixed(2)})" font-size="${size}" text-anchor="middle" dominant-baseline="central" font-family="Helvetica, Arial, sans-serif" fill="${fill}">${words}</text>`;
  parts.push(`<path d="${polyToPath(layout.parcel)}" fill="${PRINT.road}"/>`);
  for (const b of layout.buffers)
    parts.push(
      `<path d="${regionToPath(b.region)}" fill="url(#hb)" stroke="${PRINT.buffer}" stroke-width="0.25" stroke-dasharray="1.5 1.5"/>`,
    );
  for (const c of layout.params.constraints) {
    if (c.kind === 'lake' && c.pts.length > 2)
      parts.push(
        `<path d="${polyToPath(c.pts)}" fill="${PRINT.water}" stroke="${PRINT.buffer}" stroke-width="0.4"/>`,
      );
    else if (c.pts.length > 1)
      parts.push(
        `<polyline points="${c.pts.map((q) => `${q.x},${-q.y}`).join(' ')}" fill="none" stroke="${PRINT.buffer}" stroke-width="0.6"/>`,
      );
  }
  for (const o of layout.open)
    parts.push(
      `<path d="${regionToPath(o.region)}" fill="${OPEN[o.use]}" stroke="${PRINT.parkEdge}" stroke-width="0.3" fill-rule="evenodd"/>`,
    );
  for (const t of d.trees)
    parts.push(
      `<circle cx="${t.x.toFixed(2)}" cy="${(-t.y).toFixed(2)}" r="${t.r.toFixed(2)}" fill="${PRINT.parkEdge}" fill-opacity="0.35" stroke="${PRINT.parkEdge}" stroke-width="0.15"/>`,
    );
  for (const r of layout.roadRuns)
    parts.push(
      `<line x1="${r.a.x.toFixed(2)}" y1="${(-r.a.y).toFixed(2)}" x2="${r.b.x.toFixed(2)}" y2="${(-r.b.y).toFixed(2)}" stroke="${PRINT.roadEdge}" stroke-width="0.25" stroke-dasharray="3 2"/>`,
    );
  if (layout.splays.length)
    parts.push(`<path d="${regionToPath(layout.splays)}" fill="#0b86d3" fill-opacity="0.35"/>`);
  for (const p of layout.plots) {
    const d = regionToPath(p.region);
    parts.push(
      `<path d="${d}" fill="${BAND(p)}" fill-opacity="${BAND_OPACITY}" stroke="${INK}" stroke-width="0.18"/>`,
    );
    if (p.mortgaged) parts.push(`<path d="${d}" fill="url(#hm)"/>`);
  }
  // Line weights step up from plot to block to boundary.
  parts.push(
    `<path d="${regionToPath(d.blocks)}" fill="none" stroke="${INK}" stroke-width="0.35"/>`,
    `<path d="${polyToPath(layout.parcel)}" fill="none" stroke="${INK}" stroke-width="0.8"/>`,
  );
  for (const r of d.roads)
    if (r.room > 24 && r.width > 5)
      parts.push(
        `<g transform="translate(${r.at.x.toFixed(2)} ${(-r.at.y).toFixed(2)}) rotate(${(-r.angle).toFixed(2)})"><rect x="-6.5" y="-1.8" width="13" height="3.6" fill="${PRINT.road}"/></g>`,
        text(r.at.x, r.at.y, r.angle, 3, PRINT.muted, r.text),
      );
  for (const e of d.edges)
    if (e.room > 20)
      parts.push(text(e.at.x + e.out.x * 3.6, e.at.y + e.out.y * 3.6, e.angle, 3.4, INK, e.text));
  if (numbers)
    for (const p of layout.plots)
      parts.push(
        `<text x="${p.centroid.x.toFixed(2)}" y="${(-p.centroid.y).toFixed(2)}" font-size="${Math.min(3.2, p.width * 0.4).toFixed(2)}" text-anchor="middle" dominant-baseline="central" font-family="Helvetica, Arial, sans-serif" fill="${INK}">${p.no}</text>`,
      );
  return parts.join('\n');
}

const DEFS = `<defs>
<pattern id="hm" width="2" height="2" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="2" stroke="${PRINT.mortgage}" stroke-width="0.35"/></pattern>
<pattern id="hb" width="3" height="3" patternUnits="userSpaceOnUse" patternTransform="rotate(-35)"><line x1="0" y1="0" x2="0" y2="3" stroke="${PRINT.buffer}" stroke-width="0.3"/></pattern>
</defs>`;

/** Plain plan SVG in metres. */
export function planSvg(layout: Layout): string {
  const b = bbox(layout.parcel);
  const pad = 15;
  const w = b.x1 - b.x0 + 2 * pad;
  const h = b.y1 - b.y0 + 2 * pad;
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="${b.x0 - pad} ${-b.y1 - pad} ${w} ${h}" width="${w}mm" height="${h}mm">
<title>${esc(layout.params.site.projectName)}. ${YIELD_NOTICE}</title>
${DEFS}
<rect x="${b.x0 - pad}" y="${-b.y1 - pad}" width="${w}" height="${h}" fill="${PRINT.paper}"/>
${planGroup(layout)}
<text x="${b.x0}" y="${-b.y1 - 5}" font-size="5" font-family="Helvetica, Arial, sans-serif" fill="${PRINT.accent}">${YIELD_NOTICE}</text>
</svg>`;
}

const SCALES = [250, 500, 750, 1000, 1250, 1500, 2000, 2500, 3000, 4000, 5000, 7500, 10000];

/** A3 landscape drawing sheet (mm) with architectural title block. */
export function drawingSheet(layout: Layout, date = new Date()): string {
  const W = 420;
  const H = 297;
  const m = 10;
  const tbW = 100;
  const fw = W - 2 * m - tbW - 4;
  const fh = H - 2 * m;
  const b = bbox(layout.parcel);
  const pw = b.x1 - b.x0;
  const ph = b.y1 - b.y0;
  const need = Math.max(pw / (fw - 16), ph / (fh - 16)) * 1000;
  const N = SCALES.find((s) => s >= need) ?? Math.ceil(need / 1000) * 1000;
  const k = 1000 / N;
  const cx = m + fw / 2 - ((b.x0 + b.x1) / 2) * k;
  const cy = m + fh / 2 + ((b.y0 + b.y1) / 2) * k;
  const s = layout.params.site;
  const tx = W - m - tbW;
  const geo = siteIsGeoreferenced(s);
  const rows: [string, string][] = [
    ['Project', s.projectName],
    ['Survey numbers', s.surveyNos || 'Not given'],
    ['Authority', `${profileOf(s.authority).label}, ${STATES[profileOf(s.authority).state].name}`],
    [
      'Land',
      `${(layout.gross / ACRE).toFixed(2)} acres, ${Math.round(layout.gross).toLocaleString('en-IN')} m²`,
    ],
    ['Plots', `${layout.plots.length}, ${Math.round(layout.plotted).toLocaleString('en-IN')} m²`],
    ['Scale', `1:${N} at A3, in metres`],
    ['Date', date.toISOString().slice(0, 10)],
    ['Revision', s.revision || 'A'],
    ['Position', geo ? `${s.anchor.lat.toFixed(5)}, ${s.anchor.lon.toFixed(5)}` : 'Not located on a map'],
    ['Layout method', layout.params.mode === 'rules' ? 'Follows rules' : 'Basic'],
  ];
  const y0 = m + 22;
  const step = 9.2;
  const a0 = y0 + rows.length * step + 6;
  const sbM = N >= 2000 ? 100 : 50;
  const sbLen = sbM * k;
  const lines = layout.areaLines.filter((l) => l.m2 > 0.5);
  const has = (f: (p: Plot) => boolean) => layout.plots.some(f);
  const key = (
    [
      [PRINT.bands[0], 'Up to 200 sq yd', has((p) => !p.irregular && p.sizeSqYd <= 200)],
      [PRINT.bands[1], '201 to 300 sq yd', has((p) => !p.irregular && p.sizeSqYd > 200 && p.sizeSqYd <= 300)],
      [PRINT.bands[2], '301 to 450 sq yd', has((p) => !p.irregular && p.sizeSqYd > 300 && p.sizeSqYd <= 450)],
      [PRINT.bands[3], 'Over 450 sq yd', has((p) => !p.irregular && p.sizeSqYd > 450)],
      [PRINT.bands[4], 'Irregular', has((p) => p.irregular)],
      ['url(#hm)', 'Mortgaged', has((p) => p.mortgaged)],
    ] as [string, string, boolean][]
  ).filter((k) => k[2]);
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}mm" height="${H}mm" font-family="Helvetica, Arial, sans-serif">
${DEFS}
<rect width="${W}" height="${H}" fill="${PRINT.paper}"/>
<rect x="${m / 2}" y="${m / 2}" width="${W - m}" height="${H - m}" fill="none" stroke="${INK}" stroke-width="0.6"/>
<rect x="${m}" y="${m}" width="${fw}" height="${fh}" fill="none" stroke="${INK}" stroke-width="0.25"/>
<g transform="translate(${cx.toFixed(3)} ${cy.toFixed(3)}) scale(${k})">${planGroup(layout, N <= 1500)}</g>
<g transform="translate(${m + fw - 16} ${m + 18})">
  <circle r="9" fill="none" stroke="${INK}" stroke-width="0.3"/>
  <g transform="rotate(${-s.northOffset})"><path d="M0 -12 4 6 0 3 -4 6z" fill="none" stroke="${INK}" stroke-width="0.4"/><path d="M0 -12 0 3 -4 6z" fill="${INK}"/></g>
  <text y="14" font-size="4" text-anchor="middle" fill="${INK}">N</text>
</g>
<g transform="translate(${m + 6} ${m + fh - 8})">
  ${[0, 1, 2, 3].map((i) => `<rect x="${(i * sbLen) / 4}" y="0" width="${sbLen / 4}" height="2" fill="${i % 2 ? PRINT.paper : INK}" stroke="${INK}" stroke-width="0.2"/>`).join('')}
  <text y="-1.5" font-size="2.6" fill="${INK}">0</text><text x="${sbLen}" y="-1.5" font-size="2.6" text-anchor="end" fill="${INK}">${sbM} m</text>
</g>
<rect x="${tx}" y="${m}" width="${tbW}" height="${fh}" fill="none" stroke="${INK}" stroke-width="0.4"/>
<text x="${tx + 4}" y="${m + 9}" font-size="6" font-weight="bold" fill="${PRINT.brand}">LandPlan Studio</text>
<text x="${tx + 4}" y="${m + 15}" font-size="3" fill="${PRINT.muted}">Layout plan</text>
${rows.map(([kk, v], i) => `<text x="${tx + 4}" y="${y0 + 3 + i * step}" font-size="2.6" fill="${PRINT.muted}">${kk}</text><text x="${tx + 4}" y="${y0 + 7.2 + i * step}" font-size="3.4" fill="${INK}">${esc(v)}</text>`).join('\n')}
<text x="${tx + 4}" y="${a0}" font-size="3.4" font-weight="bold" fill="${INK}">Area statement</text>
${lines.map((l, i) => `<text x="${tx + 4}" y="${a0 + 6 + i * 4.6}" font-size="2.9" fill="${INK}">${esc(l.label)}</text><text x="${tx + tbW - 18}" y="${a0 + 6 + i * 4.6}" font-size="2.9" text-anchor="end" fill="${INK}">${Math.round(l.m2).toLocaleString('en-IN')} m²</text><text x="${tx + tbW - 4}" y="${a0 + 6 + i * 4.6}" font-size="2.9" text-anchor="end" fill="${PRINT.muted}">${((l.m2 / layout.gross) * 100).toFixed(1)}%</text>`).join('\n')}
${key.map(([fill, label], i) => `<rect x="${tx + 4 + (i % 2) * 46}" y="${a0 + 12 + lines.length * 4.6 + Math.floor(i / 2) * 5}" width="4" height="3" fill="${fill}" fill-opacity="${fill.startsWith('url') ? 1 : BAND_OPACITY}" stroke="${INK}" stroke-width="0.15"/><text x="${tx + 10 + (i % 2) * 46}" y="${a0 + 14.5 + lines.length * 4.6 + Math.floor(i / 2) * 5}" font-size="2.6" fill="${INK}">${label}</text>`).join('\n')}
<rect x="${tx + 3}" y="${m + fh - 21}" width="${tbW - 6}" height="18" fill="none" stroke="${PRINT.accent}" stroke-width="0.5"/>
<text x="${tx + 7}" y="${m + fh - 14.5}" font-size="3.8" font-weight="bold" fill="${PRINT.accent}">Yield study only</text>
<text x="${tx + 7}" y="${m + fh - 9.8}" font-size="2.7" fill="${PRINT.accent}">Not a submission drawing.</text>
<text x="${tx + 7}" y="${m + fh - 6}" font-size="2.7" fill="${PRINT.accent}">Check each rule against the current order.</text>
</svg>`;
}
