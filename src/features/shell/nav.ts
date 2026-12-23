// One list of views and one list of commands. Tabs, the phone view picker, keyboard shortcuts, the command
// palette, menus and the guide all read these, so a label or key can only be changed in one place.
import type { IconName } from '@/components/ui/Icon';
import { t } from '@/i18n';
import { keyLabel } from '@/lib/keys';
import { copyShare, go105, optimize, regenerate, rotateGrid, toggleTheme } from '@/state/actions';
import { redo, setParam, undo } from '@/state/project';
import { useScenarios } from '@/state/scenarios';
import { TABS, useUi, type Tab } from '@/state/ui';
import { useWorkspace } from '@/state/workspace';
import { runExport, type ExportKind } from '@/features/reports/exports';
import { navigate } from '@/router';

export const VIEW_ICON: Record<Tab, IconName> = {
  overview: 'home',
  studio: 'site',
  '3d': 'cube',
  schedule: 'table',
  feasibility: 'shield',
  financials: 'money',
  regulations: 'book',
  compare: 'compare',
};

/** Overview belongs to saved projects. The number keys follow what is on screen. */
export const viewsFor = (saved: boolean) =>
  TABS.filter((id) => id !== 'overview' || saved).map((id, i) => ({
    id,
    label: t(`tab.${id}`),
    icon: VIEW_ICON[id],
    key: String(i + 1),
  }));

export type Command = {
  id: string;
  label: string;
  group: string;
  key?: string;
  icon?: IconName;
  run: () => void;
};

export function commands(): Command[] {
  const sc = useScenarios.getState();
  const saved = !!useWorkspace.getState().meta;
  const ui = useUi.setState;
  return [
    { id: 'gen', label: 'Generate layout', group: 'Layout', key: 'g', icon: 'generate', run: regenerate },
    { id: 'opt', label: 'Optimize layout', group: 'Layout', key: 'o', icon: 'optimize', run: optimize },
    { id: 'go105', label: t('top.go105'), group: 'Layout', icon: 'shield', run: go105 },
    {
      id: 'rules',
      label: 'Layout method: follows rules',
      group: 'Layout',
      run: () => setParam('mode', 'rules'),
    },
    { id: 'parity', label: 'Layout method: basic', group: 'Layout', run: () => setParam('mode', 'parity') },
    { id: 'rotl', label: 'Turn road grid 5° left', group: 'Layout', key: '[', run: () => rotateGrid(-5) },
    { id: 'rotr', label: 'Turn road grid 5° right', group: 'Layout', key: ']', run: () => rotateGrid(5) },
    ...viewsFor(saved).map((v) => ({
      id: `tab-${v.id}`,
      label: `Go to ${v.label}`,
      group: 'Go to',
      key: v.key,
      icon: v.icon,
      run: () => ui({ tab: v.id }),
    })),
    {
      id: 'select',
      label: 'Select tool',
      group: 'Tools',
      key: 'v',
      icon: 'cursor',
      run: () => ui({ tool: 'select', tab: 'studio' }),
    },
    {
      id: 'lasso',
      label: 'Lasso tool',
      group: 'Tools',
      key: 'l',
      icon: 'lasso',
      run: () => ui({ tool: 'lasso', tab: 'studio' }),
    },
    {
      id: 'lake',
      label: 'Draw a lake',
      group: 'Tools',
      run: () => ui({ tool: 'lake', tab: 'studio', panel: 'constraints' }),
    },
    {
      id: 'map',
      label: 'Trace the site on a map',
      group: 'Tools',
      icon: 'map',
      run: () => ui({ mapTrace: true, tab: 'studio' }),
    },
    { id: 'undo', label: t('top.undo'), group: 'Edit', key: 'mod+z', icon: 'undo', run: undo },
    { id: 'redo', label: t('top.redo'), group: 'Edit', key: 'mod+shift+z', icon: 'redo', run: redo },
    ...(['pdf', 'svg', 'dxf', 'xlsx', 'csv', 'geojson'] as ExportKind[]).map((k) => ({
      id: `ex-${k}`,
      label: `Export ${k === 'geojson' ? 'GeoJSON' : k.toUpperCase()}`,
      group: 'Export',
      icon: 'download' as const,
      run: () => void runExport(k),
    })),
    { id: 'share', label: 'Copy layout link', group: 'Project', icon: 'link', run: () => void copyShare() },
    {
      id: 'dup',
      label: 'Duplicate scenario',
      group: 'Project',
      icon: 'copy',
      run: () => void sc.duplicate(),
    },
    ...sc.scenarios.map((s) => ({
      id: `sc-${s.id}`,
      label: `Open scenario: ${s.name}`,
      group: 'Project',
      icon: 'layers' as const,
      run: () => sc.switchTo(s.id),
    })),
    {
      id: 'focus',
      label: 'Focus on the drawing',
      group: 'View',
      key: 'f',
      icon: 'focus',
      run: () => ui((s) => ({ focus: !s.focus, tab: s.tab === '3d' ? '3d' : 'studio' })),
    },
    { id: 'theme', label: 'Switch light and dark', group: 'View', icon: 'moon', run: toggleTheme },
    { id: 'units-m', label: 'Show areas in m²', group: 'View', run: () => ui({ units: 'm2' }) },
    { id: 'units-y', label: 'Show areas in sq yd', group: 'View', run: () => ui({ units: 'sqyd' }) },
    {
      id: 'units-a',
      label: 'Show areas in acres and guntas',
      group: 'View',
      run: () => ui({ units: 'acre' }),
    },
    {
      id: 'assist',
      label: 'Open the assistant',
      group: 'Help',
      icon: 'chat',
      run: () => ui({ drawer: 'assistant' }),
    },
    {
      id: 'guide',
      label: 'Open the user guide',
      group: 'Help',
      key: '?',
      icon: 'book',
      run: () => navigate('/docs'),
    },
    {
      id: 'palette',
      label: 'Search commands',
      group: 'Help',
      key: 'mod+k',
      icon: 'search',
      run: () => ui({ palette: true }),
    },
  ];
}

export const command = (id: string) => commands().find((c) => c.id === id)!;
export const hint = (key?: string) => (key ? keyLabel(key) : undefined);

/** The keys, in the order the guide lists them. */
export const SHORTCUTS: { keys: string; does: string }[] = [
  { keys: '1 – 8', does: 'Switch view, in the order shown' },
  { keys: 'mod+k', does: 'Search commands' },
  { keys: 'g', does: 'Generate the layout again' },
  { keys: 'o', does: 'Open the optimizer' },
  { keys: '[', does: 'Turn the road grid 5° left' },
  { keys: ']', does: 'Turn the road grid 5° right' },
  { keys: 'v', does: 'Select tool' },
  { keys: 'l', does: 'Lasso tool' },
  { keys: 'f', does: 'Focus on the drawing' },
  { keys: 'mod+z', does: 'Undo' },
  { keys: 'mod+shift+z', does: 'Redo' },
  { keys: 'Esc', does: 'Cancel the current tool or close a panel' },
];
