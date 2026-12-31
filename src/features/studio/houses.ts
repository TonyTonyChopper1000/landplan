import type { Plot } from '@/engine/types';
import { newHouse, plotKey, plotSite } from '@/house/link';
import { navigate } from '@/router';
import { useDerived } from '@/state/derived';
import { useScenarios } from '@/state/scenarios';
import { useWorkspace } from '@/state/workspace';

export const workspaceBase = () => {
  const m = useWorkspace.getState().meta;
  return m ? `/projects/${m.id}` : '/studio';
};
/** Keep ?sample=1 so moving between the plan and a house stays in the sample. */
const query = () => (new URLSearchParams(window.location.search).get('sample') ? '?sample=1' : '');
export const openHouse = (id: string) => navigate(`${workspaceBase()}/house/${id}${query()}`);
export const closeHouse = () => navigate(`${workspaceBase()}${query()}`);

export function designHouse(p: Plot) {
  const { layout } = useDerived.getState();
  if (!layout) return;
  const s = useScenarios.getState();
  const h = newHouse(`House on plot ${p.no}`, plotSite(layout, p), {
    plotKey: plotKey(p),
    plotNo: p.no,
    scenarioId: s.activeId,
  });
  s.putHouse(h);
  openHouse(h.id);
}
