// Walk through the house on foot, or let the guided tour take you round. Stairs work, so every floor is one house.
import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { Button, cx, IconButton, Notice } from '@/components/ui/controls';
import { Icon } from '@/components/ui/Icon';
import type { Pt } from '@/engine/geometry';
import type { Layout } from '@/engine/types';
import { hasWebGL } from '@/lib/webgl';
import { mid, toWorld } from '@/house/geom';
import { GROUND, Nav, type Spot } from '@/house/nav';
import { frameAt, planTour, stopAt, type Tour } from '@/house/tour';
import { House, lampsOf, type Show } from '@/scene/house/House';
import { Daylight, Finish, Lamps, qualityOf } from '@/scene/house/light';
import { PLOT_TOP, SITE_FULL, SiteModel } from '@/scene/SiteModel';
import { useUi } from '@/state/ui';
import { save, slug } from './download';
import { besidePlan, MiniPlan, type Here } from './MiniPlan';
import { canRecord, cover, frameCanvas, overlayFor, startRecording } from './record';
import { useHouse } from './store';
import { useSceneAssets } from './useScene';

const EYE = 1.58;
const FOV = 64;
type Eye = { s: Spot; z: number; yaw: number; pitch: number };
type Play = { on: boolean; t: number; speed: number };

function Walker({
  nav,
  eye,
  here,
  keys,
  play,
  tour,
  rot,
  at,
  y,
  spot,
  onFrame,
}: {
  nav: Nav;
  eye: RefObject<Eye>;
  here: RefObject<Here>;
  keys: RefObject<Set<string>>;
  play: RefObject<Play>;
  tour: Tour | null;
  rot: number;
  at: (p: Pt) => Pt;
  y: number;
  spot: RefObject<THREE.Vector3>;
  onFrame: () => void;
}) {
  const { camera, invalidate, gl, size } = useThree();
  useEffect(() => {
    const el = gl.domElement;
    let last: { x: number; y: number; id: number } | null = null;
    const down = (e: PointerEvent) => {
      last = { x: e.clientX, y: e.clientY, id: e.pointerId };
      el.setPointerCapture(e.pointerId);
    };
    const move = (e: PointerEvent) => {
      if (!last || last.id !== e.pointerId || play.current.on) return;
      eye.current.yaw += (e.clientX - last.x) * 0.0045;
      eye.current.pitch = Math.max(-1, Math.min(1, eye.current.pitch + (e.clientY - last.y) * 0.0035));
      last = { ...last, x: e.clientX, y: e.clientY };
      invalidate();
    };
    const up = () => (last = null);
    el.style.touchAction = 'none';
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    return () => {
      el.removeEventListener('pointerdown', down);
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', up);
    };
  }, [gl, invalidate, eye, play]);
  useFrame((_, dt) => {
    const k = keys.current;
    const e = eye.current;
    const step = Math.min(dt, 0.06);
    if (play.current.on && tour) {
      // The clock, not the frame count, moves the tour, so a slow machine sees the same tour with fewer frames.
      play.current.t = Math.min(tour.seconds, play.current.t + Math.min(dt, 0.25) * play.current.speed);
      const f = frameAt(tour, play.current.t);
      Object.assign(e, {
        s: { x: f.x, y: f.y, level: f.level, stair: f.stair },
        z: f.z,
        yaw: f.yaw,
        pitch: f.pitch,
      });
    } else {
      if (k.has('tl')) e.yaw += 1.7 * step;
      if (k.has('tr')) e.yaw -= 1.7 * step;
      const fwd = (k.has('f') ? 1 : 0) - (k.has('b') ? 1 : 0);
      const side = (k.has('r') ? 1 : 0) - (k.has('l') ? 1 : 0);
      if (fwd || side) {
        const v = ((k.has('fast') ? 2.8 : 1.6) * step) / Math.hypot(fwd, side);
        // Short steps, so a slow frame cannot carry you through a wall.
        const n = Math.max(1, Math.ceil(v / 0.05));
        for (let i = 0; i < n; i++)
          e.s = nav.walk(
            e.s,
            ((Math.cos(e.yaw) * fwd + Math.sin(e.yaw) * side) * v) / n,
            ((Math.sin(e.yaw) * fwd - Math.cos(e.yaw) * side) * v) / n,
          );
      }
      const z = nav.height(e.s);
      e.z = Math.abs(z - e.z) > 0.9 ? z : THREE.MathUtils.damp(e.z, z, 14, step);
      if (Math.abs(z - e.z) > 0.002) invalidate();
    }
    const p = at(e.s);
    const h = y + e.z + EYE;
    camera.position.set(p.x, h, -p.y);
    const a = e.yaw + rot;
    camera.lookAt(
      p.x + Math.cos(a) * Math.cos(e.pitch),
      h + Math.sin(e.pitch),
      -(p.y + Math.sin(a) * Math.cos(e.pitch)),
    );
    spot.current.copy(camera.position);
    const cam = camera as THREE.PerspectiveCamera;
    here.current = {
      x: e.s.x,
      y: e.s.y,
      level: e.s.level,
      yaw: e.yaw,
      fov: 2 * Math.atan(Math.tan((cam.fov * Math.PI) / 360) * (size.width / size.height)),
    };
    onFrame();
    if (k.size || play.current.on) invalidate();
  });
  return null;
}

const KEY: Record<string, string> = {
  ArrowUp: 'f',
  w: 'f',
  W: 'f',
  ArrowDown: 'b',
  s: 'b',
  S: 'b',
  ArrowLeft: 'tl',
  ArrowRight: 'tr',
  a: 'l',
  A: 'l',
  d: 'r',
  D: 'r',
  q: 'tl',
  e: 'tr',
  Shift: 'fast',
};
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export function WalkView({ layout }: { layout?: Layout | null }) {
  const { house, floor, sel, hour, mini, units, set } = useHouse();
  const theme = useUi((s) => s.theme);
  const plan = house!.plan!;
  const site = house!.site;
  const [gl] = useState(hasWebGL);
  const [quality] = useState(qualityOf);
  const { assets, mats, style, failed, retry } = useSceneAssets(plan, hour);
  const nav = useMemo(() => new Nav(plan, site), [plan, site]);
  const [tour, setTour] = useState<Tour | null>(null);
  const [playing, setPlaying] = useState(false);
  const [now, setNow] = useState(0);
  const [speed, setSpeed] = useState(1);
  const [film, setFilm] = useState<'off' | 'on' | 'saving'>('off');
  const [said, setSaid] = useState<string | null>(null);
  const keys = useRef(new Set<string>());
  const wrap = useRef<HTMLDivElement>(null);
  const poke = useRef<() => void>(() => undefined);
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const spot = useRef(new THREE.Vector3());
  const play = useRef<Play>({ on: false, t: 0, speed: 1 });
  const recorder = useRef<ReturnType<typeof startRecording> | null>(null);
  const linked = !!(layout && house!.link && !house!.review);
  const y = (linked ? PLOT_TOP : 0) - GROUND;
  const start = useMemo<Eye>(() => {
    const f = plan.floors[floor];
    const r =
      (sel?.level === floor && f.rooms.find((q) => q.id === sel.id)) ||
      f.rooms.find((q) => q.kind === (floor ? 'hall' : 'living')) ||
      f.rooms[0];
    const at =
      nav.stand(floor, r) ??
      nav.stand(floor, f.rooms.find((q) => q.kind === 'hall' || q.kind === 'dining') ?? r);
    const p = at?.at ?? mid(plan.footprint);
    return {
      s: { ...p, level: floor, stair: null },
      z: floor * plan.floorHeight,
      yaw: at?.yaw ?? 0,
      pitch: -0.1,
    };
    // Only the first position: after that you walk.
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const eye = useRef<Eye>(start);
  const here = useRef<Here>({ x: start.s.x, y: start.s.y, level: start.s.level, yaw: start.yaw, fov: 1.5 });
  const [room, setRoom] = useState<string | null>(null);
  const roomRef = useRef<string | null>(null);

  const stopTour = useCallback(() => {
    play.current.on = false;
    setPlaying(false);
  }, []);
  const go = useCallback(
    (level: number, id: string) => {
      const r = plan.floors[level].rooms.find((q) => q.id === id);
      const hub = plan.floors[level].rooms.find((q) => q.kind === 'hall' || q.kind === 'dining');
      const at = (r && nav.stand(level, r)) ?? (hub && nav.stand(level, hub));
      if (!at) return;
      stopTour();
      eye.current = {
        s: { ...at.at, level, stair: null },
        z: level * plan.floorHeight,
        yaw: at.yaw,
        pitch: -0.1,
      };
      poke.current();
    },
    [nav, plan, stopTour],
  );
  // The floor buttons and the room list take you there; walking there yourself moves them.
  useEffect(() => {
    if (eye.current.s.level !== floor) {
      const f = plan.floors[floor];
      go(
        floor,
        (sel?.level === floor ? sel.id : undefined) ??
          (f.rooms.find((r) => r.kind === 'hall') ?? f.rooms[0]).id,
      );
    } else if (sel && sel.level === floor && sel.id !== roomRef.current) go(floor, sel.id);
  }, [floor, sel]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    wrap.current?.focus();
    const down = (e: KeyboardEvent) => {
      const k = KEY[e.key];
      if (!k || e.metaKey || e.ctrlKey) return;
      if (
        (e.target as HTMLElement).closest('input,select,textarea,[role=radiogroup],[role=menu],[role=dialog]')
      )
        return;
      e.preventDefault();
      if (play.current.on && !recorder.current && k !== 'fast') stopTour();
      keys.current.add(k);
      poke.current();
    };
    const up = (e: KeyboardEvent) => keys.current.delete(KEY[e.key]);
    const clear = () => keys.current.clear();
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', clear);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', clear);
    };
  }, [stopTour]);

  const finish = useCallback(async () => {
    const r = recorder.current;
    if (!r) return;
    recorder.current = null;
    setFilm('saving');
    const b = await r.stop();
    setFilm('off');
    if (!b.size) return setSaid('The video came out empty. Try again with this tab in front.');
    const name = `${slug(house!.name)}-tour.${r.ext}`;
    save(b, name);
    setSaid(`Saved ${name}`);
  }, [house]);
  useEffect(() => () => void recorder.current?.stop(), []);
  // A changed plan needs a new route, and nobody should be left standing inside a wall.
  useEffect(() => {
    setTour(null);
    play.current = { on: false, t: 0, speed: play.current.speed };
    setPlaying(false);
    setNow(0);
  }, [nav]);

  const shown = useRef(0);
  const onFrame = useCallback(() => {
    const h = here.current;
    const F = plan.footprint;
    const inside = h.x > F.x0 && h.x < F.x1 && h.y > F.y0 && h.y < F.y1;
    const r = inside ? (nav.roomAt(h)?.id ?? null) : null;
    if (r !== roomRef.current || useHouse.getState().floor !== h.level) {
      roomRef.current = r;
      setRoom(r);
      set({ floor: h.level, sel: r ? { level: h.level, id: r } : null });
    }
    if (recorder.current && canvas.current) recorder.current.frame(canvas.current, h, r, house!.name);
    if (!play.current.on) return;
    if (Math.abs(play.current.t - shown.current) > 0.2) {
      shown.current = play.current.t;
      setNow(play.current.t);
    }
    if (tour && play.current.t >= tour.seconds - 0.05) {
      stopTour();
      setNow(tour.seconds);
      void finish();
    }
  }, [nav, plan, set, tour, stopTour, finish, house]);

  const begin = (from?: number) => {
    const t = tour ?? planTour(plan, site, nav);
    setTour(t);
    const at = from ?? (play.current.t >= t.seconds - 0.1 ? 0 : play.current.t);
    play.current = { on: true, t: at, speed };
    setNow(at);
    setSaid(null);
    setPlaying(true);
    poke.current();
  };
  const seek = (t: number) => {
    if (!tour) return;
    play.current.t = t;
    setNow(t);
    if (!play.current.on) {
      const f = frameAt(tour, t);
      eye.current = {
        s: { x: f.x, y: f.y, level: f.level, stair: f.stair },
        z: f.z,
        yaw: f.yaw,
        pitch: f.pitch,
      };
    }
    poke.current();
  };
  const record = async () => {
    const o = await overlayFor(house!, units);
    recorder.current = startRecording(o);
    setFilm('on');
    begin(0);
  };
  const still = async () => {
    if (!canvas.current) return;
    const c = frameCanvas();
    const g = c.getContext('2d')!;
    cover(g, canvas.current);
    (await overlayFor(house!, units)).draw(g, here.current, roomRef.current, house!.name);
    c.toBlob((b) => b && save(b, `${slug(house!.name)}-view.png`), 'image/png');
  };
  const hold = (k: string) => ({
    onPointerDown: (e: React.PointerEvent) => {
      e.preventDefault();
      if (play.current.on) stopTour();
      keys.current.add(k);
      poke.current();
    },
    onPointerUp: () => keys.current.delete(k),
    onPointerLeave: () => keys.current.delete(k),
    onPointerCancel: () => keys.current.delete(k),
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
  });
  const show = useMemo<Show>(
    () => ({
      levels: plan.floors.map((f) => f.level),
      open: null,
      walls: 'up',
      apart: 0,
      roof: true,
      ceilings: true,
      grounds: linked ? 'plot' : 'full',
      doorsOpen: true,
    }),
    [plan, linked],
  );
  const lamps = useMemo(
    () =>
      lampsOf(
        plan,
        site,
        y,
        plan.floors.map((f) => f.level),
        0,
      ),
    [plan, site, y],
  );
  const at = useCallback((p: Pt) => toWorld(p, site.transform), [site.transform]);
  const centre = at(mid(plan.footprint));
  if (!gl)
    return (
      <div className="drawing-ground h-full p-4">
        <Notice tone="info">
          The walkthrough needs WebGL, which this browser is not providing. Use the floor plan or open this
          house in another browser.
        </Notice>
      </div>
    );
  const pad =
    'flex h-12 w-12 touch-none items-center justify-center rounded bg-surface shadow-[var(--shadow-pop)] select-none active:bg-tint';
  const f = plan.floors[floor];
  const rooms = f.rooms.filter((r) => !['lift', 'stairs', 'courtyard'].includes(r.kind));
  const stop = tour && stopAt(tour, now);
  return (
    <div ref={wrap} tabIndex={-1} className="relative h-full overflow-hidden bg-sunken outline-none">
      <div className={cx('absolute inset-0', mini === 'half' && besidePlan)}>
        <Canvas
          shadows
          frameloop="demand"
          dpr={[1, quality === 'high' ? 1.75 : 1.25]}
          camera={{ fov: FOV, near: 0.05, far: 1500 }}
          gl={{ antialias: quality === 'low', preserveDrawingBuffer: true }}
          onCreated={(s) => {
            poke.current = () => s.invalidate();
            canvas.current = s.gl.domElement;
          }}
          aria-label={`Walkthrough, ${f.name}`}
        >
          <Daylight
            hour={hour}
            centre={[centre.x, y + plan.floors.length * 1.4, -centre.y]}
            size={34}
            rot={site.transform.rot}
            sky
            inside
            quality={quality}
          />
          {assets && mats && (
            <>
              <Lamps list={lamps} hour={hour} count={quality === 'high' ? 5 : 3} near={spot} />
              {linked && (
                <SiteModel layout={layout!} theme={theme} view={SITE_FULL} hide={[house!.link!.plotNo]} />
              )}
              <House
                plan={plan}
                site={site}
                style={style}
                assets={assets}
                mats={mats}
                show={show}
                y={y}
                reduced
              />
              <Finish quality={quality} inside />
            </>
          )}
          <Walker
            nav={nav}
            eye={eye}
            here={here}
            keys={keys}
            play={play}
            tour={tour}
            rot={site.transform.rot}
            at={at}
            y={y}
            spot={spot}
            onFrame={onFrame}
          />
        </Canvas>
        {!assets && (
          <div className="absolute inset-0 grid place-items-center" role="status">
            {failed ? (
              <Notice
                tone="fail"
                action={
                  <Button size="sm" variant="outline" onClick={retry}>
                    Try again
                  </Button>
                }
              >
                The furniture models did not load. Check the connection.
              </Notice>
            ) : (
              <span className="rounded bg-surface px-4 py-2.5 text-[14px] shadow-[var(--shadow-pop)]">
                Opening the house…
              </span>
            )}
          </div>
        )}
        <div className="absolute top-3 left-3 flex max-w-[calc(100%-24px)] flex-wrap items-center gap-2">
          <Button
            variant="primary"
            onClick={() => (playing ? stopTour() : begin())}
            disabled={!assets || film !== 'off'}
          >
            <Icon name={playing ? 'pause' : 'play'} size={16} />{' '}
            {playing
              ? 'Pause tour'
              : now > 0 && tour && now < tour.seconds - 0.1
                ? 'Go on with the tour'
                : 'Take the tour'}
          </Button>
          <label className="flex h-10 items-center gap-2 rounded bg-surface pr-1.5 pl-3 text-[14px]">
            <span className="max-md:sr-only">Stand in</span>
            <select
              value={rooms.some((r) => r.id === room) ? room! : ''}
              onChange={(e) => go(floor, e.target.value)}
              className="ctl h-8 max-w-44 rounded border border-line-strong bg-surface px-2"
            >
              <option value="" disabled>
                {room ? 'Stairs' : 'Outside'}
              </option>
              {rooms.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
          </label>
          <div className="flex rounded bg-surface p-0.5">
            <IconButton
              icon={hour === 'day' ? 'moon' : 'sun'}
              label={hour === 'day' ? 'See it in the evening' : 'See it by day'}
              onClick={() => set({ hour: hour === 'day' ? 'evening' : 'day' })}
            />
            <IconButton
              icon="camera"
              label="Save this view as a picture"
              disabled={!assets}
              onClick={() => void still()}
            />
            <IconButton
              icon={film === 'on' ? 'stop' : 'video'}
              label={film === 'on' ? 'Stop and save the video' : 'Record the tour as a video'}
              disabled={!assets || film === 'saving' || !canRecord()}
              onClick={() => (film === 'on' ? (stopTour(), void finish()) : void record())}
            />
          </div>
          {(film !== 'off' || said) && (
            <p role="status" className="rounded bg-surface px-3 py-2 text-[13px]">
              {film === 'on' ? (
                <>
                  <span aria-hidden className="mr-2 inline-block h-2.5 w-2.5 rounded-full bg-fail" />
                  Recording. Keep this tab in front.
                </>
              ) : film === 'saving' ? (
                'Saving the video…'
              ) : (
                said
              )}
            </p>
          )}
        </div>
        {tour ? (
          <div className="absolute inset-x-3 bottom-3 flex items-center gap-2 rounded bg-surface py-1.5 pr-3 pl-1.5 shadow-[var(--shadow-pop)]">
            <IconButton
              icon={playing ? 'pause' : 'play'}
              label={playing ? 'Pause' : 'Play'}
              disabled={film !== 'off'}
              onClick={() => (playing ? stopTour() : begin())}
            />
            <span className="w-40 truncate text-[13px] max-md:hidden">{stop?.name}</span>
            <div className="relative flex-1">
              <input
                type="range"
                min={0}
                max={tour.seconds}
                step={0.1}
                value={now}
                disabled={film !== 'off'}
                onChange={(e) => seek(Number(e.target.value))}
                aria-label="Place in the tour"
                aria-valuetext={`${clock(now)}, ${stop?.name}`}
                className="block w-full accent-[var(--action)]"
              />
              <div aria-hidden className="pointer-events-none absolute inset-x-2 -bottom-0.5 h-1">
                {tour.stops.map((s, i) => (
                  <span
                    key={i}
                    className={cx(
                      'absolute h-1 w-0.5',
                      i && s.level !== tour.stops[i - 1].level ? 'bg-ink' : 'bg-line-strong',
                    )}
                    style={{ left: `${(s.t / tour.seconds) * 100}%` }}
                  />
                ))}
              </div>
            </div>
            <span className="num text-[13px] text-muted">
              {clock(now)} / {clock(tour.seconds)}
            </span>
            <button
              type="button"
              className="ctl num h-8 rounded px-2 text-[13px] hover:bg-sunken"
              aria-label={`Speed ${speed} times. Change speed`}
              onClick={() => {
                const n = speed === 1 ? 1.5 : speed === 1.5 ? 2 : 1;
                setSpeed(n);
                play.current.speed = n;
              }}
            >
              {speed}×
            </button>
            <IconButton
              icon="close"
              label="Leave the tour and walk"
              onClick={() => {
                stopTour();
                void finish();
                setTour(null);
                play.current.t = 0;
                setNow(0);
              }}
            />
          </div>
        ) : (
          <>
            <div className="absolute bottom-3 left-3 grid grid-cols-3 gap-1">
              <button type="button" aria-label="Turn left" className={pad} {...hold('tl')}>
                ↺
              </button>
              <button type="button" aria-label="Walk forward" className={pad} {...hold('f')}>
                ↑
              </button>
              <button type="button" aria-label="Turn right" className={pad} {...hold('tr')}>
                ↻
              </button>
              <button type="button" aria-label="Step left" className={pad} {...hold('l')}>
                ←
              </button>
              <button type="button" aria-label="Walk back" className={pad} {...hold('b')}>
                ↓
              </button>
              <button type="button" aria-label="Step right" className={pad} {...hold('r')}>
                →
              </button>
            </div>
            <p className="absolute bottom-3 left-44 rounded bg-surface px-3 py-2 text-[13px] text-muted max-lg:hidden">
              Drag to look. Arrow keys or W A S D to walk, stairs included.
            </p>
          </>
        )}
      </div>
      <MiniPlan
        plan={plan}
        site={site}
        here={here}
        room={room}
        onJump={(level, p) => {
          const r = nav.roomAt({ ...p, level });
          if (!r) return;
          // Land where you pointed when it is clear floor, else at the room's own spot.
          const s = nav.stand(level, r);
          const near = nav.grid(level).nearest(p);
          if (near && s) {
            stopTour();
            eye.current = {
              s: { ...near, level, stair: null },
              z: level * plan.floorHeight,
              yaw: eye.current.yaw,
              pitch: -0.08,
            };
            poke.current();
          } else go(level, r.id);
        }}
      />
    </div>
  );
}
