import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react';
import { useReducedMotion } from 'motion/react';
import { cx, IconButton } from '@/components/ui/controls';
import type { RigHandle } from '@/scene/Rig';
import { useUi } from '@/state/ui';
import type { ModelScene } from './ModelCanvas';
import { hasWebGL } from './sample';
import { Guard } from './SampleStage';

const ModelCanvas = lazy(() => import('./ModelCanvas'));

/** A live model with a drawing behind it. The renderer exists only while the figure is near the screen. */
export function Model3D({
  scene,
  label,
  fallback,
  className,
  bare = false,
}: {
  scene: ModelScene;
  label: string;
  fallback: ReactNode;
  className?: string;
  /** No panel behind the model: it stands straight on the page. */
  bare?: boolean;
}) {
  const box = useRef<HTMLDivElement>(null);
  const rig = useRef<RigHandle>(null);
  const theme = useUi((s) => s.theme);
  const reduced = !!useReducedMotion();
  const [gl] = useState(hasWebGL);
  const [near, setNear] = useState(false);
  const [active, setActive] = useState(false);
  const [ready, setReady] = useState(false);
  const [replay, setReplay] = useState(0);
  useEffect(() => {
    const el = box.current;
    if (!el || !gl) return;
    const a = new IntersectionObserver(
      ([e]) => (setNear(e.isIntersecting), !e.isIntersecting && setReady(false)),
      { rootMargin: '35% 0px' },
    );
    const b = new IntersectionObserver(([e]) => setActive(e.isIntersecting), { threshold: 0.15 });
    a.observe(el);
    b.observe(el);
    return () => (a.disconnect(), b.disconnect());
  }, [gl]);
  const flat = <div className="absolute inset-0 flex items-center justify-center p-4 sm:p-6">{fallback}</div>;
  return (
    <div
      ref={box}
      role="group"
      aria-label={label}
      className={cx('relative overflow-hidden', !bare && 'rounded-[28px] bg-sunken', className)}
    >
      {!gl && flat}
      {gl && near && (
        <Guard fallback={flat}>
          <Suspense fallback={null}>
            <div
              className={cx(
                'absolute inset-0 transition-opacity duration-300 max-sm:bottom-14',
                ready ? 'opacity-100' : 'opacity-0',
              )}
            >
              <ModelCanvas
                scene={scene}
                theme={theme}
                active={active}
                reduced={reduced}
                replay={replay}
                onReady={() => setReady(true)}
                rig={rig}
              />
            </div>
          </Suspense>
          <div className="absolute right-4 bottom-4 flex rounded-full bg-surface p-1">
            <IconButton
              icon="rotate"
              label="Turn the model"
              onClick={() => rig.current?.orbit(Math.PI / 6, 0)}
            />
            <IconButton icon="zoomin" label="Zoom in" onClick={() => rig.current?.zoom(1.3)} />
            <IconButton icon="zoomout" label="Zoom out" onClick={() => rig.current?.zoom(1 / 1.3)} />
            {reduced ? (
              <IconButton icon="fit" label="Reset the camera" onClick={() => rig.current?.reset()} />
            ) : (
              <IconButton
                icon="replay"
                label="Build it again"
                onClick={() => (rig.current?.reset(), setReplay((n) => n + 1))}
              />
            )}
          </div>
        </Guard>
      )}
    </div>
  );
}
