import type { Plot } from '@/engine/types';

export function bandColor(p: Pick<Plot, 'sizeSqYd' | 'irregular'>): string {
  if (p.irregular) return 'var(--band-irr)';
  if (p.sizeSqYd <= 200) return 'var(--band-1)';
  if (p.sizeSqYd <= 300) return 'var(--band-2)';
  if (p.sizeSqYd <= 450) return 'var(--band-3)';
  return 'var(--band-4)';
}

/** Solid enough to read the size at a glance, pale enough to read the number over it. */
export const bandFill = (c: string) => `color-mix(in srgb, ${c} 52%, var(--paper))`;
export const bandLine = (c: string) => `color-mix(in srgb, ${c} 50%, var(--ink))`;
export const plotFill = (p: Pick<Plot, 'sizeSqYd' | 'irregular'>) => bandFill(bandColor(p));
export const plotLine = (p: Pick<Plot, 'sizeSqYd' | 'irregular'>) => bandLine(bandColor(p));

export const BAND_LEGEND = [
  { label: 'Up to 200', color: 'var(--band-1)' },
  { label: '201 to 300', color: 'var(--band-2)' },
  { label: '301 to 450', color: 'var(--band-3)' },
  { label: 'Over 450', color: 'var(--band-4)' },
  { label: 'Irregular', color: 'var(--band-irr)' },
];

export const OPEN_FILL: Record<string, string> = {
  park: 'var(--park)',
  util: 'var(--util)',
  social: 'var(--social)',
};
export const OPEN_LABEL: Record<string, string> = { park: 'Park', util: 'Utility', social: 'Social use' };
