// Captures the pictures used by the in-app guide (/docs) and the still shown while the homepage model loads.
// Run against `vite preview`. PNGs go to OUT; convert them to WebP into public/docs and public/.
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const BASE = (process.env.APP_URL ?? 'http://localhost:4173').replace(/\/$/, '');
const OUT = process.env.OUT ?? 'docs-shots';
mkdirSync(OUT, { recursive: true });
const b = await chromium.launch({
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
const open = async (theme = 'light') => {
  const p = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  p.setDefaultTimeout(15000);
  await p.addInitScript((t) => localStorage.setItem('landplan:theme', t), theme);
  return p;
};
const shot = async (p, n) => {
  await p.mouse.move(5, 895);
  await p.waitForTimeout(250);
  await p.screenshot({ path: `${OUT}/${n}.png`, timeout: 40000 });
};
const next = (p) =>
  p
    .getByRole('button', { name: /^Continue/ })
    .first()
    .click();
const tab = async (p, name, wait) => {
  await p.getByRole('tab', { name: new RegExp(`^${name}`) }).click();
  await p.waitForTimeout(wait);
};
async function project(p, type, name) {
  await p.goto(`${BASE}/projects/new?type=${type}`);
  await p.getByLabel('Project name').fill(name);
  await p.getByLabel('Location').fill('Shamshabad, Rangareddy');
  await next(p);
  await next(p);
  await p.getByRole('button', { name: 'Save and generate' }).click();
  await p.waitForURL(/\/projects\/prj_/, { timeout: 45000 });
  await p.waitForTimeout(1200);
}

const wizard = async () => {
  const p = await open();
  await p.goto(`${BASE}/projects/new`);
  await p.waitForTimeout(700);
  await shot(p, 'wizard-type');
  await p.goto(`${BASE}/projects/new?type=plots`);
  await p.getByLabel('Project name').fill('Shamshabad Greens Phase 1');
  await p.getByLabel('Location').fill('Shamshabad, Rangareddy');
  await shot(p, 'wizard-site');
  await project(p, 'plots', 'Shamshabad Greens Phase 1');
  await shot(p, 'overview');
  for (const [t, n, w] of [
    ['Feasibility', 'feasibility', 700],
    ['Regulations', 'regulations', 700],
    ['Schedule', 'schedule', 900],
    ['Financials', 'financials', 1000],
  ]) {
    await tab(p, t, w);
    await shot(p, n);
  }
  await tab(p, 'Compare', 500);
  const dup = p.getByRole('button', { name: 'Create comparison' }).first();
  if (await dup.count()) await dup.click();
  await p.waitForTimeout(900);
  await tab(p, 'Compare', 900);
  await shot(p, 'compare');
  await tab(p, 'Plan', 900);
  await p.getByRole('button', { name: 'Export', exact: true }).click();
  await p.waitForTimeout(1000);
  await shot(p, 'export');
  await project(p, 'villas', 'Kokapet Villas');
  await project(p, 'farm', 'Chevella Farms');
  await p.goto(`${BASE}/projects`);
  await p.waitForTimeout(1200);
  await shot(p, 'projects');
};
const studio = async () => {
  const p = await open();
  await p.goto(`${BASE}/studio?plot=20`);
  await p.waitForTimeout(1800);
  await p.getByRole('button', { name: 'Zoom out' }).last().click();
  await p.waitForTimeout(700);
  await shot(p, 'studio');
  await p.goto(`${BASE}/studio`);
  await p.waitForTimeout(1200);
  await p.getByRole('button', { name: 'Constraints', exact: true }).first().click();
  await p.getByRole('button', { name: /Lake/ }).first().click();
  const box = await p.locator('[role=application]').boundingBox();
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  for (const [dx, dy] of [
    [-60, -40],
    [40, -50],
    [70, 20],
    [-10, 60],
    [-70, 30],
  ])
    await p.mouse.click(cx + dx, cy + dy);
  await p.keyboard.press('Enter');
  await p.waitForTimeout(1200);
  await shot(p, 'studio-lake');
  await p.getByRole('button', { name: 'Optimize', exact: true }).click();
  await p
    .getByRole('button', { name: 'Stop' })
    .waitFor({ timeout: 3000 })
    .catch(() => {});
  await p.getByRole('button', { name: 'Stop' }).waitFor({ state: 'detached', timeout: 40000 });
  await p.waitForTimeout(700);
  await shot(p, 'optimizer');
};
const three = async () => {
  const p = await open();
  await p.goto(`${BASE}/studio?sample=1`);
  await p.waitForTimeout(1000);
  await tab(p, '3D', 5000);
  await shot(p, '3d');
  await p.getByRole('radio', { name: 'Render' }).click();
  await p.getByRole('button', { name: 'Build the render' }).click();
  await p.waitForSelector('[data-ready="true"]', { timeout: 60000 });
  await p.waitForTimeout(5000);
  await shot(p, 'render');
};
const house = async () => {
  const p = await open();
  await p.goto(`${BASE}/studio/house/sample_11?sample=1&view=plan`);
  await p.getByRole('radiogroup', { name: 'Floor', exact: true }).waitFor({ timeout: 40000 });
  await p.getByRole('radiogroup', { name: 'Panel' }).getByRole('radio', { name: 'Rooms' }).click();
  await p
    .getByRole('list', { name: /^Rooms on the/ })
    .getByRole('button', { name: /^Living/ })
    .first()
    .click();
  await p.waitForTimeout(600);
  await shot(p, 'house-plan');
  await p.getByRole('radiogroup', { name: 'Panel' }).getByRole('radio', { name: 'Options' }).click();
  await p.getByRole('button', { name: 'Compare side by side' }).click();
  await p.waitForTimeout(800);
  await shot(p, 'house-compare');
  await p.goto(`${BASE}/studio/house/sample_11?sample=1&view=3d`);
  await p.waitForTimeout(6000);
  await shot(p, 'house-3d');
};
const hero = async (theme) => {
  const p = await open(theme);
  await p.addInitScript(() =>
    sessionStorage.setItem('landplan:hero', JSON.stringify({ plot: 11, stage: 'site', played: true })),
  );
  await p.goto(BASE);
  await p.waitForTimeout(6000);
  // The page hides the still once the model is ready; the canvas alone becomes the next still.
  await p
    .locator('main canvas')
    .first()
    .screenshot({
      path: `${OUT}/hero-${theme}.png`,
      omitBackground: true,
      style:
        'html,body{background:transparent!important} body *{visibility:hidden!important} canvas{visibility:visible!important}',
    });
};
const JOBS = { wizard, studio, three, house, light: () => hero('light'), dark: () => hero('dark') };
const pick = process.argv.slice(2);
await Promise.all(
  Object.entries(JOBS)
    .filter(([n]) => !pick.length || pick.includes(n))
    .map(([n, f]) =>
      f().then(
        () => console.log(`done ${n}`),
        (e) => {
          console.log(`FAIL ${n}: ${e.message.split('\n').slice(0, 3).join(' ')}`);
          process.exitCode = 1;
        },
      ),
    ),
);
await b.close();
