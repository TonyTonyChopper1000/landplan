// Plan symbols: the outline of each piece from above, in house metres. SVG, PDF and DXF draw the same lines.
import type { Placed } from '../types';
import { itemOf } from './catalog';
import { sizeOf } from './place';

type P = [number, number];
export type SymbolLine = { pts: P[]; closed: boolean; fill?: boolean };

const rect = (x: number, y: number, w: number, d: number, r = 0): P[] => {
  if (!r)
    return [
      [x, y],
      [x + w, y],
      [x + w, y + d],
      [x, y + d],
    ];
  const out: P[] = [];
  const c: [number, number, number][] = [
    [x + w - r, y + d - r, 0],
    [x + r, y + d - r, 1],
    [x + r, y + r, 2],
    [x + w - r, y + r, 3],
  ];
  for (const [cx, cy, q] of c)
    for (let i = 0; i <= 3; i++) {
      const a = (q + i / 3) * (Math.PI / 2);
      out.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
    }
  return out;
};
const oval = (x: number, y: number, rx: number, ry = rx, n = 20): P[] =>
  Array.from(
    { length: n },
    (_, i): P => [x + Math.cos((i / n) * 2 * Math.PI) * rx, y + Math.sin((i / n) * 2 * Math.PI) * ry],
  );
const f = (pts: P[]): SymbolLine => ({ pts, closed: true, fill: true });
const o = (pts: P[]): SymbolLine => ({ pts, closed: true });
const l = (...pts: P[]): SymbolLine => ({ pts, closed: false });

/** In the item's own frame: front faces -y, centred. */
function shape(id: string, w: number, d: number): SymbolLine[] {
  const x = -w / 2;
  const y = -d / 2;
  const back = d / 2;
  if (id.startsWith('bed_')) {
    const two = w > 1.2;
    const pw = (w - 0.2) / (two ? 2 : 1);
    return [
      f(rect(x, y, w, d, 0.04)),
      l([x, back - 0.08], [-x, back - 0.08]),
      ...(two ? [0, 1] : [0]).map((i) =>
        o(rect(x + 0.1 + pw * i + 0.02, back - 0.52, pw - 0.04, 0.36, 0.07)),
      ),
      l([x, back - 0.68], [-x, back - 0.68]),
      l([-x, back - 0.68], [-x - 0.45, back - 1.02], [x, back - 1.02]),
    ];
  }
  if (id.startsWith('sofa') || id === 'armchair') {
    const a = id === 'armchair' ? 0.11 : 0.17;
    const n = id === 'sofa3' ? 3 : id === 'sofa2' ? 2 : 1;
    const s = (w - 2 * a) / n;
    return [
      f(rect(x, y, w, d, 0.1)),
      o(rect(x + a, back - 0.22, w - 2 * a, 0.2, 0.05)),
      ...Array.from({ length: n }, (_, i) =>
        o(rect(x + a + s * i + 0.01, y + 0.03, s - 0.02, d - 0.27, 0.05)),
      ),
    ];
  }
  if (/chair/.test(id))
    return [
      f(rect(x + 0.02, y, w - 0.04, d - 0.04, 0.08)),
      l([x + 0.02, back - 0.05], [x + 0.02, back], [-x - 0.02, back], [-x - 0.02, back - 0.05]),
    ];
  switch (id) {
    case 'coffee_table':
    case 'dining4':
    case 'dining6':
      return [f(rect(x, y, w, d, 0.05)), o(rect(x + 0.05, y + 0.05, w - 0.1, d - 0.1, 0.03))];
    case 'garden_table':
    case 'side_table':
      return [f(oval(0, 0, w / 2))];
    case 'floor_lamp':
      return [f(oval(0, 0, w / 2)), l([x, 0], [-x, 0]), l([0, y], [0, back])];
    case 'tv_unit':
      return [f(rect(x, y, w, d)), f(rect(-0.73, back - 0.12, 1.46, 0.05))];
    case 'rug':
      return [o(rect(x, y, w, d)), o(rect(x + 0.07, y + 0.07, w - 0.14, d - 0.14))];
    case 'wardrobe2':
    case 'wardrobe4':
      return [
        f(rect(x, y, w, d)),
        l([x + 0.05, 0], [-x - 0.05, 0]),
        ...Array.from({ length: Math.floor((w - 0.1) / 0.12) }, (_, i) =>
          l([x + 0.11 + i * 0.12, -0.2], [x + 0.09 + i * 0.12, 0.2]),
        ),
      ];
    case 'counter_sink':
      return [f(rect(x, y, w, d)), o(rect(-0.26, -0.21, 0.52, 0.36, 0.05)), l([0, 0.22], [0, 0.06])];
    case 'counter_hob':
      return [
        f(rect(x, y, w, d)),
        o(rect(-0.31, -0.25, 0.62, 0.44, 0.03)),
        o(oval(-0.17, 0.05, 0.08)),
        o(oval(0.17, 0.05, 0.07)),
        o(oval(0, -0.1, 0.055)),
      ];
    case 'fridge':
      return [f(rect(x, y, w, d)), l([x, y + 0.06], [-x, y + 0.06]), l([x, back], [-x, y + 0.06])];
    case 'wc':
      return [
        f(rect(x, back - 0.18, w, 0.18, 0.03)),
        f(oval(0, y + 0.27, 0.18, 0.26)),
        o(oval(0, y + 0.25, 0.12, 0.17)),
      ];
    case 'vanity':
      return [
        f(rect(x, y, w, d)),
        o(oval(0, -0.02, Math.min(0.2, w * 0.3), Math.min(0.16, d * 0.34))),
        l([0, back - 0.05], [0, back - 0.14]),
      ];
    case 'shower':
      return [f(rect(x, y, w, d)), l([x, y], [-x, back]), l([-x, y], [x, back]), o(oval(0, 0, 0.06))];
    case 'bathtub':
      return [
        f(rect(x, y, w, d, 0.2)),
        o(rect(x + 0.07, y + 0.07, w - 0.14, d - 0.14, 0.18)),
        o(oval(x + 0.22, 0, 0.03)),
      ];
    case 'washer':
      return [f(rect(x, y, w, d)), o(oval(0, 0, 0.2))];
    case 'desk':
      return [f(rect(x, y, w, d)), o(rect(-0.24, -0.17, 0.32, 0.22, 0.01))];
    case 'dresser':
      return [
        f(rect(x, back - 0.42, w, 0.42)),
        f(rect(-0.2, y, 0.4, d - 0.44, 0.08)),
        l([-0.34, back - 0.03], [0.34, back - 0.03]),
      ];
    case 'mandir':
      return [f(rect(x, y, w, d)), l([x, y], [0, back], [-x, y])];
    case 'jhula':
      return [
        f(rect(-0.58, -0.25, 1.16, 0.5, 0.05)),
        l([x, y], [x, back]),
        l([-x, y], [-x, back]),
        l([x, 0], [-x, 0]),
      ];
    case 'planter':
      return [
        f(rect(x, y, w, d)),
        ...Array.from({ length: 5 }, (_, i) =>
          o(oval(x + (w * (i + 0.5)) / 5, 0, Math.min(d, w / 5) * 0.4, undefined, 10)),
        ),
      ];
    case 'car':
      return [
        f(rect(-0.87, y, 1.74, d, 0.32)),
        o(rect(-0.72, y + 1.0, 1.44, 0.6, 0.16)),
        o(rect(-0.7, back - 0.72, 1.4, 0.4, 0.14)),
        l([-0.72, y + 1.6], [-0.7, back - 0.72]),
        l([0.72, y + 1.6], [0.7, back - 0.72]),
        o(rect(-0.98, y + 1.32, 0.13, 0.16, 0.03)),
        o(rect(0.85, y + 1.32, 0.13, 0.16, 0.03)),
      ];
  }
  if (/plant|tree|palm|shrub/.test(id)) {
    const r = Math.min(w, d) / 2;
    return [
      f(
        Array.from({ length: 28 }, (_, i): P => {
          const a = (i / 28) * 2 * Math.PI;
          const k = r * (i % 2 ? 0.82 : 1);
          return [Math.cos(a) * k, Math.sin(a) * k];
        }),
      ),
      o(oval(0, 0, r * 0.18, undefined, 8)),
    ];
  }
  if (itemOf(id)?.round) return [f(oval(0, 0, w / 2, d / 2))];
  return [f(rect(x, y, w, d))];
}

export function symbolOf(p: Placed): SymbolLine[] {
  const it = itemOf(p.k);
  // Lights, fans and wall pieces are above the cut of a floor plan.
  if (!it || it.z !== undefined) return [];
  const [w, d] = sizeOf(p);
  const a = (p.rot * Math.PI) / 180;
  const c = Math.cos(a);
  const s = Math.sin(a);
  return shape(it.id, w, d).map((q) => ({
    ...q,
    pts: q.pts.map(([x, y]): P => [p.x + x * c - y * s, p.y + x * s + y * c]),
  }));
}
