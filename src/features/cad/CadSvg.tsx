// SVG rendering of CAD entities, selection, grips, command previews and snap markers.
// Lives inside the plan's world transform (scale s, y flipped by negating y).
import type { Pt } from '@/engine/geometry';
import {
  angleOf,
  dimLine,
  dimOffset,
  dist,
  grips,
  mirrorAcross,
  moveBy,
  rectangle,
  rotateAbout,
  type CadDoc,
  type CadEntity,
  type Snap,
} from '@/engine/cad';
import type { CadTool } from './store';

const P = (p: Pt) => `${p.x},${-p.y}`;

function fmt(m: number) {
  return m >= 100 ? m.toFixed(1) : m.toFixed(2);
}

function Entity({
  e,
  color,
  s,
  sel,
  ghost,
}: {
  e: CadEntity;
  color: string;
  s: number;
  sel?: boolean;
  ghost?: boolean;
}) {
  const stroke = {
    stroke: color,
    strokeWidth: sel ? 2.4 : 1.5,
    vectorEffect: 'non-scaling-stroke' as const,
    fill: 'none',
    strokeDasharray: ghost ? '5 4' : sel ? '6 3' : undefined,
    opacity: ghost ? 0.7 : 1,
  };
  switch (e.kind) {
    case 'line':
      return <line x1={e.a.x} y1={-e.a.y} x2={e.b.x} y2={-e.b.y} {...stroke} />;
    case 'poly':
      return e.closed ? (
        <polygon points={e.pts.map(P).join(' ')} {...stroke} fill={color} fillOpacity={0.06} />
      ) : (
        <polyline points={e.pts.map(P).join(' ')} {...stroke} />
      );
    case 'circle':
      return <circle cx={e.c.x} cy={-e.c.y} r={e.r} {...stroke} />;
    case 'text':
      return (
        <text
          x={e.p.x}
          y={-e.p.y}
          fontSize={e.h}
          fill={color}
          opacity={ghost ? 0.7 : 1}
          transform={`rotate(${-e.rot} ${e.p.x} ${-e.p.y})`}
          className="num"
          stroke="var(--paper)"
          strokeWidth={4 / s}
          paintOrder="stroke"
          textDecoration={sel ? 'underline' : undefined}
        >
          {e.text}
        </text>
      );
    case 'dim': {
      const [a, b] = dimLine(e);
      const L = dist(e.a, e.b);
      let ang = angleOf(a, b);
      if (ang > 90 || ang < -90) ang += 180;
      const m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      const t = 5 / s;
      const nx = -(b.y - a.y) / (L || 1);
      const ny = (b.x - a.x) / (L || 1);
      const fs = Math.max(0.6, 11 / s);
      // Extension lines start a little off the measured points and run just past the dimension line.
      const ext = (p: Pt, q: Pt) => {
        const sgn = Math.sign(e.off) || 1;
        return (
          <line
            x1={p.x + nx * sgn * t * 0.4}
            y1={-(p.y + ny * sgn * t * 0.4)}
            x2={q.x + nx * sgn * t}
            y2={-(q.y + ny * sgn * t)}
            {...stroke}
            strokeWidth={1}
          />
        );
      };
      return (
        <g>
          {ext(e.a, a)}
          {ext(e.b, b)}
          <line x1={a.x} y1={-a.y} x2={b.x} y2={-b.y} {...stroke} />
          {[a, b].map((q, i) => (
            <line
              key={i}
              x1={q.x - (nx + (b.x - a.x) / (L || 1)) * t * 0.5}
              y1={-(q.y - (ny + (b.y - a.y) / (L || 1)) * t * 0.5)}
              x2={q.x + (nx + (b.x - a.x) / (L || 1)) * t * 0.5}
              y2={-(q.y + (ny + (b.y - a.y) / (L || 1)) * t * 0.5)}
              {...stroke}
              strokeDasharray={undefined}
            />
          ))}
          <text
            x={m.x}
            y={-m.y}
            dy={-fs * 0.35}
            fontSize={fs}
            fill={color}
            textAnchor="middle"
            transform={`rotate(${-ang} ${m.x} ${-m.y})`}
            className="num"
            stroke="var(--paper)"
            strokeWidth={4 / s}
            paintOrder="stroke"
          >
            {fmt(L)}
          </text>
        </g>
      );
    }
  }
}

function SnapMark({ snap, s }: { snap: Snap; s: number }) {
  const r = 6 / s;
  const { x } = snap.p;
  const y = -snap.p.y;
  const st = {
    stroke: 'var(--accent)',
    strokeWidth: 1.6,
    fill: 'none',
    vectorEffect: 'non-scaling-stroke' as const,
  };
  const label = {
    end: 'Endpoint',
    int: 'Intersection',
    mid: 'Midpoint',
    center: 'Centre',
    perp: 'Perpendicular',
    near: 'Nearest',
  }[snap.kind];
  return (
    <g pointerEvents="none">
      {snap.kind === 'end' && <rect x={x - r} y={y - r} width={2 * r} height={2 * r} {...st} />}
      {snap.kind === 'mid' && (
        <polygon points={`${x},${y - r} ${x + r},${y + r * 0.8} ${x - r},${y + r * 0.8}`} {...st} />
      )}
      {snap.kind === 'center' && <circle cx={x} cy={y} r={r} {...st} />}
      {snap.kind === 'int' && (
        <>
          <line x1={x - r} y1={y - r} x2={x + r} y2={y + r} {...st} />
          <line x1={x - r} y1={y + r} x2={x + r} y2={y - r} {...st} />
        </>
      )}
      {snap.kind === 'perp' && (
        <path d={`M${x - r},${y - r} V${y + r} H${x + r} M${x - r},${y} H${x}V${y + r}`} {...st} />
      )}
      {snap.kind === 'near' && (
        <path d={`M${x - r},${y - r} L${x + r},${y + r} L${x - r},${y + r} L${x + r},${y - r} Z`} {...st} />
      )}
      <text
        x={x + r * 1.6}
        y={y - r * 1.4}
        fontSize={11 / s}
        fill="var(--ink)"
        stroke="var(--label)"
        strokeWidth={3 / s}
        style={{ paintOrder: 'stroke' }}
      >
        {label}
      </text>
    </g>
  );
}

export function CadSvg({
  doc,
  scale: s,
  selected,
  tool,
  pts,
  cursor,
  snap,
  box,
  theta,
  gathering,
  live,
}: {
  doc: CadDoc;
  scale: number;
  selected: string[];
  tool: CadTool;
  pts: Pt[];
  cursor: Pt | null;
  snap: Snap | null;
  box: { a: Pt; b: Pt } | null;
  theta: number;
  gathering: boolean;
  /** CAD mode is on. */ live: boolean;
}) {
  // Layer colours are picked for the night-blue sheet. On the plain plan they lean towards the ink, so none vanish.
  const colour = new Map(
    doc.layers.map((l) => [l.id, live ? l.color : `color-mix(in srgb, ${l.color} 55%, var(--ink))`]),
  );
  const shown = new Set(doc.layers.filter((l) => l.visible).map((l) => l.id));
  const sel = new Set(selected);
  const selEnts = doc.entities.filter((e) => sel.has(e.id));
  const last = pts[pts.length - 1];
  const preview: CadEntity[] = [];
  if (cursor && !gathering) {
    const id = 'preview';
    const layer = 'notes';
    if (tool === 'line' && last) preview.push({ id, layer, kind: 'line', a: last, b: cursor });
    if (tool === 'pline' && pts.length)
      preview.push({ id, layer, kind: 'poly', pts: [...pts, cursor], closed: false });
    if (tool === 'rect' && last)
      preview.push({ id, layer, kind: 'poly', pts: rectangle(pts[0], cursor, theta), closed: true });
    if (tool === 'circle' && last)
      preview.push({ id, layer, kind: 'circle', c: pts[0], r: Math.max(0.01, dist(pts[0], cursor)) });
    if (tool === 'dim' && pts.length === 1) preview.push({ id, layer, kind: 'line', a: pts[0], b: cursor });
    if (tool === 'dim' && pts.length === 2)
      preview.push({ id, layer, kind: 'dim', a: pts[0], b: pts[1], off: dimOffset(pts[0], pts[1], cursor) });
    if ((tool === 'move' || tool === 'copy') && last)
      for (const e of selEnts) preview.push(moveBy(e, { x: cursor.x - pts[0].x, y: cursor.y - pts[0].y }));
    if (tool === 'rotate' && last)
      for (const e of selEnts) preview.push(rotateAbout(e, pts[0], angleOf(pts[0], cursor)));
    if (tool === 'mirror' && last) for (const e of selEnts) preview.push(mirrorAcross(e, pts[0], cursor));
  }
  const reading =
    tool !== 'select' && last && cursor && !gathering
      ? { L: dist(last, cursor), a: angleOf(last, cursor) }
      : null;
  return (
    <g>
      {doc.entities.map((e) =>
        shown.has(e.layer) ? (
          <Entity key={e.id} e={e} color={colour.get(e.layer) ?? 'var(--ink)'} s={s} sel={sel.has(e.id)} />
        ) : null,
      )}
      {tool === 'select' &&
        selEnts.map((e) =>
          grips(e).map((g, i) => (
            <rect
              key={`${e.id}g${i}`}
              x={g.x - 4 / s}
              y={-g.y - 4 / s}
              width={8 / s}
              height={8 / s}
              fill="var(--select)"
              stroke="var(--halo)"
              strokeWidth={1}
              vectorEffect="non-scaling-stroke"
            />
          )),
        )}
      {preview.map((e, i) => (
        <Entity key={`p${i}`} e={e} color="var(--select)" s={s} ghost />
      ))}
      {pts.map((q, i) => (
        <circle key={`pt${i}`} cx={q.x} cy={-q.y} r={3 / s} fill="var(--accent)" />
      ))}
      {reading && cursor && (
        <text
          x={cursor.x}
          y={-cursor.y}
          dx={14 / s}
          dy={22 / s}
          fontSize={11 / s}
          fill="var(--ink)"
          className="num"
          style={{ paintOrder: 'stroke' }}
          stroke="var(--label)"
          strokeWidth={3 / s}
        >
          {`${fmt(reading.L)} m < ${((reading.a + 360) % 360).toFixed(1)}°`}
        </text>
      )}
      {box && (
        <rect
          x={Math.min(box.a.x, box.b.x)}
          y={-Math.max(box.a.y, box.b.y)}
          width={Math.abs(box.b.x - box.a.x)}
          height={Math.abs(box.b.y - box.a.y)}
          fill={box.b.x < box.a.x ? 'var(--pass)' : 'var(--info)'}
          fillOpacity={0.1}
          stroke={box.b.x < box.a.x ? 'var(--pass)' : 'var(--info)'}
          strokeDasharray={box.b.x < box.a.x ? '5 4' : undefined}
          vectorEffect="non-scaling-stroke"
        />
      )}
      {snap && <SnapMark snap={snap} s={s} />}
    </g>
  );
}
