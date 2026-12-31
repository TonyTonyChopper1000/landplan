// CAD mode chrome: tool palette, command line, and the layers + properties panel.
import { useMemo, useState } from 'react';
import { Button, cx, IconButton } from '@/components/ui/controls';
import { Icon } from '@/components/ui/Icon';
import { areaOf, length, type CadEntity, type CadLayer } from '@/engine/cad';
import { light } from '@/theme/tokens';
import { SQYD } from '@/engine/geometry';
import { useProject } from '@/state/project';
import { prompt, TOOL_INFO, useCad, type CadTool } from './store';
import { setEntities, useCadDoc } from './useCadEditor';

const TOOLS: CadTool[] = [
  'select',
  'line',
  'pline',
  'rect',
  'circle',
  'text',
  'dim',
  'move',
  'copy',
  'rotate',
  'mirror',
];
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
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d={d} />
    </svg>
  );
}

const tile = (on: boolean) =>
  cx(
    'ctl flex h-9 w-9 items-center justify-center rounded',
    on ? 'bg-tint text-action-ink' : 'text-ink hover:bg-sunken',
  );

export function CadPalette({ onTool, onErase }: { onTool: (t: CadTool) => void; onErase: () => void }) {
  const tool = useCad((s) => s.tool);
  const ortho = useCad((s) => s.ortho);
  const snap = useCad((s) => s.snap);
  const count = useCad((s) => s.selected.length);
  return (
    <div
      className="absolute top-14 left-3 z-20 max-h-[calc(100%-130px)] w-[84px] overflow-y-auto rounded border border-line bg-surface p-1"
      role="toolbar"
      aria-label="Drafting tools"
    >
      <div className="grid grid-cols-2 gap-0.5">
        {TOOLS.map((t) => (
          <button
            key={t}
            type="button"
            title={`${TOOL_INFO[t].label} (${TOOL_INFO[t].alias})`}
            aria-label={TOOL_INFO[t].label}
            aria-pressed={tool === t}
            onClick={() => onTool(t)}
            className={tile(tool === t)}
          >
            <I d={ICON[t]} />
          </button>
        ))}
        <IconButton
          icon="trash"
          label="Erase selection"
          shortcut="Del"
          reason={count ? undefined : 'Select something first'}
          onClick={onErase}
        />
      </div>
      <div className="mt-1 space-y-0.5 border-t border-line pt-1">
        <button
          type="button"
          title="Keep lines square to the layout (F8, or hold Shift)"
          aria-pressed={ortho}
          onClick={() => useCad.setState({ ortho: !ortho })}
          className={cx(tile(ortho), 'w-full text-[13px] font-medium')}
        >
          Square
        </button>
        <button
          type="button"
          title="Catch corners and midpoints (F3)"
          aria-pressed={snap}
          onClick={() => useCad.setState({ snap: !snap })}
          className={cx(tile(snap), 'w-full text-[13px] font-medium')}
        >
          Snap
        </button>
      </div>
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
    <div
      className="absolute bottom-10 left-1/2 z-20 w-[min(720px,calc(100%-24px))] -translate-x-1/2 rounded border border-line bg-surface text-[14px]"
      role="group"
      aria-label="Command line"
    >
      <div
        className="code max-h-[54px] overflow-hidden px-3 pt-1.5 text-[13px] text-muted"
        aria-live="polite"
      >
        {log.slice(-2).map((l, i) => (
          <div key={i} className="truncate">
            {l}
          </div>
        ))}
      </div>
      <form
        className="flex items-center gap-2 px-3 py-1"
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit(input);
        }}
      >
        <span className="shrink-0 text-action-ink">{p}</span>
        <input
          data-cad-input
          value={input}
          onChange={(e) => useCad.setState({ input: e.target.value })}
          aria-label="Command or value"
          className="code ctl h-8 min-w-0 flex-1 bg-transparent text-ink outline-none"
          placeholder="Command, distance or x,y"
          autoComplete="off"
        />
      </form>
    </div>
  );
}

function LayerRow({ l, current, count }: { l: CadLayer; current: boolean; count: number }) {
  const setLayer = (patch: Partial<CadLayer>) =>
    useProject.getState().update((p) => ({
      ...p,
      cad: { ...p.cad, layers: p.cad.layers.map((x) => (x.id === l.id ? { ...x, ...patch } : x)) },
    }));
  return (
    <li className={cx('flex items-center gap-1 rounded pl-1.5', current && 'bg-tint')}>
      <label className="ctl flex min-w-0 flex-1 cursor-pointer items-center gap-2 py-1">
        <input
          type="radio"
          name="cad-layer"
          checked={current}
          onChange={() => useCad.setState({ layer: l.id })}
          aria-label={`Draw on ${l.name}`}
          className="accent-[var(--action)]"
        />
        <span className="min-w-0 flex-1 truncate">{l.name}</span>
      </label>
      <span className="num text-[13px] text-muted" title="Objects on this layer">
        {count}
      </span>
      <input
        type="color"
        value={l.color}
        onChange={(e) => setLayer({ color: e.target.value })}
        aria-label={`${l.name} colour`}
        className="h-6 w-6 cursor-pointer rounded border-0 bg-transparent p-0"
      />
      <IconButton
        size={16}
        icon={l.visible ? 'eye' : 'eyeoff'}
        label={l.visible ? `Hide ${l.name}` : `Show ${l.name}`}
        onClick={() => setLayer({ visible: !l.visible })}
      />
      <IconButton
        size={16}
        icon={l.locked ? 'lock' : 'unlock'}
        label={l.locked ? `Unlock ${l.name}` : `Lock ${l.name}`}
        pressed={l.locked}
        onClick={() => setLayer({ locked: !l.locked })}
      />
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
  const [naming, setNaming] = useState<string | null>(null);
  const taken =
    !!naming &&
    doc.layers.some(
      (l) =>
        l.name.toLowerCase() === naming.trim().toLowerCase() ||
        l.id ===
          naming
            .trim()
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .slice(0, 30),
    );
  const addLayer = () => {
    const name = naming?.trim();
    if (!name) return;
    const id =
      name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .slice(0, 30) || `layer-${doc.layers.length}`;
    if (taken) return;
    useProject.getState().update((p) => ({
      ...p,
      cad: {
        ...p.cad,
        layers: [...p.cad.layers, { id, name, color: light['chart-4'], visible: true, locked: false }],
      },
    }));
    useCad.setState({ layer: id });
    setNaming(null);
  };
  const setOnSel = (patch: (e: CadEntity) => CadEntity) =>
    setEntities((all) => all.map((e) => (selected.includes(e.id) ? patch(e) : e)));
  const kinds = { line: 'line', poly: 'polyline', circle: 'circle', text: 'text', dim: 'dimension' };
  return (
    <div className="absolute top-14 right-3 z-20 max-h-[calc(100%-130px)] w-[272px] overflow-y-auto max-md:hidden space-y-2 text-[14px]">
      <section className="rounded border border-line bg-surface p-2" aria-label="Layers">
        <div className="mb-1 flex items-center justify-between pl-1.5">
          <h3 className="text-[14px] font-semibold">Layers</h3>
          <Button
            size="sm"
            onClick={() => setNaming(naming === null ? '' : null)}
            aria-expanded={naming !== null}
          >
            <Icon name="plus" size={16} /> Add
          </Button>
        </div>
        {naming !== null && (
          <form
            className="mb-2 flex gap-1.5"
            onSubmit={(e) => {
              e.preventDefault();
              addLayer();
            }}
          >
            <input
              autoFocus
              value={naming}
              onChange={(e) => setNaming(e.target.value)}
              onKeyDown={(e) => e.key === 'Escape' && setNaming(null)}
              aria-label="Layer name"
              placeholder="Layer name"
              maxLength={40}
              className="ctl h-8 min-w-0 flex-1 rounded border border-line-strong bg-surface px-2"
            />
            <Button
              size="sm"
              type="submit"
              variant="primary"
              reason={!naming.trim() ? 'Type a name' : taken ? 'That layer exists' : undefined}
            >
              Add
            </Button>
          </form>
        )}
        <ul className="space-y-0.5">
          {doc.layers.map((l) => (
            <LayerRow key={l.id} l={l} current={cur === l.id} count={counts[l.id] ?? 0} />
          ))}
        </ul>
      </section>
      {sel.length > 0 && (
        <section className="rounded border border-line bg-surface p-2" aria-label="Properties">
          <h3 className="pl-1 text-[14px] font-semibold">Selection</h3>
          <div className="mt-1">{sel.length === 1 ? `1 ${kinds[sel[0].kind]}` : `${sel.length} objects`}</div>
          <label className="mt-1.5 flex items-center justify-between gap-2">
            <span className="text-muted">Layer</span>
            <select
              value={sel.every((e) => e.layer === sel[0].layer) ? sel[0].layer : ''}
              onChange={(e) => setOnSel((x) => ({ ...x, layer: e.target.value }))}
              className="ctl h-8 rounded border border-line-strong bg-surface px-2"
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
              <span className="text-muted">
                {sel.length === 1 && sel[0].kind === 'circle' ? 'Circumference' : 'Length'}
              </span>
              <span>{totalLen.toFixed(2)} m</span>
            </div>
          )}
          {totalArea > 0 && (
            <div className="num mt-1 flex justify-between">
              <span className="text-muted">Area</span>
              <span>
                {totalArea.toFixed(1)} m² · {(totalArea / SQYD).toFixed(0)} sq yd
              </span>
            </div>
          )}
          {sel.length === 1 && sel[0].kind === 'circle' && (
            <div className="num mt-1 flex justify-between">
              <span className="text-muted">Radius</span>
              <span>{sel[0].r.toFixed(2)} m</span>
            </div>
          )}
          {sel.length === 1 && sel[0].kind === 'text' && (
            <label className="mt-1.5 block">
              <span className="text-muted">Text</span>
              <input
                value={sel[0].text}
                onChange={(e) => setOnSel((x) => (x.kind === 'text' ? { ...x, text: e.target.value } : x))}
                className="ctl mt-1 h-8 w-full rounded border border-line-strong bg-surface px-2"
              />
            </label>
          )}
          {sel.length === 1 && sel[0].kind === 'poly' && (
            <label className="mt-1.5 flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={sel[0].closed}
                onChange={(e) =>
                  setOnSel((x) => (x.kind === 'poly' ? { ...x, closed: e.target.checked } : x))
                }
              />
              <span>Closed</span>
            </label>
          )}
        </section>
      )}
    </div>
  );
}
