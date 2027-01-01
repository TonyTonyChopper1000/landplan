import { get, set } from 'idb-keyval';
import { useProject } from './project';
import { useScenarios, type Scenario } from './scenarios';
import { useUi } from './ui';
import { useDerived } from './derived';
import { useWorkspace } from './workspace';
import { readHash, writeHash, decodeParams, encodeParams } from '@/lib/share';
import { detectBackend, loadProject, saveProject } from '@/features/projects/repo';
import {
  summarize,
  type ProjectMeta,
  type ProjectKind,
  type ProjectSummary,
} from '@/features/projects/types';
import type { Params } from '@/engine/types';
import { readHouses } from '@/house/pack';
import { houseSummary, sampleParams } from './sample';

type Saved = {
  scenarios: { id: string; name: string; p: string; updatedAt: number; houses?: unknown[] }[];
  activeId: string;
  compare: [string, string];
};
const SCRATCH = 'landplan:project:default';
/** The homepage sample opens in its own scratch slot, so it never replaces work already in the scratch studio. */
const SAMPLE = 'landplan:project:sample';
let slot = SCRATCH;
const PREFS = 'landplan:prefs';

export async function hydratePrefs() {
  try {
    const prefs = (await get(PREFS)) as
      | { theme?: 'dark' | 'light'; units?: 'm2' | 'sqyd' | 'acre' }
      | undefined;
    // The browser's own copy (localStorage) wins: it is what the page was painted with.
    if (prefs)
      useUi.setState({
        ...(prefs.theme && !localStorage.getItem('landplan:theme') ? { theme: prefs.theme } : {}),
        ...(prefs.units ? { units: prefs.units } : {}),
      });
  } catch {
    /* ignore */
  }
}

/** Open a saved project (Neon or browser). Returns false when it doesn't exist. */
export async function hydrateProject(id: string): Promise<boolean> {
  await hydratePrefs();
  const backend = await detectBackend();
  const b = await loadProject(id);
  if (!b || !b.scenarios.length) return false;
  // Scenarios always carry the project's saved type (older projects predate params.site.projectType).
  const scenarios: Scenario[] = b.scenarios.map((s) => ({
    ...s,
    params: withProjectType(s.params, b.meta.type),
  }));
  useScenarios.getState().hydrate({
    projectId: id,
    scenarios,
    activeId: b.activeId || scenarios[0].id,
    compare: [b.activeId || scenarios[0].id, scenarios[1]?.id ?? scenarios[0].id],
  });
  useProject.getState().replace(scenarios.find((s) => s.id === (b.activeId || scenarios[0].id))!.params);
  useProject.temporal.getState().clear();
  useWorkspace.setState({ meta: b.meta, backend, saving: 'idle', error: null });
  return true;
}

/** Scratch studio ('/studio' or a share link): the single-browser workspace from v1. */
export async function hydrateScratch(sample = false): Promise<void> {
  await hydratePrefs();
  slot = sample ? SAMPLE : SCRATCH;
  if (sample) {
    const p = sampleParams();
    useScenarios.getState().hydrate({
      projectId: 'sample',
      scenarios: [{ id: 'base', name: 'Sample', params: p, updatedAt: Date.now() }],
      activeId: 'base',
      compare: ['base', 'base'],
    });
    useProject.getState().replace(p);
  }
  useWorkspace.setState({ meta: null, backend: 'browser' });
  try {
    const saved = (await get(slot)) as Saved | undefined;
    if (saved?.scenarios?.length) {
      const scenarios = saved.scenarios
        .map((s) => ({
          id: s.id,
          name: s.name,
          params: decodeParams(s.p),
          updatedAt: s.updatedAt,
          ...readHouses(s),
        }))
        .filter((s) => !!s.params) as Scenario[];
      if (scenarios.length) {
        const activeId = scenarios.some((s) => s.id === saved.activeId) ? saved.activeId : scenarios[0].id;
        useScenarios
          .getState()
          .hydrate({ projectId: 'default', scenarios, activeId, compare: saved.compare });
        useProject.getState().replace(scenarios.find((s) => s.id === activeId)!.params);
      }
    }
  } catch {
    /* IndexedDB unavailable */
  }
  const fromHash = readHash();
  if (fromHash && !sample) useProject.getState().replace(fromHash);
  useProject.temporal.getState().clear();
}

export function withProjectType(p: Params, kind: ProjectKind): Params {
  const type = kind === 'house' ? 'villas' : kind;
  return p.site.projectType === type ? p : { ...p, site: { ...p.site, projectType: type } };
}

/**
 * Keep the saved project details in step with the layout parameters they seeded: floors and the
 * clubhouse can change in the workspace after the wizard, and the database copy should say so.
 */
export function syncDetails(meta: ProjectMeta, p: Params): ProjectMeta['details'] {
  const d = meta.details;
  if (meta.type === 'villas') {
    const clubhouse = p.open.social > 0;
    if (d.floors === p.built.floors && d.clubhouse === clubhouse) return d;
    return { ...d, floors: p.built.floors, clubhouse };
  }
  return d;
}

function summary(): ProjectSummary | null {
  const { layout, fin, tally } = useDerived.getState();
  if (!layout || !fin) return null;
  return summarize(layout, fin, tally.failing, new Date().toISOString(), {
    conflict: tally.conflict,
    notChecked: tally.notChecked,
    total: tally.total,
  });
}

let flush: () => Promise<void> = async () => undefined;
export const saveNow = () => flush();

/** Debounced autosave of the open project (or scratch), plus the URL hash and preferences. */
export function startAutosave(): () => void {
  let timer = 0;
  let known = new Set(useScenarios.getState().scenarios.map((s) => s.id));
  const save = async () => {
    useScenarios.getState().saveActive();
    const s = useScenarios.getState();
    writeHash(useProject.getState().params);
    const ws = useWorkspace.getState();
    useWorkspace.setState({ saving: 'saving' });
    try {
      if (ws.meta) {
        const ids = new Set(s.scenarios.map((x) => x.id));
        const removed = [...known].filter((x) => !ids.has(x));
        known = ids;
        const p = useProject.getState().params;
        const meta = {
          ...ws.meta,
          name: (ws.meta.type === 'house' ? '' : p.site.projectName) || ws.meta.name,
          details:
            ws.meta.type === 'house'
              ? {
                  ...ws.meta.details,
                  house: houseSummary(s.scenarios.find((x) => x.id === s.activeId)?.houses?.[0]),
                }
              : syncDetails(ws.meta, p),
          summary: ws.meta.type === 'house' ? null : (summary() ?? ws.meta.summary),
          updatedAt: new Date().toISOString(),
        };
        await saveProject(meta, s.scenarios, s.activeId, removed);
        useWorkspace.setState({ meta });
      } else {
        const data: Saved = {
          scenarios: s.scenarios.map((x) => ({
            id: x.id,
            name: x.name,
            p: encodeParams(x.params),
            updatedAt: x.updatedAt,
            houses: [...(x.houses ?? []), ...(x.unreadable ?? [])],
          })),
          activeId: s.activeId,
          compare: s.compare,
        };
        await set(slot, data);
      }
      useWorkspace.setState({ saving: 'saved', savedAt: Date.now(), error: null });
    } catch (e) {
      useWorkspace.setState({ saving: 'error', error: e instanceof Error ? e.message : String(e) });
    }
  };
  const schedule = (ms = 1200) => {
    window.clearTimeout(timer);
    timer = window.setTimeout(() => {
      timer = 0;
      void save();
    }, ms);
  };
  const u1 = useProject.subscribe((s, p) => s.params !== p.params && schedule());
  const u2 = useScenarios.subscribe((s, p) => {
    const names = (x: typeof s) => x.scenarios.map((y) => y.id + y.name).join('|');
    const houses = s.scenarios.some((y) => y.houses !== p.scenarios.find((z) => z.id === y.id)?.houses);
    if (houses || names(s) !== names(p) || s.activeId !== p.activeId || s.compare !== p.compare)
      schedule(300);
  });
  const u3 = useUi.subscribe((s, p) => {
    if (s.theme !== p.theme || s.units !== p.units)
      set(PREFS, { theme: s.theme, units: s.units }).catch(() => undefined);
  });
  const u4 = useWorkspace.subscribe((s, p) => {
    if (s.meta && p.meta && (s.meta.details !== p.meta.details || s.meta.name !== p.meta.name)) schedule(400);
  });
  const onHide = () => document.visibilityState === 'hidden' && void save();
  document.addEventListener('visibilitychange', onHide);
  // By the time a closing page is hidden it is too late to finish writing, so a waiting edit is saved as it starts to leave.
  const onLeave = () => {
    if (timer) void flush();
  };
  window.addEventListener('beforeunload', onLeave);
  // Retry buttons and leaving a page both save straight away.
  flush = () => (window.clearTimeout(timer), (timer = 0), save());
  return () => {
    window.clearTimeout(timer);
    u1();
    u4();
    u2();
    u3();
    document.removeEventListener('visibilitychange', onHide);
    window.removeEventListener('beforeunload', onLeave);
  };
}
