import { create } from 'zustand';
import type { Highlight } from '@/engine/checks';
import type { Units } from '@/lib/format';

export type Tab =
  | 'overview'
  | 'studio'
  | '3d'
  | 'schedule'
  | 'feasibility'
  | 'financials'
  | 'regulations'
  | 'compare';
export const TABS: Tab[] = [
  'overview',
  'studio',
  '3d',
  'schedule',
  'feasibility',
  'financials',
  'regulations',
  'compare',
];
export type PanelId = 'site' | 'constraints' | 'plots' | 'roads' | 'open' | 'built' | 'money';
export type Tool = 'select' | 'lasso' | 'parcel' | 'lake' | 'nala' | 'ht' | 'rail' | 'heritage';

type UiState = {
  tab: Tab;
  panel: PanelId | null;
  theme: 'dark' | 'light';
  units: Units;
  tool: Tool;
  hover: number | null;
  selected: number[];
  highlight: { checkId: string; h: Highlight } | null;
  genKey: number;
  drawer: 'none' | 'optimizer' | 'assistant' | 'export' | 'inspector' | 'params';
  palette: boolean;
  /** Hide everything but the drawing. */
  focus: boolean;
  /** Keep the inspector open with nothing selected. */
  pinned: boolean;
  settings: boolean;
  /** Touch: each tap adds to or removes from the selection. */
  multi: boolean;
  /** Ask the plan to bring a plot into view. */
  locate: { no: number; at: number } | null;
  mapTrace: boolean;
  toast: string | null;
  set: (p: Partial<UiState>) => void;
};

/** Light on a first visit; afterwards whatever was chosen. index.html applies the same rule before first paint. */
const THEME_KEY = 'landplan:theme';
function initialTheme(): 'dark' | 'light' {
  try {
    return localStorage.getItem(THEME_KEY) === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

export const useUi = create<UiState>()((set) => ({
  tab: 'studio',
  panel: 'site',
  theme: initialTheme(),
  units: 'sqyd',
  tool: 'select',
  hover: null,
  selected: [],
  highlight: null,
  genKey: 0,
  drawer: 'none',
  palette: false,
  focus: false,
  pinned: false,
  settings: true,
  multi: false,
  locate: null,
  mapTrace: false,
  toast: null,
  set: (p) => set(p),
}));

useUi.subscribe((s, p) => {
  if (s.theme === p.theme) return;
  try {
    localStorage.setItem(THEME_KEY, s.theme);
  } catch {
    /* private mode */
  }
});

export const ui = () => useUi.getState();
export function toast(msg: string) {
  useUi.setState({ toast: msg });
  window.setTimeout(() => {
    if (useUi.getState().toast === msg) useUi.setState({ toast: null });
  }, 4000);
}
