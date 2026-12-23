import type { CheckStatus } from '@/engine/checks';
import { Badge, type Tone } from '@/components/ui/controls';
import type { IconName } from '@/components/ui/Icon';
import { t } from '@/i18n';

const LOOK: Record<CheckStatus, { tone: Tone; icon: IconName }> = {
  pass: { tone: 'green', icon: 'check' },
  fail: { tone: 'red', icon: 'alert' },
  warn: { tone: 'warn', icon: 'info' },
  na: { tone: 'unk', icon: 'na' },
  'not-checked': { tone: 'unk', icon: 'help' },
  conflict: { tone: 'warn', icon: 'compare' },
  overridden: { tone: 'dim', icon: 'edit' },
};

export function StatusChip({ status }: { status: CheckStatus }) {
  return (
    <Badge tone={LOOK[status].tone} icon={LOOK[status].icon} className="justify-start">
      {t(`status.${status}`)}
    </Badge>
  );
}
