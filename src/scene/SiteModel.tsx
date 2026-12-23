// The development as a paper model: one slab, raised plots, parks, trees and simple future houses.
// Plots are one merged mesh, so a layout with hundreds of plots is still a handful of draw calls.
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { Line } from '@react-three/drei';
import * as THREE from 'three';
import type { Line2 } from 'three/examples/jsm/lines/Line2.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { centroid, pointInRegion, rotate, type Poly, type Region } from '@/engine/geometry';
import { footprint } from '@/engine/massing';
import type { Layout, Plot } from '@/engine/types';
import { materials, themes, type ThemeName } from '@/theme/tokens';

export type SiteView = {
  /** Boundary line drawn, 0 to 1. */
  trace: number;
  /** Roads and parks. */
  ground: number;
  plots: number;
  /** Height of the future houses. */
  mass: number;
};
export const SITE_FULL: SiteView = { trace: 1, ground: 1, plots: 1, mass: 1 };
export const PLOT_TOP = 0.3;

const shapeOf = (r: Poly) => new THREE.Shape(r.map((q) => new THREE.Vector2(q.x, q.y)));
function slab(rings: Poly[], h: number, y = 0): THREE.BufferGeometry | null {
  const g = rings
    .filter((r) => r.length > 2)
    .map((r) => new THREE.ExtrudeGeometry(shapeOf(r), { depth: h, bevelEnabled: false }));
  if (!g.length) return null;
  const m = mergeGeometries(g)!;
  g.forEach((x) => x.dispose());
  return m.rotateX(-Math.PI / 2).translate(0, y, 0);
}

type PlotGeo = {
  geo: THREE.BufferGeometry;
  edges: THREE.BufferGeometry;
  ends: number[];
  uniform: { value: number };
};
function plotGeometry(plots: Plot[], tint: (p: Plot) => string, height?: (p: Plot) => number): PlotGeo {
  const list: THREE.BufferGeometry[] = [];
  const line: number[] = [];
  const order: number[] = [];
  const ends: number[] = [];
  let faces = 0;
  const c = new THREE.Color();
  plots.forEach((p, i) => {
    let n = 0;
    const top = height?.(p) ?? PLOT_TOP;
    const at = i / Math.max(1, plots.length);
    for (const r of p.region) {
      if (r.length < 3) continue;
      const g = new THREE.ExtrudeGeometry(shapeOf(r), { depth: top, bevelEnabled: false }).rotateX(
        -Math.PI / 2,
      );
      const count = g.attributes.position.count;
      c.set(tint(p));
      g.setAttribute(
        'color',
        new THREE.BufferAttribute(
          new Float32Array(count * 3).map((_, k) => [c.r, c.g, c.b][k % 3]),
          3,
        ),
      );
      g.setAttribute('aOrder', new THREE.BufferAttribute(new Float32Array(count).fill(at), 1));
      list.push(g);
      n += count / 3;
      r.forEach((q, k) => {
        const b = r[(k + 1) % r.length];
        line.push(q.x, top + 0.03, -q.y, b.x, top + 0.03, -b.y);
        order.push(at, at);
      });
    }
    faces += n;
    ends.push(faces);
  });
  const geo = list.length ? mergeGeometries(list)! : new THREE.BufferGeometry();
  list.forEach((g) => g.dispose());
  const edges = new THREE.BufferGeometry()
    .setAttribute('position', new THREE.Float32BufferAttribute(line, 3))
    .setAttribute('aOrder', new THREE.Float32BufferAttribute(order, 1));
  return { geo, edges, ends, uniform: { value: 1 } };
}
/** Plots and their outlines come up in number order while uReveal goes from 0 to 1. */
const reveal = (u: { value: number }) => (s: THREE.WebGLProgramParametersWithUniforms) => {
  s.uniforms.uReveal = u;
  s.vertexShader = s.vertexShader
    .replace('#include <common>', '#include <common>\nattribute float aOrder;\nuniform float uReveal;')
    .replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\ntransformed.y = transformed.y * clamp(uReveal * 4.0 - aOrder * 3.0, 0.0, 1.0) - (uReveal * 4.0 - aOrder * 3.0 < 0.001 ? 0.6 : 0.0);',
    );
};

const inside = (x: number, y: number, r: Region) => pointInRegion({ x, y }, r);
function treesOf(layout: Layout, type: string) {
  const out: { x: number; y: number; s: number }[] = [];
  const fill = (r: Region, sp: number, k0: number) => {
    const xs = r.flat().map((q) => q.x);
    const ys = r.flat().map((q) => q.y);
    let k = 0;
    for (let x = Math.min(...xs) + sp * 0.5; x < Math.max(...xs); x += sp)
      for (let y = Math.min(...ys) + sp * 0.5; y < Math.max(...ys); y += sp) {
        const j = Math.sin(++k * 12.9898) * 43758.5453;
        const u = j - Math.floor(j);
        const px = x + (u - 0.5) * sp * 0.5;
        const py = y + (((u * 7) % 1) - 0.5) * sp * 0.5;
        if (u > k0 && inside(px, py, r)) out.push({ x: px, y: py, s: 0.7 + u * 0.6 });
      }
  };
  for (const o of layout.open) if (o.use === 'park') fill(o.region, 8, 0.3);
  if (type === 'farm') {
    const sp = Math.max(8, Math.sqrt(layout.plotted / 5000));
    for (const p of layout.plots) fill(p.region, sp, -1);
  }
  return out;
}

type Box = { x: number; y: number; w: number; d: number; h: number; r: number };
/** Window bands, floor edges, a roof and a stair head for each future house: three instanced meshes in all. */
function Dressing({ boxes, theme, shadows }: { boxes: Box[]; theme: ThemeName; shadows: boolean }) {
  const m = materials[theme];
  const glass = useRef<THREE.InstancedMesh>(null);
  const roof = useRef<THREE.InstancedMesh>(null);
  const head = useRef<THREE.InstancedMesh>(null);
  const { invalidate } = useThree();
  useLayoutEffect(() => {
    const o = new THREE.Object3D();
    const put = (
      q: THREE.InstancedMesh | null,
      i: number,
      b: Box,
      lx: number,
      y: number,
      ly: number,
      sx: number,
      sy: number,
      sz: number,
    ) => {
      const c = Math.cos(b.r);
      const s = Math.sin(b.r);
      o.position.set(b.x + lx * c - ly * s, y, -(b.y + lx * s + ly * c));
      o.rotation.set(0, b.r, 0);
      o.scale.set(sx, sy, sz);
      o.updateMatrix();
      q?.setMatrixAt(i, o.matrix);
    };
    boxes.forEach((b, i) => {
      const f = b.h / 2;
      for (let k = 0; k < 2; k++) {
        put(glass.current, i * 4 + k * 2, b, 0, f * (k + 0.56), 0, b.w * 0.7, f * 0.36, b.d + 0.12);
        put(glass.current, i * 4 + k * 2 + 1, b, 0, f * (k + 0.56), 0, b.w + 0.12, f * 0.36, b.d * 0.6);
      }
      put(roof.current, i * 2, b, 0, f, 0, b.w + 0.7, 0.25, b.d + 0.7);
      put(roof.current, i * 2 + 1, b, 0, b.h + 0.1, 0, b.w + 0.9, 0.34, b.d + 0.9);
      put(head.current, i, b, b.w * 0.22, b.h + 1.2, 0, b.w * 0.36, 2.1, b.d * 0.26);
    });
    for (const q of [glass.current, roof.current, head.current]) {
      if (!q) continue;
      q.instanceMatrix.needsUpdate = true;
      q.computeBoundingSphere();
    }
    invalidate();
  }, [boxes, invalidate]);
  const n = boxes.length;
  return (
    <group key={n}>
      <instancedMesh ref={glass} args={[undefined, undefined, n * 4]}>
        <boxGeometry />
        <meshStandardMaterial color={m.pane} roughness={0.35} />
      </instancedMesh>
      <instancedMesh ref={roof} args={[undefined, undefined, n * 2]} castShadow={shadows}>
        <boxGeometry />
        <meshStandardMaterial color={m.tile} roughness={0.9} />
      </instancedMesh>
      <instancedMesh ref={head} args={[undefined, undefined, n]} castShadow={shadows}>
        <boxGeometry />
        <meshStandardMaterial color={m.wall} roughness={0.9} />
      </instancedMesh>
    </group>
  );
}

export function SiteModel({
  layout,
  theme,
  view,
  live,
  selected,
  onPick,
  tint,
  height,
  hide,
  masses = true,
  detail = false,
  shadows = true,
}: {
  layout: Layout;
  theme: ThemeName;
  view: SiteView;
  live?: { current: SiteView };
  selected?: number | null;
  onPick?: (no: number) => void;
  /** Colour of a plot's ground. Defaults to plain paper. */
  tint?: (p: Plot) => string;
  /** Height of a plot's block in metres. Used to show a figure, such as price, on the plan. */
  height?: (p: Plot) => number;
  /** Plots that carry a designed house: no future box there. */
  hide?: number[];
  masses?: boolean;
  /** Draw the future houses with floors, windows and a roof instead of plain boxes. Illustration only. */
  detail?: boolean;
  shadows?: boolean;
}) {
  const m = materials[theme];
  const t = themes[theme];
  const { invalidate } = useThree();
  const type = layout.params.site.projectType ?? 'plots';
  const base = useMemo(() => slab([layout.parcel], 1.6, -1.6), [layout.parcel]);
  const parks = useMemo(
    () =>
      slab(
        layout.open.filter((o) => o.use === 'park').flatMap((o) => o.region),
        0.36,
      ),
    [layout.open],
  );
  const other = useMemo(
    () =>
      slab(
        layout.open.filter((o) => o.use !== 'park').flatMap((o) => o.region),
        0.3,
      ),
    [layout.open],
  );
  const water = useMemo(
    () =>
      slab(
        layout.params.constraints.filter((c) => c.kind === 'lake' && c.pts.length > 2).map((c) => c.pts),
        0.1,
      ),
    [layout.params.constraints],
  );
  const buffer = useMemo(
    () =>
      slab(
        layout.buffers.flatMap((b) => b.region),
        0.05,
        0.02,
      ),
    [layout.buffers],
  );
  const plots = useMemo(
    () => plotGeometry(layout.plots, tint ?? (() => m.plot), height),
    [layout.plots, tint, height, m.plot],
  );
  const trees = useMemo(() => treesOf(layout, type), [layout, type]);
  const dashes = useMemo(() => {
    const out: { x: number; y: number; r: number }[] = [];
    for (const r of layout.roadRuns) {
      const a = Math.atan2(r.b.y - r.a.y, r.b.x - r.a.x);
      for (let s = 3; s < r.length - 3; s += 7)
        out.push({ x: r.a.x + Math.cos(a) * s, y: r.a.y + Math.sin(a) * s, r: a });
    }
    return out;
  }, [layout.roadRuns]);
  const boxes = useMemo(() => {
    if (!masses || type === 'farm' || type === 'apartments') return [];
    const th = (layout.theta * Math.PI) / 180;
    const o = centroid(layout.parcel);
    const b = layout.params.built;
    const skip = new Set(hide ?? []);
    return layout.plots
      .filter((p) => !p.irregular && !skip.has(p.no))
      .map((p) => {
        const f = footprint(p, b.setbacks);
        const y0 = p.rect.y0 + (p.row === -1 ? f.sb.front : f.sb.rear);
        const y1 = p.rect.y1 - (p.row === -1 ? f.sb.rear : f.sb.front);
        const c = rotate({ x: (p.rect.x0 + p.rect.x1) / 2, y: (y0 + y1) / 2 }, th, o);
        return {
          x: c.x,
          y: c.y,
          w: Math.max(0.5, p.rect.x1 - p.rect.x0 - 2 * f.sb.side),
          d: Math.max(0.5, y1 - y0),
          h: (b.floors + 1) * b.floorHeight,
          r: th,
        };
      });
  }, [layout, masses, type, hide]);

  const refs = {
    tree: useRef<THREE.InstancedMesh>(null),
    trunk: useRef<THREE.InstancedMesh>(null),
    dash: useRef<THREE.InstancedMesh>(null),
    mass: useRef<THREE.InstancedMesh>(null),
    ground: useRef<THREE.Group>(null),
    line: useRef<THREE.LineSegments>(null),
    massG: useRef<THREE.Group>(null),
  };
  useLayoutEffect(() => {
    const o = new THREE.Object3D();
    const place = (mesh: THREE.InstancedMesh | null, n: number, f: (i: number) => void) => {
      if (!mesh) return;
      for (let i = 0; i < n; i++) {
        o.rotation.set(0, 0, 0);
        f(i);
        o.updateMatrix();
        mesh.setMatrixAt(i, o.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
    };
    place(
      refs.tree.current,
      trees.length,
      (i) => (
        o.position.set(trees[i].x, 3.1 * trees[i].s, -trees[i].y),
        o.scale.setScalar(trees[i].s),
        (o.rotation.y = i)
      ),
    );
    place(
      refs.trunk.current,
      trees.length,
      (i) => (o.position.set(trees[i].x, 0.9 * trees[i].s, -trees[i].y), o.scale.setScalar(trees[i].s)),
    );
    place(
      refs.dash.current,
      dashes.length,
      (i) => (
        o.position.set(dashes[i].x, 0.03, -dashes[i].y),
        o.scale.set(2.6, 0.02, 0.16),
        (o.rotation.y = dashes[i].r)
      ),
    );
    place(
      refs.mass.current,
      boxes.length,
      (i) => (
        o.position.set(boxes[i].x, boxes[i].h / 2, -boxes[i].y),
        o.scale.set(boxes[i].w, boxes[i].h, boxes[i].d),
        (o.rotation.y = boxes[i].r)
      ),
    );
    invalidate();
  });
  useEffect(() => invalidate(), [view, selected, theme, invalidate]);
  useEffect(
    () => () => [base, parks, other, water, buffer].forEach((g) => g?.dispose()),
    [base, parks, other, water, buffer],
  );
  useEffect(() => () => (plots.geo.dispose(), plots.edges.dispose()), [plots]);

  const outline = useMemo(() => {
    const r = layout.parcel;
    return [...r, r[0]].map((q) => new THREE.Vector3(q.x, 0.12, -q.y));
  }, [layout.parcel]);
  /** The boundary keeps one width on screen, so it stays a line when the camera is close to a house. */
  const tracePts = useMemo(
    () =>
      outline
        .slice(1)
        .flatMap((q, i) => Array.from({ length: 24 }, (_, k) => outline[i].clone().lerp(q, k / 24)))
        .concat(outline[outline.length - 1]),
    [outline],
  );
  const trace = useRef<Line2>(null);

  useFrame(() => {
    const v = live?.current ?? view;
    if (trace.current) {
      trace.current.geometry.instanceCount = Math.max(0, Math.round((tracePts.length - 1) * v.trace));
      trace.current.visible = v.trace > 0.001;
    }
    plots.uniform.value = v.plots;
    if (refs.ground.current) {
      refs.ground.current.visible = v.ground > 0.001;
      refs.ground.current.scale.y = Math.max(0.001, v.ground);
    }
    if (refs.massG.current) {
      refs.massG.current.visible = v.mass > 0.001;
      refs.massG.current.scale.y = Math.max(0.001, v.mass);
    }
  });

  const pick = onPick
    ? (e: ThreeEvent<MouseEvent>) => {
        if (e.delta > 5 || e.faceIndex == null) return;
        e.stopPropagation();
        const i = plots.ends.findIndex((n) => e.faceIndex! < n);
        if (i >= 0) onPick(layout.plots[i].no);
      }
    : undefined;
  const ghost = type === 'plots' && !detail;
  const sel = selected == null ? null : layout.plots.find((p) => p.no === selected);
  const ring = sel?.region[0];
  const lift = sel ? (height?.(sel) ?? PLOT_TOP) : 0;

  return (
    <group>
      {base && (
        <mesh geometry={base} receiveShadow={shadows}>
          <meshStandardMaterial color={m.road} roughness={1} />
        </mesh>
      )}
      <Line ref={trace as never} points={tracePts} color={t.accent} lineWidth={2.5} />
      <group ref={refs.ground}>
        {parks && (
          <mesh geometry={parks} receiveShadow={shadows}>
            <meshStandardMaterial color={m.park} roughness={1} />
          </mesh>
        )}
        {other && (
          <mesh geometry={other} receiveShadow={shadows}>
            <meshStandardMaterial color={t.util} roughness={1} />
          </mesh>
        )}
        {water && (
          <mesh geometry={water}>
            <meshStandardMaterial color={m.water} roughness={0.35} />
          </mesh>
        )}
        {buffer && (
          <mesh geometry={buffer}>
            <meshStandardMaterial color={t.buffer} transparent opacity={0.18} />
          </mesh>
        )}
        <instancedMesh key={`d${dashes.length}`} ref={refs.dash} args={[undefined, undefined, dashes.length]}>
          <boxGeometry />
          <meshBasicMaterial color={m.site} />
        </instancedMesh>
        <instancedMesh
          key={`t${trees.length}`}
          ref={refs.tree}
          args={[undefined, undefined, trees.length]}
          castShadow={shadows}
        >
          <icosahedronGeometry args={[1.9, 1]} />
          <meshStandardMaterial color={m.tree} roughness={1} flatShading />
        </instancedMesh>
        <instancedMesh key={`k${trees.length}`} ref={refs.trunk} args={[undefined, undefined, trees.length]}>
          <cylinderGeometry args={[0.16, 0.22, 1.8, 6]} />
          <meshStandardMaterial color={m.trunk} roughness={1} />
        </instancedMesh>
      </group>
      <mesh
        geometry={plots.geo}
        receiveShadow={shadows}
        onClick={pick}
        onPointerOver={onPick && (() => void (document.body.style.cursor = 'pointer'))}
        onPointerOut={onPick && (() => void (document.body.style.cursor = ''))}
      >
        <meshStandardMaterial
          key={plots.geo.uuid}
          vertexColors
          roughness={1}
          onBeforeCompile={reveal(plots.uniform)}
        />
      </mesh>
      <lineSegments geometry={plots.edges}>
        <lineBasicMaterial
          key={plots.edges.uuid}
          color={m.plotEdge}
          onBeforeCompile={reveal(plots.uniform)}
        />
      </lineSegments>
      <group ref={refs.massG}>
        {detail && boxes.length > 0 && <Dressing boxes={boxes} theme={theme} shadows={shadows} />}
        <instancedMesh
          key={`m${boxes.length}`}
          ref={refs.mass}
          args={[undefined, undefined, boxes.length]}
          castShadow={shadows}
          receiveShadow={shadows}
        >
          <boxGeometry />
          <meshStandardMaterial
            key={String(ghost)}
            color={detail ? m.wall : m.future}
            roughness={0.95}
            transparent={ghost}
            opacity={ghost ? 0.35 : 1}
            depthWrite={!ghost}
          />
        </instancedMesh>
      </group>
      {ring && (
        <group>
          <Line
            points={[...ring, ring[0]].map((q) => [q.x, lift + 0.12, -q.y] as [number, number, number])}
            color={t.halo}
            lineWidth={7}
          />
          <Line
            points={[...ring, ring[0]].map((q) => [q.x, lift + 0.16, -q.y] as [number, number, number])}
            color={t.select}
            lineWidth={3}
          />
        </group>
      )}
    </group>
  );
}

/** Sun, sky and a soft shadow, scaled to what is on screen. */
export function Light({
  theme,
  centre,
  size,
  sun,
  shadows = true,
}: {
  theme: ThemeName;
  centre: [number, number, number];
  size: number;
  sun?: [number, number, number];
  shadows?: boolean;
}) {
  const ref = useRef<THREE.DirectionalLight>(null);
  const m = materials[theme];
  const dir = sun ?? [0.45, 0.8, 0.42];
  const night = dir[1] <= 0.01;
  useEffect(() => {
    const l = ref.current;
    if (!l) return;
    l.target.position.set(...centre);
    l.target.updateMatrixWorld();
    l.shadow.camera.updateProjectionMatrix();
    l.shadow.needsUpdate = true;
  });
  const r = size * 0.62;
  return (
    <>
      <hemisphereLight
        args={[
          theme === 'light' ? '#dcefff' : '#a6c1d6',
          theme === 'light' ? '#d3e4f0' : '#0c2233',
          night ? 0.6 : theme === 'light' ? 2.2 : 1.6,
        ]}
      />
      <directionalLight
        key={Math.round(size)}
        ref={ref}
        color={m.sun}
        intensity={night ? 0 : theme === 'light' ? 1.9 : 2}
        position={[
          centre[0] + dir[0] * size * 1.5,
          centre[1] + Math.max(0.05, dir[1]) * size * 1.5,
          centre[2] + dir[2] * size * 1.5,
        ]}
        castShadow={shadows}
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-r}
        shadow-camera-right={r}
        shadow-camera-top={r}
        shadow-camera-bottom={-r}
        shadow-camera-near={0.1}
        shadow-camera-far={size * 4}
        shadow-bias={-0.0005}
        shadow-normalBias={size > 60 ? 0.12 : 0.03}
      />
    </>
  );
}
