// Acceptance run of the site planner against `vite preview` (default http://localhost:4173/studio).
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');

const URL = process.env.APP_URL
  ? `${process.env.APP_URL.replace(/\/(studio)?\/?$/, '')}/studio`
  : 'http://localhost:4173/studio';
const OUT = process.env.SHOTS ?? 'shots';
mkdirSync(OUT, { recursive: true });
const results = [];
const ok = (name, cond, extra = '') =>
  results.push(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? ', ' + extra : ''}`);
const errors = [];

const browser = await chromium.launch({
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
const page = await ctx.newPage();
page.setDefaultTimeout(8000);
page.on('pageerror', (e) => errors.push(e.message));
const summary = page.getByRole('region', { name: 'Layout summary' });
const plots = async () => Number(/Plots\s+([\d,]+)/.exec(await summary.innerText())[1].replace(/,/g, ''));
const tab = (n) => page.getByRole('tab', { name: new RegExp(`^${n}`) }).click();
const row = (t) => page.locator('li', { hasText: t }).first();
/** Feasibility keeps passing and not applicable checks folded away. */
const openGroups = () =>
  page.evaluate(() => document.querySelectorAll('details').forEach((d) => (d.open = true)));

await page.goto(URL);
await page.waitForTimeout(1200);
ok(
  'First visit is light',
  (await page.evaluate(() => document.documentElement.dataset.theme ?? 'light')) !== 'dark',
);

// Failing checks point at the drawing, before any standard is applied
await tab('Feasibility');
await page.waitForTimeout(400);
const show = page.getByRole('button', { name: 'Show on plan' }).first();
if (await show.count()) {
  await show.click();
  await page.waitForTimeout(400);
  ok('Clicking a failing check highlights the plan', (await page.locator('.pulse-outline').count()) > 0);
} else ok('Clicking a failing check highlights the plan', false, 'no button found');

// GO 105
await tab('Plan');
await page.waitForTimeout(300);
await page.getByRole('button', { name: 'Apply GO 105 standards' }).first().click();
await page.waitForTimeout(700);
await tab('Feasibility');
await openGroups();
const splays = await row('Junction splays cut per table').innerText();
const mort = await row('Mortgage share of plotted area').innerText();
ok('GO 105 turns on splays', /Pass/.test(splays));
ok('GO 105 resolves mortgage to 15%', /Pass/.test(mort) && /15%/.test(mort));

// Regulations: choosing the other source changes the check
await tab('Regulations');
await page.waitForTimeout(300);
const library = page.locator('section', { has: page.getByRole('heading', { name: 'Rule library' }) });
const state = page.getByRole('combobox', { name: 'State' });
if (await state.count()) await state.selectOption({ index: 0 });
const said = Number(/(\d+) rules/.exec(await library.innerText())[1]);
const rules = await library.getByRole('link', { name: /Read the source/ }).count();
ok('Regulations lists every rule with its source', rules >= 30 && rules === said, `${rules} of ${said}`);
await page.getByRole('radio', { name: /MG-25/ }).click();
await page.waitForTimeout(400);
await tab('Feasibility');
await openGroups();
const mort2 = await row('Mortgage share of plotted area').innerText();
ok('Choosing MG-25 changes mortgage check', /Fail/.test(mort2) && /25%/.test(mort2));
// Lake of 10 ha or more
await tab('Plan');
await page.waitForTimeout(400);
const before = await plots();
await page.getByRole('button', { name: 'Constraints', exact: true }).first().click();
await page.getByRole('button', { name: /^Lake/ }).click();
const box = await page.locator('[role=application]').boundingBox();
const cx = box.x + box.width / 2;
const cy = box.y + box.height / 2;
for (const [dx, dy] of [
  [-60, -40],
  [40, -50],
  [70, 20],
  [-10, 60],
  [-70, 30],
])
  await page.mouse.click(cx + dx, cy + dy);
await page.keyboard.press('Enter');
await page.waitForTimeout(300);
const lake = page
  .getByRole('spinbutton', { name: 'Area of the whole lake' })
  .or(page.getByRole('textbox', { name: 'Area of the whole lake' }))
  .first();
await lake.fill('12');
await lake.press('Enter');
await page.waitForTimeout(700);
const after = await plots();
ok(
  'Lake of 10 ha or more uses a 30 m buffer',
  /30 m FTL buffer/.test(await page.getByRole('complementary', { name: 'Settings' }).innerText()),
);
ok('Plots inside the lake buffer disappear', after < before, `${before} to ${after}`);
await page.screenshot({ path: `${OUT}/e2e-lake.png` });
await tab('Feasibility');
ok('Area statement shows the buffer', (await page.getByText('Statutory buffers').count()) > 0);

// Undo and redo
await tab('Plan');
await page.locator('[role=application]').focus();
await page.keyboard.press('Control+z');
await page.waitForTimeout(500);
const undone = await plots();
await page.keyboard.press('Control+Shift+z');
await page.waitForTimeout(500);
const redone = await plots();
ok('Undo and redo', undone !== after && redone === after, `${after}, ${undone}, ${redone}`);

// Shortcuts never fire while typing
const name = page.getByLabel('Project name');
await name.fill('go');
await name.press('g');
ok(
  'Typing a name runs no shortcut',
  (await name.inputValue()) === 'gog' && (await page.getByText('Best results').count()) === 0,
);
await name.blur();

// Optimizer streams, stops and returns
// The search is quick, so press Stop the moment it appears.
await page.evaluate(() => {
  const o = new MutationObserver(() => {
    const b = [...document.querySelectorAll('button')].find((x) => x.textContent.trim() === 'Stop search');
    if (b) (o.disconnect(), b.click());
  });
  o.observe(document.body, { childList: true, subtree: true });
});
await page.getByRole('button', { name: 'Optimize', exact: true }).click();
await page.waitForTimeout(600);
const tried = page.getByText(/\d+ of 486 tried/);
const m = /(\d+) of 486/.exec(await tried.innerText());
ok('Optimizer stops when asked', m && Number(m[1]) < 486, m?.[0]);
await page.getByRole('button', { name: 'Search again' }).click();
await page.getByText(/486 of 486 tried/).waitFor({ timeout: 20000 });
ok('Optimizer finishes', true, /in ([\d.]+) s/.exec(await tried.innerText())?.[0]);
const start = await plots();
const pick = page.getByRole('button', { name: 'Show on plan' }).first();
if (await pick.count()) await pick.click();
await page.waitForTimeout(500);
await page.screenshot({ path: `${OUT}/e2e-optimizer.png` });
const back = page.getByRole('button', { name: 'Return to start' });
if (await back.isEnabled()) await back.click();
await page.waitForTimeout(400);
ok('Optimizer returns to the starting layout', (await plots()) === after, `${start}, ${await plots()}`);
await page.keyboard.press('Escape');

// Command palette
await page.keyboard.press('Control+k');
await page.waitForTimeout(200);
const palette = page.getByPlaceholder('Search commands');
ok('Command palette opens', await palette.isVisible());
await page.keyboard.type('Regulations');
await page.keyboard.press('Enter');
await page.waitForTimeout(300);
ok(
  'Palette runs a command',
  (await page.getByRole('tab', { name: /^Regulations/ }).getAttribute('aria-selected')) === 'true',
);

// Exports, checked by content
await page.getByRole('button', { name: 'Export', exact: true }).click();
const files = {
  'PDF report': (b) => b.subarray(0, 5).toString() === '%PDF-' && b.length > 20000,
  'SVG plan': (b) => /<svg/.test(b.toString()) && /Yield study only/.test(b.toString()),
  'DXF plan': (b) => /SECTION/.test(b.toString()) && /EOF/.test(b.toString().slice(-20)),
  GeoJSON: (b) => JSON.parse(b.toString()).features.length >= after,
  'Schedule, Excel': (b) => b.subarray(0, 2).toString() === 'PK',
  'Schedule, CSV': (b) => b.toString().trim().split('\n').length >= after,
};
for (const [k, good] of Object.entries(files)) {
  const [dl] = await Promise.all([
    page.waitForEvent('download', { timeout: 20000 }),
    page.getByRole('button', { name: `Download ${k}` }).click(),
  ]);
  const path = `${OUT}/${dl.suggestedFilename()}`;
  await dl.saveAs(path);
  ok(`Export ${k}`, good(readFileSync(path)), dl.suggestedFilename());
}

// Compare
await page.keyboard.press('Escape');
await tab('Compare');
await page.getByRole('button', { name: 'Create comparison' }).click();
await page.waitForTimeout(500);
const div = page.getByRole('slider', { name: /^Divider/ });
ok('Compare divider present', await div.isVisible());
const was = Number(await div.getAttribute('aria-valuenow'));
const db = await div.boundingBox();
await page.mouse.move(db.x, db.y + 200);
await page.mouse.down();
await page.mouse.move(db.x - 150, db.y + 200);
await page.mouse.up();
ok('Dragging moves the divider', Number(await div.getAttribute('aria-valuenow')) < was);
await page.screenshot({ path: `${OUT}/e2e-compare.png` });

// Share link and autosave
await page.waitForTimeout(1200);
const shareHash = await page.evaluate(() => location.hash);
ok('Shareable link written', shareHash.startsWith('#s='));
const buffers = (p) =>
  p.evaluate(() => document.querySelectorAll('[role=application] path[fill="url(#hatch-buffer)"]').length);
const p2 = await ctx.newPage();
await p2.goto(`${URL}/${shareHash}`);
await p2.waitForTimeout(1200);
ok('Shared link restores the scenario', (await buffers(p2)) > 0);
await p2.goto(URL);
await p2.waitForTimeout(1200);
ok('Autosave restores on this device', (await buffers(p2)) > 0);

// One theme choice, kept across routes
await page.getByRole('button', { name: /theme/i }).first().click();
await page.waitForTimeout(300);
await p2.goto(URL.replace('/studio', '/docs'));
await p2.waitForTimeout(600);
ok(
  'Dark choice carries to Docs',
  (await p2.evaluate(() => document.documentElement.dataset.theme)) === 'dark',
);
await p2.close();

await browser.close();
console.log(results.join('\n'));
if (errors.length) console.log('PAGE ERRORS:\n' + errors.join('\n'));
if (results.some((r) => r.startsWith('FAIL')) || errors.length) process.exitCode = 1;
