import { applyGo105 } from '@/engine/defaults';
import { applyPatch } from '@/lib/patch';
import { shareUrl } from '@/lib/share';
import type { ParamPatch } from '@/engine/checks';
import { useProject } from './project';
import { toast, useUi } from './ui';
import { startOptimizer } from './optimizer';

export function regenerate() {
  useUi.setState((s) => ({ genKey: s.genKey + 1 }));
}
export function optimize() {
  void startOptimizer();
}
export function go105() {
  useProject.getState().update(applyGo105);
  regenerate();
  toast('GO 105 standards applied: splays, 9 + 1 split, 50 m² / 6 m, 15% mortgage');
}
export function rotateGrid(delta: number) {
  useProject
    .getState()
    .update((p) => ({ ...p, grid: { ...p.grid, theta: (((p.grid.theta + delta) % 90) + 90) % 90 } }));
}
export function applyFix(patch: ParamPatch, label: string) {
  useProject.getState().update((p) => applyPatch(p, patch));
  toast(`Applied: ${label}`);
}
export async function copyText(text: string, done: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    toast(done);
    return true;
  } catch {
    toast('Your browser blocked copying. Select the link and copy it yourself');
    return false;
  }
}
export const copyShare = () => copyText(shareUrl(useProject.getState().params), 'Layout link copied');
export function toggleTheme() {
  useUi.setState((s) => ({ theme: s.theme === 'dark' ? 'light' : 'dark' }));
}
