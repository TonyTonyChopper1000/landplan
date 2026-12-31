// Records the homepage walkthrough on a desktop and a phone, and reports frame times. Run against `vite preview`.
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const BASE = (process.env.APP_URL ?? 'http://localhost:4173').replace(/\/$/, '');
const OUT = process.env.OUT ?? 'shots';
mkdirSync(OUT, { recursive: true });
async function run(name, w, h, phone) {
  const b = await chromium.launch({
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  });
  const c = await b.newContext({
    viewport: { width: w, height: h },
    isMobile: phone,
    hasTouch: phone,
    recordVideo: { dir: OUT, size: { width: w, height: h } },
  });
  const p = await c.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  p.setDefaultTimeout(20000);
  await p.goto(BASE);
  const stage = (s) => p.getByRole('radio', { name: s, exact: true }).first();
  const pressed = async (s) => (await stage(s).getAttribute('aria-checked')) === 'true';
  const canvas = p.locator('main canvas').first();
  await canvas.waitFor();
  if (phone) await canvas.evaluate((e) => e.scrollIntoView({ block: 'center' }));
  await p.waitForTimeout(3000);
  const facts = {};
  // Interrupt the opening animation.
  await stage('Site').click();
  await p.waitForTimeout(1800);
  facts.interrupted = await pressed('Site');
  // Turn the model, then choose another plot.
  const box = await canvas.boundingBox();
  if (!phone) {
    await p.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.7);
    await p.mouse.down();
    await p.mouse.move(box.x + box.width * 0.35, box.y + box.height * 0.66, { steps: 14 });
    await p.mouse.up();
  }
  facts.ms = await p.evaluate(
    () =>
      new Promise((r) => {
        const t = [];
        let a = performance.now();
        const f = (n) => {
          t.push(n - a);
          a = n;
          t.length < 60 ? requestAnimationFrame(f) : r(+t.sort((x, y) => x - y)[30].toFixed(1));
        };
        requestAnimationFrame(f);
      }),
  );
  await p.getByRole('combobox', { name: /plot/i }).first().selectOption('10');
  await stage('Plot').click();
  await p.waitForTimeout(1500);
  await stage('Floor plan').click();
  await p.waitForTimeout(2500);
  await stage('3D').click();
  await p.waitForTimeout(2500);
  facts.cutaway = await pressed('3D');
  await p
    .getByRole('button', { name: /Replay/ })
    .first()
    .click();
  await p.waitForTimeout(8500);
  facts.replayEnds3D = await pressed('3D');
  const y0 = await p.evaluate(() => scrollY);
  if (!phone) {
    await p.mouse.move(box.x + 100, box.y + 100);
    await p.mouse.wheel(0, 300);
    await p.waitForTimeout(500);
    facts.pageScrolls = (await p.evaluate(() => scrollY)) > y0;
    await p.evaluate(() => scrollTo(0, 0));
  }
  await p.getByRole('link', { name: 'Open in Studio' }).first().click();
  await p.waitForTimeout(6000);
  facts.studio = `${new URL(p.url()).pathname}`;
  facts.samePlot = /plot 10/i.test(await p.locator('body').innerText());
  await c.close();
  await p.video().saveAs(`${OUT}/walkthrough-${name}.webm`);
  await p.video().delete();
  await b.close();
  console.log(name, JSON.stringify(facts), errs.length ? `ERRORS ${errs}` : 'no page errors');
  if (
    errs.length ||
    !facts.interrupted ||
    !facts.cutaway ||
    !facts.replayEnds3D ||
    !facts.samePlot ||
    facts.pageScrolls === false
  )
    process.exitCode = 1;
}
await Promise.all([run('desktop', 1280, 800, false), run('phone', 390, 844, true)]);
