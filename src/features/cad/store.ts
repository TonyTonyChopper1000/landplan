import { create } from 'zustand';
import type { Pt } from '@/engine/geometry';
import type { SnapKind } from '@/engine/cad';

export type CadTool = 'select' | 'line' | 'pline' | 'rect' | 'circle' | 'text' | 'dim' | 'move' | 'copy' | 'rotate' | 'mirror';

export const TOOL_INFO: Record<CadTool, { label: string; alias: string; key?: string }> = {
  select: { label: 'Select', alias: 'SEL', key: 'Esc' },
  line: { label: 'Line', alias: 'L' },
  pline: { label: 'Polyline', alias: 'PL' },
  rect: { label: 'Rectangle', alias: 'REC' },
  circle: { label: 'Circle', alias: 'C' },
  text: { label: 'Text', alias: 'T' },
  dim: { label: 'Dimension', alias: 'DIM' },
  move: { label: 'Move', alias: 'M' },
  copy: { label: 'Copy', alias: 'CO' },
  rotate: { label: 'Rotate', alias: 'RO' },
  mirror: { label: 'Mirror', alias: 'MI' },
};

/** Command aliases typed on the command line (AutoCAD-style). */
export const ALIASES: Record<string, CadTool | 'erase' | 'undo' | 'redo' | 'close'> = {
  L: 'line',
  LINE: 'line',
  PL: 'pline',
  PLINE: 'pline',
  REC: 'rect',
  RECT: 'rect',
  C: 'circle',
  CIRCLE: 'circle',
  T: 'text',
  TEXT: 'text',
  DIM: 'dim',
  D: 'dim',
  M: 'move',
  MOVE: 'move',
  CO: 'copy',
  CP: 'copy',
  COPY: 'copy',
  RO: 'rotate',
  ROTATE: 'rotate',
  MI: 'mirror',
  MIRROR: 'mirror',
  E: 'erase',
  ERASE: 'erase',
  U: 'undo',
  REDO: 'redo',
};

type CadUi = {
  on: boolean;
  tool: CadTool;
  /** Points picked so far in the running command. */
  pts: Pt[];
  selected: string[];
  layer: string;
  ortho: boolean;
  snap: boolean;
  /** Layers and properties beside the drawing. */
  panel: boolean;
  snaps: SnapKind[];
  input: string;
  /** Last messages on the command line (newest last). */
  log: string[];
  set: (p: Partial<CadUi>) => void;
};

export const useCad = create<CadUi>()((set) => ({
  on: false,
  tool: 'select',
  pts: [],
  selected: [],
  layer: 'plots',
  ortho: false,
  snap: true,
  panel: typeof window === 'undefined' || window.innerWidth >= 1180,
  snaps: ['end', 'int', 'mid', 'center', 'perp'],
  input: '',
  log: ['Pick a tool, or type its letters and press Enter.'],
  set: (p) => set(p),
}));

export const say = (msg: string) => useCad.setState((s) => ({ log: [...s.log.slice(-4), msg] }));

/** What the command line asks for at each step of each tool. */
export function prompt(tool: CadTool, n: number, hasSel: boolean): string {
  const pick = 'Click the objects to change, then press Enter.';
  switch (tool) {
    case 'select':
      return hasSel
        ? 'Drag a square handle to reshape, or press Delete to erase.'
        : 'Click an object. Drag right to take what is inside the box, left to take all it touches.';
    case 'line':
      return n === 0 ? 'Pick the first point.' : 'Pick the next point, or type a length. Enter ends.';
    case 'pline':
      return n === 0 ? 'Pick the first point.' : `Pick the next point. C closes, Enter ends. ${n} so far.`;
    case 'rect':
      return n === 0 ? 'Pick the first corner.' : 'Pick the opposite corner, or type @width,depth.';
    case 'circle':
      return n === 0 ? 'Pick the centre.' : 'Pick or type the radius.';
    case 'text':
      return n === 0 ? 'Pick where the text goes.' : 'Type the text and press Enter.';
    case 'dim':
      return ['Pick the first point.', 'Pick the second point.'][n] ?? 'Place the dimension line.';
    case 'move':
    case 'copy':
      if (!hasSel) return pick;
      if (n === 0) return 'Pick a point to hold it by.';
      return `Pick where it goes, or type @dx,dy.${tool === 'copy' ? ' Enter ends.' : ''}`;
    case 'rotate':
      if (!hasSel) return pick;
      return n === 0 ? 'Pick the point to turn about.' : 'Pick or type the angle in degrees.';
    case 'mirror':
      if (!hasSel) return pick;
      return n === 0 ? 'Pick the first point of the mirror line.' : 'Pick the second point.';
  }
}
