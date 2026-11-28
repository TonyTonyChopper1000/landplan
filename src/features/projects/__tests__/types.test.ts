import { describe, expect, it } from 'vitest';
import { generate } from '@/engine/layout';
import { SQYD } from '@/engine/geometry';
import { defaultDetails, paramsFor, type ProjectType } from '../types';

describe('wizard details drive the layout', () => {
  const make = (type: ProjectType, extra = {}) => paramsFor(type, 'T', { ...defaultDetails(type), ...extra });
  it('tags params with the project type', () => {
    for (const t of ['plots', 'villas', 'farm'] as const) expect(make(t).site.projectType).toBe(t);
  });
  it('villas: floors, clubhouse parcel and villa-sized plots', () => {
    const p = make('villas', { floors: 2, clubhouse: true, ruleAware: true });
    expect(p.built.floors).toBe(2);
    const l = generate(p);
    expect(l.open.some((o) => o.use === 'social')).toBe(true);
    expect(Math.min(...l.plots.map((q) => q.sizeSqYd))).toBeGreaterThanOrEqual(240);
    expect(make('villas', { clubhouse: false }).open.social).toBe(0);
  });
  it('farm: gunta-sized plots, no built form', () => {
    const p = make('farm');
    expect(p.built.floors).toBe(0);
    const l = generate(p);
    expect(Math.min(...l.plots.map((q) => q.area / SQYD))).toBeGreaterThan(500);
  });
  it('open plots: classic residential mix', () => {
    const l = generate(make('plots'));
    expect(Math.max(...l.plots.map((q) => q.sizeSqYd))).toBeLessThanOrEqual(400);
  });
});
