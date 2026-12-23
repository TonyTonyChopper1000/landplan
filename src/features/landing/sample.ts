// The homepage sample: an ordinary layout plus an ordinary house solved for whichever plot is picked.
import { useEffect, useRef, useState } from 'react';
import { generate } from '@/engine/layout';
import type { Layout, Plot } from '@/engine/types';
import { DEFAULT_LIMITS, defaultBrief } from '@/house/defaults';
import { houseBlocked, newHouse, plotKey, plotSite } from '@/house/link';
import { solveHouse } from '@/house/run';
import type { HouseRecord } from '@/house/types';
import { sampleParams } from '@/state/sample';

export type Stage = 'site' | 'plot' | 'plan' | '3d';
export const SAMPLE_PLOT = 11;
const TRIES = 1600;

let layout: Layout | null = null;
export const sampleLayout = () => (layout ??= generate(sampleParams()));

const solved = new Map<number, HouseRecord>();
/** Same seed and same brief every time, so the homepage and the Studio show the same house. */
export async function sampleHouse(plot: Plot, signal?: AbortSignal): Promise<HouseRecord> {
  const done = solved.get(plot.no);
  if (done) return done;
  const l = sampleLayout();
  const site = plotSite(l, plot);
  const brief = { ...defaultBrief(), bedrooms: 3, bathrooms: 3, utility: true, puja: true };
  const job = solveHouse(site, brief, DEFAULT_LIMITS, 11, TRIES);
  signal?.addEventListener('abort', job.cancel);
  const r = await job.done;
  if (r.error || !r.options[0]) throw new Error(r.error ?? 'No plan fits this plot.');
  const h: HouseRecord = {
    ...newHouse(`House on plot ${plot.no}`, site, {
      plotKey: plotKey(plot),
      plotNo: plot.no,
      scenarioId: 'base',
    }),
    id: `sample_${plot.no}`,
    revision: 1,
    brief,
    plan: r.options[0],
    options: r.options,
  };
  solved.set(plot.no, h);
  return h;
}

export function useSampleHouse(no: number): { house: HouseRecord | null; error: string | null; plot: Plot } {
  const l = sampleLayout();
  const plot = l.plots.find((p) => p.no === no) ?? l.plots[0];
  const [state, setState] = useState<{ no: number; house: HouseRecord | null; error: string | null }>({
    no,
    house: solved.get(no) ?? null,
    error: null,
  });
  const last = useRef<HouseRecord | null>(null);
  useEffect(() => {
    const blocked = houseBlocked(l, plot);
    if (blocked) return setState({ no, house: null, error: blocked });
    const c = new AbortController();
    setState({ no, house: solved.get(no) ?? null, error: null });
    sampleHouse(plot, c.signal).then(
      (house) => !c.signal.aborted && setState({ no, house, error: null }),
      (e: Error) => !c.signal.aborted && setState({ no, house: null, error: e.message }),
    );
    return () => c.abort();
  }, [no, plot, l]);
  if (state.house) last.current = state.house;
  return { house: state.no === no ? state.house : null, error: state.no === no ? state.error : null, plot };
}

const KEY = 'landplan:hero';
export type HeroMemory = { plot: number; stage: Stage; played: boolean };
export function recall(): HeroMemory {
  try {
    const m = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as HeroMemory | null;
    if (m && ['site', 'plot', 'plan', '3d'].includes(m.stage)) return m;
  } catch {
    /* fall through */
  }
  return { plot: SAMPLE_PLOT, stage: '3d', played: false };
}
export function remember(m: HeroMemory) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(m));
  } catch {
    /* private mode */
  }
}

export { hasWebGL } from '@/lib/webgl';
