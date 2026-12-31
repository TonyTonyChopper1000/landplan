import { cx } from '@/components/ui/controls';
import { Icon } from '@/components/ui/Icon';
import { useUi, type Tab } from '@/state/ui';
import { useWorkspace } from '@/state/workspace';
import { viewsFor } from './nav';

export function TabBar() {
  const tab = useUi((s) => s.tab);
  const views = viewsFor(useWorkspace((s) => !!s.meta));
  const move = (e: React.KeyboardEvent) => {
    const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    const n = views[(views.findIndex((v) => v.id === tab) + d + views.length) % views.length].id;
    useUi.setState({ tab: n });
    document.getElementById(`tab-${n}`)?.focus();
  };
  return (
    <>
      <div
        role="tablist"
        aria-label="Views"
        onKeyDown={move}
        className="flex h-11 shrink-0 items-stretch gap-1 border-b border-line bg-surface px-3 max-md:hidden"
      >
        {views.map((v) => (
          <button
            key={v.id}
            id={`tab-${v.id}`}
            role="tab"
            type="button"
            aria-selected={tab === v.id}
            aria-controls="view"
            tabIndex={tab === v.id ? 0 : -1}
            onClick={() => useUi.setState({ tab: v.id })}
            title={`${v.label} (${v.key})`}
            className={cx(
              'relative flex shrink-0 items-center px-2.5 text-[14px] transition-colors duration-150 lg:px-3',
              tab === v.id ? 'font-semibold text-ink' : 'text-muted hover:text-ink',
            )}
          >
            {v.label}
            {tab === v.id && (
              <span className="absolute inset-x-2 -bottom-px h-[3px] rounded-t-sm bg-action" />
            )}
          </button>
        ))}
      </div>
      <label className="flex shrink-0 items-center gap-3 border-b border-line bg-surface px-3 py-1.5 text-[14px] md:hidden">
        <span className="text-muted">View</span>
        <span className="relative flex-1">
          <select
            aria-label="View"
            value={tab}
            onChange={(e) => useUi.setState({ tab: e.target.value as Tab })}
            className="ctl h-11 w-full appearance-none rounded border border-line-strong bg-surface pr-9 pl-3 font-medium"
          >
            {views.map((v) => (
              <option key={v.id} value={v.id}>
                {v.label}
              </option>
            ))}
          </select>
          <Icon name="down" className="pointer-events-none absolute top-3 right-3 text-muted" />
        </span>
      </label>
    </>
  );
}
