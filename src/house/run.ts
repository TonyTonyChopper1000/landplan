// Runs the house solver off the main thread. Each job has its own worker, so cancelling really stops the work.
import * as Comlink from 'comlink';
import type { EditCtx, EditResult } from './edit';
import type { GenerateResult } from './generate';
import type { HouseBrief, HousePlan, HouseSite, Limits } from './types';
import type { HouseApi } from './worker';

export type Job<T> = { done: Promise<T>; cancel: () => void };

function job<T>(run: (api: Comlink.Remote<HouseApi>) => Promise<T>): Job<T> {
  const w = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
  let stop: (e: Error) => void = () => undefined;
  const done = new Promise<T>((ok, no) => {
    stop = no;
    w.onerror = (e) => no(new Error(e.message || 'The house solver could not start.'));
    run(Comlink.wrap<HouseApi>(w)).then(ok, no);
  }).finally(() => w.terminate());
  return {
    done,
    cancel: () => {
      w.terminate();
      stop(new Error('cancelled'));
    },
  };
}

export const solveHouse = (
  site: HouseSite,
  brief: HouseBrief,
  limits: Limits,
  seed: number,
  tries?: number,
): Job<GenerateResult> => job((a) => a.generate(site, brief, limits, seed, tries) as Promise<GenerateResult>);
export const rearrangeHouse = (plan: HousePlan, ctx: EditCtx, seed: number): Job<EditResult> =>
  job((a) => a.rearrange(plan, ctx, seed) as Promise<EditResult>);
