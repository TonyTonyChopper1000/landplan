import * as Comlink from 'comlink';
import { regenerateUnlocked, type EditCtx, type EditResult } from './edit';
import { generateHouse, type GenerateResult } from './generate';
import type { HouseBrief, HousePlan, HouseSite, Limits } from './types';

const api = {
  generate: (
    site: HouseSite,
    brief: HouseBrief,
    limits: Limits,
    seed: number,
    tries?: number,
  ): GenerateResult => generateHouse(site, brief, limits, seed, tries),
  rearrange: (plan: HousePlan, ctx: EditCtx, seed: number): EditResult => regenerateUnlocked(plan, ctx, seed),
};
export type HouseApi = typeof api;
Comlink.expose(api);
