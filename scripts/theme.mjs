// Writes src/styles/theme.css from the token source, and prints the contrast table used in DESIGN.md.
import { writeFileSync } from 'node:fs';
import { createServer } from 'vite';
const s = await createServer({
  configFile: false,
  optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true },
  appType: 'custom',
  logLevel: 'error',
});
const t = await s.ssrLoadModule('/src/theme/tokens.ts');
writeFileSync(new URL('../src/styles/theme.css', import.meta.url), t.themeCss());
const lum = (h) => {
  const c = [1, 3, 5]
    .map((i) => parseInt(h.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
const cr = (a, b) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};
const mix = (a, b, k) =>
  '#' +
  [1, 3, 5]
    .map((i) =>
      Math.round(parseInt(a.slice(i, i + 2), 16) * k + parseInt(b.slice(i, i + 2), 16) * (1 - k))
        .toString(16)
        .padStart(2, '0'),
    )
    .join('');
const pairs = [
  ['ink', 'ground', 4.5],
  ['ink', 'surface', 4.5],
  ['ink', 'sunken', 4.5],
  ['muted', 'ground', 4.5],
  ['muted', 'surface', 4.5],
  ['muted', 'sunken', 4.5],
  ['on-action', 'action', 4.5],
  ['action-ink', 'ground', 4.5],
  ['action-ink', 'tint', 4.5],
  ['ink', 'tint', 4.5],
  ['muted', 'tint', 4.5],
  ['accent', 'ground', 4.5],
  ['accent', 'surface', 4.5],
  ['pass-ink', 'surface', 4.5],
  ['pass-ink', 'ground', 4.5],
  ['fail-ink', 'surface', 4.5],
  ['fail-ink', 'sunken', 4.5],
  ['warn-ink', 'surface', 4.5],
  ['warn-ink', 'ground', 4.5],
  ['conflict', 'surface', 4.5],
  ['info', 'surface', 4.5],
  ['info', 'ground', 4.5],
  ['unknown', 'surface', 3],
  ['line-strong', 'surface', 3],
  ['line-strong', 'ground', 3],
  ['focus', 'ground', 3],
  ['select', 'park', 3],
  ['select', 'road', 3],
  ['select', 'paper', 3],
  ['park-edge', 'paper', 3],
  ['ink', 'park', 4.5],
  ['ink', 'band-1*', 4.5],
  ['ink', 'band-2*', 4.5],
  ['ink', 'band-3*', 4.5],
  ['ink', 'band-4*', 4.5],
  ['chart-1', 'surface', 3],
  ['chart-2', 'surface', 3],
  ['chart-3', 'surface', 3],
  ['chart-4', 'surface', 3],
  ['chart-5', 'surface', 3],
  ['chart-axis', 'surface', 4.5],
];
if (process.argv.includes('--contrast')) {
  const sets = {
    ...Object.fromEntries(Object.entries(t.PALETTES).map(([k, v]) => [k, v.light])),
    dark: t.dark,
  };
  console.log(
    `| Pair | Needs | ${Object.keys(sets).join(' | ')} |\n|---|---|${Object.keys(sets)
      .map(() => '---')
      .join('|')}|`,
  );
  // band-N* is the 45% tint actually drawn on a plot.
  for (const [a, b, n] of pairs)
    console.log(
      `| ${a} on ${b} | ${n} | ${Object.values(sets)
        .map((s) => {
          const bg = b.endsWith('*') ? mix(s[b.slice(0, -1)], s.paper, 0.45) : s[b];
          const v = cr(s[a], bg);
          return `${v.toFixed(2)}${v < n ? ' FAIL' : ''}`;
        })
        .join(' | ')} |`,
    );
}
await s.close();
