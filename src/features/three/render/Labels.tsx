// Batched SDF labels: plot numbers/dimensions/areas on the ground, painted road names,
// billboard amenity labels and the gate name board.
import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { Billboard, Text } from '@react-three/drei';
import { BatchedText, Text as TText } from 'troika-three-text';
import { area as fmtArea } from '@/lib/format';
import type { Units } from '@/lib/format';
import type { SceneCtx } from './kit/ctx';
import { useRender } from './store';

export const FONT = '/fonts/Manrope-SemiBold.ttf';
export const FONT_BOLD = '/fonts/Manrope-Bold.ttf';

/** Rotate text so its "up" points away from the hero camera (which sits outside the gate). */
export function readable(ctx: SceneCtx, rz: number) {
  const ox = -ctx.gate.inward.x;
  const oy = -ctx.gate.inward.y;
  return -Math.sin(rz) * ox + Math.cos(rz) * oy > 0 ? rz + Math.PI : rz;
}

function makeBatch(
  items: {
    text: string;
    x: number;
    y: number;
    z: number;
    rz: number;
    size: number;
    color: string;
    outline?: string;
  }[],
  opacity = 1,
) {
  const batch = new BatchedText();
  batch.font = FONT;
  for (const it of items) {
    const t = new TText();
    t.text = it.text;
    t.font = FONT;
    t.fontSize = it.size;
    t.anchorX = 'center';
    t.anchorY = 'middle';
    t.color = it.color;
    t.fillOpacity = opacity;
    if (it.outline) {
      t.outlineWidth = '7%';
      t.outlineColor = it.outline;
    }
    t.position.set(it.x, it.y, it.z);
    t.rotation.set(-Math.PI / 2, 0, it.rz);
    batch.add(t);
  }
  batch.sync();
  return batch;
}

export function PlotLabels({ ctx, top, units }: { ctx: SceneCtx; top: number; units: Units }) {
  const show = useRender((s) => s.layers.labels);
  const farm = ctx.type === 'farm';
  const { nums, details } = useMemo(() => {
    const nums: Parameters<typeof makeBatch>[0] = [];
    const det: Parameters<typeof makeBatch>[0] = [];
    for (const p of ctx.layout.plots) {
      const s = Math.max(0.9, Math.min(farm ? 6 : 3, Math.min(p.width, p.depth) * 0.26));
      // Text reads along the frontage; numbers sit nearer the road, details below.
      const rz = readable(ctx, ctx.theta);
      const back = {
        x: -Math.sin(ctx.theta) * (p.row === 1 ? -1 : 1),
        y: Math.cos(ctx.theta) * (p.row === 1 ? -1 : 1),
      };
      const c = p.centroid;
      const off = Math.min(p.depth * 0.18, s * 0.9);
      const ty = ctx.type === 'villas' ? 0.6 : top + 0.03;
      const pc =
        ctx.type === 'villas'
          ? { x: c.x - back.x * (p.depth / 2 - 1.6), y: c.y - back.y * (p.depth / 2 - 1.6) }
          : { x: c.x - back.x * off * 0.3, y: c.y - back.y * off * 0.3 };
      // Open plots: dark numbers painted on the pad read better than white on pale ground.
      const dark = ctx.type !== 'villas';
      nums.push({
        text: String(p.no),
        x: pc.x,
        y: ty,
        z: -pc.y,
        rz,
        size: ctx.type === 'villas' ? Math.min(1.4, s) : s,
        color: dark ? '#1d2618' : '#ffffff',
        outline: dark ? undefined : '#20262c',
      });
      if (ctx.type !== 'villas') {
        const dc = { x: c.x + back.x * off, y: c.y + back.y * off };
        det.push({
          text: `${p.width.toFixed(1)} × ${p.depth.toFixed(1)} m\n${fmtArea(p.area, units)}`,
          x: dc.x,
          y: ty,
          z: -dc.y,
          rz,
          size: s * 0.36,
          color: '#2b3524',
        });
      }
    }
    return { nums: makeBatch([...nums, ...det]), details: null as BatchedText | null };
  }, [ctx, top, units, farm]);
  useEffect(
    () => () => {
      nums.dispose();
      details?.dispose();
    },
    [nums, details],
  );
  const { camera, controls } = useThree();
  const [near, setNear] = useState(false);
  useFrame(() => {
    const target = (controls as unknown as { target?: THREE.Vector3 } | null)?.target;
    const d = (camera as THREE.OrthographicCamera).isOrthographicCamera
      ? 1000 / (camera as THREE.OrthographicCamera).zoom
      : target
        ? camera.position.distanceTo(target)
        : camera.position.y * 2;
    const n = d < Math.max(140, ctx.size * 0.42);
    if (n !== near) setNear(n);
  });
  if (!show) return null;
  return (
    <>
      <primitive object={nums} />
      {details && near && <primitive object={details} />}
    </>
  );
}

export function RoadLabels({ ctx }: { ctx: SceneCtx }) {
  const show = useRender((s) => s.layers.labels);
  const batch = useMemo(
    () =>
      ctx.roadLabels.length
        ? makeBatch(
            ctx.roadLabels.map((r) => ({
              text: r.text,
              x: r.p.x,
              y: 0.06,
              z: -r.p.y,
              rz: readable(ctx, r.angle),
              size: r.size,
              color: '#f2f2ea',
            })),
            0.82,
          )
        : null,
    [ctx],
  );
  useEffect(() => () => batch?.dispose(), [batch]);
  if (!show || !batch) return null;
  return <primitive object={batch} />;
}

const PRIORITY: Record<string, number> = { entry: 0, garden: 1, water: 1, amenity: 3, gate: 9 };
type TroikaText = THREE.Mesh & { fillOpacity: number; outlineOpacity: number; text: string };

/**
 * Billboard amenity labels with decluttering: garden and water names always (fading with distance),
 * amenity items only once the viewer is zoomed in, and any label that would overlap a more important
 * one on screen is hidden. About 30 labels, so the per-frame projection is cheap.
 */
export function AmenityLabels({ ctx }: { ctx: SceneCtx }) {
  const show = useRender((s) => s.layers.amenities && s.layers.labels);
  const gate = ctx.labels.find((l) => l.kind === 'gate');
  const out = Math.atan2(-ctx.gate.inward.x, -ctx.gate.inward.y);
  const items = useMemo(() => ctx.labels.filter((l) => l.kind !== 'gate'), [ctx]);
  const refs = useRef<(TroikaText | null)[]>([]);
  const groups = useRef<(THREE.Group | null)[]>([]);
  const { camera, size: vp, invalidate } = useThree();
  const shown = useRef<number[]>([]);
  const tmp = useMemo(() => new THREE.Vector3(), []);
  useEffect(() => {
    shown.current = [];
    invalidate();
  }, [show, items, invalidate]);
  useFrame(() => {
    if (!show) return;
    const walk = camera.position.y < 3;
    const ortho = (camera as THREE.OrthographicCamera).isOrthographicCamera;
    const fov = ((camera as THREE.PerspectiveCamera).fov ?? 38) * (Math.PI / 180);
    const zoomedIn = Math.max(140, ctx.size * 0.45);
    const order = items
      .map((l, i) => ({ l, i, d: camera.position.distanceTo(tmp.set(l.p.x, l.h, -l.p.y)) }))
      .sort((a, b) => PRIORITY[a.l.kind] - PRIORITY[b.l.kind] || a.d - b.d);
    const rects: [number, number, number, number][] = [];
    let changed = false;
    for (const { l, i, d } of order) {
      const max =
        l.kind === 'amenity'
          ? walk
            ? 70
            : zoomedIn
          : l.kind === 'entry'
            ? walk
              ? 80
              : ctx.size * 6
            : walk
              ? 110
              : ctx.size * 6;
      let a = Math.max(0, Math.min(1, (max - d) / (max * 0.25)));
      if (a > 0) {
        tmp.set(l.p.x, l.h, -l.p.y).project(camera);
        if (tmp.z > 1 || Math.abs(tmp.x) > 1.2 || Math.abs(tmp.y) > 1.2) a = 0;
        else {
          const ppm = ortho
            ? (camera as THREE.OrthographicCamera).zoom
            : vp.height / (2 * d * Math.tan(fov / 2));
          const h = l.size * ppm;
          const w = l.text.length * l.size * 0.62 * ppm;
          const x = (tmp.x * 0.5 + 0.5) * vp.width;
          const y = (1 - (tmp.y * 0.5 + 0.5)) * vp.height;
          const r: [number, number, number, number] = [x - w / 2 - 6, y - h - 6, x + w / 2 + 6, y + 6];
          if (h < 7 || rects.some((q) => r[0] < q[2] && r[2] > q[0] && r[1] < q[3] && r[3] > q[1])) a = 0;
          else rects.push(r);
        }
      }
      const prev = shown.current[i] ?? -1;
      if (Math.abs(prev - a) > 0.02) {
        shown.current[i] = a;
        const t = refs.current[i];
        const g = groups.current[i];
        if (t) {
          t.fillOpacity = a;
          t.outlineOpacity = a;
        }
        if (g) g.visible = a > 0.01;
        changed = true;
      }
    }
    if (changed) invalidate();
  });
  return (
    <group>
      {gate && (
        <Text
          font={FONT_BOLD}
          fontSize={gate.size}
          position={[gate.p.x, gate.h, -gate.p.y]}
          rotation={[0, out + Math.PI, 0]}
          color="#ffd9a0"
          anchorX="center"
          anchorY="middle"
          maxWidth={ctx.gate.width}
        >
          {gate.text}
        </Text>
      )}
      {show &&
        items.map((l, i) => (
          <Billboard
            key={i}
            position={[l.p.x, l.h, -l.p.y]}
            ref={(g) => void (groups.current[i] = g)}
            visible={false}
          >
            <Text
              ref={(t: unknown) => void (refs.current[i] = t as TroikaText | null)}
              font={FONT_BOLD}
              fontSize={l.size}
              color={l.kind === 'entry' ? '#ffe3a3' : l.kind === 'water' ? '#d8f1ff' : '#ffffff'}
              outlineWidth="6%"
              outlineColor="#1a1f25"
              anchorX="center"
              anchorY="bottom"
              fillOpacity={0}
              outlineOpacity={0}
            >
              {l.text}
            </Text>
          </Billboard>
        ))}
    </group>
  );
}
