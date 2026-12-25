// Daylight and evening. The sky is drawn once into an environment map, so glass, steel and tiles have something to
// reflect without downloading a photograph.
import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { EffectComposer, N8AO, SMAA, ToneMapping } from '@react-three/postprocessing';
import { ToneMappingMode } from 'postprocessing';
import * as THREE from 'three';

export type Hour = 'day' | 'evening';
export type Quality = 'high' | 'low';

/** Full effects need a real graphics chip; phones and software rendering get the same scene without them. */
export function qualityOf(): Quality {
  try {
    const forced = localStorage.getItem('landplan:3d-quality');
    if (forced === 'high' || forced === 'low') return forced;
  } catch {
    /* private mode */
  }
  if (window.matchMedia('(max-width: 767px), (pointer: coarse)').matches) return 'low';
  const gl = document.createElement('canvas').getContext('webgl2');
  const info = gl?.getExtension('WEBGL_debug_renderer_info');
  const name = info ? String(gl!.getParameter(info.UNMASKED_RENDERER_WEBGL)) : '';
  gl?.getExtension('WEBGL_lose_context')?.loseContext();
  return /swiftshader|llvmpipe|software|basic render/i.test(name) || !gl ? 'low' : 'high';
}

const SKY = {
  day: { zenith: '#4f95cf', horizon: '#dcebf2', ground: '#b9c2a8', sun: '#fff3dc', power: 14 },
  evening: { zenith: '#1b3358', horizon: '#8d8fae', ground: '#3a4152', sun: '#ffb487', power: 1.2 },
} as const;
const vert = `varying vec3 d; void main(){ d = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`;
const frag = `varying vec3 d; uniform vec3 zenith,horizon,ground,sun; uniform vec3 dir; uniform float power;
void main(){ vec3 n=normalize(d); float h=n.y;
 vec3 c = h>0. ? mix(horizon,zenith,pow(smoothstep(0.,.75,h),.65)) : mix(horizon,ground,smoothstep(0.,.12,-h));
 float s=max(dot(n,normalize(dir)),0.); c+=sun*(pow(s,900.)*power+pow(s,12.)*.18);
 gl_FragColor=vec4(c,1.);
 #include <colorspace_fragment>
}`;
function skyMaterial(hour: Hour, dir: THREE.Vector3, linear: boolean) {
  const s = SKY[hour];
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    toneMapped: false,
    fog: false,
    vertexShader: vert,
    fragmentShader: linear ? frag.replace('#include <colorspace_fragment>', '') : frag,
    uniforms: {
      zenith: { value: new THREE.Color(s.zenith) },
      horizon: { value: new THREE.Color(s.horizon) },
      ground: { value: new THREE.Color(s.ground) },
      sun: { value: new THREE.Color(s.sun) },
      power: { value: s.power },
      dir: { value: dir },
    },
  });
}

/** Direction to the sun in world space, turned with the house so light always rakes across the street side. */
export const sunDir = (rot: number, hour: Hour) => {
  const v = hour === 'day' ? new THREE.Vector3(0.52, 0.86, 0.6) : new THREE.Vector3(-0.8, 0.24, 0.55);
  return v.normalize().applyAxisAngle(new THREE.Vector3(0, 1, 0), rot);
};

export function Daylight({
  hour,
  centre,
  size,
  rot,
  sky,
  inside,
  quality,
}: {
  hour: Hour;
  centre: [number, number, number];
  size: number;
  rot: number;
  /** Paint the sky behind the scene, or leave the page's own ground colour. */
  sky: boolean;
  inside: boolean;
  quality: Quality;
}) {
  const { gl, scene, invalidate } = useThree();
  const dir = useMemo(() => sunDir(rot, hour), [rot, hour]);
  const env = useMemo(() => {
    const s = new THREE.Scene();
    const ball = new THREE.Mesh(new THREE.SphereGeometry(50, 48, 24), skyMaterial(hour, dir, true));
    // Indoors the light comes off floors and walls, not off a lawn.
    if (inside) ball.material.uniforms.ground.value.set(hour === 'day' ? '#d9d3ca' : '#4a4038');
    s.add(ball);
    const pm = new THREE.PMREMGenerator(gl);
    const t = pm.fromScene(s, 0.02, 0.1, 100);
    pm.dispose();
    ball.geometry.dispose();
    ball.material.dispose();
    return t;
  }, [gl, hour, dir, inside]);
  useEffect(() => {
    scene.environment = env.texture;
    scene.environmentIntensity = hour === 'day' ? (inside ? 0.85 : 0.75) : inside ? 0.35 : 0.95;
    invalidate();
    return () => {
      scene.environment = null;
    };
  }, [scene, env, hour, inside, invalidate]);
  useEffect(() => () => env.dispose(), [env]);
  const dome = useMemo(() => skyMaterial(hour, dir, false), [hour, dir]);
  const sun = useRef<THREE.DirectionalLight>(null);
  useEffect(() => {
    const l = sun.current!;
    l.target.position.set(...centre);
    l.target.updateMatrixWorld();
    l.shadow.camera.updateProjectionMatrix();
    l.shadow.needsUpdate = true;
    invalidate();
  });
  const r = size * 0.62;
  const px = quality === 'high' ? 4096 : 2048;
  return (
    <>
      {sky && <fog attach="fog" args={[SKY[hour].horizon, 55, 240]} />}
      {sky && (
        <mesh scale={900} material={dome} position={centre} renderOrder={-10} frustumCulled={false}>
          <sphereGeometry args={[1, 32, 16]} />
        </mesh>
      )}
      <hemisphereLight
        args={
          hour === 'day'
            ? ['#eaf4fb', '#c9bfae', inside ? 0.95 : 0.35]
            : ['#5a6f95', '#5b4a3c', inside ? 0.28 : 0.35]
        }
      />
      <directionalLight
        key={`${Math.round(size)}-${px}`}
        ref={sun}
        color={hour === 'day' ? '#fff2dd' : '#ff9c5b'}
        intensity={hour === 'day' ? 3.1 : 0.35}
        position={[
          centre[0] + dir.x * size * 1.5,
          centre[1] + dir.y * size * 1.5,
          centre[2] + dir.z * size * 1.5,
        ]}
        castShadow
        shadow-mapSize={[px, px]}
        shadow-bias={-0.00025}
        shadow-normalBias={0.035}
        shadow-radius={3}
      >
        <orthographicCamera attach="shadow-camera" args={[-r, r, r, -r, 0.5, size * 4]} />
      </directionalLight>
    </>
  );
}

export type Lamp = { at: [number, number, number]; reach: number; power: number };
/**
 * Room lights. A fixed number of lamps is shared out to the rooms nearest the view, so walking around never
 * recompiles a shader.
 */
export function Lamps({
  list,
  hour,
  count,
  near,
}: {
  list: Lamp[];
  hour: Hour;
  count: number;
  near?: { current: THREE.Vector3 };
}) {
  const refs = useRef<(THREE.PointLight | null)[]>([]);
  const place = () => {
    const here = near?.current;
    const order = here
      ? [...list].sort(
          (a, b) =>
            Math.hypot(a.at[0] - here.x, (a.at[1] - here.y) * 4, a.at[2] - here.z) -
            Math.hypot(b.at[0] - here.x, (b.at[1] - here.y) * 4, b.at[2] - here.z),
        )
      : list;
    refs.current.forEach((l, i) => {
      if (!l) return;
      const q = order[i];
      if (!q) {
        l.intensity = 0;
        return;
      }
      l.position.set(...q.at);
      l.distance = q.reach;
      l.intensity = q.power * (hour === 'evening' ? 1 : near ? 0.22 : 0);
    });
  };
  useFrame(place);
  return (
    <>
      {Array.from({ length: count }, (_, i) => (
        <pointLight
          key={i}
          ref={(l) => void (refs.current[i] = l)}
          color={hour === 'evening' ? '#ffcf96' : '#fff4e2'}
          decay={1.6}
        />
      ))}
    </>
  );
}

/** Contact shadows, smooth edges and a filmic response. */
export function Finish({ quality, inside }: { quality: Quality; inside: boolean }) {
  const { gl } = useThree();
  useEffect(() => {
    gl.toneMapping = quality === 'high' ? THREE.NoToneMapping : THREE.NeutralToneMapping;
    gl.toneMappingExposure = 1;
  }, [gl, quality]);
  if (quality === 'low') return null;
  return (
    <EffectComposer multisampling={0} enableNormalPass={false}>
      <N8AO
        aoRadius={inside ? 0.9 : 1.1}
        intensity={inside ? 2.4 : 2.1}
        distanceFalloff={0.8}
        quality="medium"
        halfRes={false}
      />
      <ToneMapping mode={ToneMappingMode.NEUTRAL} />
      <SMAA />
    </EffectComposer>
  );
}
