import { useRef, useState, type ReactNode } from 'react';
import { cx, FieldSearch, IconButton } from '@/components/ui/controls';
import { Icon, type IconName } from '@/components/ui/Icon';
import { ConstraintsPanel } from '@/features/panels/ConstraintsPanel';
import {
  BuiltPanel,
  MoneyPanel,
  OpenPanel,
  PlotsPanel,
  RoadsPanel,
  TowersPanel,
} from '@/features/panels/MorePanels';
import { SitePanel } from '@/features/panels/SitePanel';
import { t } from '@/i18n';
import { useProject } from '@/state/project';
import { useUi, type PanelId } from '@/state/ui';

const PANELS: { id: PanelId; icon: IconName; label: string; body: () => ReactNode }[] = [
  { id: 'site', icon: 'site', label: t('panel.site'), body: () => <SitePanel /> },
  { id: 'constraints', icon: 'constraints', label: t('panel.constraints'), body: () => <ConstraintsPanel /> },
  { id: 'plots', icon: 'plots', label: t('panel.plots'), body: () => <PlotsOrTowers /> },
  { id: 'roads', icon: 'roads', label: t('panel.roads'), body: () => <RoadsPanel /> },
  { id: 'open', icon: 'open', label: t('panel.open'), body: () => <OpenPanel /> },
  { id: 'built', icon: 'built', label: t('panel.built'), body: () => <BuiltPanel /> },
  { id: 'money', icon: 'money', label: t('panel.money'), body: () => <MoneyPanel /> },
];

/** Apartments edit towers (floors, flat mix) where other types edit plots. */
function PlotsOrTowers() {
  const apt = useProject((s) => s.params.site.projectType === 'apartments');
  return apt ? <TowersPanel /> : <PlotsPanel />;
}

export function PanelStack() {
  const panel = useUi((s) => s.panel);
  const apt = useProject((s) => s.params.site.projectType === 'apartments');
  const [q, setQ] = useState('');
  const body = useRef<HTMLDivElement>(null);
  const find = q.trim().length > 1 ? q.trim() : '';
  return (
    <div className="flex min-h-full flex-col">
      <label className="ctl mx-3 my-3 flex h-9 items-center gap-2 rounded border border-line-strong bg-surface px-2.5 focus-within:outline-2 focus-within:outline-focus">
        <Icon name="search" size={16} className="text-muted" />
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Find a setting"
          aria-label="Find a setting"
          className="min-w-0 flex-1 bg-transparent text-[14px] outline-none"
        />
      </label>
      <FieldSearch.Provider value={find}>
        <div ref={body} className={cx('peer', find && 'searching')}>
          {PANELS.map((p) => {
            const open = !!find || panel === p.id;
            const label = p.id === 'plots' && apt ? 'Towers and flats' : p.label;
            return (
              <section key={p.id} className="border-t border-line">
                <h2 data-keep={find ? undefined : ''}>
                  <button
                    type="button"
                    aria-expanded={open}
                    onClick={() => useUi.setState({ panel: panel === p.id ? null : p.id })}
                    className="ctl flex h-11 w-full items-center gap-3 px-3.5 text-left text-[15px] font-medium hover:bg-sunken"
                  >
                    <Icon name={p.icon} size={18} className={open ? 'text-action-ink' : 'text-muted'} />
                    <span className="flex-1">{label}</span>
                    <Icon
                      name="down"
                      size={16}
                      className={cx('text-muted transition-transform duration-200', open && 'rotate-180')}
                    />
                  </button>
                </h2>
                {open && <div className="px-3.5 pt-1 pb-4">{p.body()}</div>}
              </section>
            );
          })}
        </div>
        {find && (
          <p className="hidden px-4 py-6 text-[14px] text-muted peer-[:not(:has([data-match]))]:block">
            No setting matches “{find}”.
          </p>
        )}
      </FieldSearch.Provider>
    </div>
  );
}

const WIDTH = 'landplan:panel-width';
const stored = () => {
  try {
    return Math.min(360, Math.max(280, Number(localStorage.getItem(WIDTH)) || 304));
  } catch {
    return 304;
  }
};

export function LeftRail() {
  const open = useUi((s) => s.settings);
  const [width, setWidth] = useState(stored);
  const resize = (n: number) => {
    const v = Math.min(360, Math.max(280, n));
    setWidth(v);
    try {
      localStorage.setItem(WIDTH, String(v));
    } catch {
      /* private mode */
    }
  };
  if (!open)
    return (
      <div className="flex w-12 shrink-0 flex-col items-center border-r border-line bg-surface pt-2">
        <IconButton
          icon="settings"
          label="Show settings"
          onClick={() => useUi.setState({ settings: true })}
        />
      </div>
    );
  return (
    <aside
      aria-label="Settings"
      className="relative flex min-h-0 shrink-0 flex-col border-r border-line bg-surface"
      style={{ width }}
    >
      <div className="flex h-12 shrink-0 items-center justify-between border-b border-line pr-1.5 pl-3.5">
        <span className="font-display text-[16px] font-semibold">Settings</span>
        <IconButton icon="panel" label="Hide settings" onClick={() => useUi.setState({ settings: false })} />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <PanelStack />
      </div>
      <div
        role="separator"
        aria-label="Settings width"
        aria-orientation="vertical"
        aria-valuenow={width}
        aria-valuemin={280}
        aria-valuemax={360}
        tabIndex={0}
        onKeyDown={(e) =>
          e.key === 'ArrowLeft' ? resize(width - 10) : e.key === 'ArrowRight' && resize(width + 10)
        }
        onPointerDown={(e) => {
          const from = e.clientX;
          const was = width;
          e.currentTarget.setPointerCapture(e.pointerId);
          const el = e.currentTarget;
          const mv = (ev: PointerEvent) => resize(was + ev.clientX - from);
          const up = () => (
            el.removeEventListener('pointermove', mv),
            el.removeEventListener('pointerup', up)
          );
          el.addEventListener('pointermove', mv);
          el.addEventListener('pointerup', up);
        }}
        className="absolute inset-y-0 -right-1 z-10 w-2 cursor-col-resize touch-none hover:bg-action/30 focus-visible:bg-action/40"
      />
    </aside>
  );
}
