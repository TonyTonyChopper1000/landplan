// Renders the homepage pictures from the app's own scenes. Needs `npm run dev` running.
// node scripts/landing/render.mjs <out dir> <name> "<query>" [width] [height]
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const [out, name, query = '', w = '1400', h = '700'] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const b = await chromium.launch({
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
const p = await b.newPage({ viewport: { width: +w, height: +h } });
p.on('pageerror', (e) => console.error(e.message));
await p.goto(`${process.env.APP_URL ?? 'http://localhost:5173'}/scripts/landing/art.html?${query}`);
await p.waitForFunction(() => window.art, null, { timeout: 110000 });
const art = await p.evaluate(() => window.art);
for (const k of ['beauty', 'below', 'id', 'normal'])
  if (art[k]) writeFileSync(`${out}/${name}-${k}.png`, Buffer.from(art[k].split(',')[1], 'base64'));
writeFileSync(`${out}/${name}.json`, JSON.stringify(art.facts, null, 1));
await b.close();
