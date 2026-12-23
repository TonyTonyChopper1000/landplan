// Small drawings of the real plan for project cards. Drawn once per saved change, then kept in this browser.
import { get, set } from 'idb-keyval';
import { useEffect, useRef, useState } from 'react';
import { floorDrawing } from '@/house/drawing';
import type { HousePlan, HouseRecord, HouseSite } from '@/house/types';
import { generate } from '@/engine/layout';
import type { Layout } from '@/engine/types';
import { PlanItems } from '@/features/house/PlanItems';
import { PlanFigure } from '@/features/landing/PlanFigure';
import { Icon } from '@/components/ui/Icon';
import { cx } from '@/components/ui/controls';
import { loadProject } from './repo';
import type { ProjectMeta } from './types';

export function HouseFigure({
  plan,
  site,
  level = 0,
  className,
  label,
}: {
  plan: HousePlan;
  site: HouseSite;
  level?: number;
  className?: string;
  label?: string;
}) {
  const p = Math.max(site.width, site.depth) * 0.04;
  return (
    <svg
      viewBox={`${-p} ${-site.depth - p} ${site.width + 2 * p} ${site.depth + 2 * p}`}
      className={className}
      role="img"
      aria-label={label ?? 'Floor plan'}
    >
      <PlanItems items={floorDrawing(plan, site, level, { units: 'ft', labels: false, dimensions: false })} />
    </svg>
  );
}

type Art = { layout: Layout } | { house: HouseRecord } | 'none';
let queue: Promise<unknown> = Promise.resolve();
/** One at a time, so a long list never blocks scrolling. */
const inTurn = <T,>(f: () => Promise<T>) => {
  const r = queue.then(() => new Promise((ok) => setTimeout(ok, 16))).then(f);
  queue = r.catch(() => undefined);
  return r;
};

export function ProjectThumb({ meta, className }: { meta: ProjectMeta; className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [html, setHtml] = useState<string | null>(null);
  const [art, setArt] = useState<Art | null>(null);
  const key = `landplan:thumb:${meta.id}`;
  useEffect(() => {
    let live = true;
    setHtml(null);
    setArt(null);
    const run = async () => {
      const kept = (await get(key).catch(() => undefined)) as { at: string; html: string } | undefined;
      if (!live) return;
      if (kept?.at === meta.updatedAt) return setHtml(kept.html);
      const next = await inTurn(async (): Promise<Art> => {
        const b = live ? await loadProject(meta.id) : null;
        const s = b?.scenarios.find((x) => x.id === b.activeId) ?? b?.scenarios[0];
        if (!s) return 'none';
        if (meta.type !== 'house') return { layout: generate(s.params) };
        return s.houses?.[0]?.plan ? { house: s.houses[0] } : 'none';
      }).catch((): Art => 'none');
      if (live) setArt(next);
    };
    const el = box.current;
    if (!el) return;
    const io = new IntersectionObserver((e) => {
      if (!e.some((x) => x.isIntersecting)) return;
      io.disconnect();
      void run();
    });
    io.observe(el);
    return () => {
      live = false;
      io.disconnect();
    };
  }, [key, meta.id, meta.updatedAt, meta.type]);
  useEffect(() => {
    if (!art || art === 'none' || !box.current) return;
    const svg = box.current.querySelector('svg');
    if (svg) void set(key, { at: meta.updatedAt, html: svg.outerHTML }).catch(() => undefined);
  }, [art, key, meta.updatedAt]);
  const fit = 'h-full w-full';
  return (
    <div
      ref={box}
      aria-hidden
      className={cx('drawing-ground overflow-hidden', !html && !art && 'skeleton', className)}
    >
      {html ? (
        <div className={fit} dangerouslySetInnerHTML={{ __html: html }} />
      ) : art === 'none' ? (
        <div className="flex h-full items-center justify-center text-muted">
          <Icon name={meta.type === 'house' ? 'home' : 'site'} size={30} />
        </div>
      ) : art && 'layout' in art ? (
        <PlanFigure layout={art.layout} className={fit} />
      ) : art ? (
        <HouseFigure plan={art.house.plan!} site={art.house.site} className={fit} />
      ) : null}
    </div>
  );
}
