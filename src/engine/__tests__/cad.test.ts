import { describe, expect, it } from 'vitest';
import { areaOf, boxSelect, findSnap, length, mirrorAcross, moveGrip, ortho, parsePoint, rectangle, rotateAbout, snapSources, type CadEntity } from '../cad';

const line = (id: string, ax: number, ay: number, bx: number, by: number): CadEntity => ({ id, layer: 'notes', kind: 'line', a: { x: ax, y: ay }, b: { x: bx, y: by } });
const close = (a: { x: number; y: number }, x: number, y: number) => {
  expect(a.x).toBeCloseTo(x, 6);
  expect(a.y).toBeCloseTo(y, 6);
};

describe('cad typed input', () => {
  const last = { x: 10, y: 10 };
  it('absolute, relative, polar and direct distance', () => {
    close(parsePoint('3, 4', last, null)!, 3, 4);
    close(parsePoint('@5,-2', last, null)!, 15, 8);
    close(parsePoint('@10<90', last, null)!, 10, 20);
    close(parsePoint('@10<180', last, null)!, 0, 10);
    // 30 m towards the cursor (cursor due east).
    close(parsePoint('30', last, { x: 100, y: 10 })!, 40, 10);
    expect(parsePoint('@5,5', null, null)).toBeNull();
    expect(parsePoint('abc', last, null)).toBeNull();
  });
});

describe('cad snapping', () => {
  const ents = [line('a', 0, 0, 10, 0), line('b', 5, -5, 5, 5)];
  const src = snapSources(ents);
  it('prefers endpoints, then intersections, then midpoints', () => {
    expect(findSnap(src, { x: 0.2, y: 0.1 }, 0.5, null)!.kind).toBe('end');
    const i = findSnap(src, { x: 5.2, y: 0.2 }, 0.5, null)!;
    expect(i.kind).toBe('int');
    close(i.p, 5, 0);
    expect(findSnap(src, { x: 5.1, y: 4.9 }, 0.5, null)!.kind).toBe('end');
    const m = findSnap(snapSources([line('c', 0, 0, 10, 0)]), { x: 5.1, y: 0.2 }, 0.5, null)!;
    expect(m.kind).toBe('mid');
  });
  it('finds the perpendicular foot from the last point', () => {
    const s = findSnap(snapSources([line('c', 0, 0, 10, 0)]), { x: 3.1, y: 0.2 }, 0.5, { x: 3, y: 8 }, new Set(['perp']))!;
    expect(s.kind).toBe('perp');
    close(s.p, 3, 0);
  });
  it('ortho follows the layout grid angle', () => {
    close(ortho({ x: 0, y: 0 }, { x: 10, y: 1 }, 0), 10, 0);
    const p = ortho({ x: 0, y: 0 }, { x: 7, y: 7.5 }, 45);
    expect(Math.abs(p.x - p.y)).toBeLessThan(1e-9);
  });
});

describe('cad geometry', () => {
  it('measures and rotates', () => {
    const sq: CadEntity = { id: 's', layer: 'plots', kind: 'poly', closed: true, pts: rectangle({ x: 0, y: 0 }, { x: 12, y: 20 }, 0) };
    expect(areaOf(sq)).toBeCloseTo(240, 6);
    expect(length(sq)).toBeCloseTo(64, 6);
    const r = rotateAbout(sq, { x: 0, y: 0 }, 90);
    expect(areaOf(r)).toBeCloseTo(240, 6);
    const tilted: CadEntity = { ...sq, pts: rectangle({ x: 0, y: 0 }, { x: 0, y: 10 }, 45) };
    expect(areaOf(tilted)).toBeCloseTo(50, 6);
  });
  it('mirrors and flips dimension side', () => {
    const d: CadEntity = { id: 'd', layer: 'dims', kind: 'dim', a: { x: 0, y: 0 }, b: { x: 10, y: 0 }, off: 2 };
    const m = mirrorAcross(d, { x: 0, y: 5 }, { x: 10, y: 5 });
    expect(m.kind === 'dim' && m.a.y).toBeCloseTo(10, 6);
    expect(m.kind === 'dim' && m.off).toBe(-2);
  });
  it('edits grips', () => {
    const c: CadEntity = { id: 'c', layer: 'notes', kind: 'circle', c: { x: 0, y: 0 }, r: 1 };
    const g = moveGrip(c, 1, { x: 0, y: 5 });
    expect(g.kind === 'circle' && g.r).toBeCloseTo(5, 6);
  });
  it('window vs crossing selection', () => {
    const ents = [line('in', 1, 1, 2, 2), line('across', -5, 1, 5, 1)];
    expect(boxSelect(ents, { x: 0, y: 0 }, { x: 3, y: 3 }, false)).toEqual(['in']);
    expect(boxSelect(ents, { x: 3, y: 3 }, { x: 0, y: 0 }, true).sort()).toEqual(['across', 'in']);
  });
});

describe('cad DXF export', () => {
  it('writes drawn entities on CAD-<layer> layers declared in the layer table', async () => {
    const { toDxf } = await import('../../features/reports/dxf');
    const { generate } = await import('../layout');
    const { defaultParams } = await import('../defaults');
    const p = defaultParams();
    p.cad.entities = [
      line('l', 0, 0, 10, 0),
      { id: 'c', layer: 'plots', kind: 'circle', c: { x: 0, y: 0 }, r: 3 },
      { id: 't', layer: 'notes', kind: 'text', p: { x: 1, y: 1 }, text: 'GATE', h: 2, rot: 0 },
      { id: 'd', layer: 'dims', kind: 'dim', a: { x: 0, y: 0 }, b: { x: 12, y: 0 }, off: 3 },
    ];
    const dxf = toDxf(generate(p));
    const tables = dxf.slice(dxf.indexOf('TABLES'), dxf.indexOf('ENTITIES'));
    for (const name of ['CAD-NOTES', 'CAD-PLOTS', 'CAD-DIMENSIONS']) expect(tables).toContain(name);
    expect(dxf).toMatch(/0\nCIRCLE\n8\nCAD-PLOTS/);
    expect(dxf).toMatch(/0\nTEXT\n8\nCAD-NOTES[\s\S]*?\n1\nGATE/);
    expect(dxf).toContain('12.00');
  });
});
