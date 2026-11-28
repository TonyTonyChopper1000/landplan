// Andhra Pradesh rule pack (partial). Source: AP Land Development (Layout and Sub-division) Rules,
// 2017 (G.O.Ms.No.275, MA&UD, 18 Jul 2017) as amended by G.O.Ms.No.178 (2020).
//
// Only values corroborated by the sources below are included, and every rule is marked "verify":
// the official GO text could not be retrieved when this pack was written. Checks with no AP rule
// here report "not checked" for AP authorities instead of falling back to Telangana values.
// To complete the pack, add rules with the matching `role` (the Telangana rule id they replace).

import type { Seed } from '../regulations';

const RULES_TEXT = 'https://www.legitquest.com/act/andhra-pradesh-land-development-layout-and-sub-division-rules-2017/a98c';
const GO178 = 'https://www.teamleaseregtech.com/updates/article/11146/government-of-andhra-pradesh-amends-the-ap-land-development-layout-and/';
const AP = ['APCRDA', 'AP-UDA', 'AP-DTCP'];

export const ANDHRA_RULES: Seed[] = [
  {
    id: 'AP-OS-10',
    role: 'OS-10',
    state: 'AP',
    lastVerified: '2026-11-28',
    title: 'Public open space',
    category: 'Open space',
    authorities: AP,
    reference: 'GO Ms 275 (2017)',
    value: 0.1,
    valueLabel: '≥10% of layout area',
    summary: '10% of the layout area is reserved as public open space.',
    sourceUrl: RULES_TEXT,
    sourceType: 'secondary',
    status: 'verify',
    usedBy: ['chk-os-total'],
  },
  {
    id: 'AP-OS-ROADS',
    role: 'OS-ROADS-40',
    state: 'AP',
    lastVerified: '2026-11-28',
    title: 'Roads 30%, roads + open space at least 40%',
    category: 'Open space',
    authorities: AP,
    reference: 'GO Ms 275 (2017)',
    value: { roads: 30, combined: 40 },
    valueLabel: 'roads 30% · roads + OS ≥ 40%',
    summary: 'Roads take 30% of the layout area. Where roads fall short of 30%, open space is increased so roads and open space together reach at least 40%.',
    sourceUrl: RULES_TEXT,
    sourceType: 'secondary',
    status: 'verify',
    usedBy: ['chk-os-roads'],
  },
  {
    id: 'AP-BF-OS',
    role: 'BF-OS',
    state: 'AP',
    lastVerified: '2026-11-28',
    title: 'Green belt counts toward open space (capped)',
    category: 'Buffers',
    authorities: AP,
    reference: 'GO Ms 275 (2017)',
    value: { capOfRequired: 0.5 },
    valueLabel: '≤50% of required open space',
    summary: 'Green belt may be counted toward the required layout open space up to a maximum of 50% of that requirement.',
    sourceUrl: RULES_TEXT,
    sourceType: 'secondary',
    status: 'verify',
    usedBy: ['chk-os-total'],
  },
  {
    id: 'AP-RD-APPROACH',
    role: 'RD-APPROACH',
    state: 'AP',
    lastVerified: '2026-11-28',
    title: 'Approach road widened to 12 m',
    category: 'Roads',
    authorities: AP,
    reference: 'GO Ms 275 (2017), as amended by GO Ms 178 (2020)',
    value: { existingMin: 0, required: 12 },
    valueLabel: 'public road; widen to 12 m within the site',
    summary: 'The site must have access from an established public road. If that road is under 12 m and not set by a master plan, the applicant leaves land within the site to make it 12 m.',
    sourceUrl: GO178,
    sourceType: 'secondary',
    status: 'verify',
    usedBy: ['chk-approach'],
  },
];
