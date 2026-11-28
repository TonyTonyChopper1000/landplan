// High-rise checks for gated apartments: setback all round, minimum abutting road and the gap
// between towers, from the authority's own state pack. Only verified table bands are entered, so a
// tower taller than the last band is reported "not checked" rather than guessed.
import { profileOf, ruleForRole } from '../rules/profiles';
import { STATES } from '../rules/regulations';
import { base, type Check } from './checkutil';
import { blocksForTowers, placeTowers } from './towers';
import type { Layout } from './types';

type Band = { maxH: number; road: number; setback: number };
type Table = {
  bands: Band[];
  /** Beyond the last band: `add` m more setback for every `per` m (or part) above `from`; road stays `road`. */
  above?: { from: number; per: number; add: number; road: number };
  /** High-rise threshold (rules apply from this height). */
  minH?: number;
  /** Legacy partial tables: heights above this are not checked. */
  confirmedTo?: number;
};

/** Tower height for the rules: floors × floor height plus a ground (stilt / lobby) storey. */
export const towerHeight = (floors: number, floorHeight: number) => (floors + 1) * floorHeight;

export function bandFor(t: Table, h: number): Band | null {
  if (t.confirmedTo !== undefined && h > t.confirmedTo + 1e-9) return null;
  const b = t.bands.find((x) => h <= x.maxH + 1e-9);
  if (b) return b;
  if (!t.above) return null;
  // "After 55m 0.5m additional setback for every 5m of height": counted per 5 m or part of it.
  const last = t.bands[t.bands.length - 1];
  const steps = Math.ceil((h - t.above.from - 1e-9) / t.above.per);
  return { maxH: Infinity, road: t.above.road, setback: last.setback + Math.max(0, steps) * t.above.add };
}

export function highRiseChecks(layout: Layout): Check[] {
  const p = layout.params;
  if (p.site.projectType !== 'apartments') return [];
  const spec = p.towers;
  const h = towerHeight(spec.floors, spec.floorHeight);
  const prof = profileOf(p.site.authority);
  const st = STATES[prof.state].name;
  const sr = ruleForRole('HR-SETBACK', p.site.authority);
  const out: Check[] = [];
  const minH = (sr?.value as Table | undefined)?.minH ?? 0;
  if (sr && h < minH - 1e-9) {
    for (const [id, title] of [
      ['chk-hr-setback', 'High-rise setback all round'],
      ['chk-hr-road', 'Abutting road for the tower height'],
      ['chk-hr-gap', 'Open space between towers'],
    ] as const) {
      const c = base(id, title, [sr.id]);
      c.status = 'na';
      c.note = `${h.toFixed(0)} m is below the ${minH} m high-rise threshold; non-high-rise setbacks apply.`;
      out.push(c);
    }
    return out;
  }
  const tooTall = (c: Check, t: Table, rid: string) => {
    c.status = 'not-checked';
    c.actual = `${h.toFixed(0)} m tower`;
    c.required = `table entered to ${t.confirmedTo ?? '—'} m`;
    c.note = `${st}: the ${rid} bands above ${t.confirmedTo ?? '—'} m are not entered yet, so a ${h.toFixed(0)} m tower is not checked. Verify the setback and road width for this height against the building rules.`;
  };
  // Setback all round
  {
    const c = base('chk-hr-setback', 'High-rise setback all round', [sr?.id ?? 'HR-SETBACK']);
    if (!sr) {
      c.note = `No ${st} high-rise setback rule in the pack yet.`;
    } else {
      const t = sr.value as Table;
      const b = bandFor(t, h);
      if (!b) tooTall(c, t, sr.reference);
      else {
        c.actual = `${spec.setback} m (tower ${h.toFixed(0)} m)`;
        c.required = `≥ ${b.setback} m all round${b.maxH === Infinity ? ' (16 m + 0.5 m per 5 m above 55 m)' : ''}`;
        c.status = spec.setback + 1e-9 >= b.setback ? 'pass' : 'fail';
        if (c.status === 'fail') {
          const next = { ...spec, setback: b.setback };
          c.fixes = [{ label: `Set tower setback to ${b.setback} m`, patch: { towers: { setback: b.setback }, plots: blocksForTowers(next) } }];
        }
      }
    }
    out.push(c);
  }
  // Minimum abutting road
  {
    const c = base('chk-hr-road', 'Abutting road for the tower height', [sr?.id ?? 'HR-SETBACK']);
    if (sr) {
      const t = sr.value as Table;
      const b = bandFor(t, h);
      if (!b) tooTall(c, t, sr.reference);
      else {
        c.actual = `${p.site.approachExisting} m existing`;
        c.required = `≥ ${b.road} m for a ${h.toFixed(0)} m tower`;
        c.status = p.site.approachExisting + 1e-9 >= b.road ? 'pass' : 'fail';
        if (c.status === 'fail') c.note = `Widen the approach road to ${b.road} m, or lower the towers to a band your road allows.`;
      }
    }
    out.push(c);
  }
  // Gap between towers
  {
    const gr = ruleForRole('HR-GAP', p.site.authority);
    const c = base('chk-hr-gap', 'Open space between towers', [gr?.id ?? sr?.id ?? 'HR-SETBACK']);
    if (!gr) {
      c.status = 'not-checked';
      c.note = `No ${st} rule for the distance between high-rise blocks in the pack yet. Verify the tower gap (${spec.gap} m) against the building rules.`;
    } else if (sr) {
      const t = sr.value as Table;
      const b = bandFor(t, h);
      if (!b) tooTall(c, t, sr.reference);
      else {
        const towers = placeTowers(layout, spec);
        const multi = towers.length > 1;
        c.actual = multi ? `${spec.gap} m` : 'single tower';
        c.required = `≥ ${b.setback} m (the setback for the height)`;
        c.status = !multi || spec.gap + 1e-9 >= b.setback ? 'pass' : 'fail';
        if (c.status === 'fail') {
          const next = { ...spec, gap: b.setback };
          c.fixes = [{ label: `Set tower gap to ${b.setback} m`, patch: { towers: { gap: b.setback }, plots: blocksForTowers(next) } }];
        }
      }
    }
    out.push(c);
  }
  return out;
}

/** One line for the inputs: what the authority's table says for this tower height. */
export function highRiseHint(authority: string, floors: number, floorHeight: number): string {
  const h = towerHeight(floors, floorHeight);
  const sr = ruleForRole('HR-SETBACK', authority);
  if (!sr) return `No high-rise setback table in the ${STATES[profileOf(authority).state].name} pack yet.`;
  const t = sr.value as Table;
  const b = bandFor(t, h);
  return b
    ? h < (t.minH ?? 0)
      ? `${h.toFixed(0)} m is below the ${t.minH} m high-rise threshold (${sr.reference}).`
      : `${sr.reference}: ${b.setback} m setback all round, ${b.setback} m between towers and a ${b.road} m road for a ${h.toFixed(0)} m tower.`
    : `${h.toFixed(0)} m is above the table entered so far (${sr.reference}): verify the setback and gap for this height.`;
}

/** Setback, gap and road the authority's table requires for this tower height (null below high rise or no table). */
export function ruleSpacing(authority: string, floors: number, floorHeight: number): { setback: number; gap: number; road: number } | null {
  const sr = ruleForRole('HR-SETBACK', authority);
  if (!sr) return null;
  const t = sr.value as Table;
  const h = towerHeight(floors, floorHeight);
  if (h < (t.minH ?? 0)) return null;
  const b = bandFor(t, h);
  if (!b) return null;
  return { setback: b.setback, gap: ruleForRole('HR-GAP', authority) ? b.setback : b.setback, road: b.road };
}
