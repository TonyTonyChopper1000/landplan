import { useState } from 'react';
import { Button } from '@/components/ui/controls';
import { Icon } from '@/components/ui/Icon';
import { Confirm, MenuButton, Modal } from '@/components/ui/overlays';
import { useScenarios } from '@/state/scenarios';

export function ScenarioSwitcher() {
  const { scenarios, activeId, switchTo, duplicate, rename, remove } = useScenarios();
  const [naming, setNaming] = useState<string | null>(null);
  const [gone, setGone] = useState(false);
  const active = scenarios.find((s) => s.id === activeId)!;
  const [name, setName] = useState('');
  const save = () => {
    if (name.trim() && naming) rename(naming, name.trim());
    setNaming(null);
  };
  return (
    <>
      <MenuButton
        align="start"
        label="Scenarios"
        items={[
          { heading: 'Scenarios' },
          ...scenarios.map((s) => ({
            label: s.name,
            checked: s.id === activeId,
            onSelect: () => s.id !== activeId && switchTo(s.id),
          })),
          'line',
          {
            label: 'New scenario from this one',
            icon: 'plus',
            onSelect: () => {
              const id = duplicate();
              switchTo(id);
              setName(useScenarios.getState().scenarios.find((s) => s.id === id)?.name ?? '');
              setNaming(id);
            },
          },
          { label: 'Rename', icon: 'edit', onSelect: () => (setName(active.name), setNaming(activeId)) },
          {
            label: 'Delete',
            icon: 'trash',
            danger: true,
            disabled: scenarios.length < 2 ? 'A project keeps at least one scenario' : false,
            onSelect: () => setGone(true),
          },
        ]}
      >
        <Button aria-label={`Scenario: ${active?.name}`} className="min-w-0 !shrink !px-2 font-normal">
          <span className="max-w-[150px] truncate">{active?.name}</span>
          <Icon name="down" size={15} className="text-muted" />
        </Button>
      </MenuButton>
      <Modal
        open={!!naming}
        onClose={() => setNaming(null)}
        title="Scenario name"
        footer={
          <Button variant="primary" onClick={save} reason={name.trim() ? null : 'Enter a name'}>
            Save name
          </Button>
        }
      >
        <input
          autoFocus
          aria-label="Scenario name"
          value={name}
          maxLength={80}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && save()}
          className="ctl mt-2 h-10 w-full rounded border border-line-strong bg-surface px-3"
        />
      </Modal>
      <Confirm
        open={gone}
        onClose={() => setGone(false)}
        title={`Delete ${active?.name}?`}
        confirm="Delete scenario"
        danger
        onConfirm={() => (remove(activeId), setGone(false))}
      >
        {active?.houses?.length
          ? `Its ${active.houses.length} house ${active.houses.length === 1 ? 'plan goes' : 'plans go'} with it. `
          : ''}
        The other scenarios stay.
      </Confirm>
    </>
  );
}
