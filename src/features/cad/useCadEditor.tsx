// CAD controller for the Studio plan: tools, snapping, typed input, grips and box selection.
// Entities are stored in params.cad through the project store, so every edit saves and undoes.
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Pt } from '@/engine/geometry';
import type { Layout } from '@/engine/types';
import {
  angleOf,
  boxSelect,
  cadId,
  dimOffset,
  dist,
  distanceTo,
  emptyCad,
  findSnap,
  grips,
  mirrorAcross,
  moveBy,
  moveGrip,
  ortho,
  parsePoint,
  rectangle,
  rotateAbout,
  snapSources,
  type CadDoc,
  type CadEntity,
  type Snap,
  type SnapSources,
} from '@/engine/cad';
import { undo, redo, useProject } from '@/state/project';
import { ALIASES, say, useCad, type CadTool } from './store';
import { CadSvg } from './CadSvg';

const TRANSFORM: CadTool[] = ['move', 'copy', 'rotate', 'mirror'];
const PICK_PX = 9;
const SNAP_PX = 11;

export function useCadDoc(): CadDoc {
  const cad = useProject((s) => s.params.cad);
  return useMemo(() => cad ?? emptyCad(), [cad]);
}

export function setEntities(f: (es: CadEntity[]) => CadEntity[]) {
  useProject.getState().update((p) => {
    const cad = p.cad ?? emptyCad();
    return { ...p, cad: { ...cad, entities: f(cad.entities) } };
  });
}

/** Layout geometry you can snap to: parcel and open-space corners and edges, plot corners, road centrelines. */
function layoutSnaps(layout: Layout): SnapSources {
  const points: Pt[] = [];
  const segments: [Pt, Pt][] = [];
  const ring = (r: Pt[]) => {
    points.push(...r);
    for (let i = 0; i < r.length; i++) segments.push([r[i], r[(i + 1) % r.length]]);
  };
  ring(layout.parcel);
  for (const p of layout.plots) for (const r of p.region) ring(r);
  for (const o of layout.open) for (const r of o.region) ring(r);
  for (const r of layout.roadRuns) {
    points.push(r.a, r.b);
    segments.push([r.a, r.b]);
  }
  return { points, segments, centers: [] };
}

type Args = {
  /** False for read-only plans (Compare): drawings show, but no input is captured. */
  enabled: boolean;
  layout: Layout;
  scale: number;
  toWorld: (x: number, y: number) => Pt;
  local: (e: React.PointerEvent | React.MouseEvent) => { x: number; y: number };
  pan: { start: (e: React.PointerEvent) => void; move: (e: React.PointerEvent) => boolean; end: () => boolean };
};

export function useCadEditor({ enabled, layout, scale, toWorld, local, pan }: Args) {
  const on = useCad((s) => s.on) && enabled;
  const tool = useCad((s) => s.tool);
  const pts = useCad((s) => s.pts);
  const selected = useCad((s) => s.selected);
  const orthoOn = useCad((s) => s.ortho);
  const snapOn = useCad((s) => s.snap);
  const snapKinds = useCad((s) => s.snaps);
  const doc = useCadDoc();
  const [cursor, setCursor] = useState<Pt | null>(null);
  const [snap, setSnap] = useState<Snap | null>(null);
  const [box, setBox] = useState<{ a: Pt; b: Pt } | null>(null);
  const [shift, setShift] = useState(false);
  const gather = useRef(false);
  const panning = useRef(false);
  const space = useRef(false);
  const grip = useRef<{ id: string; i: number } | null>(null);
  const down = useRef<{ x: number; y: number; w: Pt } | null>(null);

  const layers = useMemo(() => new Map(doc.layers.map((l) => [l.id, l])), [doc.layers]);
  const visible = useMemo(() => doc.entities.filter((e) => layers.get(e.layer)?.visible !== false), [doc.entities, layers]);
  const editable = useMemo(() => visible.filter((e) => !layers.get(e.layer)?.locked), [visible, layers]);
  const baseSnaps = useMemo(() => layoutSnaps(layout), [layout]);
  const sources = useMemo(() => {
    const s = snapSources(visible, baseSnaps);
    return s;
  }, [visible, baseSnaps]);
  const theta = layout.theta;
  const last = pts.length ? pts[pts.length - 1] : null;

  /** Resolve the cursor into the point a click would pick: object snap first, then ortho. */
  const resolve = useCallback(
    (w: Pt): { p: Pt; s: Snap | null } => {
      const s = snapOn ? findSnap(sources, w, SNAP_PX / scale, last, new Set(snapKinds)) : null;
      if (s && s.kind !== 'near') return { p: s.p, s };
      const useOrtho = orthoOn !== shift && last && tool !== 'select';
      const p = useOrtho ? ortho(last!, w, theta) : s?.p ?? w;
      return { p, s: useOrtho ? null : s };
    },
    [snapOn, sources, scale, last, snapKinds, orthoOn, shift, tool, theta],
  );

  const finish = useCallback((msg?: string) => {
    gather.current = false;
    useCad.setState({ pts: [], tool: 'select', input: '' });
    if (msg) say(msg);
  }, []);

  const add = useCallback((es: CadEntity[]) => setEntities((all) => [...all, ...es]), []);
  const layerFor = useCallback((kind: CadEntity['kind']) => {
    const cur = useCad.getState().layer;
    if (kind === 'dim' && layers.has('dims') && !layers.get('dims')!.locked) return 'dims';
    return layers.has(cur) ? cur : doc.layers[0]?.id ?? 'notes';
  }, [layers, doc.layers]);

  const startTool = useCallback(
    (t: CadTool) => {
      const hasSel = useCad.getState().selected.length > 0;
      gather.current = TRANSFORM.includes(t) && !hasSel;
      useCad.setState({ tool: t, pts: [], input: '' });
    },
    [],
  );

  const transformSelection = useCallback(
    (f: (e: CadEntity) => CadEntity, keep: boolean) => {
      const ids = new Set(useCad.getState().selected);
      if (keep) {
        const copies = doc.entities.filter((e) => ids.has(e.id)).map((e) => ({ ...f(e), id: cadId() }));
        add(copies);
        return copies.map((c) => c.id);
      }
      setEntities((all) => all.map((e) => (ids.has(e.id) ? f(e) : e)));
      return [...ids];
    },
    [doc.entities, add],
  );

  /** A point was picked (click or typed) for the running command. */
  const pick = useCallback(
    (p: Pt) => {
      const st = useCad.getState();
      const P = st.pts;
      switch (st.tool) {
        case 'line':
          if (P.length) add([{ id: cadId(), layer: layerFor('line'), kind: 'line', a: P[P.length - 1], b: p }]);
          useCad.setState({ pts: [p] });
          return;
        case 'pline':
          if (P.length >= 2 && dist(p, P[0]) < 1e-6) {
            add([{ id: cadId(), layer: layerFor('poly'), kind: 'poly', pts: P, closed: true }]);
            return finish(`Closed polyline, ${P.length} corners.`);
          }
          useCad.setState({ pts: [...P, p] });
          return;
        case 'rect':
          if (!P.length) return useCad.setState({ pts: [p] });
          add([{ id: cadId(), layer: layerFor('poly'), kind: 'poly', pts: rectangle(P[0], p, theta), closed: true }]);
          return useCad.setState({ pts: [] });
        case 'circle':
          if (!P.length) return useCad.setState({ pts: [p] });
          add([{ id: cadId(), layer: layerFor('circle'), kind: 'circle', c: P[0], r: Math.max(0.01, dist(P[0], p)) }]);
          return useCad.setState({ pts: [] });
        case 'text':
          if (!P.length) useCad.setState({ pts: [p] });
          return;
        case 'dim':
          if (P.length < 2) return useCad.setState({ pts: [...P, p] });
          add([{ id: cadId(), layer: layerFor('dim'), kind: 'dim', a: P[0], b: P[1], off: dimOffset(P[0], P[1], p) }]);
          return useCad.setState({ pts: [] });
        case 'move':
        case 'copy': {
          if (!P.length) return useCad.setState({ pts: [p] });
          const d = { x: p.x - P[0].x, y: p.y - P[0].y };
          if (st.tool === 'move') {
            transformSelection((e) => moveBy(e, d), false);
            return finish('Moved.');
          }
          transformSelection((e) => moveBy(e, d), true);
          say('Copied. Pick another point or press Enter.');
          return;
        }
        case 'rotate':
          if (!P.length) return useCad.setState({ pts: [p] });
          transformSelection((e) => rotateAbout(e, P[0], angleOf(P[0], p)), false);
          return finish(`Rotated ${angleOf(P[0], p).toFixed(1)}°.`);
        case 'mirror': {
          if (!P.length) return useCad.setState({ pts: [p] });
          const ids = transformSelection((e) => mirrorAcross(e, P[0], p), true);
          useCad.setState({ selected: ids });
          return finish('Mirrored (original kept).');
        }
        default:
          return;
      }
    },
    [add, layerFor, theta, finish, transformSelection],
  );

  const erase = useCallback(() => {
    const ids = new Set(useCad.getState().selected);
    if (!ids.size) return say('Nothing selected to erase.');
    setEntities((all) => all.filter((e) => !ids.has(e.id)));
    useCad.setState({ selected: [] });
    say(`Erased ${ids.size} object${ids.size > 1 ? 's' : ''}.`);
  }, []);

  /** Enter on the command line. */
  const submit = useCallback(
    (raw: string) => {
      const st = useCad.getState();
      const text = raw.trim();
      useCad.setState({ input: '' });
      if (!text) {
        // Enter with nothing typed: finish or continue the running command.
        if (gather.current) {
          if (!st.selected.length) return say('Select at least one object first.');
          gather.current = false;
          return useCad.setState({ pts: [] });
        }
        if (st.tool === 'pline' && st.pts.length >= 2) {
          add([{ id: cadId(), layer: layerFor('poly'), kind: 'poly', pts: st.pts, closed: false }]);
          return finish(`Polyline, ${st.pts.length} points.`);
        }
        if (st.tool !== 'select') return finish();
        return;
      }
      const up = text.toUpperCase();
      if (st.tool === 'text' && st.pts.length === 1) {
        add([{ id: cadId(), layer: layerFor('text'), kind: 'text', p: st.pts[0], text, h: Math.max(0.5, Math.round((14 / scale) * 2) / 2), rot: theta }]);
        return useCad.setState({ pts: [] });
      }
      if (st.tool === 'pline' && up === 'C') {
        if (st.pts.length < 3) return say('A closed polyline needs at least 3 points.');
        add([{ id: cadId(), layer: layerFor('poly'), kind: 'poly', pts: st.pts, closed: true }]);
        return finish(`Closed polyline, ${st.pts.length} corners.`);
      }
      const num = /^-?\d+(\.\d+)?$/.test(text) ? Number(text) : null;
      if (st.tool === 'circle' && st.pts.length === 1 && num !== null) {
        add([{ id: cadId(), layer: layerFor('circle'), kind: 'circle', c: st.pts[0], r: Math.abs(num) }]);
        return useCad.setState({ pts: [] });
      }
      if (st.tool === 'rotate' && st.pts.length === 1 && num !== null && !gather.current) {
        transformSelection((e) => rotateAbout(e, st.pts[0], num), false);
        return finish(`Rotated ${num}°.`);
      }
      // Rectangle "@width,depth" is measured along the layout grid, so it lines up with the plots.
      const wd = /^@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)$/.exec(text);
      if (st.tool === 'rect' && st.pts.length === 1 && wd) {
        const a = (theta * Math.PI) / 180;
        const w = Number(wd[1]);
        const d = Number(wd[2]);
        return pick({ x: st.pts[0].x + w * Math.cos(a) - d * Math.sin(a), y: st.pts[0].y + w * Math.sin(a) + d * Math.cos(a) });
      }
      const alias = ALIASES[up];
      if (alias && !parsePoint(text, null, null)) {
        if (alias === 'erase') return erase();
        if (alias === 'undo') return undo();
        if (alias === 'redo') return redo();
        if (alias === 'close') return;
        startTool(alias);
        return say(`${alias.toUpperCase()}`);
      }
      if (st.tool === 'select' || gather.current) return say(`Unknown command: ${text}`);
      const lastPt = st.pts.length ? st.pts[st.pts.length - 1] : null;
      const p = parsePoint(text, lastPt, cursor ? resolve(cursor).p : null);
      if (!p) return say(`Not a point: ${text}. Try 12.5, @10,0 or @30<90.`);
      pick(p);
    },
    [add, layerFor, finish, scale, theta, transformSelection, pick, erase, startTool, cursor, resolve],
  );

  // Keyboard: while CAD is on, typing goes to the command line before the layout shortcuts see it.
  useEffect(() => {
    if (!on) return;
    const k = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest('input, textarea, select, [contenteditable=true]') && !t.closest('[data-cad-input]')) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const st = useCad.getState();
      if (e.key === 'Shift') return setShift(true);
      if (e.key === ' ' && !st.input) {
        space.current = true;
        e.preventDefault();
        return;
      }
      let used = true;
      if (e.key === 'Escape') {
        if (st.tool === 'select' && !st.pts.length) useCad.setState({ selected: [], input: '' });
        finish();
      } else if (e.key === 'Enter') submit(st.input);
      else if (e.key === 'Backspace') {
        if (st.input) useCad.setState({ input: st.input.slice(0, -1) });
        else if (st.pts.length && st.tool === 'pline') useCad.setState({ pts: st.pts.slice(0, -1) });
        else if (st.tool === 'select') erase();
      } else if (e.key === 'Delete') erase();
      else if (e.key === 'F8') useCad.setState({ ortho: !st.ortho });
      else if (e.key === 'F3') useCad.setState({ snap: !st.snap });
      else if (e.key.length === 1 && /[\w@<.,\- ]/.test(e.key)) useCad.setState({ input: st.input + e.key });
      else used = false;
      if (used) {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    };
    const ku = (e: KeyboardEvent) => {
      if (e.key === 'Shift') setShift(false);
      if (e.key === ' ') space.current = false;
    };
    window.addEventListener('keydown', k, true);
    window.addEventListener('keyup', ku, true);
    return () => {
      window.removeEventListener('keydown', k, true);
      window.removeEventListener('keyup', ku, true);
    };
  }, [on, submit, finish, erase]);

  // Leaving CAD mode clears the running command.
  useEffect(() => {
    if (!on && enabled) {
      setCursor(null);
      setSnap(null);
      useCad.setState({ pts: [], tool: 'select', input: '' });
    }
  }, [on, enabled]);

  const hit = useCallback(
    (w: Pt): CadEntity | null => {
      let best: CadEntity | null = null;
      let bd = PICK_PX / scale;
      for (const e of editable) {
        const d = distanceTo(e, w);
        if (d <= bd) {
          bd = d;
          best = e;
        }
      }
      return best;
    },
    [editable, scale],
  );

  const onDown = (e: React.PointerEvent) => {
    const l = local(e);
    const w = toWorld(l.x, l.y);
    if (e.button === 1 || e.button === 2 || space.current) {
      panning.current = true;
      pan.start(e);
      return;
    }
    if (e.button !== 0) return;
    const st = useCad.getState();
    if (st.tool === 'select' || gather.current) {
      // Grip editing on selected objects.
      if (!gather.current)
        for (const id of st.selected) {
          const ent = doc.entities.find((x) => x.id === id);
          if (!ent || layers.get(ent.layer)?.locked) continue;
          const i = grips(ent).findIndex((g) => dist(g, w) <= PICK_PX / scale);
          if (i >= 0) {
            grip.current = { id, i };
            (e.target as Element).setPointerCapture?.(e.pointerId);
            return;
          }
        }
      down.current = { x: l.x, y: l.y, w };
      (e.target as Element).setPointerCapture?.(e.pointerId);
      return;
    }
    pick(resolve(w).p);
  };

  const onMove = (e: React.PointerEvent) => {
    const l = local(e);
    const w = toWorld(l.x, l.y);
    if (panning.current) {
      pan.move(e);
      return;
    }
    setCursor(w);
    const r = resolve(w);
    setSnap(r.s);
    if (grip.current) {
      const g = grip.current;
      setEntities((all) => all.map((x) => (x.id === g.id ? moveGrip(x, g.i, r.p) : x)));
      return;
    }
    if (down.current && Math.hypot(l.x - down.current.x, l.y - down.current.y) > 4) setBox({ a: down.current.w, b: w });
  };

  const onUp = (e: React.PointerEvent) => {
    if (panning.current) {
      panning.current = false;
      pan.end();
      return;
    }
    if (grip.current) {
      grip.current = null;
      return;
    }
    const d = down.current;
    down.current = null;
    if (!d) return;
    const st = useCad.getState();
    const additive = e.shiftKey || gather.current;
    if (box) {
      const ids = boxSelect(editable, box.a, box.b, box.b.x < box.a.x);
      useCad.setState({ selected: additive ? Array.from(new Set([...st.selected, ...ids])) : ids });
      setBox(null);
      return;
    }
    const h = hit(d.w);
    if (!h) {
      if (!additive) useCad.setState({ selected: [] });
      return;
    }
    const has = st.selected.includes(h.id);
    useCad.setState({ selected: additive ? (has ? st.selected.filter((x) => x !== h.id) : [...st.selected, h.id]) : [h.id] });
  };

  const svg: ReactNode = on ? (
    <CadSvg doc={doc} scale={scale} selected={selected} tool={tool} pts={pts} cursor={cursor ? resolve(cursor).p : null} snap={snap} box={box} theta={theta} gathering={gather.current} live />
  ) : (
    // Drawings stay visible (read-only) when CAD mode is off.
    <CadSvg doc={doc} scale={scale} selected={[]} tool="select" pts={[]} cursor={null} snap={null} box={null} theta={theta} gathering={false} live={false} />
  );

  return { on, onDown, onMove, onUp, svg, startTool, erase, submit, cursorWorld: cursor };
}
