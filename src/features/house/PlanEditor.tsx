import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { IconButton } from '@/components/ui/controls';
import { FT } from '@/engine/geometry';
import { floorDrawing, len } from '@/house/drawing';
import { clearBox, d, openingLine, roomOf, sharedEdge, shell, w, type WallLine } from '@/house/geom';
import { moveOpening, moveWall, type WallRef } from '@/house/edit';
import { movePiece, pieceAt, problemOf, type Arranged, type Piece } from '@/house/furniture/arrange';
import { allFurniture, footOf, isSolid } from '@/house/furniture/place';
import { keep, PieceBar } from './furnish';
import type { HousePlan } from '@/house/types';
import { pathOf, PlanItems } from './PlanItems';
import { useHouse } from './store';

type Drag =
  | { kind: 'wall'; ref: WallRef; at: number }
  | { kind: 'open'; id: string; line: WallLine; at: number }
  | { kind: 'piece'; piece: Piece; dx: number; dy: number; moved: boolean }
  | { kind: 'pan'; x: number; y: number; vx: number; vy: number; moved: boolean };
type Box4 = { x: number; y: number; w: number; h: number };

/** Interior walls with a room on each side, joined where they run on. */
function movable(plan: HousePlan, level: number): WallRef[] {
  const rooms = plan.floors[level].rooms;
  const s = shell(plan);
  const out: WallRef[] = [];
  rooms.forEach((a, i) =>
    rooms.slice(i + 1).forEach((b) => {
      const e = sharedEdge(a.box, b.box);
      if (!e || e.hi - e.lo < 0.4) return;
      if (
        e.axis === 'v'
          ? Math.abs(e.c - s.x0) < 1e-3 || Math.abs(e.c - s.x1) < 1e-3
          : Math.abs(e.c - s.y0) < 1e-3 || Math.abs(e.c - s.y1) < 1e-3
      )
        return;
      out.push({ level, ...e });
    }),
  );
  return out;
}

export function PlanEditor() {
  const { house, floor, sel, units, panel, piece, set, edit } = useHouse();
  const furnishing = panel === 'furnish';
  const plan = house!.plan!;
  const site = house!.site;
  const svg = useRef<SVGSVGElement>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [trial, setTrial] = useState<{ plan: HousePlan; bad: string | null } | null>(null);
  const [carried, setCarried] = useState<Arranged | null>(null);
  const [size, setSize] = useState({ w: 800, h: 600 });
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef(0);
  const pad = 2.6;
  const fit = useCallback((): Box4 => {
    const b = { x0: Math.min(0, plan.footprint.x0 - 1.8), y0: -1.2, x1: site.width, y1: site.depth };
    const bw = b.x1 - b.x0 + pad;
    const bh = b.y1 - b.y0 + pad;
    const r = size.w / size.h;
    const W = Math.max(bw, bh * r);
    const H = W / r;
    return { x: (b.x0 + b.x1) / 2 - W / 2, y: -(b.y0 + b.y1) / 2 - H / 2, w: W, h: H };
  }, [plan.footprint, site.width, site.depth, size]);
  const [view, setView] = useState<Box4 | null>(null);
  const v = view ?? fit();
  useEffect(() => {
    const o = new ResizeObserver(([e]) =>
      setSize({ w: Math.max(80, e.contentRect.width), h: Math.max(80, e.contentRect.height) }),
    );
    if (svg.current) o.observe(svg.current);
    return () => o.disconnect();
  }, []);
  useEffect(() => setView(null), [size, site.width, site.depth]);

  const shown = carried?.plan ?? (trial && !trial.bad ? trial.plan : plan);
  const picked = carried ? carried.piece : piece;
  const items = useMemo(
    () => floorDrawing(shown, site, floor, { units, dimensions: true, labels: true, site: true }),
    [shown, site, floor, units],
  );
  const walls = useMemo(() => movable(plan, floor), [plan, floor]);
  // Rugs first, so what stands on them is picked before them.
  const pieces = useMemo(() => {
    const n = new Map<string, number>();
    return allFurniture(shown, floor)
      .map(({ room: r, p }) => {
        const index = n.get(r.id) ?? 0;
        n.set(r.id, index + 1);
        return { id: `${r.id}|${index}`, room: r.id, index, p, b: footOf(p) };
      })
      .sort((a, b) => Number(isSolid(a.p.k)) - Number(isSolid(b.p.k)));
  }, [shown, floor]);
  const f = plan.floors[floor];
  const S = shell(plan);
  const px = v.w / size.w;
  const at = (e: { clientX: number; clientY: number }) => {
    const r = svg.current!.getBoundingClientRect();
    return {
      x: v.x + ((e.clientX - r.left) / r.width) * v.w,
      y: -(v.y + ((e.clientY - r.top) / r.height) * v.h),
    };
  };
  const snap = (n: number) => {
    const s = units === 'ft' ? FT / 4 : 0.05;
    return Math.round(n / s) * s;
  };
  const zoom = useCallback(
    (k: number, cx?: number, cy?: number) => {
      setView((old) => {
        const o = old ?? fit();
        const W = Math.min(80, Math.max(3, o.w / k));
        const q = W / o.w;
        const x = cx ?? o.x + o.w / 2;
        const y = cy ?? o.y + o.h / 2;
        return { x: x - (x - o.x) * q, y: y - (y - o.y) * q, w: W, h: o.h * q };
      });
    },
    [fit],
  );
  useEffect(() => {
    const el = svg.current!;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const p = at(e);
      zoom(Math.exp(-e.deltaY * 0.0015), p.x, -p.y);
    };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  });

  const move = (e: React.PointerEvent) => {
    if (pointers.current.has(e.pointerId)) pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinch.current) {
        const p = at({ clientX: (a.x + b.x) / 2, clientY: (a.y + b.y) / 2 });
        zoom(dist / pinch.current, p.x, -p.y);
      }
      pinch.current = dist;
      return;
    }
    if (!drag) return;
    const p = at(e);
    if (drag.kind === 'pan') {
      const r = svg.current!.getBoundingClientRect();
      const dx = ((e.clientX - drag.x) / r.width) * v.w;
      const dy = ((e.clientY - drag.y) / r.height) * v.h;
      if (Math.abs(e.clientX - drag.x) + Math.abs(e.clientY - drag.y) > 5) drag.moved = true;
      if (drag.moved) setView({ ...v, x: drag.vx - dx, y: drag.vy - dy });
      return;
    }
    if (drag.kind === 'piece') {
      const q = pieceAt(plan, drag.piece);
      if (!q) return;
      const to = { x: p.x + drag.dx, y: p.y + drag.dy };
      if (!drag.moved && Math.hypot(to.x - q.x, to.y - q.y) < px * 4) return;
      drag.moved = true;
      setCarried(movePiece(plan, drag.piece, to));
      return;
    }
    if (drag.kind === 'wall') {
      const to = snap(drag.ref.axis === 'v' ? p.x : p.y);
      if (to === drag.at) return;
      const r = moveWall(plan, drag.ref, to, house!);
      setDrag({ ...drag, at: to });
      setTrial(r.ok ? { plan: r.plan, bad: null } : { plan: r.plan ?? plan, bad: r.reason });
      return;
    }
    const to = snap(drag.line.axis === 'v' ? p.y : p.x);
    if (to === drag.at) return;
    const r = moveOpening(plan, floor, drag.id, to, house!);
    setDrag({ ...drag, at: to });
    setTrial(r.ok ? { plan: r.plan, bad: null } : { plan: r.plan ?? plan, bad: r.reason });
  };
  const stop = (e: React.PointerEvent) => {
    pointers.current.delete(e.pointerId);
    pinch.current = 0;
    if (!drag) return;
    if (drag.kind === 'wall' && drag.at !== drag.ref.c) edit(moveWall(plan, drag.ref, drag.at, house!));
    if (drag.kind === 'open' && trial) edit(moveOpening(plan, floor, drag.id, drag.at, house!));
    if (drag.kind === 'piece' && carried) keep(carried);
    setCarried(null);
    if (drag.kind === 'pan' && !drag.moved) {
      const p = at(e);
      const r = f.rooms.find((q) => p.x >= q.box.x0 && p.x <= q.box.x1 && p.y >= q.box.y0 && p.y <= q.box.y1);
      set({ sel: r ? { level: floor, id: r.id } : null, piece: null });
    }
    setDrag(null);
    setTrial(null);
  };
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && (setDrag(null), setTrial(null), setCarried(null));
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, []);

  const room = sel && sel.level === floor ? roomOf(shown.floors[floor], sel.id) : null;
  const hit = (13 / size.w) * v.w;
  const line = (l: { axis: 'h' | 'v'; c: number; lo: number; hi: number }) =>
    l.axis === 'v' ? { x1: l.c, x2: l.c, y1: -l.lo, y2: -l.hi } : { x1: l.lo, x2: l.hi, y1: -l.c, y2: -l.c };
  return (
    <div className="drawing-ground relative h-full overflow-hidden">
      <svg
        ref={svg}
        viewBox={`${v.x} ${v.y} ${v.w} ${v.h}`}
        className="h-full w-full touch-none select-none"
        role="img"
        aria-label={`${f.name} plan. Use the room list to select rooms and type exact sizes.`}
        onPointerDown={(e) => {
          pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
          svg.current!.setPointerCapture(e.pointerId);
          if (pointers.current.size > 1) {
            setDrag(null);
            setTrial(null);
            setCarried(null);
            return;
          }
          const el = e.target as SVGElement;
          if (el.dataset.piece) {
            const [id, i] = el.dataset.piece.split('|');
            const q: Piece = { level: floor, room: id, index: Number(i) };
            const o = pieceAt(plan, q)!;
            const p = at(e);
            set({ piece: q, sel: { level: floor, id } });
            return setDrag({ kind: 'piece', piece: q, dx: o.x - p.x, dy: o.y - p.y, moved: false });
          }
          if (el.dataset.wall) {
            const ref = walls[Number(el.dataset.wall)];
            return setDrag({ kind: 'wall', ref, at: ref.c });
          }
          if (el.dataset.open) {
            const o = f.openings.find((q) => q.id === el.dataset.open)!;
            const l = openingLine(f, o, S);
            if (l) return setDrag({ kind: 'open', id: o.id, line: l, at: o.at });
          }
          setDrag({ kind: 'pan', x: e.clientX, y: e.clientY, vx: v.x, vy: v.y, moved: false });
        }}
        onPointerMove={move}
        onPointerUp={stop}
        onPointerCancel={() => (pointers.current.clear(), setDrag(null), setTrial(null), setCarried(null))}
      >
        <PlanItems items={items} />
        {shown.floors[floor].rooms
          .filter((r) => r.locked)
          .map((r) => {
            const c = clearBox(r, shown);
            return (
              <g
                key={r.id}
                transform={`translate(${c.x1 - 0.32} ${-c.y1 + 0.3}) scale(0.017)`}
                fill="none"
                stroke="var(--ink)"
                strokeWidth="2"
                pointerEvents="none"
              >
                <rect x="-8" y="-1" width="16" height="12" rx="2" fill="var(--paper)" />
                <path d="M-5 -1v-4a5 5 0 0 1 10 0v4" />
              </g>
            );
          })}
        {room && (
          <path
            d={pathOf(
              [
                [room.box.x0, room.box.y0],
                [room.box.x1, room.box.y0],
                [room.box.x1, room.box.y1],
                [room.box.x0, room.box.y1],
              ],
              true,
            )}
            fill="none"
            stroke="var(--halo)"
            strokeWidth={px * 6}
            pointerEvents="none"
          />
        )}
        {room && (
          <path
            d={pathOf(
              [
                [room.box.x0, room.box.y0],
                [room.box.x1, room.box.y0],
                [room.box.x1, room.box.y1],
                [room.box.x0, room.box.y1],
              ],
              true,
            )}
            fill="none"
            stroke="var(--action)"
            strokeWidth={px * 3}
            pointerEvents="none"
          />
        )}
        {furnishing &&
          pieces.map((q) => {
            const on = picked?.level === floor && picked.room === q.room && picked.index === q.index;
            const bad = on && problemOf(shown, picked);
            const m = on ? px * 3 : 0;
            return (
              <rect
                key={q.id}
                data-piece={q.id}
                x={q.b.x0 - m}
                y={-q.b.y1 - m}
                width={w(q.b) + m * 2}
                height={d(q.b) + m * 2}
                rx={px * 3}
                fill={on ? 'var(--action)' : 'transparent'}
                fillOpacity={on ? 0.12 : 1}
                stroke={bad ? 'var(--warn)' : on ? 'var(--action)' : 'transparent'}
                strokeWidth={px * 2}
                className="plan-piece cursor-move"
              />
            );
          })}
        {(furnishing ? [] : walls).map((q, i) => (
          <line
            key={i}
            data-wall={i}
            {...line(q)}
            stroke="transparent"
            strokeWidth={hit}
            className={`plan-wall ${q.axis === 'v' ? 'cursor-ew-resize' : 'cursor-ns-resize'}`}
          />
        ))}
        {(furnishing ? [] : f.openings)
          .filter((o) => o.kind !== 'open')
          .map((o) => {
            const l = openingLine(f, o, S);
            if (!l) return null;
            const p = l.axis === 'v' ? { cx: l.c, cy: -o.at } : { cx: o.at, cy: -l.c };
            return (
              <circle
                key={o.id}
                data-open={o.id}
                {...p}
                r={Math.max(px * 6, Math.min(0.16, px * 9))}
                fill="var(--paper)"
                stroke="var(--action)"
                strokeWidth={px * 1.5}
                className="plan-handle cursor-move"
              />
            );
          })}
        {drag?.kind === 'wall' && (
          <g pointerEvents="none">
            <line
              {...line({ ...drag.ref, c: drag.at })}
              stroke={trial?.bad ? 'var(--fail)' : 'var(--action)'}
              strokeWidth={px * 4}
              strokeDasharray={trial?.bad ? `${px * 8} ${px * 5}` : undefined}
            />
          </g>
        )}
      </svg>
      {(drag?.kind === 'wall' || (drag?.kind === 'open' && trial)) && (
        <div
          role="status"
          className={`absolute top-3 left-1/2 max-w-[90%] -translate-x-1/2 rounded bg-surface px-3 py-2 text-[14px] shadow-[var(--shadow-pop)] ${trial?.bad ? 'text-fail-ink' : ''}`}
        >
          {trial?.bad
            ? `${trial.bad} Let go to keep the old position.`
            : drag.kind === 'wall'
              ? `Moved ${len(Math.abs(drag.at - drag.ref.c), units)}. ${sizes(shown, floor, drag.ref, drag.at, units)}`
              : 'Let go to place it here.'}
        </div>
      )}
      {furnishing && <PieceBar plan={shown} className="top-3" />}
      <div className="absolute right-3 bottom-3 flex gap-1 rounded bg-surface p-1 shadow-[var(--shadow-pop)]">
        <IconButton icon="zoomout" label="Zoom out" onClick={() => zoom(1 / 1.3)} />
        <IconButton icon="zoomin" label="Zoom in" onClick={() => zoom(1.3)} />
        <IconButton icon="fit" label="Fit the plan" onClick={() => setView(null)} />
      </div>
    </div>
  );
}

function sizes(p: HousePlan, level: number, ref: WallRef, c: number, u: 'ft' | 'm') {
  return p.floors[level].rooms
    .filter((r) =>
      ref.axis === 'v'
        ? Math.abs(r.box.x0 - c) < 0.01 || Math.abs(r.box.x1 - c) < 0.01
        : Math.abs(r.box.y0 - c) < 0.01 || Math.abs(r.box.y1 - c) < 0.01,
    )
    .filter((r) =>
      ref.axis === 'v' ? r.box.y0 < ref.hi && r.box.y1 > ref.lo : r.box.x0 < ref.hi && r.box.x1 > ref.lo,
    )
    .slice(0, 2)
    .map((r) => `${r.name} ${len(ref.axis === 'v' ? w(clearBox(r, p)) : d(clearBox(r, p)), u)}`)
    .join(', ');
}
