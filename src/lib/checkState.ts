// The one sentence every screen uses for the state of the checks. Zero failures alone never reads as "clear".
import type { Tone } from '@/components/ui/controls';
import type { IconName } from '@/components/ui/Icon';

export type CheckCounts = { failing: number; conflict?: number; notChecked?: number; total?: number };
export type CheckState = {
  key: 'fail' | 'conflict' | 'unchecked' | 'unknown' | 'pass';
  label: string;
  tone: Tone;
  icon: IconName;
};

const n = (k: number, one: string, many: string) => `${k} ${k === 1 ? one : many}`;

export function checkState(c: CheckCounts | null | undefined): CheckState {
  if (!c) return { key: 'unknown', label: 'Not checked yet', tone: 'unk', icon: 'na' };
  if (c.failing > 0)
    return { key: 'fail', label: n(c.failing, 'check fails', 'checks fail'), tone: 'red', icon: 'alert' };
  if (c.conflict === undefined || c.notChecked === undefined)
    return { key: 'unknown', label: 'No failures. Open to see unchecked items', tone: 'unk', icon: 'na' };
  if (c.conflict > 0)
    return {
      key: 'conflict',
      label: n(c.conflict, 'rule conflict to settle', 'rule conflicts to settle'),
      tone: 'warn',
      icon: 'compare',
    };
  if (c.notChecked > 0)
    return {
      key: 'unchecked',
      label: `No failures. ${n(c.notChecked, 'item', 'items')} not checked or not applicable`,
      tone: 'unk',
      icon: 'na',
    };
  return {
    key: 'pass',
    label: `All ${c.total ?? ''} checks pass`.replace('  ', ' '),
    tone: 'green',
    icon: 'check',
  };
}
