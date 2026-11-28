// High-rise checks for gated apartments: setback all round, minimum abutting road and the gap
// between towers, from the authority's own state pack. Only verified table bands are entered, so a
// tower taller than the last band is reported "not checked" rather than guessed.
import { profileOf, ruleForRole } from '../rules/profiles';
import { STATES } from '../rules/regulations';
import { base, type Check } from './checkutil';
import { blocksForTowers, placeTowers } from './towers';
import type { Layout } from './types';

type Band = { maxH: number; road: number; setback: number };
type Table = { bands: Band[]; confirmedTo: number };

/** Tower height for the rules: floors × floor height plus a ground (stilt / lobby) storey. */
export const towerHeight = (floors: number, floorHeight: number) => (floors + 1) * floorHeight;

export function bandFor(t: Table, h: number): Band | null {
  if (h > t.confirmedTo + 1e-9) return null;
  return t.bands.find((b) => h <= b.maxH + 1e-9) ?? null;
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
  const tooTall = (c: Check, t: Table, rid: string) => {
    c.status = 'not-checked';
    c.actual = `${h.toFixed(0)} m tower`;
    c.required = `table entered to ${t.confirmedTo} m`;
    c.note = `${st}: the ${rid} bands above ${t.confirmedTo} m are not entered yet, so a ${h.toFixed(0)} m tower is not checked. Verify the setback and road width for this height against the building rules.`;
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
        c.required = `≥ ${b.setback} m all round`;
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
    ? `${sr.reference}: ${b.setback} m setback all round and a ${b.road} m road for a ${h.toFixed(0)} m tower.`
    : `${h.toFixed(0)} m is above the table entered so far (to ${t.confirmedTo} m, ${sr.reference}): verify the setback and gap for this height.`;
}
