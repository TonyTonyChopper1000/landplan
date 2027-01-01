// The plan drawing and the CAD tools in a real browser. Run against `vite preview`.
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const BASE = (process.env.APP_URL ?? 'http://localhost:4173').replace(/\/$/, '');
const results = [];
const errors = [];
const ok = (n, c, x = '') => results.push(`${c ? 'PASS' : 'FAIL'}  ${n}${x ? ', ' + x : ''}`);
const browser = await chromium.launch();
const open = async (path, w = 1440, h = 900) => {
  const page = await (await browser.newContext({ viewport: { width: w, height: h } })).newPage();
  page.setDefaultTimeout(8000);
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(BASE + path);
  await page.locator('[role=application] .plot').first().waitFor();
  await page.waitForTimeout(800);
  return page;
};

// CAD
const page = await open('/studio');
await page.getByRole('button', { name: 'CAD tools' }).click();
const tools = page.getByRole('toolbar', { name: 'Drafting tools' });
const tool = (name) => tools.getByRole('button', { name, exact: true }).click();
const layers = page.getByRole('region', { name: 'Layers' });
const drawn = async () =>
  (await layers.locator('li span.num').allInnerTexts()).reduce((s, n) => s + Number(n), 0);
const at = async (x, y) => {
  const b = await page.locator('[role=application]').boundingBox();
  await page.mouse.click(b.x + b.width * x, b.y + b.height * y);
};
const type = async (t) => (await page.keyboard.type(t), await page.keyboard.press('Enter'));
await page.waitForTimeout(400);
await page.getByRole('button', { name: 'Snap', exact: true }).click();

await tool('Line');
await at(0.4, 0.4);
await tool('Circle');
ok('Choosing another tool mid-line draws nothing', (await drawn()) === 0, `${await drawn()} objects`);
await at(0.8, 0.2);
await type('12');
ok('A typed radius finishes the circle', (await drawn()) === 1);
await tool('Rectangle');
await at(0.4, 0.4);
await type('@20,10');
await tool('Dimension');
for (const [x, y] of [[0.3, 0.3], [0.5, 0.3], [0.5, 0.25]]) await at(x, y); // prettier-ignore
ok('Rectangle and dimension are drawn', (await drawn()) === 3);
await type('L');
ok('Typing L picks the line tool', (await tools.getByRole('button', { name: 'Line', exact: true }).getAttribute('aria-pressed')) === 'true'); // prettier-ignore
await page.keyboard.press('Escape');
const before = await page.getByRole('img', { name: /^Scale bar/ }).getAttribute('aria-label');
for (let i = 0; i < 4; i++) await page.getByRole('button', { name: 'Zoom in' }).click();
ok('The zoom buttons can be reached beside the layers', before !== (await page.getByRole('img', { name: /^Scale bar/ }).getAttribute('aria-label'))); // prettier-ignore
await page.getByRole('button', { name: 'Layers', exact: true }).click();
ok('Layers can be put away', (await layers.count()) === 0);
await page.getByRole('button', { name: 'CAD tools' }).click();
ok('Leaving CAD returns the plan to the page theme', (await page.locator('.sheet').count()) === 0);
await page.reload();
await page.waitForTimeout(1500);
await page.getByRole('button', { name: 'CAD tools' }).click();
await layers.waitFor();
ok('The drawing is still there after a reload', (await drawn()) === 3);

// Plan
const plan = await open('/studio?sample=1&plot=11');
await plan.getByRole('button', { name: 'Zoom out' }).click();
await plan.waitForTimeout(300);
ok('Pressing a button on the plan keeps the selected plot', (await plan.getByRole('heading', { name: 'Plot 11' }).count()) === 1); // prettier-ignore

const big = await open('/studio');
const acres = big.getByLabel('Land area').first();
await acres.fill('90');
await acres.press('Enter');
await big.locator('[role=application] canvas').waitFor();
ok(
  'Plots on a large site are drawn over the land, not under it',
  await big.evaluate(() => {
    const land = document.querySelector('[role=application] .land');
    const canvas = document.querySelector('[role=application] canvas');
    return !!(land.compareDocumentPosition(canvas) & Node.DOCUMENT_POSITION_FOLLOWING);
  }),
);

await browser.close();
console.log(results.join('\n'));
if (errors.length) console.log('PAGE ERRORS:\n' + errors.join('\n'));
if (results.some((r) => r.startsWith('FAIL')) || errors.length) process.exitCode = 1;
