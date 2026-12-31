import { useStore } from 'zustand';
import { Button, cx, IconButton } from '@/components/ui/controls';
import { Icon } from '@/components/ui/Icon';
import { MenuButton, type MenuItem } from '@/components/ui/overlays';
import { Mark, ThemeButton } from '@/features/projects/PageChrome';
import { checkState } from '@/lib/checkState';
import { useMedia, useMobile } from '@/lib/useMedia';
import { link } from '@/router';
import { profileOf } from '@/rules/profiles';
import { useDerived } from '@/state/derived';
import { saveNow } from '@/state/persist';
import { redo, setSection, undo, useProject } from '@/state/project';
import { useUi } from '@/state/ui';
import { useWorkspace } from '@/state/workspace';
import { command, hint } from './nav';
import { SaveState } from './SaveState';
import { ScenarioSwitcher } from './ScenarioSwitcher';

export function CheckChip({ compact }: { compact?: boolean }) {
  const tally = useDerived((s) => s.tally);
  const s = checkState(tally.total ? tally : null);
  const c =
    { red: 'text-fail-ink', warn: 'text-warn-ink', green: 'text-pass-ink' }[s.tone as 'red'] ?? 'text-muted';
  return (
    <button
      type="button"
      onClick={() => useUi.setState({ tab: 'feasibility' })}
      aria-label={`${s.label}. Open Feasibility.`}
      title={s.label}
      className="ctl flex h-9 min-w-0 items-center gap-1.5 rounded px-2 text-[14px] hover:bg-sunken"
    >
      <Icon name={s.icon} size={17} className={c} />
      <span className={cx('truncate', compact && 'max-xl:sr-only')}>{s.label}</span>
    </button>
  );
}

export function TopBar() {
  const saving = useWorkspace((s) => s.saving);
  const saved = useWorkspace((s) => !!s.meta);
  const name = useProject((s) => s.params.site.projectName);
  const authority = useProject((s) => s.params.site.authority);
  const units = useUi((s) => s.units);
  const canUndo = useStore(useProject.temporal, (s) => s.pastStates.length > 0);
  const canRedo = useStore(useProject.temporal, (s) => s.futureStates.length > 0);
  const mobile = useMobile();
  const wide = useMedia('(min-width: 1180px)');
  const cmd = (
    id: string,
    extra: Partial<Exclude<MenuItem, 'line' | { heading: string }>> = {},
  ): MenuItem => {
    const c = command(id);
    return { label: c.label, icon: c.icon, shortcut: hint(c.key), onSelect: c.run, ...extra };
  };
  const items: MenuItem[] = [
    ...(mobile
      ? [
          cmd('undo', { disabled: canUndo ? false : 'Nothing to undo' }),
          cmd('redo', { disabled: canRedo ? false : 'Nothing to redo' }),
          'line' as const,
        ]
      : []),
    { heading: 'Layout' },
    ...(wide ? [] : [cmd('gen')]),
    ...(mobile ? [cmd('opt')] : []),
    cmd('go105', { hint: 'Sets road, open space, plot and mortgage values. You can undo it.' }),
    {
      label: 'Rules and authority',
      hint: profileOf(authority).label,
      icon: 'book',
      onSelect: () => useUi.setState({ tab: 'regulations' }),
    },
    { heading: 'Areas in' },
    { label: 'Square yards', checked: units === 'sqyd', onSelect: () => useUi.setState({ units: 'sqyd' }) },
    { label: 'Square metres', checked: units === 'm2', onSelect: () => useUi.setState({ units: 'm2' }) },
    {
      label: 'Acres and guntas',
      checked: units === 'acre',
      onSelect: () => useUi.setState({ units: 'acre' }),
    },
    'line',
    ...(wide
      ? []
      : [
          {
            label: 'Export and share',
            icon: 'download' as const,
            onSelect: () => useUi.setState({ drawer: 'export' }),
          },
        ]),
    cmd('share', { hint: 'An editable copy with your costs and prices, but no houses' }),
    cmd('focus'),
    cmd('palette'),
    ...(mobile ? [cmd('theme')] : []),
    cmd('assist'),
    cmd('guide'),
  ];

  return (
    <header className="flex h-14 shrink-0 items-center gap-1 border-b border-line bg-surface px-2 md:px-3">
      <a
        {...link(saved ? '/projects' : '/')}
        title={saved ? 'All projects' : 'Home'}
        aria-label={saved ? 'All projects' : 'Home'}
        className="ctl flex shrink-0 items-center justify-center gap-1 rounded p-1.5 hover:bg-sunken"
      >
        <Icon name="back" size={18} className="text-muted" />
        <Mark size={24} />
      </a>
      <input
        aria-label="Project name"
        value={name}
        title={name}
        onChange={(e) => setSection('site', { projectName: e.target.value })}
        className="ctl h-9 w-52 min-w-0 shrink truncate rounded border border-transparent bg-transparent px-2 font-display text-[16px] font-semibold hover:border-line focus:border-line-strong max-md:flex-1 xl:w-64"
      />
      {!mobile && <ScenarioSwitcher />}
      <SaveState saving={saving} onRetry={() => void saveNow()} />
      <div className="flex-1 max-md:hidden" />
      {!mobile && (
        <>
          <CheckChip compact />
          <IconButton icon="undo" label="Undo" shortcut={hint('mod+z')} disabled={!canUndo} onClick={undo} />
          <IconButton
            icon="redo"
            label="Redo"
            shortcut={hint('mod+shift+z')}
            disabled={!canRedo}
            onClick={redo}
          />
          {wide && (
            <>
              <Button variant="outline" onClick={command('gen').run} title={`Generate layout (${hint('g')})`}>
                Generate
              </Button>
              <Button variant="outline" onClick={() => useUi.setState({ drawer: 'export' })}>
                Export
              </Button>
            </>
          )}
          <Button
            variant="primary"
            onClick={command('opt').run}
            title={`Optimize layout (${hint('o')})`}
            className="ml-1"
          >
            Optimize
          </Button>
        </>
      )}
      <MenuButton items={items} label="Project menu">
        <Button aria-label="More commands" className="!px-2">
          <Icon name="more" />
          <span className="max-xl:hidden">More</span>
        </Button>
      </MenuButton>
      {!mobile && <ThemeButton className="max-lg:hidden" />}
    </header>
  );
}
