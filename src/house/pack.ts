// Houses travel inside the stored scenario JSON under their own optional key. The land engine never sees them,
// share links never carry them, and records written before houses existed load unchanged.
import { z } from 'zod';
import { DEFAULT_LIMITS, defaultBrief } from './defaults';
import type { HouseRecord } from './types';

const num = z.number().finite();
const pt = z.object({ x: num, y: num });
const box = z.object({ x0: num, y0: num, x1: num, y1: num });
const side = z.enum(['front', 'rear', 'left', 'right']);
const room = z.object({
  id: z.string(),
  kind: z.string(),
  name: z.string().max(60),
  box,
  locked: z.boolean().optional(),
  attachedTo: z.string().optional(),
});
const opening = z.object({
  id: z.string(),
  kind: z.enum(['main', 'door', 'open', 'window']),
  a: z.string(),
  b: z.union([z.string(), z.object({ side })]),
  at: num,
  width: num,
  height: num,
  sill: num,
  hinge: z.enum(['lo', 'hi']).optional(),
  swing: z.string().optional(),
  custom: z.boolean().optional(),
});
const placed = z.object({
  k: z.string().max(60),
  x: num,
  y: num,
  rot: num,
  z: num.optional(),
  w: num.optional(),
  d: num.optional(),
});
const decor = z.object({
  style: z.string().max(40).optional(),
  rooms: z.record(z.string(), z.object({ w: num, d: num, items: z.array(placed).max(80) })).optional(),
  floors: z.record(z.string(), z.string().max(40)).optional(),
});
const plan = z.object({
  id: z.string(),
  seed: num,
  topology: z.string(),
  title: z.string(),
  tradeoffs: z.array(z.string()),
  footprint: box,
  floorHeight: num,
  wall: z.object({ ext: num, int: num }),
  floors: z
    .array(
      z.object({
        level: num,
        name: z.string(),
        rooms: z.array(room).max(60),
        openings: z.array(opening).max(200),
      }),
    )
    .max(4),
  decor: decor.optional(),
});
const site = z.object({
  polygon: z.array(pt).min(3),
  width: num,
  depth: num,
  road: z.string(),
  setbacks: z.object({ front: num, rear: num, left: num, right: num }),
  restricted: z.array(z.array(pt)),
  transform: z.object({ x: num, y: num, rot: num }),
  northOffset: num,
});
const link = z.object({ plotKey: z.string(), plotNo: num, scenarioId: z.string() }).nullable();

export const HouseSchema = z.object({
  schema: z.literal(1),
  id: z.string().max(80),
  name: z.string().max(200),
  revision: num,
  link,
  site,
  brief: z.record(z.string(), z.unknown()),
  limits: z.record(z.string(), z.unknown()),
  plan: plan.nullable(),
  options: z.array(plan).max(3),
  review: z.object({ reason: z.string(), at: z.string() }).nullable(),
  history: z
    .array(z.object({ revision: num, at: z.string(), note: z.string(), site, plan: plan.nullable(), link }))
    .max(12),
  shared: z.boolean(),
  estimateRate: num.optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export const HousesSchema = z.array(HouseSchema).max(300);

/** Read houses out of stored JSON. A record this version cannot read is reported, never silently deleted. */
export function readHouses(raw: unknown): { houses: HouseRecord[]; unreadable: unknown[] } {
  const list = raw && typeof raw === 'object' ? (raw as { houses?: unknown }).houses : undefined;
  if (!Array.isArray(list)) return { houses: [], unreadable: [] };
  const houses: HouseRecord[] = [];
  const unreadable: unknown[] = [];
  for (const h of list) {
    const r = HouseSchema.safeParse(h);
    if (r.success)
      houses.push({
        ...(r.data as unknown as HouseRecord),
        brief: { ...defaultBrief(), ...(r.data.brief as object) },
        limits: { ...DEFAULT_LIMITS, ...(r.data.limits as object) },
      });
    else unreadable.push(h);
  }
  return { houses, unreadable };
}

export const withHouses = <T extends object>(
  params: T,
  houses: HouseRecord[] | undefined,
  unreadable: unknown[] = [],
): T =>
  houses?.length || unreadable.length ? { ...params, houses: [...(houses ?? []), ...unreadable] } : params;

/** What a buyer may see: only houses the owner chose to include, without drafts, notes or history. */
export function publicHouses(houses: unknown): unknown[] {
  if (!Array.isArray(houses)) return [];
  return houses
    .filter(
      (h) =>
        h &&
        typeof h === 'object' &&
        (h as HouseRecord).shared === true &&
        (h as HouseRecord).plan &&
        !(h as HouseRecord).review,
    )
    .map((h) => ({ ...(h as HouseRecord), options: [], history: [], estimateRate: undefined }));
}
