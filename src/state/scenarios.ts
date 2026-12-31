import { create } from 'zustand';
import { defaultParams } from '@/engine/defaults';
import type { Params } from '@/engine/types';
import { houseId } from '@/house/link';
import type { HouseRecord } from '@/house/types';
import { useProject } from './project';

/** `houses` sit beside the land parameters, never inside them, so the engine, undo and share links do not see interiors. */
export type Scenario = {
  id: string;
  name: string;
  params: Params;
  updatedAt: number;
  houses?: HouseRecord[];
  unreadable?: unknown[];
};

type ScenarioState = {
  projectId: string;
  scenarios: Scenario[];
  activeId: string;
  compare: [string, string];
  saveActive: () => void;
  switchTo: (id: string) => void;
  duplicate: (id?: string) => string;
  rename: (id: string, name: string) => void;
  remove: (id: string) => void;
  setCompare: (a: string, b: string) => void;
  putHouse: (h: HouseRecord) => void;
  removeHouse: (id: string) => void;
  setHouses: (list: HouseRecord[]) => void;
  hydrate: (s: Pick<ScenarioState, 'projectId' | 'scenarios' | 'activeId' | 'compare'>) => void;
};

let n = 0;
export const newId = (prefix = 's') => `${prefix}${Date.now().toString(36)}${(n++).toString(36)}`;

const first: Scenario = { id: 'base', name: 'Base case', params: defaultParams(), updatedAt: Date.now() };

export const useScenarios = create<ScenarioState>()((set, get) => ({
  projectId: 'default',
  scenarios: [first],
  activeId: 'base',
  compare: ['base', 'base'],
  saveActive: () => {
    const params = useProject.getState().params;
    set((s) => ({
      scenarios: s.scenarios.map((x) => (x.id === s.activeId ? { ...x, params, updatedAt: Date.now() } : x)),
    }));
  },
  switchTo: (id) => {
    get().saveActive();
    const target = get().scenarios.find((x) => x.id === id);
    if (!target) return;
    set({ activeId: id });
    useProject.getState().replace(target.params);
    useProject.temporal.getState().clear();
  },
  duplicate: (id) => {
    get().saveActive();
    const src = get().scenarios.find((x) => x.id === (id ?? get().activeId));
    if (!src) return '';
    const id2 = newId();
    // Copied houses get their own ids, so editing one scenario never touches the other.
    const houses = src.houses?.map((h) => ({
      ...h,
      id: houseId(),
      link: h.link && { ...h.link, scenarioId: id2 },
    }));
    const copy: Scenario = {
      id: id2,
      name: `${src.name} (copy)`,
      params: src.params,
      updatedAt: Date.now(),
      ...(houses ? { houses } : {}),
    };
    set((s) => ({ scenarios: [...s.scenarios, copy], compare: [s.activeId, copy.id] }));
    return copy.id;
  },
  rename: (id, name) =>
    set((s) => ({ scenarios: s.scenarios.map((x) => (x.id === id ? { ...x, name } : x)) })),
  remove: (id) => {
    const s = get();
    if (s.scenarios.length <= 1) return;
    const rest = s.scenarios.filter((x) => x.id !== id);
    if (id === s.activeId) {
      set({ scenarios: rest, activeId: rest[0].id });
      useProject.getState().replace(rest[0].params);
    } else set({ scenarios: rest });
    set((st) => ({ compare: st.compare.map((c) => (c === id ? st.activeId : c)) as [string, string] }));
  },
  setCompare: (a, b) => set({ compare: [a, b] }),
  putHouse: (h) => {
    const list = activeHouses(get());
    get().setHouses(
      list.some((x) => x.id === h.id) ? list.map((x) => (x.id === h.id ? h : x)) : [...list, h],
    );
  },
  removeHouse: (id) => get().setHouses(activeHouses(get()).filter((x) => x.id !== id)),
  setHouses: (houses) =>
    set((s) => ({
      scenarios: s.scenarios.map((x) => (x.id === s.activeId ? { ...x, houses, updatedAt: Date.now() } : x)),
    })),
  hydrate: (s) => set(s),
}));

const NONE: HouseRecord[] = [];
export const activeHouses = (s: Pick<ScenarioState, 'scenarios' | 'activeId'>): HouseRecord[] =>
  s.scenarios.find((x) => x.id === s.activeId)?.houses ?? NONE;
export const useHouses = () => useScenarios(activeHouses);
