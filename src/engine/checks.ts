import { CONFLICT_GROUPS, RULES_BY_ID, STATES, rule } from '../rules/regulations';
import { appliesTo, profileOf, ruleForRole } from '../rules/profiles';
import { roadsTotal } from './areas';
import { lakeHa } from './constraints';
import { ACRE, HECTARE, polyDistance } from './geometry';
import { mortgagedArea } from './mortgage';
import { base, choice, m2, pct, type Check } from './checkutil';
import { geometryChecks2 } from './checks2';
import { highRiseChecks } from './highrise';
import type { Layout, Params } from './types';

export * from './checkutil';

export function runChecks(layout: Layout): Check[] {
  const p = layout.params;
  const net = layout.netLayout || layout.gross;
  const area = (use: string) => layout.open.filter((o) => o.use === use).reduce((s, o) => s + o.area, 0);
  const park = area('park');
  const util = area('util');
  const social = area('social');
  // Required share and buffer credit come from the authority's state pack (Telangana: 10%, no cap).
  const osRule = ruleForRole('OS-10', p.site.authority);
  const reqPct = osRule ? (osRule.value as number) * 100 : 10;
  const bfRule = ruleForRole('BF-OS', p.site.authority);
  const capFrac = bfRule && typeof bfRule.value === 'object' && bfRule.value ? (bfRule.value as { capOfRequired?: number }).capOfRequired : undefined;
  const rawCredit = p.countBufferAsOpen ? layout.buffers.filter((b) => b.kind !== 'ht').reduce((s, b) => s + b.area, 0) : 0;
  const credit = capFrac !== undefined ? Math.min(rawCredit, (capFrac * reqPct * net) / 100) : rawCredit;
  const checks: Check[] = [];

  // OS-10
  {
    const ids = [osRule?.id ?? 'OS-10', bfRule?.id ?? 'BF-OS', 'HT-GREEN'];
    const c = base('chk-os-total', `Public-purpose reservation ≥${reqPct}% of net layout area`, ids);
    const share = ((park + util + social + credit) / net) * 100;
    c.actual = pct(share);
    c.required = `≥ ${reqPct}% of ${m2(net)} net`;
    c.status = share >= reqPct - 1e-9 ? 'pass' : 'fail';
    c.note = credit
      ? `Includes ${m2(credit)} of buffer counted toward open space${credit < rawCredit ? ` (capped at ${(capFrac ?? 0) * 100}% of the requirement; ${m2(rawCredit)} available)` : ''}.`
      : undefined;
    c.highlight = { open: layout.open.map((o) => o.id) };
    if (c.status === 'fail') {
      const want = Math.min(30, Math.ceil(Math.max(p.open.total, 1) * (reqPct / Math.max(share, 0.1)) + 0.5));
      c.fixes = [{ label: `Raise open space to ${want}%`, patch: { open: { total: want, park: Math.max(p.open.park, want - p.open.util - p.open.social) } } }];
    }
    checks.push(c);
  }
  // Open-space split (conflict group)
  {
    const pick = choice(p, 'os-split');
    const c = base('chk-os-split', 'Open-space split', ['OS-SPLIT-105', 'OS-SPLIT-MUN']);
    if (!pick) {
      c.status = 'conflict';
      c.note = 'GO 105 FAQ (9 + 1) and the municipal rules text (7.5 + 1 + 1) disagree. Pick one in Regulations.';
    } else {
      const v = rule(pick).value as { park: number; util: number; social: number };
      const ok = (park / net) * 100 >= v.park - 1e-6 && (util / net) * 100 >= v.util - 1e-6 && (social / net) * 100 >= v.social - 1e-6;
      c.ruleIds = [pick];
      c.actual = `${pct((park / net) * 100)} / ${pct((util / net) * 100)} / ${pct((social / net) * 100)}`;
      c.required = `${v.park}% / ${v.util}% / ${v.social}% (park / util / SI)`;
      c.status = ok ? 'pass' : 'fail';
      if (!ok)
        c.fixes = [{ label: `Apply ${v.park}/${v.util}/${v.social} split`, patch: { mode: 'rules', open: { park: v.park, util: v.util, social: v.social } } }];
    }
    checks.push(c);
  }
  // Roads + open space together (Andhra Pradesh: roads 30%; if short, OS rises so the two reach 40%).
  const rr = ruleForRole('OS-ROADS-40', p.site.authority);
  if (rr) {
    const v = rr.value as { roads: number; combined: number };
    const c = base('chk-os-roads', `Roads + open space ≥ ${v.combined}% of layout area`, [rr.id]);
    const roads = (roadsTotal(layout) / net) * 100;
    const os = ((park + util + social + credit) / net) * 100;
    c.actual = `${pct(roads)} roads + ${pct(os)} open = ${pct(roads + os)}`;
    c.required = `roads ${v.roads}%; roads + open ≥ ${v.combined}%`;
    c.status = roads >= v.roads - 1e-9 || roads + os >= v.combined - 1e-9 ? 'pass' : 'fail';
    if (c.status === 'fail') {
      const want = Math.min(30, Math.ceil(p.open.total + (v.combined - roads - os) + 0.5));
      c.fixes = [{ label: `Raise open space to ${want}%`, patch: { open: { total: want, park: Math.max(p.open.park, want - p.open.util - p.open.social) } } }];
    }
    checks.push(c);
  }
  checks.push(...geometryChecks2(layout, { park, util, social, net }));
  checks.push(...highRiseChecks(layout));

  // Mortgage
  {
    const pick = choice(p, 'mortgage');
    const c = base('chk-mortgage', 'Mortgage share of plotted area', ['MG-15', 'MG-25']);
    if (p.site.projectType === 'apartments') {
      c.status = 'na';
      c.note = 'Apartments: the layout mortgage of plotted area does not apply; building permits carry their own mortgage of built-up area. Not checked here.';
      checks.push(c);
    } else {
    const share = layout.plotted ? (mortgagedArea(layout.plots) / layout.plotted) * 100 : 0;
    c.actual = pct(share);
    if (!pick) {
      c.status = 'conflict';
      c.note = 'GO 105 FAQ says 15%; HMDA FAQs say 25%. Pick one in Regulations.';
    } else {
      const v = rule(pick).value as number;
      c.ruleIds = [pick];
      c.required = `≥ ${v}% (whole plots)`;
      c.status = share >= v - 1e-9 ? 'pass' : 'fail';
      if (c.status === 'fail') c.fixes = [{ label: `Set mortgage to ${v}%`, patch: { money: { mortPct: v } } }];
    }
    c.highlight = { plots: layout.plots.filter((x) => x.mortgaged).map((x) => x.no) };
    checks.push(c);
    }
  }
  // Works window
  {
    const c = base('chk-works', 'Mortgage release within development-works window', ['MG-WORKS']);
    const v = rule('MG-WORKS').value as number;
    c.actual = `${p.money.releaseMonths} months`;
    c.required = `≤ ${v} months`;
    c.status = p.money.releaseMonths <= v ? 'pass' : 'fail';
    checks.push(c);
  }
  // Water NOC
  {
    const c = base('chk-noc-water', 'Irrigation + Revenue NOC trigger', ['NOC-WATER']);
    const water = p.constraints.filter((x) => x.kind === 'lake' || x.kind === 'nala');
    if (!water.length) {
      c.status = 'na';
      c.note = 'No lake or nala drawn.';
    } else {
      const v = rule('NOC-WATER').value as { lake: number; nala: number };
      const hit = water.some((w) => {
        const lim = w.kind === 'lake' ? v.lake : v.nala;
        const shape = w.kind === 'lake' ? w.pts : w.pts;
        return polyDistance(layout.parcel, shape.length >= 3 ? shape : [...shape, ...shape.slice().reverse()]) <= lim;
      });
      c.status = hit ? 'warn' : 'pass';
      c.actual = hit ? 'Within trigger distance' : 'Outside trigger distance';
      c.required = `NOC if ≤${v.lake} m of lake / ≤${v.nala} m of nala`;
      c.note = hit ? 'NOCs from Irrigation and Revenue are required. Add to the document checklist.' : undefined;
      c.highlight = { buffers: water.map((w) => w.id) };
    }
    checks.push(c);
  }
  // EC and facilities by size
  {
    const c = base('chk-ec', 'State EIA environmental clearance', ['EC-50HA']);
    const ha = layout.gross / HECTARE;
    c.actual = `${ha.toFixed(2)} ha`;
    c.required = 'EC needed if ≥ 50 ha';
    c.status = ha >= 50 ? 'warn' : 'pass';
    checks.push(c);
    const f = base('chk-facilities', 'Extra education/health/commercial facilities', ['FAC-50AC']);
    const ac = layout.gross / ACRE;
    f.actual = `${ac.toFixed(2)} acres`;
    f.required = 'Appendix C facilities if ≥ 50 acres';
    f.status = ac >= 50 ? (social > 0 ? 'pass' : 'fail') : 'pass';
    checks.push(f);
  }
  return finalize(checks, p);
}

/** Apply state packs, authority applicability and overrides. */
function finalize(checks: Check[], p: Params): Check[] {
  const prof = profileOf(p.site.authority);
  return checks.map((c) => {
    const ids = c.ruleIds.map((r) => r.split(':')[0]);
    // A check backed only by another state's rules has no rule in this authority's pack yet:
    // say so plainly rather than applying another state's numbers.
    if (ids.length && ids.every((r) => RULES_BY_ID[r] && RULES_BY_ID[r].state !== prof.state)) {
      const st = STATES[prof.state].name;
      return { ...c, status: 'not-checked', actual: '—', required: '—', note: `No ${st} rule for this check in the rule pack yet. Verify against the local rules.`, fixes: undefined, highlight: undefined };
    }
    if (ids.length && ids.every((r) => !appliesTo(r, p.site.authority))) {
      return { ...c, status: 'na', note: `Not in the ${prof.short} profile.`, fixes: undefined };
    }
    const ov = ids.find((r) => p.overrides[r]);
    if (ov) {
      const o = p.overrides[ov];
      return { ...c, status: 'overridden', note: `Overridden on ${ov}: ${o.value} — ${o.reason}` };
    }
    return c;
  });
}

export type Tally = { verified: number; failing: number; conflict: number; notChecked: number; total: number };
export function tally(checks: Check[]): Tally {
  const t: Tally = { verified: 0, failing: 0, conflict: 0, notChecked: 0, total: checks.length };
  for (const c of checks) {
    if (c.status === 'pass' || c.status === 'overridden') t.verified++;
    else if (c.status === 'fail' || c.status === 'warn') t.failing++;
    else if (c.status === 'conflict') t.conflict++;
    else t.notChecked++;
  }
  return t;
}

export const CONFLICT_GROUP_IDS = Object.keys(CONFLICT_GROUPS);
export { lakeHa };
