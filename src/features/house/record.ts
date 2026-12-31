// Records the tour as a video file: the 3D picture, the plan with your position, and the room's name, drawn together.
import type { Pt } from '@/engine/geometry';
import { floorDrawing, len, type HouseUnits } from '@/house/drawing';
import { itemsToSvg } from '@/house/exports';
import { clearBox, d, w } from '@/house/geom';
import { Sight } from '@/house/nav';
import type { HouseRecord } from '@/house/types';
import { PRINT } from '@/theme/print';
import { onPaper, planFrame, type Here } from './MiniPlan';

const W = 1280;
const H = 720;
const TYPES = [
  'video/mp4;codecs=avc1.42E01F',
  'video/webm;codecs=vp9',
  'video/webm;codecs=vp8',
  'video/webm',
];
export const canRecord = () =>
  typeof MediaRecorder !== 'undefined' &&
  'captureStream' in HTMLCanvasElement.prototype &&
  TYPES.some((t) => MediaRecorder.isTypeSupported(t));

export type Overlay = {
  draw: (g: CanvasRenderingContext2D, here: Here, room: string | null, title: string) => void;
};

/** The plan pop-up and caption, for the video and for stills. */
export async function overlayFor(h: HouseRecord, units: HouseUnits): Promise<Overlay> {
  const plan = h.plan!;
  const v = planFrame(plan);
  const k = Math.min(300 / v.w, 270 / v.h);
  const [pw, ph] = [Math.round(v.w * k), Math.round(v.h * k)];
  const maps = await Promise.all(
    plan.floors.map(async (f) => {
      const body = itemsToSvg(
        floorDrawing(plan, h.site, f.level, { units, dimensions: false, labels: false, site: false }),
      );
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${pw * 2}" height="${ph * 2}" viewBox="${v.x} ${v.y} ${v.w} ${v.h}">${body}</svg>`;
      const i = new Image();
      i.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
      await i.decode();
      return i;
    }),
  );
  const sight = new Sight(plan);
  const card = (g: CanvasRenderingContext2D, x: number, y: number, a: number, b: number) => {
    g.save();
    g.shadowColor = 'rgba(8,24,38,.35)';
    g.shadowBlur = 18;
    g.shadowOffsetY = 4;
    g.fillStyle = PRINT.paper;
    g.beginPath();
    g.roundRect(x, y, a, b, 10);
    g.fill();
    g.restore();
  };
  return {
    draw: (g, here, room, title) => {
      const x = W - pw - 36;
      const y = H - ph - 36;
      card(g, x - 10, y - 10, pw + 20, ph + 20);
      g.drawImage(maps[here.level], x, y, pw, ph);
      const P = (p: Pt): [number, number] => [x + (p.x - v.x) * k, y + (-p.y - v.y) * k];
      const r = plan.floors[here.level].rooms.find((q) => q.id === room);
      g.save();
      g.beginPath();
      g.rect(x, y, pw, ph);
      g.clip();
      if (r) {
        const c = clearBox(r, plan);
        const [a, b] = P({ x: c.x0, y: c.y1 });
        g.strokeStyle = '#0369a1';
        g.lineWidth = 2.5;
        g.strokeRect(a, b, w(c) * k, d(c) * k);
      }
      const e = onPaper(plan, here);
      const F = plan.footprint;
      const inside = here.x > F.x0 && here.x < F.x1 && here.y > F.y0 && here.y < F.y1;
      if (inside) {
        g.beginPath();
        sight
          .cone(here.level, here.x, here.y, here.yaw, here.fov, 14)
          .forEach((q, i) => (i ? g.lineTo(...P(q)) : g.moveTo(...P(q))));
        g.closePath();
        g.fillStyle = 'rgba(3,105,161,.28)';
        g.fill();
      }
      const [cx, cy] = P(e);
      g.translate(cx, cy);
      g.rotate(-here.yaw);
      g.fillStyle = '#0369a1';
      g.strokeStyle = '#fff';
      g.lineWidth = 2.5;
      g.beginPath();
      g.arc(0, 0, 9, 0, 7);
      g.fill();
      g.stroke();
      g.fillStyle = '#fff';
      g.beginPath();
      g.moveTo(5.5, 0);
      g.lineTo(-3.5, -4);
      g.lineTo(-3.5, 4);
      g.fill();
      g.restore();
      // Caption.
      const c = r && clearBox(r, plan);
      const l1 = r?.name ?? title;
      const l2 = [plan.floors[here.level].name, c && `${len(w(c), units)} × ${len(d(c), units)}`]
        .filter(Boolean)
        .join('   ');
      const face = getComputedStyle(document.body).fontFamily;
      g.textBaseline = 'alphabetic';
      g.font = `600 26px ${face}`;
      const a = g.measureText(l1).width;
      g.font = `400 17px ${face}`;
      const tw = Math.max(a, g.measureText(l2).width) + 40;
      card(g, 26, H - 106, tw, 80);
      g.fillStyle = PRINT.ink;
      g.font = `600 26px ${face}`;
      g.fillText(l1, 46, H - 70);
      g.fillStyle = PRINT.muted;
      g.font = `400 17px ${face}`;
      g.fillText(l2, 46, H - 43);
    },
  };
}

/** Fill the frame with the 3D canvas, cropping its longer side. */
export function cover(g: CanvasRenderingContext2D, src: HTMLCanvasElement) {
  const s = Math.max(W / src.width, H / src.height);
  g.drawImage(src, (W - src.width * s) / 2, (H - src.height * s) / 2, src.width * s, src.height * s);
}
export const frameCanvas = () => {
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  return c;
};

export function startRecording(overlay: Overlay) {
  const c = frameCanvas();
  const g = c.getContext('2d')!;
  const type = TYPES.find((t) => MediaRecorder.isTypeSupported(t))!;
  const rec = new MediaRecorder(c.captureStream(30), { mimeType: type, videoBitsPerSecond: 9_000_000 });
  const parts: Blob[] = [];
  rec.ondataavailable = (e) => e.data.size && parts.push(e.data);
  const done = new Promise<Blob>(
    (res) => (rec.onstop = () => res(new Blob(parts, { type: type.split(';')[0] }))),
  );
  rec.start(1000);
  return {
    frame: (src: HTMLCanvasElement, here: Here, room: string | null, title: string) => {
      cover(g, src);
      overlay.draw(g, here, room, title);
    },
    stop: () => {
      if (rec.state !== 'inactive') rec.stop();
      return done;
    },
    ext: type.includes('mp4') ? 'mp4' : 'webm',
  };
}
