// CAD mode chrome: tool palette, command line, and the layers + properties panel.
import { useMemo } from 'react';
import { areaOf, length, type CadEntity, type CadLayer } from '@/engine/cad';
import { SQYD } from '@/engine/geometry';
import { useProject } from '@/state/project';
import { prompt, TOOL_INFO, useCad, type CadTool } from './store';
import { setEntities, useCadDoc } from './useCadEditor';

const TOOLS: CadTool[] = ['select', 'line', 'pline', 'rect', 'circle', 'text', 'dim', 'move', 'copy', 'rotate', 'mirror'];
const ICON: Record<CadTool, string> = {
  select: 'M5 3l12 9-6 1 3 7-2 1-3-7-4 4z',
  line: 'M4 20L20 4',
  pline: 'M3 18l6-9 5 5 7-10',
  rect: 'M4 6h16v12H4z',
  circle: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16z',
  text: 'M5 6h14M12 6v13',
  dim: 'M4 14h16M4 10v8M20 10v8M7 14l-3 0M17 14h3',
  move: 'M12 3v18M3 12h18M12 3l-3 3M12 3l3 3M12 21l-3-3M12 21l3-3M3 12l3-3M3 12l3 3M21 12l-3-3M21 12l-3 3',
  copy: 'M8 8h11v11H8zM5 16V5h11',
  rotate: 'M20 12a8 8 0 1 1-3-6.2M20 4v5h-5',
  mirror: 'M12 3v18M9 7L4 12l5 5M15 7l5 5-5 5',
};

function I({ d }: { d: string }) {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={d} />
    </svg>
  );
}

export function CadPalette({ onTool, onErase }: { onTool: (t: CadTool) => void; onErase: () => void }) {
  const tool = useCad((s) => s.tool);
  const ortho = useCad((s) => s.ortho);
  const snap = useCad((s) => s.snap);
  return (
    <div className="absolute top-12 left-3 z-20 flex flex-col gap-0.5 rounded-[4px] border border-line bg-asphalt-2/95 p-1 backdrop-blur" role="toolbar" aria-label="CAD tools">
      {TOOLS.map((t) => (
        <button
          key={t}
          type="button"
          title={`${TOOL_INFO[t].label} (${TOOL_INFO[t].alias})`}
          aria-label={TOOL_INFO[t].label}
          aria-pressed={tool === t}
          onClick={() => onTool(t)}
          className={`flex h-8 w-8 items-center justify-center rounded-[3px] ${tool === t ? 'bg-signal/20 text-signal' : 'text-lane-dim hover:bg-asphalt-3 hover:text-lane'}`}
        >
          <I d={ICON[t]} />
        </button>
      ))}
      <span className="my-0.5 h-px bg-line" />
      <button type="button" title="Erase selection (Del)" aria-label="Erase" onClick={onErase} className="flex h-8 w-8 items-center justify-center rounded-[3px] text-lane-dim hover:bg-asphalt-3 hover:text-brake-ink">
        <I d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" />
      </button>
      <span className="my-0.5 h-px bg-line" />
      <button type="button" title="Ortho along the layout grid (F8, or hold Shift)" aria-pressed={ortho} onClick={() => useCad.setState({ ortho: !ortho })} className={`h-7 rounded-[3px] text-[10px] font-semibold ${ortho ? 'bg-blueprint/20 text-blueprint' : 'text-lane-dim hover:text-lane'}`}>
        ORTHO
      </button>
      <button type="button" title="Object snap (F3)" aria-pressed={snap} onClick={() => useCad.setState({ snap: !snap })} className={`h-7 rounded-[3px] text-[10px] font-semibold ${snap ? 'bg-blueprint/20 text-blueprint' : 'text-lane-dim hover:text-lane'}`}>
        SNAP
      </button>
    </div>
  );
}

export function CadCommandLine({ onSubmit }: { onSubmit: (s: string) => void }) {
  const tool = useCad((s) => s.tool);
  const pts = useCad((s) => s.pts);
  const sel = useCad((s) => s.selected.length);
  const input = useCad((s) => s.input);
  const log = useCad((s) => s.log);
  const p = prompt(tool, pts.length, sel > 0);
  return (
    <div className="absolute bottom-10 left-1/2 z-20 w-[min(720px,calc(100%-24px))] -translate-x-1/2 rounded-[4px] border border-line bg-asphalt-2/95 font-mono text-[12px] backdrop-blur" role="group" aria-label="Command line">
      <div className="max-h-[54px] overflow-hidden px-2.5 pt-1.5 text-lane-dim" aria-live="polite">
        {log.slice(-2).map((l, i) => (
          <div key={i} className="truncate">
            {l}
          </div>
        ))}
      </div>
      <form
        className="flex items-center gap-2 border-t border-line px-2.5 py-1.5"
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit(input);
        }}
      >
        <span className="shrink-0 text-signal-ink">{p}</span>
        <input
          data-cad-input
          value={input}
          onChange={(e) => useCad.setState({ input: e.target.value })}
          aria-label="Command or value"
          className="min-w-0 flex-1 bg-transparent text-lane outline-none"
          placeholder="type here"
          autoComplete="off"
        />
      </form>
    </div>
  );
}

function LayerRow({ l, current, count }: { l: CadLayer; current: boolean; count: number }) {
  const setLayer = (patch: Partial<CadLayer>) =>
    useProject.getState().update((p) => ({ ...p, cad: { ...p.cad, layers: p.cad.layers.map((x) => (x.id === l.id ? { ...x, ...patch } : x)) } }));
  return (
    <li className={`flex items-center gap-1.5 rounded-[3px] px-1.5 py-1 ${current ? 'bg-asphalt-3' : ''}`}>
      <input type="radio" name="cad-layer" checked={current} onChange={() => useCad.setState({ layer: l.id })} aria-label={`Make ${l.name} the current layer`} className="accent-[var(--signal)]" />
      <input type="color" value={l.color} onChange={(e) => setLayer({ color: e.target.value })} aria-label={`${l.name} colour`} className="h-4 w-5 cursor-pointer border-0 bg-transparent p-0" />
      <span className="min-w-0 flex-1 truncate">{l.name}</span>
      <span className="num text-[10.5px] text-lane-dim">{count}</span>
      <button type="button" title={l.visible ? 'Hide layer' : 'Show layer'} onClick={() => setLayer({ visible: !l.visible })} className={`w-5 text-center ${l.visible ? 'text-lane' : 'text-lane-dim/50'}`}>
        {l.visible ? '◉' : '○'}
      </button>
      <button type="button" title={l.locked ? 'Unlock layer' : 'Lock layer'} onClick={() => setLayer({ locked: !l.locked })} className={`w-5 text-center ${l.locked ? 'text-signal' : 'text-lane-dim'}`}>
        {l.locked ? '🔒' : '·'}
      </button>
    </li>
  );
}

export function CadSidePanel() {
  const doc = useCadDoc();
  const cur = useCad((s) => s.layer);
  const selected = useCad((s) => s.selected);
  const sel = useMemo(() => doc.entities.filter((e) => selected.includes(e.id)), [doc.entities, selected]);
  const counts = useMemo(() => {
    const m: Record<string, number> = {};
    for (const e of doc.entities) m[e.layer] = (m[e.layer] ?? 0) + 1;
    return m;
  }, [doc.entities]);
  const totalLen = sel.reduce((s, e) => s + (e.kind === 'text' ? 0 : length(e)), 0);
  const totalArea = sel.reduce((s, e) => s + areaOf(e), 0);
  const addLayer = () => {
    const name = window.prompt('Layer name');
    if (!name) return;
    const id = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 30) || `layer-${doc.layers.length}`;
    if (doc.layers.some((l) => l.id === id)) return;
    useProject.getState().update((p) => ({ ...p, cad: { ...p.cad, layers: [...p.cad.layers, { id, name, color: '#c084fc', visible: true, locked: false }] } }));
    useCad.setState({ layer: id });
  };
  const setOnSel = (patch: (e: CadEntity) => CadEntity) => setEntities((all) => all.map((e) => (selected.includes(e.id) ? patch(e) : e)));
  const kinds = { line: 'line', poly: 'polyline', circle: 'circle', text: 'text', dim: 'dimension' };
  return (
    <div className="absolute top-12 right-12 z-20 w-[236px] space-y-2 text-[12px]">
      <section className="rounded-[4px] border border-line bg-asphalt-2/95 p-2 backdrop-blur" aria-label="Layers">
        <div className="mb-1 flex items-center justify-between">
          <b className="caps text-[10px] text-lane-dim">Layers</b>
          <button type="button" onClick={addLayer} className="text-[11px] text-blueprint hover:underline">
            + Add
          </button>
        </div>
        <ul className="space-y-0.5">
          {doc.layers.map((l) => (
            <LayerRow key={l.id} l={l} current={cur === l.id} count={counts[l.id] ?? 0} />
          ))}
        </ul>
      </section>
      {sel.length > 0 && (
        <section className="rounded-[4px] border border-line bg-asphalt-2/95 p-2 backdrop-blur" aria-label="Properties">
          <b className="caps text-[10px] text-lane-dim">Properties</b>
          <div className="mt-1">
            {sel.length === 1 ? `1 ${kinds[sel[0].kind]}` : `${sel.length} objects`}
          </div>
          <label className="mt-1.5 flex items-center justify-between gap-2">
            <span className="text-lane-dim">Layer</span>
            <select
              value={sel.every((e) => e.layer === sel[0].layer) ? sel[0].layer : ''}
              onChange={(e) => setOnSel((x) => ({ ...x, layer: e.target.value }))}
              className="h-6 rounded-[3px] border border-line bg-asphalt px-1"
            >
              {!sel.every((e) => e.layer === sel[0].layer) && <option value="">(mixed)</option>}
              {doc.layers.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </select>
          </label>
          {totalLen > 0 && (
            <div className="num mt-1 flex justify-between">
              <span className="text-lane-dim">{sel.length === 1 && sel[0].kind === 'circle' ? 'Circumference' : 'Length'}</span>
              <span>{totalLen.toFixed(2)} m</span>
            </div>
          )}
          {totalArea > 0 && (
            <div className="num mt-1 flex justify-between">
              <span className="text-lane-dim">Area</span>
              <span>
                {totalArea.toFixed(1)} m² · {(totalArea / SQYD).toFixed(0)} sq yd
              </span>
            </div>
          )}
          {sel.length === 1 && sel[0].kind === 'circle' && (
            <div className="num mt-1 flex justify-between">
              <span className="text-lane-dim">Radius</span>
              <span>{sel[0].r.toFixed(2)} m</span>
            </div>
          )}
          {sel.length === 1 && sel[0].kind === 'text' && (
            <label className="mt-1.5 block">
              <span className="text-lane-dim">Text</span>
              <input
                value={sel[0].text}
                onChange={(e) => setOnSel((x) => (x.kind === 'text' ? { ...x, text: e.target.value } : x))}
                className="mt-0.5 h-6 w-full rounded-[3px] border border-line bg-asphalt px-1"
              />
            </label>
          )}
          {sel.length === 1 && sel[0].kind === 'poly' && (
            <label className="mt-1.5 flex items-center gap-1.5">
              <input type="checkbox" checked={sel[0].closed} onChange={(e) => setOnSel((x) => (x.kind === 'poly' ? { ...x, closed: e.target.checked } : x))} />
              <span>Closed</span>
            </label>
          )}
        </section>
      )}
      <p className="rounded-[4px] border border-line bg-asphalt-2/90 p-2 text-[11px] leading-snug text-lane-dim">
        Scroll to zoom · middle/right-drag or Space-drag to pan · Shift toggles ortho · Esc cancels · Ctrl+Z undoes.
      </p>
    </div>
  );
}
