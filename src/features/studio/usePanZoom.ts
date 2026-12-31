import { useCallback, useEffect, useRef, useState } from 'react';
import type { Rect } from '@/engine/geometry';

export type View = { s: number; tx: number; ty: number };

/** Pan/zoom with wheel, drag and inertia. World y is up; screen y = −y·s + ty. */
export function usePanZoom(el: React.RefObject<HTMLElement | null>, bounds: Rect | null) {
  const [view, setView] = useState<View>({ s: 1, tx: 0, ty: 0 });
  const v = useRef(view);
  v.current = view;
  const vel = useRef({ x: 0, y: 0 });
  const raf = useRef(0);
  const fitted = useRef(false);
  const touched = useRef(false);
  const box = useRef<{ w: number; h: number } | null>(null);

  const fit = useCallback(() => {
    const node = el.current;
    if (!node || !bounds) return;
    const w = node.clientWidth;
    const h = node.clientHeight;
    const bw = bounds.x1 - bounds.x0 || 1;
    const bh = bounds.y1 - bounds.y0 || 1;
    touched.current = false;
    const m = w < 600 ? 44 : 96;
    const s = Math.min((w - m) / bw, (h - m) / bh);
    setView({
      s,
      tx: w / 2 - ((bounds.x0 + bounds.x1) / 2) * s,
      ty: h / 2 + ((bounds.y0 + bounds.y1) / 2) * s,
    });
  }, [el, bounds]);

  useEffect(() => {
    if (!fitted.current && bounds && el.current?.clientWidth) {
      fitted.current = true;
      fit();
    }
  }, [bounds, fit, el]);

  useEffect(() => {
    const node = el.current;
    if (!node) return;
    const ro = new ResizeObserver(() => {
      if (!fitted.current || !node.clientWidth) return;
      const was = box.current;
      box.current = { w: node.clientWidth, h: node.clientHeight };
      if (!was || !touched.current) return fit();
      // Someone has framed their own view, so keep its centre when a panel opens or the window changes.
      setView((p) => ({
        ...p,
        tx: p.tx + (node.clientWidth - was.w) / 2,
        ty: p.ty + (node.clientHeight - was.h) / 2,
      }));
    });
    ro.observe(node);
    return () => ro.disconnect();
  }, [el, fit]);

  const zoomAt = useCallback((factor: number, cx: number, cy: number) => {
    touched.current = true;
    setView((p) => {
      const s = Math.min(60, Math.max(0.05, p.s * factor));
      const k = s / p.s;
      return { s, tx: cx - (cx - p.tx) * k, ty: cy - (cy - p.ty) * k };
    });
  }, []);

  useEffect(() => {
    const node = el.current;
    if (!node) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = node.getBoundingClientRect();
      zoomAt(Math.exp(-e.deltaY * 0.0015), e.clientX - r.left, e.clientY - r.top);
    };
    node.addEventListener('wheel', onWheel, { passive: false });
    return () => node.removeEventListener('wheel', onWheel);
  }, [el, zoomAt]);

  const drag = useRef<{ x: number; y: number; t: number; moved: boolean } | null>(null);
  const onPanStart = (e: React.PointerEvent) => {
    cancelAnimationFrame(raf.current);
    drag.current = { x: e.clientX, y: e.clientY, t: performance.now(), moved: false };
    vel.current = { x: 0, y: 0 };
  };
  const onPanMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return false;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    if (!d.moved && Math.hypot(dx, dy) < 3) return false;
    d.moved = true;
    touched.current = true;
    const now = performance.now();
    const dt = Math.max(1, now - d.t);
    vel.current = { x: (dx / dt) * 16, y: (dy / dt) * 16 };
    d.x = e.clientX;
    d.y = e.clientY;
    d.t = now;
    setView((p) => ({ ...p, tx: p.tx + dx, ty: p.ty + dy }));
    return true;
  };
  const onPanEnd = () => {
    const moved = drag.current?.moved ?? false;
    drag.current = null;
    if (!moved || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return moved;
    const step = () => {
      vel.current = { x: vel.current.x * 0.92, y: vel.current.y * 0.92 };
      if (Math.hypot(vel.current.x, vel.current.y) < 0.2) return;
      setView((p) => ({ ...p, tx: p.tx + vel.current.x, ty: p.ty + vel.current.y }));
      raf.current = requestAnimationFrame(step);
    };
    raf.current = requestAnimationFrame(step);
    return moved;
  };

  /** Centre a rectangle with room around it. */
  const show = useCallback(
    (r: Rect, share = 0.28) => {
      const node = el.current;
      if (!node?.clientWidth) return;
      const w = node.clientWidth;
      const h = node.clientHeight;
      const s = Math.min((w * share) / (r.x1 - r.x0 || 1), (h * share) / (r.y1 - r.y0 || 1));
      cancelAnimationFrame(raf.current);
      touched.current = true;
      setView({ s, tx: w / 2 - ((r.x0 + r.x1) / 2) * s, ty: h / 2 + ((r.y0 + r.y1) / 2) * s });
    },
    [el],
  );

  // Two fingers zoom about their midpoint.
  const fingers = useRef(new Map<number, { x: number; y: number }>());
  const gap = useRef(0);
  const pinch = {
    down: (e: React.PointerEvent) => {
      if (e.pointerType !== 'touch') return false;
      fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      gap.current = 0;
      if (fingers.current.size > 1) drag.current = null;
      return fingers.current.size > 1;
    },
    move: (e: React.PointerEvent) => {
      if (!fingers.current.has(e.pointerId)) return false;
      fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (fingers.current.size < 2) return false;
      const [a, b] = [...fingers.current.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      const r = el.current!.getBoundingClientRect();
      if (gap.current) zoomAt(d / gap.current, (a.x + b.x) / 2 - r.left, (a.y + b.y) / 2 - r.top);
      gap.current = d;
      return true;
    },
    up: (e: React.PointerEvent) => {
      const was = fingers.current.size > 1;
      fingers.current.delete(e.pointerId);
      gap.current = 0;
      return was;
    },
  };

  const toWorld = useCallback(
    (sx: number, sy: number) => ({
      x: (sx - v.current.tx) / v.current.s,
      y: -(sy - v.current.ty) / v.current.s,
    }),
    [],
  );

  return {
    view,
    setView,
    fit,
    show,
    pinch,
    zoomAt,
    onPanStart,
    onPanMove,
    onPanEnd,
    toWorld,
    dragging: () => !!drag.current?.moved,
  };
}
