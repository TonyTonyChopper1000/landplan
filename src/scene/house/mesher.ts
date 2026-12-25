// Collects quads by material and turns them into one geometry each. Coordinates in are plan metres with z up;
// geometry out is three.js space (y up, -z into the site). UVs are metres, so every texture keeps its real size.
import * as THREE from 'three';

type V3 = [number, number, number];
type Buf = { p: number[]; n: number[]; u: number[]; i: number[] };
/** Faces of a box: top, bottom, and the sides that face front (-y), rear (+y), left (-x), right (+x). */
export type Face = 't' | 'b' | 'f' | 'r' | 'l' | 'x';

export class Mesher {
  private buf = new Map<string, Buf>();
  quad(key: string, a: V3, b: V3, c: V3, d: V3, uv?: [number, number][]) {
    let q = this.buf.get(key);
    if (!q) this.buf.set(key, (q = { p: [], n: [], u: [], i: [] }));
    const e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const f = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
    const n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]];
    const l = Math.hypot(n[0], n[1], n[2]) || 1;
    const N = n.map((v) => v / l);
    const at = q.p.length / 3;
    [a, b, c, d].forEach((v, k) => {
      q.p.push(v[0], v[2], -v[1]);
      q.n.push(N[0], N[2], -N[1]);
      const [A, B, C] = N.map(Math.abs);
      const t = uv?.[k] ?? (C > 0.7 ? [v[0], v[1]] : B >= A ? [v[0], v[2]] : [v[1], v[2]]);
      q.u.push(t[0], t[1]);
    });
    q.i.push(at, at + 1, at + 2, at, at + 2, at + 3);
  }
  /** An upright box. `keys` overrides the material of single faces; null leaves a face out. */
  box(
    key: string,
    x0: number,
    x1: number,
    y0: number,
    y1: number,
    z0: number,
    z1: number,
    keys: Partial<Record<Face, string | null>> = {},
  ) {
    if (x1 - x0 < 1e-4 || y1 - y0 < 1e-4 || z1 - z0 < 1e-4) return;
    const k = (f: Face) => (keys[f] === undefined ? key : keys[f]);
    const put = (f: Face, a: V3, b: V3, c: V3, d: V3) => {
      const m = k(f);
      if (m) this.quad(m, a, b, c, d);
    };
    put('t', [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]);
    put('b', [x0, y1, z0], [x1, y1, z0], [x1, y0, z0], [x0, y0, z0]);
    put('f', [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]);
    put('r', [x1, y1, z0], [x0, y1, z0], [x0, y1, z1], [x1, y1, z1]);
    put('l', [x0, y1, z0], [x0, y0, z0], [x0, y0, z1], [x0, y1, z1]);
    put('x', [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]);
  }
  /** A square bar between two points. */
  bar(key: string, a: V3, b: V3, t: number, tz = t) {
    const d: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const flat = Math.hypot(d[0], d[1]);
    const s: V3 = flat < 1e-6 ? [t / 2, 0, 0] : [(-d[1] / flat) * (t / 2), (d[0] / flat) * (t / 2), 0];
    const u: V3 = flat < 1e-6 ? [0, t / 2, 0] : [0, 0, tz / 2];
    const P = (o: V3, i: number, j: number): V3 => [
      o[0] + s[0] * i + u[0] * j,
      o[1] + s[1] * i + u[1] * j,
      o[2] + s[2] * i + u[2] * j,
    ];
    const ring = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ];
    ring.forEach(([i, j], k) => {
      const [m, n] = ring[(k + 1) % 4];
      this.quad(key, P(a, m, n), P(a, i, j), P(b, i, j), P(b, m, n));
    });
    this.quad(key, P(a, -1, -1), P(a, 1, -1), P(a, 1, 1), P(a, -1, 1));
    this.quad(key, P(b, 1, -1), P(b, -1, -1), P(b, -1, 1), P(b, 1, 1));
  }
  /** An upright cylinder. */
  drum(key: string, x: number, y: number, r: number, z0: number, z1: number, n = 24) {
    const at = (k: number, z: number): V3 => [
      x + Math.cos((k / n) * 2 * Math.PI) * r,
      y + Math.sin((k / n) * 2 * Math.PI) * r,
      z,
    ];
    for (let k = 0; k < n; k++) {
      this.quad(key, at(k, z0), at(k + 1, z0), at(k + 1, z1), at(k, z1));
      this.quad(key, [x, y, z1], at(k, z1), at(k + 0.5, z1), at(k + 1, z1));
    }
  }
  done(): Map<string, THREE.BufferGeometry> {
    const out = new Map<string, THREE.BufferGeometry>();
    for (const [k, q] of this.buf) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(q.p, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(q.n, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(q.u, 2));
      g.setIndex(q.i);
      out.set(k, g);
    }
    return out;
  }
}
