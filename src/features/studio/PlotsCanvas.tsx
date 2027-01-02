import { useEffect, useRef } from 'react';
import type { Layout } from '@/engine/types';
import type { View } from './usePanZoom';
import { useUi } from '@/state/ui';
import { bandColor } from './style';

/** Canvas renderer used above ~600 plots; SVG stays for overlays. */
export function PlotsCanvas({
  layout,
  view,
  w,
  h,
  sheet,
}: {
  layout: Layout;
  view: View;
  w: number;
  h: number;
  /** Drawn as line work, for CAD. */ sheet: boolean;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const theme = useUi((s) => s.theme);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const dpr = window.devicePixelRatio || 1;
    c.width = w * dpr;
    c.height = h * dpr;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    const css = getComputedStyle(c);
    const resolve = (v: string) => css.getPropertyValue(v.slice(4, -1)).trim() || '#888';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    // The same hatch as the SVG drawing, for plots mortgaged to the authority.
    const tile = document.createElement('canvas');
    tile.width = tile.height = 7;
    const t = tile.getContext('2d');
    if (t) {
      t.strokeStyle = resolve('var(--mortgage)');
      t.globalAlpha = 0.7;
      for (const o of [-7, 0, 7]) {
        t.moveTo(o - 1, 8);
        t.lineTo(o + 8, -1);
      }
      t.stroke();
    }
    const hatch = ctx.createPattern(tile, 'repeat');
    const ink = resolve('var(--ink)');
    ctx.lineWidth = 0.7;
    for (const p of layout.plots) {
      const col = resolve(bandColor(p));
      ctx.beginPath();
      for (const ring of p.region) {
        ring.forEach((q, i) => {
          const x = q.x * view.s + view.tx;
          const y = -q.y * view.s + view.ty;
          if (i) ctx.lineTo(x, y);
          else ctx.moveTo(x, y);
        });
        ctx.closePath();
      }
      ctx.globalAlpha = sheet ? 0.12 : 0.52;
      ctx.fillStyle = col;
      ctx.fill('evenodd');
      if (p.mortgaged && hatch) {
        ctx.globalAlpha = 1;
        ctx.fillStyle = hatch;
        ctx.fill('evenodd');
      }
      ctx.globalAlpha = 0.5;
      ctx.strokeStyle = ink;
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }, [layout, view, w, h, theme, sheet]);
  return (
    <canvas
      ref={ref}
      className="pointer-events-none absolute inset-0"
      style={{ width: w, height: h }}
      aria-hidden
    />
  );
}
