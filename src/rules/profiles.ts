import type { Authority } from '../engine/types';
import { RULES, STATES, type Rule, type StateId } from './regulations';

export type Profile = {
  id: Authority;
  state: StateId;
  label: string;
  short: string;
  /** Which rule governs the minimum frontage/spine road width. */
  frontageRule: 'RD-HMDA-122' | 'RD-TABLE';
  /** Default choices for conflict groups (null = unresolved, shows "Sources conflict"). */
  defaults: Record<string, string | null>;
  /** Prefix for an approved layout number on stamped exports. */
  lpPrefix: string;
};

export const PROFILES: Record<Authority, Profile> = {
  HMDA: {
    id: 'HMDA',
    state: 'TG',
    label: 'Hyderabad Metropolitan Development Authority',
    short: 'HMDA',
    frontageRule: 'RD-HMDA-122',
    defaults: { mortgage: null, 'os-split': null, 'hmda-frontage': null },
    lpPrefix: 'HMDA LP No.',
  },
  DTCP: {
    id: 'DTCP',
    state: 'TG',
    label: 'Directorate of Town & Country Planning',
    short: 'DTCP',
    frontageRule: 'RD-TABLE',
    defaults: { mortgage: 'MG-15', 'os-split': null },
    lpPrefix: 'DTCP LP No.',
  },
  MUNICIPAL: {
    id: 'MUNICIPAL',
    state: 'TG',
    label: 'Municipality (GO Ms 105 layout rules)',
    short: 'Municipal',
    frontageRule: 'RD-TABLE',
    defaults: { mortgage: 'MG-15', 'os-split': null },
    lpPrefix: 'LP No.',
  },
  CUSTOM: {
    id: 'CUSTOM',
    state: 'TG',
    label: 'Custom profile (all Telangana rules, you choose)',
    short: 'Custom',
    frontageRule: 'RD-TABLE',
    defaults: { mortgage: null, 'os-split': null },
    lpPrefix: 'LP No.',
  },
  APCRDA: {
    id: 'APCRDA',
    state: 'AP',
    label: 'AP Capital Region Development Authority',
    short: 'APCRDA',
    frontageRule: 'RD-TABLE',
    defaults: {},
    lpPrefix: 'APCRDA LP No.',
  },
  'AP-UDA': {
    id: 'AP-UDA',
    state: 'AP',
    label: 'AP urban development authority (VMRDA, TUDA, …)',
    short: 'AP UDA',
    frontageRule: 'RD-TABLE',
    defaults: {},
    lpPrefix: 'LP No.',
  },
  'AP-DTCP': {
    id: 'AP-DTCP',
    state: 'AP',
    label: 'AP Directorate of Town & Country Planning',
    short: 'AP DTCP',
    frontageRule: 'RD-TABLE',
    defaults: {},
    lpPrefix: 'DTCP LP No.',
  },
};

export const AUTHORITY_IDS = Object.keys(PROFILES);

/** Profile for an id, falling back to HMDA for ids saved before a profile was renamed or removed. */
export const profileOf = (a: Authority): Profile => PROFILES[a] ?? PROFILES.HMDA;

/** Picker options, labelled with the state ("Telangana · HMDA — …"). Partial packs say so. */
export function authorityOptions(short = false): { value: string; label: string }[] {
  return Object.values(PROFILES).map((p) => {
    const st = STATES[p.state];
    const tag = st.coverage === 'partial' ? ' (partial rules)' : '';
    return { value: p.id, label: short ? p.short : `${st.name} · ${p.label}${tag}` };
  });
}

export function rulesFor(a: Authority): Rule[] {
  if (a === 'CUSTOM') return RULES.filter((r) => r.state === 'TG');
  return RULES.filter((r) => r.authorities.includes(a));
}

export function appliesTo(ruleId: string, a: Authority): boolean {
  const r = RULES.find((x) => x.id === ruleId);
  if (!r) return false;
  if (a === 'CUSTOM') return r.state === 'TG';
  return r.authorities.includes(a);
}

/**
 * The rule filling a check role for an authority: the authority's own state pack only, never
 * another state's value. Null when the pack has no rule for that role yet.
 */
export function ruleForRole(role: string, a: Authority): Rule | null {
  const prof = profileOf(a);
  return RULES.find((r) => r.state === prof.state && r.role === role && (a === 'CUSTOM' || r.authorities.includes(a))) ?? null;
}
