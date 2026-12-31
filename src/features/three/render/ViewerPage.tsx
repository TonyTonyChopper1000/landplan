// The buyer's page: /view/:projectId. Read-only: there is nothing here that edits.
import { lazy, Suspense, useCallback, useEffect, useState, type ReactNode } from 'react';
import { Button, Empty } from '@/components/ui/controls';
import { Icon } from '@/components/ui/Icon';
import { generate } from '@/engine/layout';
import type { Layout } from '@/engine/types';
import { loadProject } from '@/features/projects/repo';
import { Mark, ThemeButton } from '@/features/projects/PageChrome';
import { TYPE_INFO, type ProjectDetails, type ProjectType } from '@/features/projects/types';
import type { HouseRecord } from '@/house/types';

const RenderView = lazy(() => import('./RenderView'));
const PublicHouse = lazy(() => import('@/features/house/PublicHouse'));

type Loaded = { name: string; details: Partial<ProjectDetails>; id?: string; houses: HouseRecord[] } & (
  | { type: ProjectType; layout: Layout }
  | { type: 'house'; layout: null }
);

export function ViewerPage({ id }: { id: string }) {
  const [state, setState] = useState<Loaded | null | 'missing' | 'failed'>(null);
  const [inside, setInside] = useState<HouseRecord | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let alive = true;
    setState(null);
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
