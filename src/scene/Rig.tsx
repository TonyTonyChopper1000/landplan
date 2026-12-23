// One camera for the homepage, the massing view and the house planner. Moves are short, always interruptible,
// and instant when reduced motion is on. Nothing renders unless something changed.
import { useCallback, useEffect, useImperativeHandle, useRef, type Ref } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import type { OrbitControls as OrbitImpl } from 'three-stdlib';

/** Look at `target` from a compass angle and height; `size` is the diameter that must stay in frame, `tall` the one for an upright frame. */
export type Pose = {
  target: [number, number, number];
  size: number;
  tall?: number;
  azimuth: number;
  polar: number;
};
export type RigHandle = {
  zoom: (factor: number) => void;
  orbit: (dAz: number, dPol: number) => void;
  reset: () => void;
};

const ease = (t: number) => 1 - (1 - t) ** 4;

export function Rig({
  pose,
  ms = 480,
  reduced,
  wheel = false,
  pageScroll = false,
  minPolar = 0,
  onUser,
  handle,
}: {
  pose: Pose;
  ms?: number;
  reduced: boolean;
  wheel?: boolean;
  pageScroll?: boolean;
  minPolar?: number;
  onUser?: () => void;
  handle?: Ref<RigHandle>;
}) {
  const { camera, size, invalidate, gl } = useThree();
  const controls = useRef<OrbitImpl>(null);
  const move = useRef<{
    t: number;
    from: { target: THREE.Vector3; s: THREE.Spherical };
    to: { target: THREE.Vector3; s: THREE.Spherical };
    ms: number;
  } | null>(null);
  const first = useRef(true);
  const user = useRef(onUser);
  user.current = onUser;

  const goal = useCallback(
    (p: Pose) => {
      const cam = camera as THREE.PerspectiveCamera;
      const v = (cam.fov * Math.PI) / 360;
      const h = Math.atan(Math.tan(v) * (size.width / Math.max(1, size.height)));
      return {
        target: new THREE.Vector3(...p.target),
        s: new THREE.Spherical(
          (size.width < size.height ? (p.tall ?? p.size) : p.size) / 2 / Math.sin(Math.min(v, h)),
          Math.max(0.0005, p.polar),
          p.azimuth,
        ),
      };
    },
    [camera, size.width, size.height],
  );
  const put = useCallback(
    (target: THREE.Vector3, s: THREE.Spherical) => {
      camera.position.setFromSpherical(s).add(target);
      camera.lookAt(target);
      controls.current?.target.copy(target);
      controls.current?.update();
      invalidate();
    },
    [camera, invalidate],
  );
  const now = useCallback(() => {
    const target = controls.current?.target.clone() ?? new THREE.Vector3();
    return { target, s: new THREE.Spherical().setFromVector3(camera.position.clone().sub(target)) };
  }, [camera]);
  const go = useCallback(
    (to: { target: THREE.Vector3; s: THREE.Spherical }, dur: number) => {
      if (first.current || reduced || dur <= 0) {
        first.current = false;
        move.current = null;
        put(to.target, to.s);
        return;
      }
      const from = now();
      // Take the short way round.
      const turn = ((((to.s.theta - from.s.theta) % (2 * Math.PI)) + 3 * Math.PI) % (2 * Math.PI)) - Math.PI;
      to.s.theta = from.s.theta + turn;
      move.current = { t: 0, from, to, ms: dur };
      invalidate();
    },
    [invalidate, now, put, reduced],
  );

  const key = `${pose.target.join()}|${pose.size}|${pose.azimuth}|${pose.polar}`;
  useEffect(() => go(goal(pose), ms), [key, size.width, size.height]); // eslint-disable-line react-hooks/exhaustive-deps

  useImperativeHandle(handle, () => {
    const nudge = (f: (s: THREE.Spherical) => void) => {
      const n = move.current?.to ?? now();
      const s = n.s.clone();
      f(s);
      s.phi = Math.min(Math.PI / 2.06, Math.max(Math.max(0.0005, minPolar), s.phi));
      go({ target: n.target.clone(), s }, 220);
      user.current?.();
    };
    return {
      zoom: (k) => nudge((s) => (s.radius /= k)),
      orbit: (a, p) => nudge((s) => ((s.theta += a), (s.phi += p))),
      reset: () => go(goal(pose), ms),
    };
  });

  useFrame((_, dt) => {
    const m = move.current;
    if (!m) return;
    m.t = Math.min(1, m.t + (Math.min(dt, 0.05) * 1000) / m.ms);
    const k = ease(m.t);
    const s = new THREE.Spherical(
      m.from.s.radius * (m.to.s.radius / m.from.s.radius) ** k,
      m.from.s.phi + (m.to.s.phi - m.from.s.phi) * k,
      m.from.s.theta + (m.to.s.theta - m.from.s.theta) * k,
    );
    put(m.from.target.clone().lerp(m.to.target, k), s);
    if (m.t >= 1) move.current = null;
  });

  // OrbitControls claims every touch. On a page that scrolls, vertical swipes belong to the page.
  useEffect(() => {
    gl.domElement.style.touchAction = pageScroll ? 'pan-y' : 'none';
  });

  return (
    <OrbitControls
      ref={controls}
      makeDefault
      enableDamping={false}
      enableZoom={wheel}
      enablePan={wheel}
      minPolarAngle={minPolar}
      maxPolarAngle={Math.PI / 2.06}
      onStart={() => {
        move.current = null;
        user.current?.();
      }}
    />
  );
}
