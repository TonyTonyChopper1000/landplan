import * as Dialog from '@radix-ui/react-dialog';
import { Command } from 'cmdk';
import { Icon } from '@/components/ui/Icon';
import { useUi } from '@/state/ui';
import { commands, hint } from './nav';

export function CommandPalette() {
  const open = useUi((s) => s.palette);
  const close = () => useUi.setState({ palette: false });
  const list = open ? commands().filter((c) => c.id !== 'palette') : [];
  const groups = Array.from(new Set(list.map((c) => c.group)));
  return (
    <Dialog.Root open={open} onOpenChange={(o) => !o && close()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[80] bg-scrim" />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed top-[10vh] left-1/2 z-[81] w-[min(580px,calc(100vw-24px))] -translate-x-1/2 overflow-hidden rounded-lg border border-line bg-surface shadow-[var(--shadow-pop)]"
        >
          <Dialog.Title className="sr-only">Search commands</Dialog.Title>
          <Command label="Search commands">
            <div className="flex items-center gap-2.5 border-b border-line px-4">
              <Icon name="search" className="text-muted" />
              <Command.Input
                autoFocus
                placeholder="Search commands"
                className="h-12 w-full bg-transparent text-[16px] outline-none"
              />
            </div>
            <Command.List className="max-h-[56vh] overflow-y-auto p-2">
              <Command.Empty className="p-4 text-[15px] text-muted">No command matches that.</Command.Empty>
              {groups.map((g) => (
                <Command.Group
                  key={g}
                  heading={g}
                  className="text-[13px] text-muted [&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:pt-3 [&_[cmdk-group-heading]]:pb-1"
                >
                  {list
                    .filter((c) => c.group === g)
                    .map((c) => (
                      <Command.Item
                        key={c.id}
                        value={`${c.label} ${c.id}`}
                        onSelect={() => (close(), c.run())}
                        className="ctl flex h-10 cursor-pointer items-center gap-3 rounded px-2.5 text-[15px] text-ink data-[selected=true]:bg-tint"
                      >
                        {c.icon ? (
                          <Icon name={c.icon} size={17} className="text-muted" />
                        ) : (
                          <span className="w-[17px]" />
                        )}
                        <span className="min-w-0 flex-1 truncate">{c.label}</span>
                        {c.key && <kbd className="text-[13px] text-muted">{hint(c.key)}</kbd>}
                      </Command.Item>
                    ))}
                </Command.Group>
              ))}
            </Command.List>
          </Command>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
