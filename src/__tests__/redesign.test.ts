import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { defaultParams } from '@/engine/defaults';
import { fromQuery } from '@/features/projects/NewProject';
import { sources } from '@/features/regulations/SourceList';
import { checkState } from '@/lib/checkState';
import { crore } from '@/lib/format';
import { parseLen } from '@/features/house/fields';
import { exampleSite, siteFromOutline } from '@/house/defaults';
import { houseSheet } from '@/house/exports';
import { generateHouse } from '@/house/generate';
import { newHouse } from '@/house/link';
import { RULES } from '@/rules/regulations';
import { VASTU_SOURCES } from '@/rules/vastu';
import { ParamsSchema } from '@/schemas';
import { handle } from '@/server/routes';
import type { Req, Res } from '@/server/http';
import { dark, light, themeCss } from '@/theme/tokens';

const call = (method: string, path: string, body?: unknown, q = '') =>
  handle({ method, path, query: new URLSearchParams(q), headers: {}, body, ip: '127.0.0.9' } as Req);
const json = (r: Res) => ('json' in r ? r.json : {}) as Record<string, never>;

describe('one source of colour', () => {
  it('theme.css is what the tokens produce', () =>
    expect(readFileSync('src/styles/theme.css', 'utf8').trim()).toBe(themeCss().trim()));
  it('light and dark define the same roles', () =>
    expect(Object.keys(dark).sort()).toEqual(Object.keys(light).sort()));
});

describe('check summary', () => {
  it('never reads as clear while anything is unresolved', () => {
    expect(checkState({ failing: 0, conflict: 1, notChecked: 0, total: 5 }).key).toBe('conflict');
    expect(checkState({ failing: 0, conflict: 0, notChecked: 2, total: 5 }).key).toBe('unchecked');
    expect(checkState({ failing: 0 }).key).not.toBe('pass');
    expect(checkState(null).key).toBe('unknown');
    expect(checkState({ failing: 2, conflict: 3, notChecked: 1, total: 9 }).key).toBe('fail');
  });
});

describe('numbers', () => {
  it('writes a loss with the sign before the rupee', () => expect(crore(-201100000)).toMatch(/^−₹20\.11/));
  it('reads feet and inches', () => {
    expect(parseLen(`13'7"`, 'ft')).toBeCloseTo(4.14, 2);
    expect(parseLen('30', 'ft')).toBeCloseTo(9.144, 3);
  });
  it('keeps the size of a drawn site whichever edge is the road', () => {
    const pts = [
      { x: 0, y: 0 },
      { x: 9, y: 0 },
      { x: 9, y: 12 },
      { x: 0, y: 12 },
    ];
    const s = siteFromOutline(pts, 1, { front: 1, rear: 1, left: 1, right: 1 });
    expect([s.width, s.depth].map((n) => +n.toFixed(2))).toEqual([12, 9]);
  });
});

describe('sources', () => {
  it('lists every document the rules cite, with HMDA and DTCP among them', () => {
    const all = sources();
    expect(new Set(all.map((s) => s.url))).toEqual(new Set(RULES.map((r) => r.sourceUrl)));
    for (const a of ['HMDA', 'DTCP'])
      expect(all.some((s) => s.rules.some((r) => (r.authorities as string[]).includes(a)))).toBe(true);
    for (const s of [...all, ...VASTU_SOURCES]) expect(s.url).toMatch(/^https:\/\//);
  });
});

describe('printed house sheet', () => {
  it('uses only characters the PDF font can print', () => {
    const h = newHouse('Print', exampleSite());
    const g = generateHouse(h.site, h.brief, h.limits);
    const plan = g.options[0];
    for (const u of ['ft', 'm'] as const) {
      const sheet = houseSheet(h, plan, 0, u);
      expect([...sheet].filter((c) => c.charCodeAt(0) > 255)).toEqual([]);
      if (u === 'ft') expect(sheet).toMatch(/\d+'\d+/);
    }
  });
});

describe('stored data', () => {
  it('accepts tall apartments and Vastu parks, and leaves an old project as it was', () => {
    const p = defaultParams();
    expect(ParamsSchema.parse({ ...p, built: { ...p.built, floors: 14 } }).built.floors).toBe(14);
    expect(ParamsSchema.parse({ ...p, open: { ...p.open, placement: 'vastu' } }).open.placement).toBe(
      'vastu',
    );
    expect(ParamsSchema.parse(p).open.placement).toBe('central');
  });
  it('keeps houses when an older client saves, and hides unshared ones from buyers', async () => {
    const pid = (json(await call('POST', '/projects', { name: 'H', type: 'villas' })) as { id: string }).id;
    const house = { ...newHouse('Private', exampleSite()), id: 'hse_1' };
    const made = await call('POST', `/projects/${pid}/scenarios`, {
      name: 'A',
      params: { ...defaultParams(), houses: [house] },
    });
    expect([made.status, 'json' in made ? made.json : null]).toEqual([201, expect.anything()]);
    const sc = json(made) as unknown as { id: string };
    const saved = await call('PUT', `/projects/${pid}/scenarios/${sc.id}`, {
      name: 'A',
      params: defaultParams(),
    });
    expect(saved.status).toBeLessThan(300);
    expect(
      JSON.stringify(json(await call('GET', `/projects/${pid}`, undefined, 'include=params'))),
    ).toContain('hse_1');
    expect(
      JSON.stringify(json(await call('GET', `/projects/${pid}`, undefined, 'include=params&view=public'))),
    ).not.toContain('hse_1');
  });
});

describe('homepage to wizard', () => {
  it('passes on a readable shape and size and ignores the rest', () => {
    expect(fromQuery('?type=plots&shape=rect&acres=20')).toEqual({ shape: 'rect', acres: 20 });
    expect(fromQuery('?shape=star&acres=-4')).toEqual({});
    expect(fromQuery('')).toEqual({});
  });
});
