import { bbox, rotate, type Poly, type Pt } from './geometry';

/** World point → place on the parcel by true compass. x runs −1 (west) to 1 (east), y runs −1 (south) to 1 (north). */
export function compassFrame(parcel: Poly, northOffset: number): (p: Pt) => Pt {
  // Bearings are world bearing plus northOffset, so turning clockwise by the offset puts true north up.
  const t = (-northOffset * Math.PI) / 180;
  const b = bbox(parcel.map((p) => rotate(p, t)));
  const w = Math.max(1e-6, b.x1 - b.x0);
  const h = Math.max(1e-6, b.y1 - b.y0);
  return (p) => {
    const q = rotate(p, t);
    return { x: (2 * (q.x - b.x0)) / w - 1, y: (2 * (q.y - b.y0)) / h - 1 };
  };
}

/** The same frame as rectangles: one ninth of the site, as a world polygon. cx and cy are −1, 0 or 1. */
export function ninth(parcel: Poly, northOffset: number, cx: number, cy: number): Poly {
  const t = (-northOffset * Math.PI) / 180;
  const b = bbox(parcel.map((p) => rotate(p, t)));
  const w = (b.x1 - b.x0) / 3;
  const h = (b.y1 - b.y0) / 3;
  const x = b.x0 + (cx + 1) * w;
  const y = b.y0 + (cy + 1) * h;
  return [
    { x, y },
    { x: x + w, y },
    { x: x + w, y: y + h },
    { x, y: y + h },
  ].map((p) => rotate(p, -t));
}
