// The buyer's page: /view/:projectId, and /view/demo-plots|villas|farm|apartments. Read-only: there is nothing here that edits.
import { lazy, Suspense, useCallback, useEffect, useState, type ReactNode } from 'react';
import { Button, Empty } from '@/components/ui/controls';
import { Icon } from '@/components/ui/Icon';
import { generate } from '@/engine/layout';
import { mulberry32 } from '@/engine/prng';
import type { Layout, PlotStatus } from '@/engine/types';
import { loadProject } from '@/features/projects/repo';
import { Mark, ThemeButton } from '@/features/projects/PageChrome';
import {
  defaultDetails,
  paramsFor,
  TYPE_INFO,
  type ProjectDetails,
  type ProjectType,
} from '@/features/projects/types';
import type { HouseRecord } from '@/house/types';

const RenderView = lazy(() => import('./RenderView'));
const PublicHouse = lazy(() => import('@/features/house/PublicHouse'));

type Loaded = { name: string; details: Partial<ProjectDetails>; id?: string; houses: HouseRecord[] } & (
  | { type: ProjectType; layout: Layout }
  | { type: 'house'; layout: null }
);

const DEMO_NAMES: Record<ProjectType, string> = {
  plots: 'Kothwalguda Greens',
  villas: 'Aranya Villas',
  farm: 'Mango Meadows Farms',
  apartments: 'Skyline Heights',
};

function demo(type: ProjectType, lake = false): Loaded {
  const details: ProjectDetails = {
    ...defaultDetails(type),
    village: type === 'farm' ? 'Chevella' : 'Shankarpally',
    location: 'Rangareddy',
    surveyNos: '112/A, 113, 114/1',
  };
  const params0 = paramsFor(type, DEMO_NAMES[type], details);
  // Optional lake (demo-*-lake): an irregular pond in the north-east, so the 3D shows water from the layout.
  const params = lake
    ? {
        ...params0,
        constraints: [
          {
            id: 'demo-lake',
            kind: 'lake' as const,
            lakeHa: 0.45,
            pts: Array.from({ length: 18 }, (_, i) => {
              const a = (i / 18) * Math.PI * 2;
              const r = 38 + 7 * Math.sin(a * 3 + 0.6) + 4 * Math.cos(a * 5);
              return { x: 95 + Math.cos(a) * r * 1.25, y: 40 + Math.sin(a) * r * 0.85 };
            }),
          },
        ],
      }
    : params0;
  const layout0 = generate(params);
  // Sprinkle a believable sales state so status colours mean something.
  const r = mulberry32(5);
  const inventory: Record<number, { status?: PlotStatus }> = {};
  for (const p of layout0.plots) {
    const x = r();
    if (x < 0.22) inventory[p.no] = { status: 'Sold' };
    else if (x < 0.32) inventory[p.no] = { status: 'Booked' };
    else if (x < 0.36) inventory[p.no] = { status: 'Held' };
  }
  const layout = generate({ ...params, inventory });
  return { layout, type, name: DEMO_NAMES[type], details, houses: [] };
}

export function ViewerPage({ id }: { id: string }) {
  const [state, setState] = useState<Loaded | null | 'missing' | 'failed'>(null);
  const [inside, setInside] = useState<HouseRecord | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let alive = true;
    setState(null);
    const m = /^demo-(plots|villas|farm|apartments)(-lake)?$/.exec(id);
    if (m) {
      setState(demo(m[1] as ProjectType, !!m[2]));
      return;
    }
    loadProject(id, 'public')
      .then((b) => {
        if (!alive) return;
        const sc = b?.scenarios.find((s) => s.id === b.activeId) ?? b?.scenarios[0];
        if (!b || !sc) return setState('missing');
        const base = { name: b.meta.name, details: b.meta.details, id: b.meta.id, houses: sc.houses ?? [] };
        setState(
          b.meta.type === 'house'
            ? { ...base, type: 'house', layout: null }
            : { ...base, type: b.meta.type, layout: generate(sc.params) },
        );
      })
      .catch(() => alive && setState('failed'));
    return () => {
      alive = false;
    };
  }, [id, attempt]);
  const loaded = state && typeof state === 'object' ? state : null;
  useEffect(() => {
    if (loaded) document.title = `${loaded.name} in 3D`;
  }, [loaded]);
  const header = useCallback(
    (actions: ReactNode) => {
      const d = loaded?.details ?? {};
      const brand = /^#[0-9a-f]{6}$/i.test(d.brandColour ?? '') ? d.brandColour : undefined;
      const sub = loaded
        ? [
            loaded.type === 'house' ? 'House plan' : TYPE_INFO[loaded.type].title,
            d.village || d.location,
            loaded.type === 'house' ? '' : d.authority,
          ]
            .filter(Boolean)
            .join(', ')
        : '';
      return (
        <header className="flex min-h-14 shrink-0 items-center gap-3 border-b border-line bg-surface px-3 py-2 sm:px-4">
          {brand ? (
            <span className="h-8 w-8 shrink-0 rounded" style={{ background: brand }} aria-hidden />
          ) : (
            <Mark size={28} />
          )}
          <div className="min-w-0 flex-1">
            <h1 className="truncate font-display text-[18px] leading-tight font-semibold">{loaded?.name}</h1>
            <p className="truncate text-[13px] text-muted">{sub}</p>
          </div>
          {actions}
          <ThemeButton />
        </header>
      );
    },
    [loaded],
  );
  if (state === 'missing' || state === 'failed')
    return (
      <main className="flex h-dvh items-center justify-center bg-ground p-6">
        <Empty
          icon="alert"
          title={
            state === 'missing' ? 'This link does not open a project' : 'The project could not be loaded'
          }
          action={
            state === 'failed' ? (
              <Button variant="primary" onClick={() => setAttempt(attempt + 1)}>
                Try again
              </Button>
            ) : undefined
          }
        >
          {state === 'missing'
            ? 'It may have been deleted, or it was saved only in the browser of the person who sent it. Ask them for a new link.'
            : 'Check your connection and try again.'}
        </Empty>
      </main>
    );
  const wait = <div className="skeleton h-full" role="status" aria-label="Loading the project" />;
  if (!loaded) return <main className="h-dvh">{wait}</main>;
  const shown = inside ?? (loaded.type === 'house' ? loaded.houses[0] : null);
  return (
    <main className="h-dvh bg-ground">
      <Suspense fallback={wait}>
        {loaded.type === 'house' && !shown ? (
          <div className="flex h-full flex-col">
            {header(null)}
            <div className="flex flex-1 items-center justify-center p-6">
              <Empty icon="lock" title="This house plan is private">
                The owner has not included it in buyer links.
              </Empty>
            </div>
          </div>
        ) : shown ? (
          <PublicHouse
            house={shown}
            layout={loaded.layout}
            header={header(
              inside && (
                <Button variant="outline" onClick={() => setInside(null)}>
                  <Icon name="back" /> <span className="max-sm:sr-only">Back to the site</span>
                </Button>
              ),
            )}
          />
        ) : (
          loaded.layout && (
            <RenderView
              layout={loaded.layout}
              type={loaded.type}
              name={loaded.name}
              details={loaded.details}
              projectId={loaded.id ?? id}
              houses={loaded.houses}
              onOpenHouse={setInside}
              header={header}
              publicView
            />
          )
        )}
      </Suspense>
    </main>
  );
}
