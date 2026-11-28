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
  snaps: ['end', 'int', 'mid', 'center', 'perp'],
  input: '',
  log: ['CAD ready. Type a command (L, PL, REC, C, T, DIM, M, CO, RO, MI, E) or pick a tool.'],
  set: (p) => set(p),
}));

export const say = (msg: string) => useCad.setState((s) => ({ log: [...s.log.slice(-4), msg] }));

/** What the command line asks for at each step of each tool. */
export function prompt(tool: CadTool, n: number, hasSel: boolean): string {
  switch (tool) {
    case 'select':
      return hasSel ? 'Drag grips to edit · Del erases · or type a command' : 'Click or drag to select (left→right window, right→left crossing) · or type a command';
    case 'line':
      return n === 0 ? 'LINE  First point:' : 'LINE  Next point (length, @dx,dy, @len<angle) · Enter ends:';
    case 'pline':
      return n === 0 ? 'POLYLINE  First point:' : `POLYLINE  Next point · C closes · Enter ends (${n} points):`;
    case 'rect':
      return n === 0 ? 'RECTANGLE  First corner:' : 'RECTANGLE  Opposite corner (or @width,depth):';
    case 'circle':
      return n === 0 ? 'CIRCLE  Centre:' : 'CIRCLE  Radius (type or pick):';
    case 'text':
      return n === 0 ? 'TEXT  Insertion point:' : 'TEXT  Type the text and press Enter:';
    case 'dim':
      return n === 0 ? 'DIMENSION  First point:' : n === 1 ? 'DIMENSION  Second point:' : 'DIMENSION  Place the dimension line:';
    case 'move':
    case 'copy':
      return !hasSel ? `${tool.toUpperCase()}  Select objects first (click them), then press Enter:` : n === 0 ? `${tool.toUpperCase()}  Base point:` : `${tool.toUpperCase()}  Second point (or @dx,dy)${tool === 'copy' ? ' · Enter ends' : ''}:`;
    case 'rotate':
      return !hasSel ? 'ROTATE  Select objects first, then press Enter:' : n === 0 ? 'ROTATE  Base point:' : 'ROTATE  Angle in degrees (or pick):';
    case 'mirror':
      return !hasSel ? 'MIRROR  Select objects first, then press Enter:' : n === 0 ? 'MIRROR  First point of mirror line:' : 'MIRROR  Second point:';
  }
}
