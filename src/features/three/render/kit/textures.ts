// Procedural canvas textures (deterministic, no downloads).
import * as THREE from 'three';
import { mulberry32 } from '@/engine/prng';

function canvas(size: number, draw: (c: CanvasRenderingContext2D, s: number) => void, repeat = true, srgb = true): THREE.CanvasTexture {
  const el = document.createElement('canvas');
  el.width = el.height = size;
  const c = el.getContext('2d')!;
  draw(c, size);
  const t = new THREE.CanvasTexture(el);
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}

function noise(c: CanvasRenderingContext2D, s: number, base: string, spread: number, n: number, seed: number, alpha = 0.18) {
  c.fillStyle = base;
  c.fillRect(0, 0, s, s);
  const r = mulberry32(seed);
  for (let i = 0; i < n; i++) {
    const v = Math.floor((r() - 0.5) * spread);
    c.fillStyle = `rgba(${v > 0 ? 255 : 0},${v > 0 ? 255 : 0},${v > 0 ? 255 : 0},${(Math.abs(v) / spread) * alpha})`;
    const sz = 1 + r() * 2.5;
    c.fillRect(r() * s, r() * s, sz, sz);
  }
}

export type Textures = ReturnType<typeof makeTextures>;

export function makeTextures() {
  return {
    asphalt: canvas(512, (c, s) => {
      // Fine bitumen aggregate with faint tyre-polished bands.
      noise(c, s, '#44474b', 120, 26000, 1, 0.2);
      const r = mulberry32(12);
      for (let i = 0; i < 60; i++) {
        c.fillStyle = `rgba(${r() > 0.5 ? '255,255,255' : '0,0,0'},${0.015 + r() * 0.03})`;
        c.beginPath();
        c.ellipse(r() * s, r() * s, 20 + r() * 90, 10 + r() * 40, r() * Math.PI, 0, Math.PI * 2);
        c.fill();
      }
    }),
    pavers: canvas(256, (c, s) => {
      // Grey concrete pavers in stretcher bond, a few warmer stones.
      c.fillStyle = '#8f8c86';
      c.fillRect(0, 0, s, s);
      const r = mulberry32(2);
      const bw = s / 8;
      const bh = s / 16;
      for (let y = 0; y < 16; y++)
        for (let x = 0; x < 9; x++) {
          const off = y % 2 ? bw / 2 : 0;
          const t = 0.88 + r() * 0.16;
          const warm = r() > 0.85 ? 10 : 0;
          c.fillStyle = `rgb(${Math.round((176 + warm) * t)},${Math.round((172 + warm * 0.6) * t)},${Math.round(164 * t)})`;
          c.fillRect(x * bw - off + 1, y * bh + 1, bw - 2, bh - 2);
        }
      noise(c, s, 'rgba(0,0,0,0)', 60, 3000, 21, 0.12);
    }),
    lawn: canvas(512, (c, s) => {
      // Natural turf: soft mottling and blade noise, only a whisper of mowing bands.
      c.fillStyle = '#5d7f3c';
      c.fillRect(0, 0, s, s);
      const r = mulberry32(3);
      for (let i = 0; i < 4; i++) {
        c.fillStyle = i % 2 ? 'rgba(255,255,220,0.025)' : 'rgba(0,30,0,0.025)';
        c.fillRect(0, (i * s) / 4, s, s / 4);
      }
      for (let i = 0; i < 140; i++) {
        const g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
        const warm = r() > 0.6;
        g.addColorStop(0, warm ? 'rgba(150,150,70,0.10)' : 'rgba(30,60,20,0.10)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        c.save();
        c.translate(r() * s, r() * s);
        c.scale(20 + r() * 60, 20 + r() * 60);
        c.fillStyle = g;
        c.fillRect(-1, -1, 2, 2);
        c.restore();
      }
      for (let i = 0; i < 22000; i++) {
        c.fillStyle = r() > 0.5 ? 'rgba(25,55,15,0.2)' : 'rgba(160,190,100,0.13)';
        c.fillRect(r() * s, r() * s, 1, 2 + r() * 2);
      }
    }),
    soil: canvas(256, (c, s) => noise(c, s, '#ffffff', 90, 7000, 4, 0.16), true, true),
    murrum: canvas(256, (c, s) => noise(c, s, '#b8794b', 140, 9000, 5, 0.3)),
    stone: canvas(256, (c, s) => {
      const r = mulberry32(6);
      c.fillStyle = '#8b7e6e';
      c.fillRect(0, 0, s, s);
      for (let y = 0; y < s; y += 16 + Math.floor(r() * 10)) {
        let x = -r() * 40;
        const h = 14 + r() * 10;
        while (x < s) {
          const w = 30 + r() * 50;
          const t = 0.7 + r() * 0.45;
          c.fillStyle = `rgb(${Math.round(150 * t)},${Math.round(135 * t)},${Math.round(115 * t)})`;
          c.fillRect(x + 1.5, y + 1.5, w - 3, h - 3);
          x += w;
        }
      }
    }),
    fields: canvas(1024, (c, s) => {
      const r = mulberry32(7);
      c.fillStyle = '#6f8550';
      c.fillRect(0, 0, s, s);
      const greens = ['#667f45', '#7a8f55', '#86905e', '#8f8660', '#6c8649', '#857a52', '#5a7440', '#93876a'];
      for (let i = 0; i < 70; i++) {
        c.fillStyle = greens[Math.floor(r() * greens.length)];
        c.save();
        c.translate(r() * s, r() * s);
        c.rotate((r() - 0.5) * 0.4);
        c.globalAlpha = 0.55 + r() * 0.35;
        c.fillRect(-80, -50, 80 + r() * 160, 50 + r() * 110);
        c.globalAlpha = 1;
        c.restore();
      }
      for (let i = 0; i < 20000; i++) {
        c.fillStyle = r() > 0.5 ? 'rgba(40,60,20,0.12)' : 'rgba(210,200,140,0.08)';
        c.fillRect(r() * s, r() * s, 2, 2);
      }
    }),
    kerb: canvas(64, (c, s) => {
      for (let i = 0; i < 4; i++) {
        c.fillStyle = i % 2 ? '#1d1d1d' : '#f2c200';
        c.fillRect((i * s) / 4, 0, s / 4, s);
      }
    }),
    hatch: canvas(64, (c, s) => {
      c.clearRect(0, 0, s, s);
      c.strokeStyle = 'rgba(255,107,26,0.85)';
      c.lineWidth = 6;
      for (let i = -s; i < 2 * s; i += 16) {
        c.beginPath();
        c.moveTo(i, 0);
        c.lineTo(i + s, s);
        c.stroke();
      }
    }),
    glow: canvas(128, (c, s) => {
      const g = c.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
      g.addColorStop(0, 'rgba(255,214,160,0.9)');
      g.addColorStop(0.2, 'rgba(255,196,130,0.5)');
      g.addColorStop(0.5, 'rgba(255,180,110,0.14)');
      g.addColorStop(1, 'rgba(255,170,90,0)');
      c.fillStyle = g;
      c.fillRect(0, 0, s, s);
    }, false),
    water: canvas(256, (c, s) => {
      const g = c.createLinearGradient(0, 0, s, s);
      g.addColorStop(0, '#2f8fb0');
      g.addColorStop(1, '#2a6f95');
      c.fillStyle = g;
      c.fillRect(0, 0, s, s);
      const r = mulberry32(9);
      c.strokeStyle = 'rgba(255,255,255,0.12)';
      for (let i = 0; i < 90; i++) {
        c.beginPath();
        const x = r() * s;
        const y = r() * s;
        c.moveTo(x, y);
        c.quadraticCurveTo(x + 10, y - 3, x + 22, y);
        c.stroke();
      }
    }),
    ripples: (() => {
      // Tileable ripple normal map from summed sine waves (linear, not sRGB).
      const t = canvas(256, (c, s) => {
        const img = c.createImageData(s, s);
        const r = mulberry32(14);
        const waves = Array.from({ length: 9 }, () => ({ kx: Math.round(1 + r() * 7) * (r() > 0.5 ? 1 : -1), ky: Math.round(1 + r() * 7) * (r() > 0.5 ? 1 : -1), a: 0.4 + r(), ph: r() * 6.28 }));
        for (let y = 0; y < s; y++)
          for (let x = 0; x < s; x++) {
            let dx = 0;
            let dy = 0;
            for (const w of waves) {
              const ang = ((w.kx * x + w.ky * y) / s) * Math.PI * 2 + w.ph;
              const cs = Math.cos(ang) * w.a;
              dx += cs * w.kx;
              dy += cs * w.ky;
            }
            const nx = -dx * 0.04;
            const ny = -dy * 0.04;
            const l = Math.hypot(nx, ny, 1);
            const i = (y * s + x) * 4;
            img.data[i] = ((nx / l) * 0.5 + 0.5) * 255;
            img.data[i + 1] = ((ny / l) * 0.5 + 0.5) * 255;
            img.data[i + 2] = ((1 / l) * 0.5 + 0.5) * 255;
            img.data[i + 3] = 255;
          }
        c.putImageData(img, 0, 0);
      }, true, false);
      return t;
    })(),
    track: canvas(128, (c, s) => {
      c.fillStyle = '#b5473a';
      c.fillRect(0, 0, s, s);
      c.fillStyle = 'rgba(255,255,255,0.9)';
      for (let i = 1; i < 4; i++) c.fillRect(0, (i * s) / 4 - 1, s, 2);
    }),
    turf: canvas(256, (c, s) => {
      c.fillStyle = '#3f9a3f';
      c.fillRect(0, 0, s, s);
      for (let i = 0; i < 6; i++) {
        c.fillStyle = i % 2 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.05)';
        c.fillRect(0, (i * s) / 6, s, s / 6);
      }
    }),
  };
}

export function disposeTextures(t: Textures) {
  Object.values(t).forEach((x) => x.dispose());
}
