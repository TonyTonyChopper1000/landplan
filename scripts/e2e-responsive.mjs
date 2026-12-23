// Every main page at eight sizes in both themes: no sideways scroll, no page errors, named controls, touch sizes on phones.
// Also reduced motion and no WebGL on the homepage. Run against `vite preview`.
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const BASE = (process.env.APP_URL ?? 'http://localhost:4173').replace(/\/$/, '');
const SIZES = [
  [360, 740],
  [390, 844],
  [768, 1024],
  [1024, 768],
  [1150, 666],
  [1150, 900],
  [1440, 900],
  [1920, 1080],
];
const PAGES = [
  '/',
  '/projects',
  '/projects/new',
  '/docs/vastu',
  '/studio?sample=1',
  '/studio/house/sample_11?sample=1&view=plan',
  '/projects/new?type=house',
];
const TABS = ['Schedule', 'Feasibility', 'Financials', 'Regulations', 'Compare'];
const GL = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
const bad = [];
let n = 0;
const audit = () => {
  const vis = (e) => {
    const r = e.getBoundingClientRect();
    const s = getComputedStyle(e);
    return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && !e.closest('[inert]');
  };
  const text = (id) => document.getElementById(id)?.textContent ?? '';
  const name = (e) =>
    (
      e.getAttribute('aria-label') ||
      (e.getAttribute('aria-labelledby') ?? '').split(' ').map(text).join('') ||
      e.textContent ||
      e.title ||
      (e.labels && [...e.labels].map((l) => l.textContent).join('')) ||
      e.placeholder ||
      ''
    ).trim();
  const els = [
    ...document.querySelectorAll(
      'button,a[href],input:not([type=hidden]),select,textarea,[role=button],[role=radio],[role=tab],[role=switch]',
    ),
  ].filter(vis);
  const coarse = matchMedia('(pointer: coarse)').matches;
  const small = !coarse
    ? []
    : els.filter((e) => {
        if (e.closest('p,li,dd,td,figcaption') && e.tagName === 'A') return false;
        const r = (e.closest('label') ?? e).getBoundingClientRect();
        return (
          e.type !== 'range' &&
          (r.height < 43 || r.width < 24) &&
          e.closest('.ctl')?.getBoundingClientRect().height < 43
        );
      });
  const h = [...document.querySelectorAll('h1')].filter(vis).length;
  const ids = [...document.querySelectorAll('[id]')].map((e) => e.id);
  return {
    over: document.documentElement.scrollWidth - innerWidth,
    unnamed: els.filter((e) => !name(e)).map((e) => e.outerHTML.slice(0, 120)),
    small: small.map((e) => name(e).slice(0, 30)),
    h1: h,
    dup: [...new Set(ids.filter((x, i) => ids.indexOf(x) !== i))],
    alt: [...document.images].filter((i) => !i.hasAttribute('alt')).length,
  };
};
const b = await chromium.launch({ args: GL });
async function size([w, h], theme) {
  const phone = w < 800;
  const c = await b.newContext({ viewport: { width: w, height: h }, hasTouch: phone, isMobile: phone });
  const p = await c.newPage();
  await p.addInitScript((t) => localStorage.setItem('landplan:theme', t), theme);
  const at = (x) => `${w}x${h} ${theme} ${x}`;
  let where = '';
  p.on('pageerror', (e) => bad.push(`${at(where)} error: ${e.message}`));
  const look = async () => {
    n++;
    const r = await p.evaluate(audit);
    if (r.over > 0) bad.push(`${at(where)} scrolls sideways by ${r.over}`);
    if (r.unnamed.length) bad.push(`${at(where)} unnamed: ${r.unnamed.join(' ')}`);
    if (r.small.length) bad.push(`${at(where)} under 44 px: ${[...new Set(r.small)].join(' | ')}`);
    if (r.h1 !== 1) bad.push(`${at(where)} has ${r.h1} visible h1`);
    if (r.dup.length) bad.push(`${at(where)} duplicate ids ${r.dup}`);
    if (r.alt) bad.push(`${at(where)} ${r.alt} images without alt`);
  };
  for (const u of PAGES) {
    where = u;
    await p.goto(BASE + u);
    await p.waitForFunction(
      () => [...document.querySelectorAll('h1')].some((h) => !h.closest('[inert]')),
      null,
      { timeout: 30000 },
    );
    await p.waitForTimeout(500);
    await look();
    if (u.startsWith('/studio?'))
      for (const t of TABS) {
        where = t;
        const tab = p.getByRole('tab', { name: new RegExp(`^${t}`) });
        if ((await tab.count()) && (await tab.first().isVisible())) await tab.first().click();
        else {
          await p.keyboard.press(String(TABS.indexOf(t) + 3));
        }
        await p.waitForTimeout(350);
        if (!/schedule|feas|financ|regul|compare/i.test(await p.locator('h1').last().innerText()))
          bad.push(`${at(where)} did not open`);
        await look();
      }
  }
  await c.close();
}
const jobs = SIZES.map((s, i) => () => size(s, i % 2 ? 'dark' : 'light'));
if (process.argv[2] === 'swap')
  jobs.forEach((_, i) => (jobs[i] = () => size(SIZES[i], i % 2 ? 'light' : 'dark')));
await Promise.all(
  [0, 1, 2, 3].map(async () => {
    while (jobs.length) await jobs.shift()();
  }),
);
if (process.argv[2] !== 'swap') {
  // Reduced motion: stages switch at once and nothing keeps drawing.
  const c = await b.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' });
  const p = await c.newPage();
  await p.goto(BASE);
  await p.waitForTimeout(5000);
  const moving = await p.evaluate(
    () => document.getAnimations().filter((a) => a.playState === 'running').length,
  );
  if (moving) bad.push(`reduced motion: ${moving} animations running`);
  await c.close();
  await b.close();
  const b2 = await chromium.launch({ args: ['--disable-gpu', '--disable-3d-apis'] });
  const q = await b2.newPage({ viewport: { width: 1280, height: 800 } });
  q.on('pageerror', (e) => bad.push(`no WebGL error: ${e.message}`));
  await q.goto(BASE);
  await q.waitForTimeout(3000);
  for (const s of ['Site', 'Plot', 'Floor plan', '3D']) {
    await q.getByRole('radio', { name: s, exact: true }).first().click();
    await q.waitForTimeout(500);
    if (
      !(await q
        .locator('main section')
        .first()
        .locator('svg[role=img], svg[aria-label], [role=group] svg')
        .count())
    )
      bad.push(`no WebGL: ${s} shows no drawing`);
  }
  if (process.env.SHOTS) await q.screenshot({ path: `${process.env.SHOTS}/no-webgl.png` });
  await b2.close();
} else await b.close();
console.log(`${n} screens checked`);
console.log(bad.length ? [...new Set(bad)].join('\n') : 'PASS');
if (bad.length) process.exitCode = 1;
