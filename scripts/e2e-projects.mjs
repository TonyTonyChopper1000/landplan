// Landing, new project wizard for every type, overview, projects list. Run against `vite preview`.
// SAVE=online also needs the API (npm run dev:api) and tells the page its storage is the online one.
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');

const BASE = (process.env.APP_URL ?? 'http://localhost:4173').replace(/\/$/, '');
const OUT = process.env.SHOTS ?? 'shots';
const ONLINE = process.env.SAVE === 'online';
mkdirSync(OUT, { recursive: true });
const results = [];
const errors = [];
const ok = (n, c, x = '') => results.push(`${c ? 'PASS' : 'FAIL'}  ${n}${x ? ', ' + x : ''}`);
const browser = await chromium.launch({
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
const open = async (w, h) => {
  const page = await (
    await browser.newContext({ viewport: { width: w, height: h }, hasTouch: w < 500, isMobile: w < 500 })
  ).newPage();
  page.setDefaultTimeout(10000);
  page.on('pageerror', (e) => errors.push(`${w}: ${e.message}`));
  if (ONLINE) await page.route('**/v1/health', (r) => r.fulfill({ json: { ok: true, storage: 'postgres' } }));
  return page;
};
const next = (page) =>
  page
    .getByRole('button', { name: /^Continue/ })
    .first()
    .click();
async function create(page, type, title, name) {
  await page.goto(`${BASE}/projects/new?type=${type}`);
  // A type in the address skips the first step.
  await page.getByLabel('Project name').fill(name);
  await page.getByLabel('Location').fill('Kokapet, Rangareddy');
  // Going back and forward keeps what was typed.
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await next(page);
  ok(`${title}: answers survive Back`, (await page.getByLabel('Project name').inputValue()) === name);
  await next(page);
  await next(page);
  await page.screenshot({ path: `${OUT}/wizard-${type}.png` });
  await page.getByRole('button', { name: 'Save and generate' }).click();
  await page.waitForURL(/\/projects\/prj_/, { timeout: 45000 });
  await page.getByRole('heading', { name: `${title} in detail` }).waitFor({ timeout: 15000 });
  ok(`${title}: generated and opened`, true);
  const save = await page.locator('header').first().innerText();
  ok(
    `${title}: save state`,
    ONLINE ? /Saved online/.test(save) : /Saved on this device/.test(save),
    save.split('\n').find((l) => /Saved|failed/.test(l)),
  );
  return page.url();
}

const landing = async (w, h) => {
  const page = await open(w, h);
  await page.goto(`${BASE}/`);
  await page.getByRole('heading', { level: 1 }).waitFor();
  ok(
    `${w}: landing headline`,
    await page.getByRole('heading', { level: 1, name: /See what your land can yield/ }).isVisible(),
  );
  for (const n of ['Plan a site', 'Design a house']) {
    const box = await page.getByRole('link', { name: n }).first().boundingBox();
    ok(`${w}: ${n} is on the first screen`, !!box && box.y + box.height <= h);
  }
  ok(
    `${w}: no sideways scroll`,
    (await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)) === 0,
  );
  const plan = page.getByRole('img', { name: /^Site plan with/ }).first();
  const before = await plan.getAttribute('aria-label');
  await page.getByRole('radio', { name: 'Rectangle' }).click();
  await page
    .getByRole('spinbutton', { name: 'Land area' })
    .or(page.getByLabel('Land area'))
    .first()
    .fill('20');
  await page.keyboard.press('Tab');
  await page.waitForTimeout(600);
  ok(`${w}: changing the site redraws the plan`, (await plan.getAttribute('aria-label')) !== before);
  await page.getByRole('link', { name: 'Plan this site' }).first().click();
  ok(
    `${w}: Plan this site carries the site into the wizard`,
    page.url().endsWith('/projects/new?type=plots&shape=rect&acres=20') &&
      (await page.locator('input').evaluateAll((els) => els.some((e) => e.value === '20'))),
    page.url(),
  );
  await page.context().close();
};

const villas = async () => {
  const page = await open(1440, 900);
  const url = await create(page, 'villas', 'Gated villas', 'Kokapet Villas');
  ok('Villa figures present', await page.getByText('Total built-up').isVisible());
  await page.screenshot({ path: `${OUT}/overview-villas.png` });
  await page.getByRole('tab', { name: /^Feasibility/ }).click();
  const vastu = page
    .locator('section')
    .filter({ has: page.getByRole('heading', { name: 'Vastu', exact: true }) });
  ok(
    'New project keeps parks out of the south-west',
    /Met\s*No park in the south-west/.test(await vastu.innerText()),
  );
  await vastu.scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${OUT}/vastu.png` });
  await page.getByRole('link', { name: 'All projects' }).click();
  await page.getByText('Kokapet Villas').first().waitFor();
  ok('Projects list shows the new project', true);
  const card = await page.getByRole('main').innerText();
  ok(
    'Card shows the same check state as the project',
    /conflict to settle/.test(card) && !/Checks clear/.test(card),
  );
  await page.screenshot({ path: `${OUT}/projects.png` });
  await page.goto(url);
  await page.getByRole('heading', { name: 'Gated villas in detail' }).waitFor();
  ok('Reopening restores the project', true);
  await page.context().close();
};
const other = async (type, title, text, w = 1440, h = 900) => {
  const page = await open(w, h);
  await create(page, type, title, `Test ${type}`);
  ok(`${title}: own figures`, await page.getByText(text).first().isVisible());
  await page.screenshot({ path: `${OUT}/overview-${type}.png` });
  await page.context().close();
};
const run = (p) => p.catch((e) => ok('Flow finished', false, e.message.split('\n')[0]));
await Promise.all([
  run(landing(1440, 900)),
  run(landing(390, 844)),
  run(villas()),
  run(other('farm', 'Farm plots', 'Price per acre')),
]);
await Promise.all([
  run(other('apartments', 'Gated apartments', 'Saleable area')),
  run(other('plots', 'Residential plots', 'Price range', 390, 844)),
]);

await browser.close();
console.log(results.join('\n'));
if (errors.length) console.log('PAGE ERRORS:\n' + errors.join('\n'));
if (results.some((r) => r.startsWith('FAIL')) || errors.length) process.exitCode = 1;
