import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useDerived } from '@/state/derived';
import { useProject } from '@/state/project';
import { useHouses } from '@/state/scenarios';
import { useUi } from '@/state/ui';
import { bbox, pointInPoly, pointInRegion, polyToPath, regionToPath, type Pt } from '@/engine/geometry';
import type { ConstraintKind, Layout } from '@/engine/types';
import { usePanZoom } from './usePanZoom';
import {
  ConstraintLayer,
  Defs,
  Dimensions,
  HousesLayer,
  LabelsLayer,
  NumbersLayer,
  OpenLayer,
  OutlineLayer,
  ParcelLayer,
  PlotsLayer,
  RoadsLayer,
  TowersLayer,
  TreesLayer,
  regionsOf,
} from './layers';
import { DraftShape, ParcelEditor, finishConstraint } from './editors';
import { Coords, DrawBar, Legend, NorthArrow, ScaleBar, Toolbar } from './Overlays';
import { PlotsCanvas } from './PlotsCanvas';
import { PlotTooltip } from './PlotTooltip';
import { useCadEditor } from '@/features/cad/useCadEditor';
import { CadCommandLine, CadPalette, CadSidePanel } from '@/features/cad/CadPanels';

const CANVAS_THRESHOLD = 600;
/** Buttons lying on the drawing. Presses on them never reach it. */
const onControl = (e: React.SyntheticEvent) => !!(e.target as Element).closest('[data-ui]');
const DRAW_TOOLS = ['lake', 'nala', 'ht', 'rail', 'heritage'];

function hitPlot(layout: Layout, w: Pt): number | null {
  for (const p of layout.plots) {
    const r = p.rect;
    if (Math.hypot(p.centroid.x - w.x, p.centroid.y - w.y) > Math.hypot(r.x1 - r.x0, r.y1 - r.y0)) continue;
    if (pointInRegion(w, p.region)) return p.no;
  }
  return null;
}

export function PlanCanvas({
  layout,
  interactive = true,
  corner,
}: {
  layout: Layout;
  interactive?: boolean;
  /** Sits at the top left of the drawing. */ corner?: ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
  const bounds = useMemo(() => bbox(layout.parcel), [layout.parcel]);
  const pz = usePanZoom(box, bounds);
  const { view } = pz;
  const genKey = useUi((s) => s.genKey);
  const tool = useUi((s) => s.tool);
  const hover = useUi((s) => s.hover);
  const selected = useUi((s) => s.selected);
  const highlight = useUi((s) => s.highlight);
  const constraints = useProject((s) => s.params.constraints);
  const northOffset = useProject((s) => s.params.site.northOffset);
  const origin = useDerived((s) => s.layout?.parcel);
  const [cursor, setCursor] = useState<Pt | null>(null);
  const [screen, setScreen] = useState<{ x: number; y: number } | null>(null);
  const [lasso, setLasso] = useState<Pt[] | null>(null);
  const [draft, setDraft] = useState<Pt[]>([]);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const pressed = useRef(false);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  useEffect(() => setDraft([]), [tool]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setDraft([]);
        setLasso(null);
        useUi.setState({ tool: 'select', highlight: null });
      }
      if (e.key === 'Enter' && DRAW_TOOLS.includes(tool)) finishConstraint(tool as ConstraintKind, draft);
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [tool, draft]);

  const local = useCallback((e: React.PointerEvent | React.MouseEvent) => {
    const r = box.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }, []);

  const cad = useCadEditor({
    enabled: interactive,
    layout,
    scale: view.s,
    toWorld: pz.toWorld,
    local,
    pan: { start: pz.onPanStart, move: pz.onPanMove, end: pz.onPanEnd },
  });

  const houses = useHouses();
  const locate = useUi((s) => s.locate);
  const { show } = pz;
  useEffect(() => {
    if (!locate || !size.w) return;
    const p = layout.plots.find((q) => q.no === locate.no);
    if (!p?.region[0]) return;
    show(bbox(p.region[0]));
    useUi.setState({ locate: null });
  }, [locate, size.w, layout.plots, show]);

  const onDown = (e: React.PointerEvent) => {
    if (onControl(e)) return;
    pressed.current = true;
    if (pz.pinch.down(e)) return setLasso(null);
    if (cad.on) return cad.onDown(e);
    if (!interactive || e.button !== 0) return;
    const l = local(e);
    const w = pz.toWorld(l.x, l.y);
    if (DRAW_TOOLS.includes(tool)) {
      if (tool === 'heritage') finishConstraint('heritage', [w]);
      else setDraft((d) => [...d, w]);
      return;
    }
    if (tool === 'lasso' || e.shiftKey) {
      setLasso([w]);
      (e.target as Element).setPointerCapture?.(e.pointerId);
      return;
    }
    pz.onPanStart(e);
  };
  const onMove = (e: React.PointerEvent) => {
    const l = local(e);
    const w = pz.toWorld(l.x, l.y);
    setCursor(w);
    setScreen(e.pointerType === 'touch' ? null : l);
    if (pz.pinch.move(e)) return;
    if (cad.on) return cad.onMove(e);
    if (lasso) {
      setLasso((ls) => (ls ? [...ls, w] : ls));
      return;
    }
    if (pz.onPanMove(e)) return;
    if (interactive && tool === 'select') {
      const h = hitPlot(layout, w);
      if (h !== hover) useUi.setState({ hover: h });
    }
  };
  const onUp = (e: React.PointerEvent) => {
    if (!pressed.current) return;
    pressed.current = false;
    if (pz.pinch.up(e)) return;
    if (cad.on) return cad.onUp(e);
    if (lasso) {
      const sel =
        lasso.length > 2 ? layout.plots.filter((p) => pointInPoly(p.centroid, lasso)).map((p) => p.no) : [];
      useUi.setState({
        selected: e.altKey
          ? selected.filter((n) => !sel.includes(n))
          : Array.from(new Set([...(e.metaKey || e.ctrlKey ? selected : []), ...sel])),
      });
      setLasso(null);
      return;
    }
    const moved = pz.onPanEnd();
    if (!moved && interactive && tool === 'select') {
      const l = local(e);
      const h = hitPlot(layout, pz.toWorld(l.x, l.y));
      const multi = e.metaKey || e.ctrlKey || useUi.getState().multi;
      useUi.setState({
        selected:
          h === null
            ? multi
              ? selected
              : []
            : multi
              ? selected.includes(h)
                ? selected.filter((n) => n !== h)
                : [...selected, h]
              : [h],
        drawer:
          h !== null && window.innerWidth < 1280 && window.innerWidth >= 768
            ? 'inspector'
            : useUi.getState().drawer,
      });
    }
  };

  const hl = highlight ? regionsOf(layout, highlight.h) : [];
  const hlRuns = highlight?.h.runs ? layout.roadRuns.filter((r) => highlight.h.runs!.includes(r.id)) : [];
  const selRegion = regionsOf(layout, { plots: selected });
  const hovered = hover !== null ? layout.plots.find((p) => p.no === hover) : undefined;
  const useCanvas = layout.plots.length > CANVAS_THRESHOLD;
  const gridPx = (view.s > 3 ? 10 : view.s > 0.9 ? 50 : 100) * view.s;
  const cursorCls = DRAW_TOOLS.includes(tool) || tool === 'lasso' ? 'cursor-crosshair' : 'cursor-default';
  void origin;

  const draw = (
    <div
      ref={box}
      className={`drawing-ground relative h-full min-w-0 flex-1 touch-none overflow-hidden select-none ${cursorCls}`}
      style={{
        // The grid thins out as you zoom away, so it never turns to noise.
        backgroundImage:
          gridPx > 4
            ? 'linear-gradient(var(--grid) 1px, transparent 1px), linear-gradient(90deg, var(--grid) 1px, transparent 1px)'
            : undefined,
        backgroundSize: `${gridPx}px ${gridPx}px`,
        backgroundPosition: `${view.tx}px ${view.ty}px`,
      }}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={(e) => ((pressed.current = false), pz.pinch.up(e), pz.onPanEnd(), setLasso(null))}
      onPointerLeave={() => {
        setCursor(null);
        setScreen(null);
        if (hover !== null) useUi.setState({ hover: null });
      }}
      onDoubleClick={(e) =>
        onControl(e)
          ? undefined
          : cad.on
            ? cad.submit('')
            : DRAW_TOOLS.includes(tool) && finishConstraint(tool as ConstraintKind, draft)
      }
      onContextMenu={(e) => cad.on && e.preventDefault()}
      role="application"
      aria-label={`Site plan with ${layout.plots.length} plots. The Schedule view lists every plot and can show it here.`}
    >
      <svg className="absolute inset-0 h-full w-full" aria-hidden>
        <Defs s={view.s} />
        <g transform={`translate(${view.tx} ${view.ty}) scale(${view.s})`}>
          <ParcelLayer layout={layout} />
          <ConstraintLayer layout={layout} constraints={constraints} />
          <OpenLayer layout={layout} genKey={genKey} />
          <TreesLayer layout={layout} far={view.s < 0.55} />
          <RoadsLayer layout={layout} genKey={genKey} />
        </g>
      </svg>
      {useCanvas && size.w > 0 && (
        <PlotsCanvas layout={layout} view={view} w={size.w} h={size.h} sheet={cad.on} />
      )}
      <svg className="absolute inset-0 h-full w-full" aria-hidden>
        <g transform={`translate(${view.tx} ${view.ty}) scale(${view.s})`}>
          {!useCanvas && <PlotsLayer layout={layout} genKey={genKey} />}
          <OutlineLayer layout={layout} />
          <TowersLayer layout={layout} s={view.s} />
          <HousesLayer houses={houses} />
          <LabelsLayer layout={layout} s={view.s} />
          <NumbersLayer layout={layout} s={view.s} />
          {selRegion.length > 0 && (
            <path
              d={regionToPath(selRegion)}
              fill="none"
              stroke="var(--halo)"
              strokeWidth={7}
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
              pointerEvents="none"
            />
          )}
          {selRegion.length > 0 && (
            <path
              d={regionToPath(selRegion)}
              fill="none"
              stroke="var(--select)"
              strokeWidth={3}
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
              pointerEvents="none"
            />
          )}
          {hl.length > 0 && (
            <path
              className="pulse-outline"
              d={regionToPath(hl)}
              fill="var(--fail)"
              fillOpacity={0.12}
              stroke="var(--fail)"
              strokeWidth={3}
              vectorEffect="non-scaling-stroke"
              pointerEvents="none"
            />
          )}
          {hlRuns.map((r) => (
            <line
              key={r.id}
              className="pulse-outline"
              x1={r.a.x}
              y1={-r.a.y}
              x2={r.b.x}
              y2={-r.b.y}
              stroke="var(--fail)"
              vectorEffect="non-scaling-stroke"
            />
          ))}
          {hovered && !cad.on && (
            <path
              d={regionToPath(hovered.region)}
              fill="none"
              stroke="var(--ink)"
              strokeWidth={1.5}
              vectorEffect="non-scaling-stroke"
              pointerEvents="none"
            />
          )}
          {hovered && !cad.on && (
            <Dimensions p={hovered} theta={layout.theta} origin={centroidOf(layout)} s={view.s} />
          )}
          {lasso && (
            <path
              d={polyToPath(lasso)}
              fill="var(--action)"
              fillOpacity={0.08}
              stroke="var(--action)"
              strokeDasharray="4 3"
              vectorEffect="non-scaling-stroke"
            />
          )}
          {cad.svg}
          {DRAW_TOOLS.includes(tool) && (
            <DraftShape kind={tool as ConstraintKind} pts={draft} cursor={cursor} />
          )}
          {tool === 'parcel' && interactive && <ParcelEditor s={view.s} toWorld={pz.toWorld} />}
        </g>
      </svg>
      {corner}
      {interactive && (
        <>
          <NorthArrow offset={northOffset} />
          <Toolbar onZoom={(f) => pz.zoomAt(f, size.w / 2, size.h / 2)} onFit={pz.fit} />
          {(DRAW_TOOLS.includes(tool) || tool === 'parcel' || tool === 'lasso') && !cad.on && (
            <DrawBar
              tool={tool}
              count={draft.length}
              onFinish={() => finishConstraint(tool as ConstraintKind, draft)}
              onCancel={() => (setDraft([]), setLasso(null), useUi.setState({ tool: 'select' }))}
            />
          )}
          <ScaleBar s={view.s} />
          {!cad.on && <Legend />}
          {!cad.on && <Coords p={cursor} />}
          {hovered && screen && !cad.on && (
            <PlotTooltip plot={hovered} x={screen.x} y={screen.y} w={size.w} />
          )}
        </>
      )}
    </div>
  );
  // CAD turns the sheet to line work on night blue, with its tools docked around the drawing rather than over it.
  return (
    <div
      className={`@container flex h-full w-full flex-col ${cad.on ? 'sheet' : ''}`}
      data-scheme={cad.on ? 'dark' : undefined}
    >
      <div className="relative flex min-h-0 flex-1">
        {cad.on && <CadPalette key="tools" onTool={cad.startTool} onErase={cad.erase} />}
        <Fragment key="draw">{draw}</Fragment>
        {cad.on && <CadSidePanel key="layers" />}
      </div>
      {cad.on && <CadCommandLine onSubmit={cad.submit} cursor={cursor} />}
    </div>
  );
}

function centroidOf(layout: Layout): Pt {
  const p = layout.parcel;
  let a = 0;
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < p.length; i++) {
    const q = p[i];
    const r = p[(i + 1) % p.length];
    const f = q.x * r.y - r.x * q.y;
    a += f;
    cx += (q.x + r.x) * f;
    cy += (q.y + r.y) * f;
  }
  return { x: cx / (3 * a), y: cy / (3 * a) };
}
