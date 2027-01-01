import { lazy, Suspense, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Button, cx, Empty, IconButton, Notice, Segmented } from '@/components/ui/controls';
import { Icon, type IconName } from '@/components/ui/Icon';
import { Confirm, MenuButton, Modal, Sheet, type MenuItem } from '@/components/ui/overlays';
import type { Layout } from '@/engine/types';
import { houseBlocked, remapHouse } from '@/house/link';
import { len } from '@/house/drawing';
import type { HouseRecord } from '@/house/types';
import { keyLabel } from '@/lib/keys';
import { useMobile } from '@/lib/useMedia';
import { saveNow } from '@/state/persist';
import { useScenarios } from '@/state/scenarios';
import { useWorkspace } from '@/state/workspace';
import { Mark, ThemeButton } from '@/features/projects/PageChrome';
import { SaveState } from '@/features/shell/SaveState';
import { facingName } from '@/lib/format';
import { downloadHouse } from './download';
import { SiteSketch } from './fields';
import { FurnishPanel, keep } from './furnish';
import { movePiece, pieceAt, removePiece, turnPiece } from '@/house/furniture/arrange';
import { BriefPanel, CompareOptions, OptionsPanel, RoomsPanel, ShareChoice } from './panels';
import { PlanEditor } from './PlanEditor';
import { useHouse, type Panel, type View } from './store';

const House3D = lazy(() => import('./House3D').then((m) => ({ default: m.House3D })));
const WalkView = lazy(() => import('./WalkView').then((m) => ({ default: m.WalkView })));

const PANELS: { value: Panel; label: string; icon: IconName }[] = [
  { value: 'brief', label: 'Brief', icon: 'tasks' },
  { value: 'options', label: 'Options', icon: 'grid' },
  { value: 'rooms', label: 'Rooms', icon: 'bed' },
  { value: 'furnish', label: 'Furnish', icon: 'sofa' },
];

function PanelBody({ panel, onAdded }: { panel: Panel; onAdded?: () => void }) {
  if (panel === 'furnish') return <FurnishPanel onAdded={onAdded} />;
  return panel === 'brief' ? <BriefPanel /> : panel === 'options' ? <OptionsPanel /> : <RoomsPanel />;
}

function Solve({ className }: { className?: string }) {
  const { house: h, busy, solve, cancel, stale } = useHouse();
  if (busy === 'solve')
    return (
      <Button variant="outline" className={className} onClick={cancel}>
        <Icon name="busy" size={16} className="animate-spin" /> Trying layouts. Stop
      </Button>
    );
  return (
    <Button
      variant={!h!.plan || stale ? 'primary' : 'outline'}
      className={className}
      onClick={() => void solve()}
    >
      {h!.plan ? 'Generate new options' : 'Generate plans'}
    </Button>
  );
}

function Problem() {
  const { problem, brief, house: h, solve, set } = useHouse();
  if (!problem) return null;
  return (
    <Notice
      tone="fail"
      className="m-3"
      action={
        <IconButton icon="close" label="Dismiss" onClick={() => set({ problem: null })} className="-my-1.5" />
      }
    >
      <p>{problem.text}</p>
      {problem.remedies.length > 0 && (
        <>
          <p className="mt-2 text-muted">Changes that would work. Nothing changes until you pick one.</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {problem.remedies.map((r) => (
              <Button
                key={r.label}
                size="sm"
                variant="outline"
                onClick={() => {
                  brief({ brief: { ...h!.brief, ...r.patch } });
                  void solve();
                }}
              >
                {r.label}
              </Button>
            ))}
          </div>
        </>
      )}
    </Notice>
  );
}

function Review({ layout }: { layout?: Layout | null }) {
  const { house: h, commit, set } = useHouse();
  const [no, setNo] = useState('');
  const activeId = useScenarios((s) => s.activeId);
  if (!h!.review) return null;
  const open = layout?.plots.filter((p) => !houseBlocked(layout, p)) ?? [];
  return (
    <Notice tone="warn" className="m-3">
      <p>
        {h!.review.reason} The plan is kept exactly as it was. Choose a plot to move it to, or undo the layout
        change.
      </p>
      {open.length ? (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <select
            aria-label="Plot to move the house to"
            value={no}
            onChange={(e) => setNo(e.target.value)}
            className="ctl h-9 rounded border border-line-strong bg-surface px-2"
          >
            <option value="">Choose a plot</option>
            {open.map((p) => (
              <option key={p.no} value={p.no}>
                Plot {p.no}, {len(p.width, 'ft')} × {len(p.depth, 'ft')}, {facingName(p.facing).toLowerCase()}{' '}
                facing
              </option>
            ))}
          </select>
          <Button
            variant="outline"
            disabled={!no}
            onClick={() => {
              const next = remapHouse(h!, layout!, layout!.plots.find((p) => p.no === Number(no))!, activeId);
              commit({
                site: next.site,
                link: next.link,
                plan: next.plan,
                options: next.options,
                review: null,
                history: next.history,
              });
              set({
                stale: !next.plan,
                panel: next.plan ? 'rooms' : 'brief',
                note: next.plan
                  ? `Moved to plot ${no}. The plot is the same shape, so the plan still fits.`
                  : `Moved to plot ${no}. The plot is a different size, so generate a plan for it. The old plan is in Versions.`,
              });
            }}
          >
            Move the house here
          </Button>
        </div>
      ) : (
        <p className="mt-1 text-muted">No plot in this layout can take a house.</p>
      )}
    </Notice>
  );
}

function Versions({ onClose }: { onClose: () => void }) {
  const { house: h, commit } = useHouse();
  return (
    <Modal
      open
      onClose={onClose}
      title="Earlier versions"
      description="A version is kept whenever a whole plan is replaced."
    >
      {h!.history.length === 0 && <p className="mt-3">No earlier versions yet.</p>}
      <ul className="mt-2 divide-y divide-line">
        {[...h!.history].reverse().map((v) => (
          <li key={v.revision} className="flex items-center justify-between gap-3 py-3">
            <span>
              <span className="block">{v.note}</span>
              <span className="num block text-[13px] text-muted">
                Revision {v.revision},{' '}
                {new Date(v.at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}
                {v.link ? `, plot ${v.link.plotNo}` : ''}
              </span>
            </span>
            <Button
              variant="outline"
              reason={
                !v.plan
                  ? 'This version had no plan'
                  : v.link?.plotKey !== h!.link?.plotKey
                    ? 'Drawn for a different plot'
                    : null
              }
              onClick={() => {
                commit(
                  { plan: v.plan, site: v.site },
                  { version: `Before restoring revision ${v.revision}` },
                );
                onClose();
              }}
            >
              Restore
            </Button>
          </li>
        ))}
      </ul>
    </Modal>
  );
}

function ExportDialog({ onClose }: { onClose: () => void }) {
  const { house: h, units, floor, set } = useHouse();
  const [state, setState] = useState<{ kind: string; ok?: string; bad?: string; busy?: boolean } | null>(
    null,
  );
  const run = async (kind: 'pdf' | 'svg' | 'dxf') => {
    setState({ kind, busy: true });
    try {
      setState({ kind, ok: await downloadHouse(h!, kind, units, floor) });
    } catch (e) {
      setState({ kind, bad: e instanceof Error ? e.message : String(e) });
    }
  };
  const items = [
    {
      kind: 'pdf' as const,
      title: 'PDF drawings',
      body: `One A3 sheet per floor, ${h!.plan!.floors.length} in all, to scale with dimensions and the room areas.`,
    },
    {
      kind: 'svg' as const,
      title: 'SVG drawing',
      body: `The ${h!.plan!.floors[floor].name.toLowerCase()} sheet as vector artwork.`,
    },
    {
      kind: 'dxf' as const,
      title: 'DXF for CAD',
      body: `All floors in metres, with ${'walls, doors, windows, rooms and text'} on separate layers.`,
    },
  ];
  return (
    <Modal
      open
      onClose={onClose}
      title="Export the house"
      description="Every file carries the revision number and says it is a concept study."
    >
      <div className="mt-4 flex items-center justify-between gap-3 text-[14px]">
        Dimensions in
        <Segmented
          label="Units"
          size="sm"
          value={units}
          onChange={(u) => set({ units: u })}
          options={[
            { value: 'ft', label: 'Feet' },
            { value: 'm', label: 'Metres' },
          ]}
        />
      </div>
      <ul className="mt-2 divide-y divide-line">
        {items.map((i) => (
          <li key={i.kind} className="flex items-center justify-between gap-4 py-3">
            <span>
              <span className="block font-medium">{i.title}</span>
              <span className="block text-[14px] text-muted">{i.body}</span>
            </span>
            <Button
              variant="outline"
              busy={state?.kind === i.kind && state.busy}
              onClick={() => void run(i.kind)}
            >
              {state?.kind === i.kind && state.bad ? 'Try again' : 'Download'}
            </Button>
          </li>
        ))}
      </ul>
      {state?.ok && <Notice tone="pass">Downloaded {state.ok}</Notice>}
      {state?.bad && <Notice tone="fail">The export failed: {state.bad}</Notice>}
    </Modal>
  );
}

export function HouseStudio({
  house,
  onSave,
  onExit,
  crumb,
  layout,
  view: first,
  onRemove,
}: {
  house: HouseRecord;
  onSave: (h: HouseRecord) => void;
  onExit: () => void;
  crumb: { label: string; back: string };
  layout?: Layout | null;
  view?: View;
  onRemove?: () => void;
}) {
  const st = useHouse();
  const { house: h, open, view, panel, floor, set, undo, redo, past, future, note, units, busy, stale } = st;
  const mobile = useMobile();
  const [sheet, setSheet] = useState<Panel | null>(null);
  const [dialog, setDialog] = useState<'export' | 'share' | 'versions' | 'rename' | 'remove' | null>(null);
  const [side, setSide] = useState(true);
  const saving = useWorkspace((s) => s.saving);
  useEffect(() => {
    if (useHouse.getState().house?.id !== house.id || !h) open(house, onSave, first);
    return () => useHouse.setState({ house: null });
  }, [house.id]); // eslint-disable-line react-hooks/exhaustive-deps
  // The site can change underneath an open house (undo, another panel); take the new review state in.
  useEffect(() => {
    const cur = useHouse.getState().house;
    if (
      cur &&
      cur.id === house.id &&
      (cur.review?.at !== house.review?.at || cur.link?.plotNo !== house.link?.plotNo)
    )
      useHouse.setState({ house: { ...cur, review: house.review, link: house.link } });
  }, [house]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest('input,textarea,select,[contenteditable],[role=dialog]')) return;
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      } else if (mod && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        redo();
        return;
      }
      const s = useHouse.getState();
      const plan = s.house?.plan;
      if (s.piece && plan && s.panel === 'furnish' && s.view !== 'walk' && !mod) {
        const p = pieceAt(plan, s.piece);
        const step = e.shiftKey ? 0.25 : 0.05;
        const by = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key];
        if (e.key === 'Escape') s.set({ piece: null });
        else if (e.key === 'Delete' || e.key === 'Backspace') keep(removePiece(plan, s.piece));
        else if (e.key.toLowerCase() === 'r') keep(turnPiece(plan, s.piece));
        else if (by && p)
          keep(movePiece(plan, s.piece, { x: p.x + by[0] * step, y: p.y + by[1] * step }, false));
        else return;
        e.preventDefault();
        return;
      }
      if (e.key === 'Escape' && s.sel) set({ sel: null });
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [undo, redo, set]);
  const views = useMemo(
    () =>
      [
        { value: 'plan' as View, label: 'Plan' },
        { value: '3d' as View, label: '3D' },
        { value: 'walk' as View, label: 'Walk' },
      ].map((v) => ({ ...v, disabled: h?.plan ? undefined : 'Generate a plan first' })),
    [h?.plan],
  );
  if (!h) return null;
  const plan = h.plan;
  const menu: MenuItem[] = [
    { label: 'Rename house', icon: 'edit', onSelect: () => setDialog('rename') },
    { label: 'Earlier versions', icon: 'clock', onSelect: () => setDialog('versions') },
    {
      label: units === 'ft' ? 'Show metres' : 'Show feet',
      icon: 'ruler',
      onSelect: () => set({ units: units === 'ft' ? 'm' : 'ft' }),
    },
    {
      label: 'Buyer links',
      hint: h.shared ? 'This house is included' : 'This house is private',
      icon: 'share',
      onSelect: () => setDialog('share'),
    },
    ...(mobile
      ? [
          {
            label: 'Export',
            icon: 'download' as const,
            disabled: plan ? (false as const) : 'Generate a plan first',
            onSelect: () => setDialog('export'),
          },
        ]
      : []),
    ...(onRemove
      ? [
          'line' as const,
          {
            label: 'Delete house',
            icon: 'trash' as const,
            danger: true,
            onSelect: () => setDialog('remove'),
          },
        ]
      : []),
  ];
  const body = (el: ReactNode) => (
    <Suspense fallback={<div className="skeleton h-full" role="status" aria-label="Loading 3D" />}>
      {el}
    </Suspense>
  );
  return (
    <div className="flex h-full flex-col bg-ground">
      <header
        data-scheme="dark"
        className="dusk-bar flex h-14 shrink-0 items-center gap-1 px-2 md:gap-2 md:px-3"
      >
        <button
          type="button"
          onClick={onExit}
          className="ctl flex min-w-0 items-center gap-2 rounded px-2 py-1.5 text-[14px] hover:bg-sunken"
          aria-label={crumb.back}
          title={crumb.back}
        >
          <Icon name="left" />
          <Mark size={26} />
          <span className="max-w-[220px] truncate text-muted max-lg:hidden">{crumb.label}</span>
        </button>
        <span aria-hidden className="text-muted max-lg:hidden">
          /
        </span>
        <h1 className="min-w-0 truncate font-display text-[16px] font-semibold">{h.name}</h1>
        <SaveState saving={saving} onRetry={() => void saveNow()} />
        <div className="flex-1" />
        <Segmented
          label="View"
          value={view === 'compare' ? ('' as View) : view}
          onChange={(v) => set({ view: v })}
          options={views}
          className="max-md:hidden"
        />
        <div className="flex-1 max-md:hidden" />
        <IconButton
          icon="undo"
          label="Undo"
          shortcut={keyLabel('mod+z')}
          disabled={!past.length}
          onClick={undo}
        />
        <IconButton
          icon="redo"
          label="Redo"
          shortcut={keyLabel('mod+shift+z')}
          disabled={!future.length}
          onClick={redo}
        />
        <Button
          variant="outline"
          className="max-md:hidden"
          reason={plan ? null : 'Generate a plan first'}
          onClick={() => setDialog('export')}
        >
          Export
        </Button>
        <MenuButton items={menu} label="House menu">
          <IconButton icon="more" label="More" />
        </MenuButton>
        <ThemeButton className="max-md:hidden" />
      </header>
      <div className="flex min-h-0 flex-1">
        {!mobile && side && (
          <aside
            aria-label="House panel"
            className="flex w-[340px] shrink-0 flex-col border-r border-line bg-surface"
          >
            <div className="flex items-center gap-1 border-b border-line p-2">
              <Segmented
                label="Panel"
                size="sm"
                value={panel}
                onChange={(p) => set({ panel: p, piece: null })}
                options={PANELS.map(({ value, label }) => ({ value, label }))}
                className="flex-1"
              />
              <IconButton icon="panel" label="Hide panel" onClick={() => setSide(false)} />
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto">
              <PanelBody panel={panel} />
            </div>
            <div className={cx('border-t border-line p-3', panel === 'furnish' && 'hidden')}>
              {stale && plan && busy !== 'solve' && (
                <p className="mb-2 text-[13px] text-warn-ink">The brief changed after this plan was drawn.</p>
              )}
              <Solve className="w-full" />
            </div>
          </aside>
        )}
        <main className="relative flex min-w-0 flex-1 flex-col">
          <Review layout={layout} />
          <Problem />
          <div
            className={cx(
              'flex items-center gap-2 border-b border-line bg-surface px-3 py-2',
              !plan && (mobile || side) && 'hidden',
            )}
          >
            {!mobile && !side && <IconButton icon="panel" label="Show panel" onClick={() => setSide(true)} />}
            {plan && view !== 'compare' && (
              <Segmented
                label="Floor"
                size="sm"
                value={String(floor)}
                onChange={(v) => set({ floor: Number(v), sel: null, piece: null })}
                options={plan.floors.map((f) => ({
                  value: String(f.level),
                  label: mobile ? ['Ground', 'First', 'Second'][f.level] : f.name,
                }))}
              />
            )}
            {mobile && (
              <Segmented
                label="View"
                size="sm"
                value={view === 'compare' ? ('' as View) : view}
                onChange={(v) => set({ view: v })}
                options={views}
                className="ml-auto"
              />
            )}
            <p role="status" className="min-w-0 flex-1 truncate text-[14px] text-muted max-md:hidden">
              {note ??
                (plan
                  ? view === 'plan'
                    ? panel === 'furnish'
                      ? 'Drag furniture to move it. R turns it, Delete removes it.'
                      : 'Drag a wall or door to move it. Select a room to type its size.'
                    : view === 'compare'
                      ? 'All plans are drawn at one scale.'
                      : ''
                  : '')}
            </p>
          </div>
          {mobile && note && (
            <p role="status" className="border-b border-line bg-surface px-3 py-2 text-[14px]">
              {note}
            </p>
          )}
          <div className="relative min-h-0 flex-1">
            {!plan ? (
              <div className="grid h-full content-center gap-6 overflow-y-auto p-6 md:p-10">
                <SiteSketch
                  site={h.site}
                  units={units}
                  floors={h.brief.floors}
                  className="mx-auto w-full max-w-[560px]"
                />
                <div className="mx-auto w-full max-w-[560px]">
                  <Empty icon="home" title="Ready to plan this house" action={<Solve />}>
                    Set the setbacks and rooms you need, then generate up to three plans that fit.
                  </Empty>
                </div>
              </div>
            ) : view === 'plan' ? (
              <PlanEditor />
            ) : view === 'compare' ? (
              <CompareOptions />
            ) : view === '3d' ? (
              body(<House3D layout={layout} />)
            ) : (
              body(<WalkView layout={layout} />)
            )}
            {busy === 'solve' && (
              <div
                role="status"
                className="absolute inset-x-0 top-3 mx-auto w-fit rounded bg-surface px-4 py-2.5 text-[14px] shadow-[var(--shadow-pop)]"
              >
                Trying room layouts and checking each one…
              </div>
            )}
          </div>
          <p className="shrink-0 border-t border-line bg-surface px-3 py-1.5 text-[12px] text-muted">
            Concept study. Not approved and not for construction. Have an architect and structural engineer
            review it.
          </p>
        </main>
      </div>
      {mobile && (
        <nav
          aria-label="House tools"
          className="flex shrink-0 border-t border-line bg-surface"
          style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
        >
          {PANELS.map((p) => (
            <button
              key={p.value}
              type="button"
              onClick={() => (set({ panel: p.value, piece: null }), setSheet(p.value))}
              className={cx(
                'flex h-14 flex-1 flex-col items-center justify-center gap-0.5 text-[12px]',
                sheet === p.value ? 'text-action-ink' : 'text-ink',
              )}
            >
              <Icon name={p.icon} size={20} />
              {p.label}
            </button>
          ))}
        </nav>
      )}
      {mobile && sheet && (
        <Sheet
          label="House panel"
          title={PANELS.find((p) => p.value === sheet)!.label}
          onClose={() => setSheet(null)}
          footer={sheet === 'rooms' || sheet === 'furnish' ? undefined : <Solve className="w-full" />}
        >
          <PanelBody panel={sheet} onAdded={() => setSheet(null)} />
        </Sheet>
      )}
      {dialog === 'export' && <ExportDialog onClose={() => setDialog(null)} />}
      {dialog === 'versions' && <Versions onClose={() => setDialog(null)} />}
      {dialog === 'share' && (
        <Modal open onClose={() => setDialog(null)} title="Buyer links">
          <ShareChoice />
        </Modal>
      )}
      {dialog === 'rename' && <Rename onClose={() => setDialog(null)} />}
      {onRemove && (
        <Confirm
          open={dialog === 'remove'}
          onClose={() => setDialog(null)}
          title={`Delete ${h.name}?`}
          confirm="Delete house"
          danger
          onConfirm={onRemove}
        >
          The plan and its earlier versions are removed. The plot and the rest of the project stay as they
          are.
        </Confirm>
      )}
    </div>
  );
}

function Rename({ onClose }: { onClose: () => void }) {
  const { house: h, commit } = useHouse();
  const [t, setT] = useState(h!.name);
  const done = () => {
    if (t.trim() && t.trim() !== h!.name) commit({ name: t.trim() });
    onClose();
  };
  return (
    <Modal
      open
      onClose={onClose}
      title="Rename house"
      footer={
        <Button variant="primary" reason={t.trim() ? null : 'Enter a name'} onClick={done}>
          Save name
        </Button>
      }
    >
      <input
        autoFocus
        aria-label="House name"
        value={t}
        maxLength={120}
        onChange={(e) => setT(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && done()}
        className="ctl mt-2 h-10 w-full rounded border border-line-strong bg-surface px-3"
      />
    </Modal>
  );
}
