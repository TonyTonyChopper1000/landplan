import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';

/**
 * A text label pinned to a point in the scene. The element is created and removed directly, so closing a 3D view
 * never races React over who removes it.
 */
type Placed = { x: number; y: number; w: number; h: number; on: boolean };
const placed = new WeakMap<Element, Placed>();

/** With `yields`, a label hides rather than cover one drawn before it, so list the important ones first. */
export function Tag({
  at,
  text,
  size = 13,
  yields = false,
}: {
  at: [number, number, number];
  text: string;
  size?: number;
  yields?: boolean;
}) {
  const { gl, invalidate } = useThree();
  const o = useRef<THREE.Object3D>(null);
  const v = useMemo(() => new THREE.Vector3(), []);
  const el = useMemo(() => {
    const s = document.createElement('span');
    s.className =
      'num pointer-events-none absolute top-0 left-0 z-[5] rounded-sm bg-label px-1.5 py-0.5 font-medium whitespace-nowrap text-ink';
    s.style.visibility = 'hidden';
    return s;
  }, []);
  useEffect(() => {
    gl.domElement.parentElement?.append(el);
    return () => el.remove();
  }, [gl, el]);
  useEffect(() => {
    el.textContent = text;
    el.style.fontSize = `${size}px`;
    invalidate();
  }, [el, text, size, at, invalidate]);
  useFrame(({ camera, size: box }) => {
    if (!o.current) return;
    o.current.getWorldPosition(v).project(camera);
    const me: Placed = {
      x: ((v.x + 1) / 2) * box.width,
      y: ((1 - v.y) / 2) * box.height,
      w: el.offsetWidth,
      h: el.offsetHeight,
      on: v.z < 1,
    };
    if (yields && me.on)
      for (let n = el.previousElementSibling; n; n = n.previousElementSibling) {
        const o = placed.get(n);
        if (
          o?.on &&
          Math.abs(o.x - me.x) < (o.w + me.w) / 2 + 2 &&
          Math.abs(o.y - me.y) < (o.h + me.h) / 2 + 2
        )
          me.on = false;
      }
    placed.set(el, me);
    el.style.visibility = me.on ? 'visible' : 'hidden';
    el.style.transform = `translate(${me.x}px, ${me.y}px) translate(-50%, -50%)`;
  });
  return <object3D ref={o} position={at} />;
}
