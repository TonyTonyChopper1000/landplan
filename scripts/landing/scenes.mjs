// Takes the homepage's site and room pictures from the running app. Needs `npm run dev`.
// node scripts/landing/scenes.mjs <out dir>
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const out = process.argv[2];
const BASE = process.env.APP_URL ?? 'http://localhost:5173';
const b = await chromium.launch({
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
const only = '*{visibility:hidden!important} canvas{visibility:visible!important}';
const open = async (width, height) => {
  const p = await b.newPage({ viewport: { width, height } });
  p.setDefaultTimeout(40000);
  await p.addInitScript(() => localStorage.setItem('landplan:3d-quality', 'high'));
  return p;
};
const room = async () => {
  const p = await open(1940, 1000);
  await p.goto(`${BASE}/studio/house/sample_11?sample=1&view=walk`);
  await p.getByLabel('See it in the evening').click();
  await p.waitForTimeout(7000);
  await p.addStyleTag({ content: only });
  await p
    .locator('canvas')
    .last()
    .screenshot({ path: `${out}/room.png` });
};
const site = async (light) => {
  const p = await open(2060, 1100);
  await p.goto(`${BASE}/studio?sample=1`);
  await p.getByRole('tab', { name: /3D/ }).first().click();
  await p.getByRole('radio', { name: 'Render' }).click();
  await p.getByRole('button', { name: 'Build the render' }).click();
  await p.waitForSelector('[data-ready="true"]', { timeout: 60000 });
  await p.getByRole('button', { name: 'View', exact: true }).click();
  await p.getByRole('radio', { name: light, exact: true }).click();
  await p.getByText('Numbers and road names').click();
  await p.getByText('Garden and amenity names').click();
  await p.waitForTimeout(9000);
  await p.addStyleTag({ content: only });
  await p
    .locator('canvas')
    .last()
    .screenshot({ path: `${out}/site-${light}.png` });
};
const r = await Promise.allSettled([room(), site('Night'), site('Evening')]);
for (const x of r) if (x.reason) console.error(x.reason.message.slice(0, 400));
await b.close();
