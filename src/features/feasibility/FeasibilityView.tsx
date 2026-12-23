import { Button, cx } from '@/components/ui/controls';
import { Icon } from '@/components/ui/Icon';
import { Page, Section } from '@/components/ui/page';
import { t } from '@/i18n';
import { checkState } from '@/lib/checkState';
import { go105 } from '@/state/actions';
import { useDerived } from '@/state/derived';
import { useProject } from '@/state/project';
import { CheckList } from './CheckList';
import { DocChecks } from './DocChecks';
import { VastuList } from './VastuList';
import { AreaStatement, PlotMix, RoadRuns } from './Tables';

export function FeasibilityView() {
  const { layout, checks, tally } = useDerived();
  const mode = useProject((s) => s.params.mode);
  if (!layout)
    return <Page title="Feasibility">There is no layout to check yet. Set up the site first.</Page>;
  const s = checkState(tally);
  return (
    <Page
      title="Feasibility"
      lead={`${t('app.disclaimer')}. Every check names the rule it uses.`}
      actions={
        mode === 'parity' ? (
          <Button
            variant="outline"
            onClick={go105}
            title="Sets road, splay, plot size, open space and mortgage values from GO 105. You can undo it."
          >
            {t('top.go105')}
          </Button>
        ) : undefined
      }
    >
      <Section title="Layout checks">
        <p className={cx('-mt-2 mb-6 flex flex-wrap items-center gap-x-4 gap-y-1 text-[15px]')}>
          <span
            className={cx(
              'flex items-center gap-1.5 font-medium',
              s.tone === 'red'
                ? 'text-fail-ink'
                : s.tone === 'warn'
                  ? 'text-warn-ink'
                  : s.tone === 'green'
                    ? 'text-pass-ink'
                    : 'text-ink',
            )}
          >
            <Icon name={s.icon} size={18} /> {s.label}
          </span>
          <span className="num text-muted">
            {tally.verified} pass, {tally.failing} fail, {tally.conflict} in conflict, {tally.notChecked} not
            checked or not applicable
          </span>
        </p>
        <CheckList checks={checks} />
      </Section>
      <Section
        title="Vastu"
        note="Custom that many buyers in Telangana follow. It is not a government rule, so it is counted apart from the checks above."
      >
        <VastuList layout={layout} />
      </Section>
      <Section
        title="Documents"
        note="A list for your own tracking. The app does not read or verify the documents."
      >
        <DocChecks />
      </Section>
      <div className="grid gap-12 lg:grid-cols-2">
        <Section title="Area statement">
          <AreaStatement layout={layout} />
        </Section>
        <Section title="Roads" note="Each straight run, its width, and the width the road table asks for.">
          <RoadRuns layout={layout} />
        </Section>
      </div>
      <Section title="Plot mix">
        <PlotMix layout={layout} />
      </Section>
    </Page>
  );
}
