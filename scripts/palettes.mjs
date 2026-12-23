// Renders the same five views in each candidate palette, and prints contrast ratios. Run against `npm run dev`:
// the token module is swapped on its way to the browser, so 3D materials and SVG colours change with the CSS.
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const BASE = process.env.APP_URL ?? 'http://localhost:5173';
const OUT = process.env.OUT ?? 'docs/design/palettes';
mkdirSync(OUT, { recursive: true });
const b = await chromium.launch({
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});

const VIEWS = [
  { name: 'hero', url: '/', wait: 5000, clip: (p) => p.locator('main section').first(), seed: true },
  { name: 'plot', url: '/studio?sample=1&plot=11', wait: 1800 },
  { name: 'house', url: '/studio/house/sample_11?sample=1&view=plan', wait: 5000 },
  { name: 'warning', url: '/studio?sample=1', wait: 1200, tab: /^Feasibility/ },
  { name: 'chart', url: '/studio?sample=1', wait: 1200, tab: /^Financials/, scroll: 'Cash flow' },
];
async function shoot(id, extra = {}) {
  await Promise.all(
    VIEWS.filter((v) => !extra.only || extra.only.includes(v.name)).map(async (v) => {
      const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
      await p.route('**/src/theme/tokens.ts*', async (r) => {
        const res = await r.fetch();
        await r.fulfill({
          response: res,
          body: (await res.text()).replace('PALETTES.sky.light', `PALETTES.${id}.light`),
        });
      });
      await p.addInitScript((seed) => {
        localStorage.setItem('landplan:theme', 'light');
        if (seed)
          sessionStorage.setItem('landplan:hero', JSON.stringify({ plot: 11, stage: '3d', played: true }));
      }, !!v.seed);
      await p.goto(BASE + v.url);
      const vars = await p.evaluate(async (k) => {
        const t = (await import('/src/theme/tokens.ts')).PALETTES[k].light;
        return Object.entries(t)
          .map(([n, c]) => `--${n}:${c}`)
          .join(';');
      }, id);
      await p.addStyleTag({ content: `:root{${vars}}` });
      if (v.tab) await p.getByRole('tab', { name: v.tab }).click();
      if (v.scroll)
        await p
          .getByRole('heading', { name: v.scroll })
          .evaluate((e) => e.scrollIntoView({ block: 'start' }));
      await p.waitForTimeout(v.wait);
      if (extra.vision)
        await (
          await p.context().newCDPSession(p)
        ).send('Emulation.setEmulatedVisionDeficiency', { type: extra.vision });
      const o = { path: `${OUT}/${extra.vision ?? id}-${v.name}.png` };
      await (v.clip ? v.clip(p).screenshot(o) : p.screenshot(o));
      await p.close();
    }),
  );
}
if (process.argv[2] === 'vision')
  for (const vision of ['achromatopsia', 'deuteranopia', 'protanopia', 'tritanopia'])
    await shoot('sky', { vision, only: ['plot', 'warning'] });
else for (const id of ['sky', 'pine', 'ink', 'teal']) await shoot(id);

const p = await b.newPage();
await p.goto(BASE);
const report = await p.evaluate(async () => {
  const { PALETTES, dark } = await import('/src/theme/tokens.ts');
  const lum = (h) => {
    const c = [1, 3, 5]
      .map((i) => parseInt(h.slice(i, i + 2), 16) / 255)
      .map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  };
  const ratio = (a, c) => {
    const [x, y] = [lum(a), lum(c)].sort((m, n) => n - m);
    return +((x + 0.05) / (y + 0.05)).toFixed(2);
  };
  const pairs = [
    ['ink', 'ground', 4.5],
    ['ink', 'surface', 4.5],
    ['muted', 'ground', 4.5],
    ['muted', 'sunken', 4.5],
    ['on-action', 'action', 4.5],
    ['on-action', 'action-hover', 4.5],
    ['action-ink', 'ground', 4.5],
    ['action-ink', 'tint', 4.5],
    ['ink', 'tint', 4.5],
    ['pass-ink', 'surface', 4.5],
    ['fail-ink', 'surface', 4.5],
    ['warn-ink', 'surface', 4.5],
    ['warn-ink', 'ground', 4.5],
    ['conflict', 'surface', 3],
    ['info', 'surface', 3],
    ['line-strong', 'surface', 3],
    ['line-strong', 'ground', 3],
    ['focus', 'ground', 3],
    ['select', 'paper', 3],
    ['accent', 'surface', 3],
    ['chart-1', 'surface', 3],
    ['chart-2', 'surface', 3],
    ['chart-3', 'surface', 3],
    ['chart-4', 'surface', 3],
    ['chart-5', 'surface', 3],
    ['chart-axis', 'surface', 4.5],
  ];
  const sets = {
    sky: PALETTES.sky.light,
    pine: PALETTES.pine.light,
    ink: PALETTES.ink.light,
    teal: PALETTES.teal.light,
    dark,
  };
  return pairs.map(([a, c, need]) => ({
    pair: `${a} on ${c}`,
    need,
    ...Object.fromEntries(Object.entries(sets).map(([k, t]) => [k, ratio(t[a], t[c])])),
  }));
});
writeFileSync(`${OUT}/contrast.json`, JSON.stringify(report, null, 1));
console.table(report);
console.log(
  report
    .filter((r) => ['sky', 'dark'].some((k) => r[k] < r.need))
    .map((r) => `BELOW ${r.pair}`)
    .join('\n') || 'All shipped pairs meet their minimum',
);
await b.close();
