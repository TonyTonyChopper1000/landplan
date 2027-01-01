// CAD mode chrome: tool palette, command line, and the layers + properties panel.
import { useMemo, useState } from 'react';
import { Button, cx, IconButton } from '@/components/ui/controls';
import { Icon } from '@/components/ui/Icon';
import { areaOf, length, type CadEntity, type CadLayer } from '@/engine/cad';
import { light } from '@/theme/tokens';
import { SQYD, type Pt } from '@/engine/geometry';
import { useProject } from '@/state/project';
import { prompt, TOOL_INFO, useCad, type CadTool } from './store';
import { setEntities, useCadDoc } from './useCadEditor';

const GROUPS: { name: string; tools: CadTool[] }[] = [
  { name: 'Draw', tools: ['line', 'pline', 'rect', 'circle', 'text', 'dim'] },
  { name: 'Change', tools: ['move', 'copy', 'rotate', 'mirror'] },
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
      width="17"
      height="17"
      className="shrink-0"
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
    'ctl flex h-8 w-full items-center gap-2.5 rounded px-2 text-[14px] @max-4xl:h-9 @max-4xl:justify-center @max-4xl:px-0',
    on ? 'bg-ink font-medium text-ground' : 'text-ink hover:bg-sunken',
  );
/** Words beside the icons once the workspace is wide enough; the label is always there for screen readers. */
const wide = '@max-4xl:hidden';

function Tool({ t, on, onTool }: { t: CadTool; on: boolean; onTool: (t: CadTool) => void }) {
  const i = TOOL_INFO[t];
  return (
    <button
      type="button"
      title={`${i.label} (${i.alias})`}
      aria-label={i.label}
      aria-pressed={on}
      onClick={() => onTool(t)}
      className={tile(on)}
    >
      <I d={ICON[t]} />
      <span className={cx('flex-1 text-left', wide)}>{i.label}</span>
      <span className={cx('text-[12px]', wide, !on && 'text-muted')}>{i.key ?? i.alias}</span>
    </button>
  );
}

export function CadPalette({ onTool, onErase }: { onTool: (t: CadTool) => void; onErase: () => void }) {
  const tool = useCad((s) => s.tool);
  const count = useCad((s) => s.selected.length);
  return (
    <div
      className="w-[164px] shrink-0 overflow-y-auto border-r border-line bg-surface p-2 @max-4xl:w-[52px] @max-4xl:p-1.5"
      role="toolbar"
      aria-orientation="vertical"
      aria-label="Drafting tools"
    >
      <Tool t="select" on={tool === 'select'} onTool={onTool} />
      {GROUPS.map((g) => (
        <div
          key={g.name}
          role="group"
          aria-label={g.name}
          className="mt-3 @max-4xl:mt-1.5 @max-4xl:border-t @max-4xl:border-line @max-4xl:pt-1.5"
        >
          <p className={cx('mb-1 px-2 text-[13px] text-muted', wide)}>{g.name}</p>
          {g.tools.map((t) => (
            <Tool key={t} t={t} on={tool === t} onTool={onTool} />
          ))}
          {g.name === 'Change' && (
            <button
              type="button"
              aria-label="Erase selection"
              title={count ? 'Erase selection (Del)' : 'Select something first'}
              aria-disabled={!count || undefined}
              onClick={() => count && onErase()}
              className={cx(tile(false), !count && 'cursor-not-allowed opacity-50')}
            >
              <Icon name="trash" size={17} />
              <span className={cx('flex-1 text-left', wide)}>Erase</span>
              <span className={cx('text-[12px] text-muted', wide)}>Del</span>
            </button>
          )}
        </div>
      ))}
    </div>
  );
}

function Switch({
  on,
  label,
  title,
  onClick,
}: {
  on: boolean;
  label: string;
  title: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      title={title}
      aria-pressed={on}
      onClick={onClick}
      className={cx(
        'ctl flex h-8 items-center gap-2 rounded px-2 text-[13px] hover:bg-sunken',
        on ? 'text-ink' : 'text-muted',
      )}
    >
      <i aria-hidden className={cx('h-2 w-2 rounded-full border border-current', on && 'bg-current')} />
      {label}
    </button>
  );
}

/** The bottom of the sheet: what the tool wants next, what you type, and the drawing aids. */
export function CadCommandLine({ onSubmit, cursor }: { onSubmit: (s: string) => void; cursor: Pt | null }) {
  const { tool, pts, input, log, ortho, snap, panel } = useCad();
  const sel = useCad((s) => s.selected.length);
  return (
    <div
      className="shrink-0 border-t border-line bg-surface px-3 pt-2 pb-1.5 text-[14px]"
      role="group"
      aria-label="Command line"
    >
      <div className="flex items-baseline gap-4">
        <p className="min-w-0 flex-1">
          <span className="mr-2 font-semibold">{TOOL_INFO[tool].label}</span>
          <span className="text-muted">{prompt(tool, pts.length, sel > 0)}</span>
        </p>
        <p className="max-w-[40%] truncate text-[13px] text-muted @max-2xl:sr-only" aria-live="polite">
          {log[log.length - 1]}
        </p>
      </div>
      <div className="mt-1 flex flex-wrap items-center gap-x-1">
        <form
          className="min-w-[180px] flex-1"
          onSubmit={(e) => {
            e.preventDefault();
            onSubmit(input);
          }}
        >
          <input
            data-cad-input
            value={input}
            onChange={(e) => useCad.setState({ input: e.target.value })}
            aria-label="Command or value"
            className="code ctl h-8 w-full bg-transparent text-ink outline-none placeholder:text-muted"
            placeholder="Command, distance or x,y"
            autoComplete="off"
          />
        </form>
        <span className="code mr-2 w-[132px] text-right text-[13px] text-muted @max-2xl:hidden">
          {cursor ? `${cursor.x.toFixed(2)}, ${cursor.y.toFixed(2)} m` : ''}
        </span>
        <Switch
          on={ortho}
          label="Square"
          title="Keep lines square to the layout (F8, or hold Shift)"
          onClick={() => useCad.setState({ ortho: !ortho })}
        />
        <Switch
          on={snap}
          label="Snap"
          title="Catch corners and midpoints (F3)"
          onClick={() => useCad.setState({ snap: !snap })}
        />
        <Switch
          on={panel}
          label="Layers"
          title="Show layers and properties"
          onClick={() => useCad.setState({ panel: !panel })}
        />
      </div>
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
  const panel = useCad((s) => s.panel);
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
  if (!panel) return null;
  const kinds = { line: 'line', poly: 'polyline', circle: 'circle', text: 'text', dim: 'dimension' };
  return (
    <div className="w-[256px] shrink-0 overflow-y-auto border-l border-line bg-surface text-[14px] @max-2xl:absolute @max-2xl:inset-y-0 @max-2xl:right-0 @max-2xl:z-30">
      <section className="p-2" aria-label="Layers">
        <div className="mb-1 flex items-center justify-between pl-1.5">
          <h3 className="text-[15px] font-semibold">Layers</h3>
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
        <section className="border-t border-line p-3" aria-label="Properties">
          <h3 className="text-[15px] font-semibold">Selection</h3>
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
