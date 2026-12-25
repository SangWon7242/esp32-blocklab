import { useEffect, useMemo, useRef, type ReactNode } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import type { StoreApi } from "zustand";
import { canvasTexture, glowTexture, noOutline } from "../../materials";
import { useViewerApi, type ViewerState } from "../../store";
import { blobTexture } from "./textures";

/*
 * 자율 프로젝트 현장 모형의 빛 (수업의 3D 보기 빛은 Scene.tsx 그대로 — 여기 것은 프로젝트 현장 보기에서만 켠다).
 *   - 주변 빛: 하늘 반구와 넓은 빛 판 몇 장을 직접 지어 PMREM 으로 굽는다 (HDRI 를 내려받지 않는다)
 *   - 해: 그림자를 드리우는 한 줄기 빛. 그림자 지도는 모형 크기에 딱 맞춰 작게(1024) 쓴다
 *   - 낮 ↔ 밤: 빛 센서가 있는 프로젝트는 주변 밝기(sim.inputs.light)를 따라 해 · 하늘 · 주변 빛이 정말로 어두워진다.
 *     그래서 켜진 등(점 빛)이 바닥을 비추는 것이 보인다
 * 화면은 필요할 때만 다시 그린다(frameloop="demand"): 밝기가 바뀌는 동안에만 invalidate 한다.
 */

/** 그 뷰어의 지금 밝기 (0 밤 ~ 1 낮). 현장 모형의 조각들이 함께 본다 */
export type Look = { day: number };
const looks = new WeakMap<StoreApi<ViewerState>, Look>();
export function lookOf(api: StoreApi<ViewerState>): Look {
  let l = looks.get(api);
  if (!l) looks.set(api, (l = { day: 1 }));
  return l;
}

/** 한 화면에 지난 시간 (오래 쉬었다 그리는 첫 화면이 한꺼번에 건너뛰지 않게 자른다) */
export const frameDt = (dt: number) => Math.min(dt, 0.05);

/** 빛 센서가 있는 프로젝트만 주변 밝기를 따른다 (기본 밝기 0.75 가 한낮) */
export const dayGoal = (s: ViewerState) =>
  s.sim && s.devices.some((d) => d.kind === "photo") ? THREE.MathUtils.clamp(s.sim.inputs.light / 0.7, 0, 1) : 1;

const smooth = THREE.MathUtils.smoothstep, lerp = THREE.MathUtils.lerp;

/** 주변 빛으로 구울 작은 장면: 하늘 반구 + 빛 판 (해 쪽 · 머리 위 · 뒤 가장자리 · 앞 채움) */
function buildEnv(): THREE.Scene {
  const sc = new THREE.Scene();
  const geo = new THREE.SphereGeometry(60, 32, 16);
  const pos = geo.attributes.position, col = new Float32Array(pos.count * 3);
  const zenith = new THREE.Color("#a9cdf0"), horizon = new THREE.Color("#fbf6ea"), ground = new THREE.Color("#b9ae9c"), c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const t = pos.getY(i) / 60;
    if (t >= 0) c.copy(horizon).lerp(zenith, Math.pow(t, 0.6)); else c.copy(horizon).lerp(ground, Math.min(1, -t * 4));
    col.set([c.r, c.g, c.b], i * 3);
  }
  geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
  sc.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ side: THREE.BackSide, vertexColors: true })));
  const panel = (color: string, power: number, at: [number, number, number], size: [number, number]) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(size[0], size[1]), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), side: THREE.DoubleSide }));
    m.position.set(...at);
    m.lookAt(0, 0, 0);
    sc.add(m);
  };
  panel("#fff0d8", 10, [-26, 34, 20], [20, 20]);
  panel("#ffffff", 2.0, [0, 52, 0], [56, 56]);
  panel("#d3e5ff", 2.4, [34, 14, -30], [30, 16]);
  panel("#fff8ee", 1.3, [30, 10, 34], [22, 30]);
  return sc;
}

const SUN = new THREE.Color("#fff1dc"), MOON = new THREE.Color("#93aef5");
const SKY_DAY = new THREE.Color("#ffffff"), SKY_NIGHT = new THREE.Color("#5f78c8");
const GROUND_DAY = new THREE.Color("#d8cfbf"), GROUND_NIGHT = new THREE.Color("#20263c");

/** 프로젝트 현장 보기의 빛 한 벌. size 는 모형 바닥 크기 */
export function SiteLight({ size }: { size: { w: number; d: number } }) {
  const api = useViewerApi();
  const { gl, scene } = useThree();
  const hemi = useRef<THREE.HemisphereLight>(null);
  const sun = useRef<THREE.DirectionalLight>(null);
  // 주변 빛을 굽는다. 떠날 때는 수업용 주변 빛(RoomLight)으로 돌려놓는다
  useEffect(() => {
    const before = { env: scene.environment, power: scene.environmentIntensity };
    const pm = new THREE.PMREMGenerator(gl);
    const src = buildEnv();
    const env = pm.fromScene(src, 0.035).texture;
    src.traverse((o) => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); } });
    scene.environment = env;
    api.getState().invalidate();
    return () => {
      if (scene.environment === env) { scene.environment = before.env; scene.environmentIntensity = before.power; }
      env.dispose(); pm.dispose();
    };
  }, [gl, scene, api]);
  // 그림자만 받는 바닥(ShadowMaterial): 원래 진하기를 적어 두고 떠날 때 돌려놓는다
  const ground = useRef<[THREE.ShadowMaterial, number][]>([]);
  useEffect(() => {
    const found: [THREE.ShadowMaterial, number][] = [];
    scene.traverse((o) => { const m = (o as THREE.Mesh).material; if (m instanceof THREE.ShadowMaterial) found.push([m, m.opacity]); });
    ground.current = found;
    return () => { for (const [m, base] of found) m.opacity = base; ground.current = []; };
  }, [scene]);
  useFrame((_, raw) => {
    const s = api.getState(), look = lookOf(api);
    const goal = dayGoal(s), before = look.day;
    look.day = Math.abs(goal - before) < 0.003 ? goal : before + (goal - before) * Math.min(1, frameDt(raw) * 2.6);
    const d = look.day;
    // 해는 지평선 가까이에서 빨리 약해진다
    const k = smooth(d, 0, 0.85);
    if (sun.current) { sun.current.intensity = lerp(0.16, 2.1, k); sun.current.color.copy(MOON).lerp(SUN, smooth(d, 0.05, 0.6)); }
    if (hemi.current) {
      hemi.current.intensity = lerp(0.12, 0.36, k);
      hemi.current.color.copy(SKY_NIGHT).lerp(SKY_DAY, k);
      hemi.current.groundColor.copy(GROUND_NIGHT).lerp(GROUND_DAY, k);
    }
    scene.environmentIntensity = lerp(0.07, 0.72, k);
    // 모형 밖(종이 바닥)에 지는 그림자는 밤에 옅어진다
    for (const [m, base] of ground.current) m.opacity = base * lerp(0.18, 1, k);
    if (look.day !== before) s.invalidate();
  });
  // 그림자 지도는 모형만 덮는다 (좁게 덮을수록 같은 크기로 더 또렷하다)
  const R = Math.max(size.w, size.d) * 0.62 + 60, far = Math.max(size.w, size.d) * 4;
  const at = Math.max(size.w, size.d);
  return (
    <>
      <hemisphereLight ref={hemi} args={["#ffffff", "#d8cfbf", 0.36]} />
      <directionalLight ref={sun} position={[-at * 0.62, at * 1.0, at * 0.5]} intensity={2.1} color="#fff1dc" castShadow
        shadow-mapSize={[1024, 1024]} shadow-bias={-0.0005} shadow-normalBias={0.9} shadow-radius={3.2} shadow-blurSamples={8}
        shadow-camera-left={-R} shadow-camera-right={R} shadow-camera-top={R} shadow-camera-bottom={-R} shadow-camera-near={1} shadow-camera-far={far} />
    </>
  );
}

/* ── 하늘 판: 낮 · 노을 · 밤이 밝기를 따라 겹쳐 바뀐다 ── */

type G = CanvasRenderingContext2D;

function skyPaint(stops: [number, string][], extra?: (g: G, w: number, h: number) => void, round = 0.12) {
  return (g: G, w: number, h: number) => {
    g.clearRect(0, 0, w, h);
    g.save();
    g.beginPath(); g.roundRect(0, 0, w, h, [h * round, h * round, 0, 0]); g.clip();
    const gr = g.createLinearGradient(0, 0, 0, h);
    for (const [t, c] of stops) gr.addColorStop(t, c);
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    extra?.(g, w, h);
    g.restore();
  };
}

/** 뭉게구름 한 덩이 */
function cloud(g: G, x: number, y: number, s: number, alpha: number) {
  for (const [dx, dy, r] of [[0, 0, 1], [-1.1, 0.25, 0.7], [1.15, 0.2, 0.8], [0.4, -0.45, 0.75], [-0.5, -0.3, 0.6]] as const) {
    const gr = g.createRadialGradient(x + dx * s, y + dy * s, 0, x + dx * s, y + dy * s, r * s * 1.25);
    gr.addColorStop(0, `rgba(255,255,255,${alpha})`);
    gr.addColorStop(0.6, `rgba(255,255,255,${alpha * 0.7})`);
    gr.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = gr; g.fillRect(x + (dx - 2) * s, y + (dy - 2) * s, s * 4, s * 4);
  }
}

/**
 * 하늘 판 (앞이 +z). at 은 판 아래 가운데. 밝기(Look.day)에 따라 낮 → 노을 → 밤(별)으로 바뀌고
 * 해는 지고 달이 뜬다. round 는 윗모서리를 둥글릴 정도(창문 안 하늘은 0). children 은 판 앞의 것(해를 누르는 칸 등)
 */
export function SkyCard({ w, h, at, round = 0.12, sun = true, children }: { w: number; h: number; at: [number, number, number]; round?: number; sun?: boolean; children?: ReactNode }) {
  const api = useViewerApi();
  const made = useMemo(() => {
    const px = 384, py = Math.max(64, Math.round((px * h) / w));
    const day = canvasTexture(px, py, skyPaint([[0, "#7fbaf0"], [0.55, "#c4e2fa"], [1, "#f6f1e2"]], (g, cw, ch) => {
      cloud(g, cw * 0.22, ch * 0.3, ch * 0.09, 0.9); cloud(g, cw * 0.7, ch * 0.2, ch * 0.07, 0.8); cloud(g, cw * 0.52, ch * 0.52, ch * 0.05, 0.6);
    }, round));
    const dusk = canvasTexture(px, py, skyPaint([[0, "#37417c"], [0.45, "#a95f8f"], [0.78, "#f3945e"], [1, "#ffd08a"]], undefined, round));
    const night = canvasTexture(px, py, skyPaint([[0, "#070d24"], [0.7, "#16224a"], [1, "#2a3a66"]], (g, cw, ch) => {
      let a = 7;
      const r = () => { a = (a * 16807) % 2147483647; return a / 2147483647; };
      for (let i = 0; i < 90; i++) {
        g.fillStyle = `rgba(255,255,${220 + Math.floor(r() * 35)},${0.35 + r() * 0.65})`;
        const s = 0.6 + r() * 1.5;
        g.beginPath(); g.arc(r() * cw, r() * ch * 0.85, s, 0, Math.PI * 2); g.fill();
      }
    }, round));
    const mat = (t: THREE.Texture, opacity: number) => noOutline(new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, opacity, toneMapped: false }));
    return {
      tex: [day, dusk, night],
      day: mat(day, 1), dusk: mat(dusk, 0), night: mat(night, 0),
      sun: noOutline(new THREE.MeshBasicMaterial({ color: "#ffe27a", toneMapped: false })),
      sunGlow: noOutline(new THREE.SpriteMaterial({ map: glowTexture(), color: "#fff1b0", transparent: true, depthWrite: false, opacity: 0.9, toneMapped: false })),
      moon: noOutline(new THREE.MeshBasicMaterial({ color: "#f4f1dc", toneMapped: false, transparent: true })),
    };
  }, [w, h, round]);
  useEffect(() => () => { made.tex.forEach((t) => t.dispose()); for (const m of [made.day, made.dusk, made.night, made.sun, made.sunGlow, made.moon]) m.dispose(); }, [made]);
  const sunRef = useRef<THREE.Group>(null), moonRef = useRef<THREE.Mesh>(null);
  useFrame(() => {
    const d = lookOf(api).day;
    made.dusk.opacity = smooth(d, 0, 0.4) * (1 - smooth(d, 0.45, 0.95));
    made.night.opacity = 1 - smooth(d, 0.04, 0.5);
    // 해는 낮에 높이 떠 있다가 지평선 아래로, 달은 그 반대로
    if (sunRef.current) sunRef.current.position.y = lerp(-h * 0.12, h * 0.72, smooth(d, 0, 1));
    if (moonRef.current) { moonRef.current.position.y = lerp(h * 0.74, -h * 0.15, smooth(d, 0.1, 0.7)); made.moon.opacity = 1 - smooth(d, 0.3, 0.7); }
  });
  return (
    <group position={at}>
      <mesh position={[0, h / 2, 0]} material={made.day} renderOrder={-6} raycast={() => null}><planeGeometry args={[w, h]} /></mesh>
      <mesh position={[0, h / 2, 0.05]} material={made.dusk} renderOrder={-5} raycast={() => null}><planeGeometry args={[w, h]} /></mesh>
      <mesh position={[0, h / 2, 0.1]} material={made.night} renderOrder={-4} raycast={() => null}><planeGeometry args={[w, h]} /></mesh>
      {sun && (
        <>
          <group ref={sunRef} position={[-w * 0.26, h * 0.72, 0.3]}>
            <mesh material={made.sun} renderOrder={-3} raycast={() => null}><circleGeometry args={[Math.min(13, h * 0.09), 28]} /></mesh>
            <sprite material={made.sunGlow} scale={[Math.min(13, h * 0.09) * 5, Math.min(13, h * 0.09) * 5, 1]} renderOrder={-3} raycast={() => null} />
          </group>
          <mesh ref={moonRef} position={[w * 0.24, -h * 0.15, 0.3]} material={made.moon} renderOrder={-3} raycast={() => null}><circleGeometry args={[Math.min(9, h * 0.065), 24]} /></mesh>
        </>
      )}
      {children}
    </group>
  );
}

/* ── 접촉 그림자 · 빛나는 것 ── */

const blobMats = new Map<number, THREE.MeshBasicMaterial>();
function blobMat(opacity: number) {
  let m = blobMats.get(opacity);
  if (!m) blobMats.set(opacity, (m = noOutline(new THREE.MeshBasicMaterial({ map: blobTexture(), transparent: true, depthWrite: false, opacity, toneMapped: false }))));
  return m;
}

/** 물건 바로 밑의 둥근 그림자 (바닥과 닿은 자리가 어두워져 물건이 떠 보이지 않는다). at 은 바닥 위 자리 */
export function Blob({ at, r, rz = r, opacity = 0.34 }: { at: [number, number, number]; r: number; rz?: number; opacity?: number }) {
  return (
    <mesh position={[at[0], at[1] + 0.25, at[2]]} rotation={[-Math.PI / 2, 0, 0]} scale={[r * 2, rz * 2, 1]} material={blobMat(opacity)} renderOrder={1} raycast={() => null}>
      <planeGeometry args={[1, 1]} />
    </mesh>
  );
}

let coneTex: THREE.CanvasTexture | null = null;
function coneTexture() {
  if (!coneTex) {
    coneTex = canvasTexture(8, 128, (g, w, h) => {
      const gr = g.createLinearGradient(0, 0, 0, h);
      gr.addColorStop(0, "rgba(255,255,255,0.9)");
      gr.addColorStop(0.35, "rgba(255,255,255,0.32)");
      gr.addColorStop(1, "rgba(255,255,255,0)");
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
    });
  }
  return coneTex;
}

/**
 * 켜지는 등 한 개: 빛나는 재질(전구) + 둘레 빛 번짐 + 실제로 주변을 비추는 점 빛 + (cone 이면) 아래로 퍼지는 빛줄기.
 * 점 빛은 늘 장면에 있고 세기만 바꾼다 (빛의 개수가 바뀌면 셰이더를 다시 짓는다).
 * 낮에는 눈이 밝은 데 익어 있으니 약하게, 밤에는 또렷하게 비춘다.
 */
export function useLamp(color: string, bulbColor = "#fff6e6") {
  const api = useViewerApi();
  const parts = useMemo(() => ({
    bulb: new THREE.MeshStandardMaterial({ color: bulbColor, emissive: color, emissiveIntensity: 0, roughness: 0.35 }),
    halo: noOutline(new THREE.SpriteMaterial({ map: glowTexture(), color, transparent: true, depthWrite: false, opacity: 0, toneMapped: false })),
    cone: noOutline(new THREE.MeshBasicMaterial({ map: coneTexture(), color, transparent: true, depthWrite: false, opacity: 0, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false })),
    pool: noOutline(new THREE.MeshBasicMaterial({ map: glowTexture(), color, transparent: true, depthWrite: false, opacity: 0, blending: THREE.AdditiveBlending, toneMapped: false })),
  }), [color, bulbColor]);
  useEffect(() => () => { parts.bulb.dispose(); parts.halo.dispose(); parts.cone.dispose(); parts.pool.dispose(); }, [parts]);
  const light = useRef<THREE.PointLight>(null);
  const shown = useRef(0);
  /** level 0~1: 지금 밝기. power 는 한밤의 점 빛 세기 */
  const apply = (level: number, dt: number, power: number) => {
    const before = shown.current;
    // 전구는 켜질 때 살짝 늦게 밝아지고 꺼질 때 잔빛이 남는다
    shown.current = Math.abs(level - before) < 0.004 ? level : before + (level - before) * Math.min(1, dt * (level > before ? 14 : 7));
    const v = shown.current, night = 1 - lookOf(api).day;
    parts.bulb.emissiveIntensity = v * (1.6 + night * 1.6);
    parts.halo.opacity = v * (0.5 + night * 0.45);
    parts.cone.opacity = v * (0.04 + night * 0.2);
    parts.pool.opacity = v * (0.1 + night * 0.3);
    if (light.current) light.current.intensity = v * power * (0.16 + night * 0.84);
    if (shown.current !== before) api.getState().invalidate();
    return v;
  };
  const setColor = (r: number, g: number, b: number) => {
    parts.bulb.emissive.setRGB(r, g, b); parts.halo.color.setRGB(r, g, b); parts.cone.color.setRGB(r, g, b); parts.pool.color.setRGB(r, g, b);
    light.current?.color.setRGB(r, g, b);
  };
  return { ...parts, light, apply, setColor };
}
