// One open house. Undo here is separate from the site's undo, and one gesture is one step.
import { create } from 'zustand';
import type { HouseUnits } from '@/house/drawing';
import type { Job } from '@/house/run';
import { rearrangeHouse, solveHouse } from '@/house/run';
import { carryDecor, pieceAt, type Piece } from '@/house/furniture/arrange';
import type { EditResult } from '@/house/edit';
import type { Remedy } from '@/house/generate';
import type { HouseBrief, HousePlan, HouseRecord, HouseSite, Limits } from '@/house/types';

export type View = 'plan' | '3d' | 'walk' | 'compare';
export type Panel = 'brief' | 'options' | 'rooms' | 'furnish';
export type Mode3 = 'cutaway' | 'exploded' | 'top' | 'site';
/** Inside walls in 3D: full height, cut at waist height, or only their footprint. */
export type Walls3 = 'up' | 'cut' | 'low';
type Sel = { level: number; id: string } | null;

type State = {
  house: HouseRecord | null;
  past: HouseRecord[];
  future: HouseRecord[];
  save: (h: HouseRecord) => void;
  view: View;
  panel: Panel;
  mode: Mode3;
  walls: Walls3;
  hour: 'day' | 'evening';
  /** The plan that shows where you are, beside 3D views. */
  mini: 'off' | 'small' | 'half';
  piece: Piece | null;
  floor: number;
  sel: Sel;
  units: HouseUnits;
  busy: null | 'solve' | 'rearrange';
  problem: { text: string; remedies: Remedy[] } | null;
  note: string | null;
  stale: boolean;
  open: (h: HouseRecord, save: (h: HouseRecord) => void, view?: View) => void;
  set: (p: Partial<State>) => void;
  commit: (p: Partial<HouseRecord>, opts?: { version?: string }) => void;
  undo: () => void;
  redo: () => void;
  brief: (p: { brief?: HouseBrief; site?: HouseSite; limits?: Limits }) => void;
  solve: () => Promise<void>;
  rearrange: () => Promise<void>;
  cancel: () => void;
  edit: (r: EditResult) => boolean;
  choose: (p: HousePlan) => void;
};

let job: Job<unknown> | null = null;
const unitsKey = 'landplan:house-units';
const savedUnits = (): HouseUnits => {
  try {
    return localStorage.getItem(unitsKey) === 'm' ? 'm' : 'ft';
  } catch {
    return 'ft';
  }
};

/** The selected room stays selected across undo and redo when it still exists. */
const keep = (h: HouseRecord, sel: { level: number; id: string } | null) =>
  sel && h.plan?.floors[sel.level]?.rooms.some((r) => r.id === sel.id) ? sel : null;

const keepPiece = (h: HouseRecord, p: Piece | null) => (p && h.plan && pieceAt(h.plan, p) ? p : null);

export const useHouse = create<State>()((set, get) => ({
  house: null,
  past: [],
  future: [],
  save: () => undefined,
  view: 'plan',
  panel: 'brief',
  mode: 'cutaway',
  walls: 'up',
  hour: 'day',
  mini: 'small',
  piece: null,
  floor: 0,
  sel: null,
  units: savedUnits(),
  busy: null,
  problem: null,
  note: null,
  stale: false,
  open: (house, save, view) => {
    job?.cancel();
    set({
      house,
      save,
      past: [],
      future: [],
      sel: null,
      piece: null,
      floor: 0,
      busy: null,
      problem: null,
      note: null,
      stale: false,
      view: view ?? 'plan',
      panel: house.plan ? (house.revision <= 1 && house.options.length > 1 ? 'options' : 'rooms') : 'brief',
      mode: 'cutaway',
    });
  },
  set: (p) => {
    if (p.units) {
      try {
        localStorage.setItem(unitsKey, p.units);
      } catch {
        /* private mode */
      }
    }
    set(p);
  },
  commit: (p, opts) => {
    const { house: h, past, save } = get();
    if (!h) return;
    const at = new Date().toISOString();
    const history =
      opts?.version && h.plan
        ? [
            ...h.history,
            { revision: h.revision, at, note: opts.version, site: h.site, plan: h.plan, link: h.link },
          ].slice(-12)
        : h.history;
    const next: HouseRecord = { ...h, ...p, history, revision: h.revision + 1, updatedAt: at };
    set({ house: next, past: [...past, h].slice(-80), future: [], note: null });
    save(next);
  },
  undo: () => {
    const { house, past, future, save } = get();
    const prev = past.at(-1);
    if (!house || !prev) return;
    // Revisions only move forward, so a saved copy is never mistaken for an older one.
    const next = { ...prev, revision: house.revision + 1, updatedAt: new Date().toISOString() };
    set({
      house: next,
      past: past.slice(0, -1),
      future: [house, ...future],
      problem: null,
      note: null,
      sel: keep(next, get().sel),
      piece: keepPiece(next, get().piece),
    });
    save(next);
  },
  redo: () => {
    const { house, past, future, save } = get();
    if (!house || !future[0]) return;
    const next = { ...future[0], revision: house.revision + 1, updatedAt: new Date().toISOString() };
    set({
      house: next,
      past: [...past, house],
      future: future.slice(1),
      problem: null,
      note: null,
      sel: keep(next, get().sel),
      piece: keepPiece(next, get().piece),
    });
    save(next);
  },
  brief: (p) => {
    get().commit(p);
    set({ stale: true, problem: null });
  },
  solve: async () => {
    const h = get().house;
    if (!h) return;
    job?.cancel();
    const seed = (h.plan?.seed ?? 6) + 1 + get().past.length;
    const j = solveHouse(h.site, h.brief, h.limits, seed);
    job = j;
    set({ busy: 'solve', problem: null, note: null });
    try {
      const r = await j.done;
      if (job !== j) return;
      if (r.error || !r.options.length) {
        set({
          busy: null,
          problem: { text: r.error ?? 'No plan met every requirement.', remedies: r.remedies },
        });
        return;
      }
      const options = r.options.map((o) => carryDecor(get().house?.plan, o));
      get().commit({ options, plan: options[0] }, { version: 'Before new options' });
      set({
        busy: null,
        stale: false,
        panel: 'options',
        sel: null,
        floor: 0,
        note: r.left.length ? `Left out because it did not fit: ${r.left.join(', ')}.` : null,
      });
    } catch (e) {
      if (job !== j) return;
      set({
        busy: null,
        problem:
          (e as Error).message === 'cancelled'
            ? null
            : { text: `The planner stopped: ${(e as Error).message}`, remedies: [] },
      });
    } finally {
      if (job === j) job = null;
    }
  },
  rearrange: async () => {
    const h = get().house;
    if (!h?.plan) return;
    job?.cancel();
    const j = rearrangeHouse(h.plan, h, Date.now() % 100000);
    job = j;
    set({ busy: 'rearrange', note: null });
    try {
      const r = await j.done;
      if (job !== j) return;
      set({ busy: null });
      if (r.ok) {
        get().commit(
          { plan: carryDecor(h.plan, r.plan, true) },
          { version: 'Before rearranging unlocked rooms' },
        );
        set({ note: 'Unlocked rooms rearranged. Locked rooms did not move.' });
      } else set({ note: r.reason });
    } catch {
      if (job === j) set({ busy: null });
    } finally {
      if (job === j) job = null;
    }
  },
  cancel: () => {
    job?.cancel();
    job = null;
    set({ busy: null, note: 'Stopped. Your plan is unchanged.' });
  },
  edit: (r) => {
    if (!r.ok) {
      set({ note: r.reason });
      return false;
    }
    get().commit({ plan: r.plan });
    const w = r.issues.find((i) => i.level === 'warn');
    if (w) set({ note: w.message });
    return true;
  },
  choose: (p) => {
    if (get().house?.plan?.id === p.id) return;
    // The look follows you from plan to plan; each plan keeps its own furniture.
    const style = get().house?.plan?.decor?.style;
    const plan = style ? { ...p, decor: { ...p.decor, style } } : p;
    get().commit({ plan }, { version: `Before switching to ${p.title}` });
    set({ sel: null, piece: null });
  },
}));
