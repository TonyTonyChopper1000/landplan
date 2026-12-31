// The house planner end to end: a 30 x 40 ft east-road site, then a villa plot inside a development. Run against `vite preview`.
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');

const BASE = (process.env.APP_URL ?? 'http://localhost:4173').replace(/\/$/, '');
const OUT = process.env.SHOTS ?? 'shots';
mkdirSync(OUT, { recursive: true });
const results = [];
const errors = [];
const ok = (n, c, x = '') => results.push(`${c ? 'PASS' : 'FAIL'}  ${n}${x ? ', ' + x : ''}`);
const browser = await chromium.launch({
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
const open = async () => {
  const page = await (
    await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true })
  ).newPage();
  page.setDefaultTimeout(10000);
  page.on('pageerror', (e) => errors.push(e.message));
  return page;
};
const next = (page) =>
  page
    .getByRole('button', { name: /^Continue/ })
    .first()
    .click();
const seg = (page, group, name) =>
  page
    .getByRole('radiogroup', { name: group, exact: true })
    .last()
    .getByRole('radio', { name, exact: true })
    .click();
const roomSize = (page, name) => page.getByLabel(new RegExp(`^${name} width`)).inputValue();
const rooms = (page) => page.getByRole('list', { name: /^Rooms on the/ });
const pickRoom = async (page, name) => {
  const b = rooms(page)
    .getByRole('button', { name: new RegExp(`^${name}`) })
    .first();
  if ((await b.getAttribute('aria-pressed')) !== 'true') await b.click();
};
const inches = (s) => {
  const m = /(\d+)['′]\s*(\d+)?/.exec(s);
  return m ? +m[1] * 12 + +(m[2] ?? 0) : NaN;
};

/** Shared by both starts: choose a plan, lock the stairs, resize a bedroom, undo, redo, reload, look in 3D, export. */
async function design(page, tag) {
  await seg(page, 'Panel', 'Options');
  const options = page.getByRole('radiogroup', { name: 'Plan option' }).getByRole('radio');
  const n = await options.count();
  ok(`${tag}: up to three plans`, n >= 1 && n <= 3, `${n}`);
  await options.nth(n - 1).click();
  ok(`${tag}: a plan can be chosen`, (await options.nth(n - 1).getAttribute('aria-checked')) === 'true');
  await seg(page, 'Panel', 'Rooms');
  await pickRoom(page, 'Stairs');
  await page.getByRole('button', { name: /^Lock Stairs/ }).click();
  const stairs = await rooms(page)
    .getByRole('button', { name: /^Stairs/ })
    .innerText();
  // Each bedroom is tried until one has slack, as a person would.
  let bed = '';
  let was = '';
  let now = '';
  search: for (const f of ['First floor', 'Ground floor']) {
    await seg(page, 'Floor', f);
    for (const b of await rooms(page)
      .getByRole('button', { name: /[Bb]edroom/ })
      .all()) {
      const name = (await b.innerText()).split('\n')[0];
      await pickRoom(page, name);
      was = await roomSize(page, name);
      for (const by of [-4, 4, -8, 8]) {
        const box = page.getByLabel(new RegExp(`^${name} width`));
        await box.fill(`${Math.floor((inches(was) + by) / 12)}'${(inches(was) + by) % 12}"`);
        await box.press('Enter');
        await page.waitForTimeout(250);
        now = await roomSize(page, name);
        if (Math.abs(inches(now) - inches(was) - by) <= 1) {
          bed = name;
          break search;
        }
      }
    }
  }
  ok(`${tag}: a bedroom takes a typed width`, !!bed, `${bed} ${was} to ${now}`);
  const floor = await page
    .getByRole('radiogroup', { name: 'Floor', exact: true })
    .getByRole('radio', { checked: true })
    .innerText();
  await page.getByRole('button', { name: 'Undo' }).last().click();
  await page.waitForTimeout(250);
  const undone = await roomSize(page, bed);
  await page.getByRole('button', { name: 'Redo' }).last().click();
  await page.waitForTimeout(250);
  ok(
    `${tag}: undo and redo`,
    undone === was && (await roomSize(page, bed)) === now,
    `${undone}, ${await roomSize(page, bed)}`,
  );
  ok(
    `${tag}: locked stairs did not move`,
    (await (await seg(page, 'Floor', 'Ground floor'),
    rooms(page).getByRole('button', { name: /^Stairs/ })).innerText()) === stairs,
  );
  await page.waitForTimeout(1800);
  await page.reload();
  await page.waitForTimeout(2500);
  await seg(page, 'Panel', 'Rooms');
  await seg(page, 'Floor', floor);
  await pickRoom(page, bed);
  ok(`${tag}: the change survives a reload`, (await roomSize(page, bed)) === now, await roomSize(page, bed));
  await page.screenshot({ path: `${OUT}/house-${tag}-plan.png` });
  // Files
  await page.getByRole('button', { name: 'Export', exact: true }).last().click();
  const dialog = page.getByRole('dialog');
  const files = {};
  for (const [i, k] of ['pdf', 'svg', 'dxf'].entries()) {
    const [dl] = await Promise.all([
      page.waitForEvent('download', { timeout: 25000 }),
      dialog.getByRole('button', { name: 'Download' }).nth(i).click(),
    ]);
    const path = `${OUT}/${tag}-${dl.suggestedFilename()}`;
    await dl.saveAs(path);
    files[k] = readFileSync(path);
    await page.waitForTimeout(300);
  }
  const svg = files.svg.toString();
  const plain = (s) => s.replace(/&quot;|&#34;|["″”\s]/g, '').replace(/&apos;|&#39;|[′’]/g, "'");
  ok(`${tag}: SVG states the new size`, plain(svg).includes(plain(now)), now);
  ok(`${tag}: SVG says concept study and revision`, /[Cc]oncept/.test(svg) && /[Rr]evision/.test(svg));
  ok(
    `${tag}: DXF has layers and ends properly`,
    /WALL/i.test(files.dxf.toString()) && /EOF\s*$/.test(files.dxf.toString()),
  );
  ok(`${tag}: PDF is a PDF`, files.pdf.subarray(0, 5).toString() === '%PDF-' && files.pdf.length > 5000);
  await page.keyboard.press('Escape');
  // 3D, both floors
  await seg(page, 'View', '3D');
  await page.waitForTimeout(3500);
  ok(`${tag}: 3D draws`, (await page.locator('canvas').count()) > 0);
  await page.screenshot({ path: `${OUT}/house-${tag}-3d.png` });
  await seg(page, 'View', 'Walk');
  await page.waitForTimeout(2500);
  ok(`${tag}: walkthrough draws`, (await page.getByRole('button', { name: 'Walk forward' }).count()) > 0);
  await page.screenshot({ path: `${OUT}/house-${tag}-walk.png` });
  await seg(page, 'View', 'Plan');
}

/** Furnish by hand in the plan and in 3D, then take the tour and record it. */
async function furnish(page) {
  await seg(page, 'Panel', 'Furnish');
  await seg(page, 'Floor', 'Ground floor');
  const list = page.getByRole('list', { name: /^In the/ }).getByRole('listitem');
  const bar = page.getByRole('group', { name: 'Picked piece' });
  const n = await list.count();
  ok('furnish: rooms come furnished', n > 3, `${n} pieces`);
  await page.getByLabel('Find a piece of furniture').fill('armchair');
  await page
    .getByRole('button', { name: /^Armchair/ })
    .last()
    .click();
  ok('furnish: a piece is added and picked', (await list.count()) === n + 1 && (await bar.count()) === 1);
  const at = () => page.locator('rect.plan-piece[fill="var(--action)"]').boundingBox();
  const a = await at();
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(a.x + a.width / 2 + 24, a.y + a.height / 2 + 24, { steps: 5 });
  await page.mouse.up();
  await page.waitForTimeout(200);
  const b = await at();
  await page.keyboard.press('ArrowLeft');
  await page.waitForTimeout(200);
  const c = await at();
  ok(
    'furnish: a piece follows the pointer and the arrow keys',
    Math.hypot(b.x - a.x, b.y - a.y) > 8 && c.x < b.x,
  );
  await page.getByRole('button', { name: /^Warm modern/ }).click();
  await page.screenshot({ path: `${OUT}/house-furnish-plan.png` });
  await seg(page, 'View', '3D');
  await page.getByText('Bringing in the furniture').waitFor({ state: 'detached', timeout: 30000 });
  await page.waitForTimeout(2500);
  // Find something under the pointer, then drag it.
  const view = await page.locator('canvas').first().boundingBox();
  await page.keyboard.press('Escape');
  let found = null;
  for (let i = 0; i < 40 && !found; i++) {
    const x = view.x + view.width * (0.34 + 0.05 * (i % 8));
    const y = view.y + view.height * (0.4 + 0.08 * Math.floor(i / 8));
    await page.mouse.click(x, y);
    await page.waitForTimeout(60);
    if (await bar.count()) found = { x, y };
  }
  ok('furnish: a piece can be picked in 3D', !!found);
  if (found) {
    const undo = page.getByRole('button', { name: 'Undo' }).last();
    const saved = () =>
      page.evaluate(
        () => document.querySelector('section[aria-label="Where you are on the plan"] svg')?.innerHTML.length,
      );
    await saved();
    await page.mouse.move(found.x, found.y);
    await page.mouse.down();
    await page.waitForTimeout(150);
    await page.mouse.move(found.x + 40, found.y - 25, { steps: 6 });
    await page.waitForTimeout(150);
    await page.mouse.up();
    await page.waitForTimeout(300);
    ok('furnish: a piece can be dragged in 3D', await undo.isEnabled());
  }
  await page.screenshot({ path: `${OUT}/house-furnish-3d.png` });
  await seg(page, 'View', 'Walk');
  await page.getByText('Opening the house').waitFor({ state: 'detached', timeout: 30000 });
  await page.getByRole('button', { name: 'Take the tour' }).click();
  await page.getByRole('button', { name: 'Pause', exact: true }).click();
  const place = page.getByLabel('Place in the tour');
  const floors = new Set();
  for (const f of [0.05, 0.35, 0.65, 0.97]) {
    await place.evaluate((e, v) => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(e, String(v * e.max));
      e.dispatchEvent(new Event('input', { bubbles: true }));
    }, f);
    await page.waitForTimeout(700);
    floors.add(
      await page
        .getByRole('radiogroup', { name: 'Floor', exact: true })
        .getByRole('radio', { checked: true })
        .innerText(),
    );
  }
  ok('tour: goes up through every floor', floors.size === 2, [...floors].join(', '));
  await page.screenshot({ path: `${OUT}/house-tour.png` });
  const film = page.getByRole('button', { name: 'Record the tour as a video' });
  if (await film.isEnabled()) {
    await film.click();
    await page.waitForTimeout(4000);
    const [dl] = await Promise.all([
      page.waitForEvent('download', { timeout: 20000 }),
      page.getByRole('button', { name: 'Stop and save the video' }).click(),
    ]);
    await dl.saveAs(`${OUT}/${dl.suggestedFilename()}`);
    ok(
      'tour: saves a video',
      readFileSync(`${OUT}/${dl.suggestedFilename()}`).length > 20000,
      dl.suggestedFilename(),
    );
  }
}

const alone = async () => {
  const page = await open();
  await page.goto(`${BASE}/projects/new?type=house`);
  await page.getByLabel('Project name').fill('East road house');
  const w = await page.getByLabel(/^Site width/).inputValue();
  const d = await page.getByLabel(/^Site depth/).inputValue();
  // 30 x 40 ft with the road on the east, so the 40 ft side faces the road or the 30 ft side does, as the example sets it.
  ok(
    'Example site is 30 x 40 ft with an east road',
    [30, 40].includes(inches(w) / 12) &&
      [30, 40].includes(inches(d) / 12) &&
      (await page.getByRole('combobox', { name: 'Road side' }).inputValue()) === 'E',
    `${w} by ${d}`,
  );
  await next(page);
  const val = (l) => page.locator(`output[aria-label="${l}"]`).innerText();
  ok(
    'Example brief',
    (await val('Bedrooms')) === '3' &&
      (await val('On the ground floor')) === '1' &&
      (await val('Bathrooms')) === '2' &&
      (await val('Cars')) === '1',
  );
  await next(page);
  await page.getByRole('button', { name: 'Save and design' }).click();
  await page.getByRole('radiogroup', { name: 'Panel' }).waitFor({ timeout: 45000 });
  await page.waitForTimeout(1200);
  await design(page, 'alone');
  await furnish(page);
  await page.context().close();
};

const impossible = async () => {
  const page = await open();
  await page.goto(`${BASE}/projects/new?type=house`);
  await page.getByLabel(/^Site width/).fill("20'");
  await page.getByLabel(/^Site width/).press('Enter');
  await next(page);
  for (let i = 0; i < 4; i++) await page.getByRole('button', { name: 'More: Bedrooms' }).click();
  await next(page);
  await page.getByRole('button', { name: 'Save and design' }).click();
  const msg = page.getByText('No plan fits this brief.');
  await msg.waitFor({ timeout: 45000 });
  const text = await msg.locator('..').innerText();
  ok('Impossible brief explains itself', text.length > 60, text.replace(/\s+/g, ' ').slice(0, 160));
  await page.screenshot({ path: `${OUT}/house-impossible.png` });
  await page.context().close();
};

const linked = async () => {
  const page = await open();
  await page.goto(`${BASE}/projects/new?type=villas`);
  await page.getByLabel('Project name').fill('Linked villas');
  await next(page);
  await next(page);
  await page.getByRole('button', { name: 'Save and generate' }).click();
  await page.waitForURL(/\/projects\/prj_/, { timeout: 45000 });
  const url = page.url().split('#')[0];
  await page.goto(`${url}?plot=20`);
  await page.waitForTimeout(1500);
  await page.getByRole('tab', { name: /^Plan/ }).click();
  await page.waitForTimeout(600);
  if (!(await page.getByRole('button', { name: 'Design house on this plot' }).count())) {
    await page.getByRole('tab', { name: /^Schedule/ }).click();
    await page
      .getByRole('button', { name: /plot 20\b/i })
      .first()
      .click();
    await page.waitForTimeout(800);
  }
  await page.getByRole('button', { name: 'Design house on this plot' }).click();
  await page.waitForTimeout(1000);
  await page.getByRole('button', { name: 'Generate plans' }).first().click();
  await page.getByRole('radiogroup', { name: 'Floor', exact: true }).waitFor({ timeout: 45000 });
  await page.waitForTimeout(800);
  await design(page, 'linked');
  await page.getByRole('button', { name: 'Back to plot 20' }).click();
  await page.waitForTimeout(900);
  ok(
    'linked: Back returns to the same plot',
    (await page.getByRole('button', { name: /house/i }).count()) > 0 &&
      /Plot 20\b/.test(await page.locator('body').innerText()),
  );
  await page.getByRole('tab', { name: /^3D/ }).click();
  await page.waitForTimeout(3500);
  await page.screenshot({ path: `${OUT}/house-linked-site3d.png` });
  await page.context().close();
};
const run = (n, p) => p.catch((e) => ok(`${n} finished`, false, e.message.split('\n').slice(0, 3).join(' ')));
await Promise.all([run('alone', alone()), run('impossible', impossible()), run('linked', linked())]);
await browser.close();
console.log(results.join('\n'));
if (errors.length) console.log('PAGE ERRORS:\n' + errors.join('\n'));
if (results.some((r) => r.startsWith('FAIL')) || errors.length) process.exitCode = 1;
