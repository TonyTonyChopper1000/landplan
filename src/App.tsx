import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { cx, Empty, LinkButton } from '@/components/ui/controls';
import { Icon, type IconName } from '@/components/ui/Icon';
import { Sheet } from '@/components/ui/overlays';
import { reconcileHouses } from '@/house/link';
import { navigate, useRoute } from '@/router';
import { useDerived, startDeriving } from '@/state/derived';
import { hydrateProject, hydrateScratch, startAutosave } from '@/state/persist';
import { useProject } from '@/state/project';
import { activeHouses, useHouses, useScenarios } from '@/state/scenarios';
import { useUi } from '@/state/ui';
import { useWorkspace } from '@/state/workspace';
import { useMobile, useWide } from '@/lib/useMedia';
import { TopBar } from '@/features/shell/TopBar';
import { LeftRail, PanelStack } from '@/features/shell/LeftRail';
import { TabBar } from '@/features/shell/TabBar';
import { CommandPalette } from '@/features/shell/CommandPalette';
import { useShortcuts } from '@/features/shell/useShortcuts';
import { StudioView } from '@/features/studio/StudioView';
import { Inspector } from '@/features/studio/Inspector';
import { closeHouse } from '@/features/studio/houses';
import { FeasibilityView } from '@/features/feasibility/FeasibilityView';
import { RegulationsView } from '@/features/regulations/RegulationsView';
import type { View as HouseViewName } from '@/features/house/store';

const ScheduleView = lazy(() =>
  import('@/features/schedule/ScheduleView').then((m) => ({ default: m.ScheduleView })),
);
const FinancialsView = lazy(() =>
  import('@/features/financials/FinancialsView').then((m) => ({ default: m.FinancialsView })),
);
const CompareView = lazy(() =>
  import('@/features/compare/CompareView').then((m) => ({ default: m.CompareView })),
);
const OptimizerDrawer = lazy(() =>
  import('@/features/studio/OptimizerDrawer').then((m) => ({ default: m.OptimizerDrawer })),
);
const ExportDrawer = lazy(() =>
  import('@/features/reports/ExportDrawer').then((m) => ({ default: m.ExportDrawer })),
);
const AssistantDrawer = lazy(() =>
  import('@/features/assistant/AssistantDrawer').then((m) => ({ default: m.AssistantDrawer })),
);
const OverviewView = lazy(() =>
  import('@/features/overview/OverviewView').then((m) => ({ default: m.OverviewView })),
);
const ThreeView = lazy(() => import('@/features/three/ThreeView'));
const HouseStudio = lazy(() =>
  import('@/features/house/HouseStudio').then((m) => ({ default: m.HouseStudio })),
);

function DrawerHost() {
  const drawer = useUi((s) => s.drawer);
  const selected = useUi((s) => s.selected);
  const wide = useWide();
  const close = () => useUi.setState({ drawer: 'none' });
  const wait = <div className="skeleton m-4 h-48 rounded" role="status" aria-label="Loading" />;
  return (
    <AnimatePresence>
      {drawer === 'optimizer' && (
        <Sheet key="opt" label="Optimizer" title="Optimize the layout" width={440} onClose={close}>
          <Suspense fallback={wait}>
            <OptimizerDrawer />
          </Suspense>
        </Sheet>
      )}
      {drawer === 'assistant' && (
        <Sheet key="ai" label="Assistant" title="Assistant" width={420} onClose={close}>
          <Suspense fallback={wait}>
            <AssistantDrawer />
          </Suspense>
        </Sheet>
      )}
      {drawer === 'export' && (
        <Sheet key="ex" label="Export" title="Export and share" width={440} onClose={close}>
          <Suspense fallback={wait}>
            <ExportDrawer />
          </Suspense>
        </Sheet>
      )}
      {drawer === 'inspector' && !wide && (
        <Sheet
          key="insp"
          label="Inspector"
          title={selected.length ? 'Selection' : 'Layout'}
          width={330}
          onClose={close}
        >
          <Inspector />
        </Sheet>
      )}
      {drawer === 'params' && (
        <Sheet key="params" label="Settings" title="Settings" onClose={close}>
          <PanelStack />
        </Sheet>
      )}
    </AnimatePresence>
  );
}

export function Toast() {
  const msg = useUi((s) => s.toast);
  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-24 z-[90] flex justify-center px-4"
    >
      <AnimatePresence>
        {msg && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="rounded bg-ink px-4 py-2.5 text-[14px] text-ground"
          >
            {msg}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function CurrentView() {
  const tab = useUi((s) => s.tab);
  const view = {
    overview: <OverviewView />,
    studio: <StudioView />,
    '3d': <ThreeView />,
    schedule: <ScheduleView />,
    feasibility: <FeasibilityView />,
    financials: <FinancialsView />,
    regulations: <RegulationsView />,
    compare: <CompareView />,
  }[tab];
  return (
    <Suspense fallback={<div className="skeleton m-6 h-64 rounded-lg" role="status" aria-label="Loading" />}>
      {view}
    </Suspense>
  );
}

/** Phone tools for the drawing. Each one has a word under it. */
function MobileBar() {
  const { selected, multi, drawer } = useUi();
  const items: { label: string; icon: IconName; on: boolean; go: () => void }[] = [
    {
      label: 'Settings',
      icon: 'settings',
      on: drawer === 'params',
      go: () => useUi.setState({ drawer: 'params' }),
    },
    {
      label: multi ? 'Selecting' : 'Select',
      icon: 'multi',
      on: multi,
      go: () => useUi.setState({ multi: !multi, tool: 'select' }),
    },
    {
      label: selected.length
        ? selected.length === 1
          ? `Plot ${selected[0]}`
          : `${selected.length} plots`
        : 'Inspect',
      icon: 'inspector',
      on: drawer === 'inspector' || selected.length > 0,
      go: () => useUi.setState({ drawer: 'inspector' }),
    },
    {
      label: 'Optimize',
      icon: 'optimize',
      on: drawer === 'optimizer',
      go: () => useUi.setState({ drawer: 'optimizer' }),
    },
    {
      label: 'Export',
      icon: 'download',
      on: drawer === 'export',
      go: () => useUi.setState({ drawer: 'export' }),
    },
  ];
  return (
    <nav
      aria-label="Drawing tools"
      className="flex shrink-0 border-t border-line bg-surface md:hidden"
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
    >
      {items.map((i) => (
        <button
          key={i.icon}
          type="button"
          aria-pressed={i.on}
          onClick={i.go}
          className={cx(
            'flex h-14 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 text-[12px]',
            i.on ? 'font-semibold text-action-ink' : 'text-ink',
          )}
        >
          <Icon name={i.icon} size={20} />
          <span className="max-w-full truncate px-0.5">{i.label}</span>
        </button>
      ))}
    </nav>
  );
}

/** Marks houses for review the moment their plot stops existing, and clears the mark when it comes back. */
function useHouseReview(ready: boolean) {
  useEffect(() => {
    if (!ready) return;
    const check = () => {
      const d = useDerived.getState();
      if (!d.layout || d.params !== useProject.getState().params) return;
      const s = useScenarios.getState();
      const list = activeHouses(s);
      const next = reconcileHouses(list, d.layout);
      if (next !== list) s.setHouses(next);
    };
    check();
    return useDerived.subscribe(check);
  }, [ready]);
}

function HouseLayer({ id }: { id: string }) {
  const houses = useHouses();
  const meta = useWorkspace((s) => s.meta);
  const layout = useDerived((s) => s.layout);
  const name = useProject((s) => s.params.site.projectName);
  const [missing, setMissing] = useState(false);
  const house = houses.find((h) => h.id === id);
  const alone = meta?.type === 'house';
  const view = (new URLSearchParams(window.location.search).get('view') ?? undefined) as
    | HouseViewName
    | undefined;
  useEffect(() => {
    if (house) return;
    const n = /^sample_(\d+)$/.exec(id);
    if (!n || meta) return setMissing(true);
    let live = true;
    import('@/features/landing/sample').then(async (m) => {
      const plot = m.sampleLayout().plots.find((p) => p.no === Number(n[1]));
      const h = plot && (await m.sampleHouse(plot).catch(() => null));
      if (!live) return;
      if (h) useScenarios.getState().putHouse(h);
      else setMissing(true);
    });
    return () => {
      live = false;
    };
  }, [house, id, meta]);
  if (!house)
    return (
      <div className="flex h-full items-center justify-center bg-ground p-6">
        {missing ? (
          <Empty
            icon="home"
            title="This house is not here"
            action={
              <LinkButton to={window.location.pathname.replace(/\/house\/.*$/, '')}>
                Back to the plan
              </LinkButton>
            }
          >
            It may have been deleted, or it belongs to another scenario of this project.
          </Empty>
        ) : (
          <p role="status">Opening the house…</p>
        )}
      </div>
    );
  return (
    <Suspense fallback={<div className="skeleton h-full" role="status" aria-label="Opening the house" />}>
      <HouseStudio
        house={house}
        onSave={(h) => useScenarios.getState().putHouse(h)}
        layout={alone ? null : layout}
        view={view === 'plan' || view === '3d' || view === 'walk' ? view : undefined}
        crumb={
          alone
            ? { label: 'Projects', back: 'All projects' }
            : {
                label: `${name}${house.link ? `, plot ${house.link.plotNo}` : ''}`,
                back: house.link ? `Back to plot ${house.link.plotNo}` : 'Back to the plan',
              }
        }
        onExit={() => {
          if (alone) return navigate('/projects');
          useUi.setState({ tab: 'studio', selected: house.link && !house.review ? [house.link.plotNo] : [] });
          closeHouse();
        }}
        onRemove={
          alone
            ? undefined
            : () => {
                useScenarios.getState().removeHouse(house.id);
                closeHouse();
              }
        }
      />
    </Suspense>
  );
}

export function Workspace({ projectId }: { projectId?: string }) {
  const [ready, setReady] = useState<'loading' | 'ok' | 'missing' | 'failed'>('loading');
  const [why, setWhy] = useState('');
  const route = useRoute();
  const mobile = useMobile();
  const tab = useUi((s) => s.tab);
  const focus = useUi((s) => s.focus);
  const kind = useWorkspace((s) => s.meta?.type);
  const houses = useHouses();
  const first = useRef(new URLSearchParams(window.location.search));
  const house =
    (route.name === 'workspace' || route.name === 'scratch') && route.house
      ? route.house
      : ready === 'ok' && projectId && kind === 'house'
        ? houses[0]?.id
        : undefined;
  useShortcuts(!house && ready === 'ok');
  useHouseReview(ready === 'ok');
  useEffect(() => {
    let stopA = () => {};
    let stopB = () => {};
    let alive = true;
    const sample = !projectId && first.current.get('sample') === '1';
    setReady('loading');
    useUi.setState({
      tab: projectId ? 'overview' : 'studio',
      panel: 'site',
      selected: [],
      highlight: null,
      drawer: 'none',
      focus: false,
      multi: false,
      tool: 'select',
    });
    (projectId ? hydrateProject(projectId) : hydrateScratch(sample).then(() => true))
      .then((ok) => {
        if (!alive) return;
        if (!ok) return setReady('missing');
        stopA = startDeriving();
        stopB = startAutosave();
        const no = Number(first.current.get('plot'));
        if (no) useUi.setState({ selected: [no], locate: { no, at: Date.now() } });
        setReady('ok');
      })
      .catch((e) => alive && (setWhy(e instanceof Error ? e.message : String(e)), setReady('failed')));
    return () => {
      alive = false;
      stopA();
      stopB();
    };
  }, [projectId]);
  if (ready === 'missing' || ready === 'failed')
    return (
      <div className="flex h-full items-center justify-center bg-ground p-6">
        <Empty
          icon="alert"
          title={ready === 'missing' ? 'Project not found' : 'The project could not be opened'}
          action={<LinkButton to="/projects">Back to projects</LinkButton>}
        >
          {ready === 'missing'
            ? 'It may have been deleted, or it was saved in another browser.'
            : `${why}. Nothing was changed. Check your connection and open it again.`}
        </Empty>
      </div>
    );
  if (ready === 'ok' && kind === 'house' && projectId)
    return (
      <div className="h-full">
        {house ? (
          <HouseLayer id={house} />
        ) : (
          <Empty icon="home" title="This project has no house">
            Its house could not be read. The stored record was kept.
          </Empty>
        )}
        <Toast />
      </div>
    );
  const side = !mobile && !focus && (tab === 'studio' || tab === '3d' || tab === 'financials');
  return (
    <>
      {/* The plan stays mounted under a house, so its camera and selection are there on return. */}
      <div className="flex h-full flex-col overflow-hidden bg-ground" inert={!!house}>
        <a
          href="#view"
          onClick={(e) => (e.preventDefault(), document.getElementById('view')?.focus())}
          className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-surface focus:p-3"
        >
          Skip to the view
        </a>
        <TopBar />
        {!focus && <TabBar />}
        <div className="flex min-h-0 flex-1">
          {side && <LeftRail />}
          <main id="view" tabIndex={-1} className="relative min-w-0 flex-1 outline-none">
            {(tab === 'studio' || tab === '3d') && (
              <h1 className="sr-only">{tab === 'studio' ? 'Plan' : '3D view'}</h1>
            )}
            {ready === 'ok' ? (
              <CurrentView />
            ) : (
              <div className="skeleton h-full" role="status" aria-label="Opening the project" />
            )}
          </main>
        </div>
        {(tab === 'studio' || tab === '3d') && <MobileBar />}
      </div>
      {house && ready === 'ok' && (
        <div className="fixed inset-0 z-30">
          <HouseLayer id={house} />
        </div>
      )}
      {!house && <DrawerHost />}
      {!house && <CommandPalette />}
      <Toast />
    </>
  );
}
