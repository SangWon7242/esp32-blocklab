import { Component, memo, Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { simulationReadings } from "@/track/sim/readings";
import { useViewerApi, type ViewerState } from "../track/wiring3d/store";
import type { WorldDef, WorldLook } from "./api";
import { CameraController } from "./camera";
import { dprOf, firstQuality, PerformanceManager, QUALITY_STEPS } from "./perf";

/*
 * 월드의 3D 무대: 하늘 · 해 · 그림자 · 카메라 · 성능 지킴이를 깔고 그 위에 장면을 올린다.
 * 장면은 뷰어 상태(sim · running · world)를 읽어 움직인다 — 기존 현장 모형과 같은 방식이라 조각을 그대로 쓸 수 있다.
 * 월드는 게임처럼 계속 그린다 (frameloop 기본값): 구름 · 사람 · 자동차가 멈춰 있지 않게.
 */

const NIGHT_TOP = new THREE.Color("#0c1530"), NIGHT_LOW = new THREE.Color("#27345c");
const SUN_NIGHT = new THREE.Color("#8fa8ff"), WHITE = new THREE.Color("#ffffff");

const SKY_VERT = "varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }";
const SKY_FRAG = "uniform vec3 top; uniform vec3 low; varying vec3 vDir; void main(){ float h = clamp(vDir.y * 1.35 + 0.08, 0.0, 1.0); gl_FragColor = vec4(mix(low, top, pow(h, 0.65)), 1.0);\n#include <colorspace_fragment>\n}";

/** 하늘과 빛. night 사실(0 낮 ~ 1 밤)을 따라 어두워진다 */
function Env({ look, radius }: { look: WorldLook; radius: number }) {
  const api = useViewerApi();
  const { gl, scene, camera } = useThree();
  const sun = useRef<THREE.DirectionalLight>(null), hemi = useRef<THREE.HemisphereLight>(null), dome = useRef<THREE.Mesh>(null);
  const c = useMemo(() => ({
    top: new THREE.Color(look.sky[0]), low: new THREE.Color(look.sky[1]), sun: new THREE.Color(look.sunColor ?? "#fff3de"),
    curTop: new THREE.Color(), curLow: new THREE.Color(), curSun: new THREE.Color(), night: -1,
  }), [look]);
  const sky = useMemo(() => new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, vertexShader: SKY_VERT, fragmentShader: SKY_FRAG,
    uniforms: { top: { value: new THREE.Color(look.sky[0]) }, low: { value: new THREE.Color(look.sky[1]) } },
  }), [look]);
  useEffect(() => () => sky.dispose(), [sky]);
  useEffect(() => {
    // 주변 빛: 방 모양 장면을 한 번 구워 쓴다. 구운 그림(렌더 타깃)과 방 장면은 월드를 닫을 때 치운다
    const pm = new THREE.PMREMGenerator(gl), room = new RoomEnvironment();
    const baked = pm.fromScene(room, 0.04);
    scene.environment = baked.texture;
    if (look.fog) scene.fog = new THREE.Fog(look.sky[1], look.fog[0], look.fog[1]);
    return () => { scene.environment = null; scene.fog = null; scene.background = null; baked.dispose(); room.dispose(); pm.dispose(); };
  }, [gl, scene, look]);
  const dir = useMemo(() => new THREE.Vector3(...look.sun).normalize().multiplyScalar(radius * 2.2), [look, radius]);
  useFrame(() => {
    const f = api.getState().world?.facts.night;
    const night = typeof f === "number" ? THREE.MathUtils.clamp(f, 0, 1) : 0;
    if (dome.current) dome.current.position.copy(camera.position);
    if (Math.abs(night - c.night) < 0.002) return;
    c.night = night;
    c.curTop.copy(c.top).lerp(NIGHT_TOP, night);
    c.curLow.copy(c.low).lerp(NIGHT_LOW, night);
    c.curSun.copy(c.sun).lerp(SUN_NIGHT, night);
    (sky.uniforms.top.value as THREE.Color).copy(c.curTop);
    (sky.uniforms.low.value as THREE.Color).copy(c.curLow);
    if (scene.fog) (scene.fog as THREE.Fog).color.copy(c.curLow);
    scene.environmentIntensity = THREE.MathUtils.lerp(look.indoor ? 0.38 : 0.28, 0.04, night);
    if (sun.current) { sun.current.color.copy(c.curSun); sun.current.intensity = THREE.MathUtils.lerp(look.indoor ? 1.2 : 1.8, 0.1, night); }
    if (hemi.current) { hemi.current.color.copy(c.curTop).lerp(WHITE, 0.55 * (1 - night)); hemi.current.intensity = THREE.MathUtils.lerp(look.indoor ? 0.55 : 0.42, 0.1, night); }
  });
  return (
    <>
      <mesh ref={dome} material={sky} raycast={() => null} frustumCulled={false} renderOrder={-10}><sphereGeometry args={[12000, 24, 12]} /></mesh>
      <hemisphereLight ref={hemi} args={["#ffffff", "#cdbfa6", 0.85]} />
      <directionalLight ref={sun} position={dir} intensity={2.7} castShadow shadow-mapSize={[2048, 2048]} shadow-bias={radius < 500 ? -0.0002 : -0.0006} shadow-normalBias={radius < 500 ? 0.55 : 1.6}
        shadow-camera-left={-radius} shadow-camera-right={radius} shadow-camera-top={radius} shadow-camera-bottom={-radius} shadow-camera-near={10} shadow-camera-far={radius * 5} />
    </>
  );
}

/** 실행 중이면 시뮬레이션을 한 걸음씩. 읽은 값 · 시리얼 글은 초당 여섯 번만 상태에 옮긴다 */
export function useSimStep(onFrame?: (s: ViewerState, dt: number) => void) {
  const api = useViewerApi();
  const acc = useRef(0);
  return useCallback((raw: number) => {
    const s = api.getState(), dt = Math.min(raw, 0.05);
    if (s.sim && s.running) {
      s.sim.step(dt);
      acc.current += dt;
      if (acc.current > 0.16) {
        acc.current = 0;
        s.set({ readings: simulationReadings(s.chapterId, s.sim), serial: [...s.sim.outputs.serial] });
      }
    }
    onFrame?.(s, dt);
  }, [api, onFrame]);
}

function SimDriver({ onFrame }: { onFrame?(s: ViewerState, dt: number): void }) {
  const step = useSimStep(onFrame);
  useFrame((_, raw) => step(raw));
  return null;
}

/** 3D 를 그리다 실패하면(WebGL 없음) 바깥에 알린다 */
class GlBoundary extends Component<{ onError?: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch() { this.props.onError?.(); }
  render() { return this.state.failed ? null : this.props.children; }
}

type Props = {
  def: WorldDef;
  /** 단축키를 받는지 (다른 창이 위에 떠 있으면 false) */
  active?: boolean;
  onFrame?(s: ViewerState, dt: number): void;
  onUnsupported?(): void;
};

const GL = { antialias: true, toneMapping: THREE.NeutralToneMapping, toneMappingExposure: 1, powerPreference: "high-performance" } as const;
const STYLE = { position: "absolute", inset: 0, touchAction: "none" } as const;

/**
 * memo: 글자(HUD)가 초당 다섯 번 바뀌어도 3D 무대는 다시 그리지 않는다 (def · onFrame 이 같으면).
 * 품질 단계는 여기서 쥐고 Canvas 의 dpr · shadows 로 넘긴다 (perf.tsx).
 */
export const WorldCanvas = memo(function WorldCanvas({ def, active = true, onFrame, onUnsupported }: Props) {
  const api = useViewerApi();
  useEffect(() => { api.getState().set({ invalidate: () => {} }); }, [api]);
  const [level, setLevel] = useState(firstQuality);
  const lower = useCallback(() => setLevel((l) => Math.min(l + 1, QUALITY_STEPS.length - 1)), []);
  const camera = useMemo(() => ({ fov: 36, near: 8, far: 40000, position: def.shots[0].pos }), [def]);
  return (
    <GlBoundary onError={onUnsupported}>
      <Canvas
        shadows={QUALITY_STEPS[level].shadows}
        dpr={dprOf(level)}
        gl={GL}
        camera={camera}
        style={STYLE}
        aria-label={`체험 월드: ${def.title}`}
      >
        <Env look={def.look} radius={def.radius} />
        <CameraController def={def} active={active} />
        <PerformanceManager level={level} onLower={lower} />
        <SimDriver onFrame={onFrame} />
        <Suspense fallback={null}><def.Scene /></Suspense>
      </Canvas>
    </GlBoundary>
  );
});
