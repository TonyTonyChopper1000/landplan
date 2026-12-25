import { useWorkspace } from '@/state/workspace';
import type { HouseUnits } from '@/house/drawing';
import { houseDxf, houseSheet } from '@/house/exports';
import type { HouseRecord } from '@/house/types';

export const slug = (s: string) =>
  s
    .replace(/[^\w-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase() || 'house';
export function save(b: Blob, name: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(b);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

export async function downloadHouse(
  h: HouseRecord,
  kind: 'pdf' | 'svg' | 'dxf',
  units: HouseUnits,
  level = 0,
): Promise<string> {
  if (!h.plan) throw new Error('Generate a plan first.');
  const parent = useWorkspace.getState().meta?.name;
  const base = `${slug(parent && parent !== h.name ? `${parent}-${h.name}` : h.name)}-r${h.revision}`;
  if (kind === 'dxf') {
    save(new Blob([houseDxf(h, h.plan, units)], { type: 'application/dxf' }), `${base}.dxf`);
    return `${base}.dxf`;
  }
  if (kind === 'svg') {
    const name = `${base}-${slug(h.plan.floors[level].name)}.svg`;
    save(new Blob([houseSheet(h, h.plan, level, units)], { type: 'image/svg+xml' }), name);
    return name;
  }
  const [{ jsPDF }, { svg2pdf }] = await Promise.all([import('jspdf'), import('svg2pdf.js')]);
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a3' });
  for (const f of h.plan.floors) {
    if (f.level) doc.addPage('a3', 'landscape');
    const holder = document.createElement('div');
    holder.style.cssText = 'position:fixed;left:-9999px;top:0;width:420mm;height:297mm';
    holder.innerHTML = houseSheet(h, h.plan, f.level, units);
    document.body.appendChild(holder);
    try {
      await svg2pdf(holder.querySelector('svg')!, doc, { x: 0, y: 0, width: 420, height: 297 });
    } finally {
      holder.remove();
    }
  }
  doc.save(`${base}.pdf`);
  return `${base}.pdf`;
}
