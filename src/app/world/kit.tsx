import { useEffect, useMemo, useRef, type ReactNode, type RefObject } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { Ball, Box, Cyl } from "../track/wiring3d/kit";
import { canvasTexture, glowTexture } from "../track/wiring3d/materials";

/*
 * 월드 장면이 함께 쓰는 조각: 재질 · 땅 · 사람 · 나무 · 구름 · 자동차 · 가로등 · 글자 판.
 * 모든 월드가 같은 조각을 써야 비율과 분위기가 한결같다 (사람 키 150cm 기준).
 * 모양은 단순한 로우폴리, 색은 밝고 따뜻하게. 같은 색 재질은 하나를 나눠 쓴다.
 */

export { Ball, Box, Cyl };

type V3 = [number, number, number];

/** 월드 색 (밝고 따뜻한 쪽으로 모았다) */
export const PAL = {
  grass: "#8fc46a", grassDark: "#6fa955", path: "#e7dcc6", asphalt: "#5d6470", curb: "#d9d3c7", line: "#f4f1e8",
  wood: "#c58f5c", woodDark: "#8f6238", brick: "#c8694a", wall: "#f3ead9", wallWarm: "#f6dfb9", roof: "#d2603f", roofBlue: "#4f7fb3",
  glass: "#bfe3f2", metal: "#9aa3ad", dark: "#343a42", white: "#fbf9f4", water: "#4aa3d8", sand: "#ecd9a8",
  red: "#e5533d", orange: "#f08c2e", yellow: "#f6c544", green: "#4caf6a", blue: "#3f86d9", navy: "#2c4770", pink: "#f09aa9",
  skin: "#f3c9a3", skinDark: "#c98f66", hair: "#3b2b22",
} as const;

type MatOpts = { rough?: number; metal?: number; flat?: boolean; emissive?: string; glow?: number; opacity?: number; side?: THREE.Side };
const mats = new Map<string, THREE.MeshStandardMaterial>();
function build(color: string, o: MatOpts): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({
    color, roughness: o.rough ?? 0.82, metalness: o.metal ?? 0, flatShading: o.flat ?? false,
    emissive: o.emissive ?? "#000000", emissiveIntensity: o.glow ?? 0, side: o.side ?? THREE.FrontSide,
  });
  if (o.opacity !== undefined && o.opacity < 1) { m.transparent = true; m.opacity = o.opacity; m.depthWrite = false; }
  m.userData.outlineParameters = { visible: false };
  return m;
}
/** 나눠 쓰는 재질 (바꾸지 않는 것) */
export function mat(color: string, o: MatOpts = {}): THREE.MeshStandardMaterial {
  const k = `${color}|${o.rough ?? ""}|${o.metal ?? ""}|${o.flat ? 1 : 0}|${o.emissive ?? ""}|${o.glow ?? ""}|${o.opacity ?? ""}|${o.side ?? ""}`;
  let m = mats.get(k);
  if (!m) mats.set(k, (m = build(color, o)));
  return m;
}
/** 이 물건만의 재질 (켜지고 꺼지는 등처럼 값이 바뀌는 것). 화면에서 내릴 때 스스로 치운다 */
export function useOwnMat(color: string, o: MatOpts = {}): THREE.MeshStandardMaterial {
  const key = JSON.stringify([color, o]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const m = useMemo(() => build(color, o), [key]);
  useEffect(() => () => m.dispose(), [m]);
  return m;
}

/** 부드럽게 따라가기 */
export const ease = (cur: number, goal: number, dt: number, rate = 6) => cur + (goal - cur) * Math.min(1, dt * rate);

/* ── 땅 · 하늘 ── */

/** 둥근 땅 (그림자를 받는다). 장면 바닥 높이는 y = 0 */
export function Ground({ r, color = PAL.grass, y = 0 }: { r: number; color?: string; y?: number }) {
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, y - 0.2, 0]} receiveShadow material={mat(color, { rough: 1 })} raycast={() => null}>
      <circleGeometry args={[r, 48]} />
    </mesh>
  );
}

/** 바닥에 깐 판 (길 · 보도 · 마루). 그림자를 받는다 */
export function Slab({ size, at, color, y = 0.4, rotY = 0 }: { size: [number, number]; at: [number, number]; color: string; y?: number; rotY?: number }) {
  return (
    <mesh rotation={[-Math.PI / 2, 0, rotY]} position={[at[0], y, at[1]]} receiveShadow material={mat(color, { rough: 0.95 })} raycast={() => null}>
      <planeGeometry args={size} />
    </mesh>
  );
}

/** 구름: 천천히 흘러간다 */
export function Cloud({ at, s = 1, drift = 6 }: { at: V3; s?: number; drift?: number }) {
  const g = useRef<THREE.Group>(null);
  useFrame((_, dt) => {
    if (!g.current) return;
    g.current.position.x += drift * Math.min(dt, 0.05);
    if (g.current.position.x > at[0] + 900) g.current.position.x = at[0] - 900;
  });
  const m = mat("#ffffff", { rough: 1, flat: true });
  return (
    <group ref={g} position={at} scale={s}>
      {[[0, 0, 0, 46], [44, -6, 6, 34], [-42, -8, -4, 30], [14, 16, -6, 30]].map(([x, y, z, r], k) => (
        <mesh key={k} position={[x, y, z]} scale={[1, 0.62, 0.8]} material={m} raycast={() => null}><icosahedronGeometry args={[r, 1]} /></mesh>
      ))}
    </group>
  );
}

/* ── 나무 · 풀 ── */

export function Tree({ at, s = 1, kind = "round" }: { at: V3; s?: number; kind?: "round" | "pine" }) {
  const leaf = mat(kind === "pine" ? "#3f8f5b" : "#5fae5a", { flat: true, rough: 0.95 }), leaf2 = mat(kind === "pine" ? "#357a4e" : "#74bf63", { flat: true, rough: 0.95 });
  return (
    <group position={at} scale={s}>
      <Cyl r={11} r2={8} h={110} at={[0, 55, 0]} mat={mat(PAL.woodDark, { flat: true })} seg={7} />
      {kind === "pine" ? (
        [[120, 74, 120], [176, 58, 100], [226, 40, 84]].map(([y, r, h], k) => (
          <mesh key={k} position={[0, y, 0]} castShadow material={k % 2 ? leaf2 : leaf}><coneGeometry args={[r, h, 7]} /></mesh>
        ))
      ) : (
        [[0, 168, 0, 70], [46, 150, 14, 46], [-44, 146, -10, 48], [8, 214, -8, 46]].map(([x, y, z, r], k) => (
          <mesh key={k} position={[x, y, z]} castShadow material={k % 2 ? leaf2 : leaf}><icosahedronGeometry args={[r, 0]} /></mesh>
        ))
      )}
    </group>
  );
}

export function Bush({ at, s = 1, color = "#63ad5c" }: { at: V3; s?: number; color?: string }) {
  const m = mat(color, { flat: true, rough: 0.95 });
  return (
    <group position={at} scale={s}>
      {[[0, 22, 0, 30], [26, 16, 6, 22], [-24, 15, -4, 21]].map(([x, y, z, r], k) => (
        <mesh key={k} position={[x, y, z]} castShadow material={m}><icosahedronGeometry args={[r, 0]} /></mesh>
      ))}
    </group>
  );
}

/* ── 사람 ── */

export type PersonLook = { shirt?: string; pants?: string; skin?: string; hair?: string; bag?: string | null; cap?: string | null };
/** 걷는 모습을 정하는 값 (매 화면 고친다): speed 는 걷는 빠르기(cm/초, 0 이면 서 있다), wave 는 손을 드는 정도 0~1 */
export type Gait = { speed: number; wave?: number };

/**
 * 사람 (키 150cm, 앞이 +z). scale 로 어른(1.12) · 아이(0.9)를 만든다.
 * gait 를 주면 그 빠르기로 팔다리를 흔든다.
 */
export function Person({ look = {}, gait, scale = 1 }: { look?: PersonLook; gait?: RefObject<Gait>; scale?: number }) {
  const { shirt = PAL.blue, pants = PAL.navy, skin = PAL.skin, hair = PAL.hair, bag = null, cap = null } = look;
  const legs = useRef<(THREE.Group | null)[]>([]), arms = useRef<(THREE.Group | null)[]>([]), body = useRef<THREE.Group>(null);
  const phase = useRef(0);
  useFrame((_, raw) => {
    const dt = Math.min(raw, 0.05), v = gait?.current?.speed ?? 0, wave = gait?.current?.wave ?? 0;
    const moving = Math.abs(v) > 2;
    phase.current += dt * (moving ? 3 + Math.min(Math.abs(v), 160) / 22 : 0);
    const swing = moving ? Math.sin(phase.current) * 0.62 : 0;
    legs.current.forEach((l, k) => { if (l) l.rotation.x = ease(l.rotation.x, k ? -swing : swing, dt, 14); });
    arms.current.forEach((a, k) => {
      if (!a) return;
      const goal = k === 1 && wave > 0 ? -2.6 * wave : (k ? swing : -swing) * 0.8;
      a.rotation.x = ease(a.rotation.x, goal, dt, 12);
    });
    if (body.current) body.current.position.y = moving ? Math.abs(Math.sin(phase.current)) * 2.4 : ease(body.current.position.y, 0, dt, 10);
  });
  const mShirt = mat(shirt), mPants = mat(pants), mSkin = mat(skin, { rough: 0.7 }), mHair = mat(hair, { rough: 0.9 }), mShoe = mat("#f5f1e8");
  return (
    <group scale={scale}>
      <group ref={body}>
        {/* 다리 */}
        {[-1, 1].map((sx, k) => (
          <group key={sx} ref={(g) => { legs.current[k] = g; }} position={[sx * 10, 66, 0]}>
            <Box size={[15, 60, 16]} at={[0, -30, 0]} mat={mPants} />
            <Box size={[16, 9, 25]} at={[0, -62, 4]} mat={mShoe} />
          </group>
        ))}
        {/* 몸 */}
        <Box size={[42, 50, 26]} at={[0, 90, 0]} mat={mShirt} />
        {bag && <Box size={[34, 38, 13]} at={[0, 92, -18]} mat={mat(bag)} />}
        {/* 팔 */}
        {[-1, 1].map((sx, k) => (
          <group key={sx} ref={(g) => { arms.current[k] = g; }} position={[sx * 27, 111, 0]}>
            <Box size={[12, 46, 13]} at={[0, -22, 0]} mat={mShirt} />
            <Ball r={7} at={[0, -48, 0]} mat={mSkin} />
          </group>
        ))}
        {/* 머리 */}
        <Cyl r={7} h={8} at={[0, 118, 0]} mat={mSkin} seg={10} />
        <Ball r={19} at={[0, 136, 0]} mat={mSkin} />
        <mesh position={[0, 140, -2]} castShadow material={mHair}><sphereGeometry args={[20.5, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.56]} /></mesh>
        {cap && <><Cyl r={21} h={9} at={[0, 152, 0]} mat={mat(cap)} seg={16} /><Box size={[26, 3, 16]} at={[0, 149, 20]} mat={mat(cap)} /></>}
        {/* 눈 */}
        {[-7, 7].map((x) => <Ball key={x} r={2.3} at={[x, 137, 17.5]} mat={mat("#2a2f36", { rough: 0.4 })} />)}
      </group>
    </group>
  );
}

/* ── 자동차 ── */

function carBody(len: number, h: number, w: number): THREE.BufferGeometry {
  // 옆모습(앞이 +x): 범퍼 · 보닛 · 앞유리 · 지붕 · 뒷유리 · 트렁크
  const L = len / 2, sh = new THREE.Shape();
  sh.moveTo(-L, 28); sh.lineTo(-L, h * 0.52); sh.lineTo(-L * 0.78, h * 0.58); sh.lineTo(-L * 0.52, h); sh.lineTo(L * 0.22, h);
  sh.lineTo(L * 0.52, h * 0.6); sh.lineTo(L * 0.96, h * 0.5); sh.lineTo(L, 30); sh.lineTo(-L, 28);
  const g = new THREE.ExtrudeGeometry(sh, { depth: w, bevelEnabled: true, bevelSize: 5, bevelThickness: 5, bevelSegments: 2 });
  g.translate(0, 0, -w / 2);
  return g;
}

export type CarLook = { color?: string; kind?: "car" | "van" | "truck"; roofBox?: string | null };

/**
 * 자동차 (앞이 +x, 길이 380 · 폭 170 · 높이 140). wheels 를 주면 그 빠르기(cm/초)로 바퀴가 돈다.
 * lights 0~1: 전조등 밝기 (밤에 켠다).
 */
export function Car({ look = {}, speed, lights = 0, len = 380 }: { look?: CarLook; speed?: RefObject<number>; lights?: number; len?: number }) {
  const { color = PAL.red, kind = "car", roofBox = null } = look;
  const h = kind === "car" ? 138 : 176, w = 166;
  const body = useMemo(() => carBody(len, h, w), [len, h]);
  useEffect(() => () => body.dispose(), [body]);
  const wheels = useRef<(THREE.Group | null)[]>([]);
  useFrame((_, raw) => {
    const v = speed?.current ?? 0;
    if (!v) return;
    wheels.current.forEach((g) => { if (g) g.rotation.z -= (v / 30) * Math.min(raw, 0.05); });
  });
  const glass = mat("#2f4a63", { rough: 0.25, metal: 0.2 }), tire = mat("#22262b", { rough: 0.9 }), hub = mat("#cfd4da", { rough: 0.4, metal: 0.6 });
  // 밝기는 아래에서 바로 고친다 (재질의 열쇠에 넣으면 밝기가 바뀔 때마다 재질을 새로 짓는다)
  const lamp = useOwnMat("#fff6d8", { emissive: "#ffe9a8", glow: 0.2, rough: 0.3 });
  lamp.emissiveIntensity = 0.2 + lights * 2.4;
  const L = len / 2;
  return (
    <group>
      <mesh geometry={body} material={mat(color, { rough: 0.45, metal: 0.15 })} castShadow receiveShadow />
      {/* 옆 유리 · 앞뒤 유리 */}
      {[-1, 1].map((sz) => <Box key={sz} size={[len * 0.5, h * 0.3, 3]} at={[-L * 0.15, h * 0.78, sz * (w / 2 + 4)]} mat={glass} cast={false} />)}
      <Box size={[4, h * 0.28, w * 0.8]} at={[L * 0.37, h * 0.8, 0]} rot={[0, 0, -0.66]} mat={glass} cast={false} />
      <Box size={[4, h * 0.28, w * 0.8]} at={[-L * 0.65, h * 0.8, 0]} rot={[0, 0, 0.55]} mat={glass} cast={false} />
      {/* 등 */}
      {[-1, 1].map((sz) => <Box key={sz} size={[6, 14, 34]} at={[L + 2, h * 0.42, sz * w * 0.3]} mat={lamp} cast={false} />)}
      {[-1, 1].map((sz) => <Box key={sz} size={[6, 12, 30]} at={[-L - 2, h * 0.44, sz * w * 0.3]} mat={mat("#d9412f", { emissive: "#d9412f", glow: 0.5 })} cast={false} />)}
      {roofBox && <Box size={[len * 0.34, 26, w * 0.7]} at={[-L * 0.15, h + 16, 0]} mat={mat(roofBox)} />}
      {/* 바퀴 */}
      {[-1, 1].flatMap((sz, a) => [-0.56, 0.6].map((kx, b) => (
        <group key={`${sz}${kx}`} position={[L * kx, 32, sz * (w / 2 - 2)]} ref={(g) => { wheels.current[a * 2 + b] = g; }}>
          <Cyl r={32} h={24} at={[0, 0, 0]} rot={[Math.PI / 2, 0, 0]} mat={tire} seg={18} />
          <Cyl r={15} h={25} at={[0, 0, 0]} rot={[Math.PI / 2, 0, 0]} mat={hub} seg={6} />
        </group>
      )))}
    </group>
  );
}

/* ── 빛 · 글자 ── */

/** 둥근 빛 번짐 (등 · 불꽃 둘레). power 는 매 화면 고칠 수 있게 ref 로 */
export function Glow({ at, size, color, power }: { at: V3; size: number; color: string; power: RefObject<number> | number }) {
  const m = useMemo(() => new THREE.SpriteMaterial({ map: glowTexture(), color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }), [color]);
  useEffect(() => () => m.dispose(), [m]);
  useFrame(() => { m.opacity = typeof power === "number" ? power : power.current ?? 0; });
  return <sprite position={at} scale={[size, size, 1]} material={m} raycast={() => null} />;
}

/**
 * 글자 판 (간판 · 안내판). 앞이 +z. text 가 바뀌면 다시 그린다.
 * 글은 판에 맞게 줄어든다.
 */
export function Label({ text, w, h, at, rotY = 0, bg = "#ffffff", fg = "#22303f", weight = 700, glow = 0 }: { text: string; w: number; h: number; at: V3; rotY?: number; bg?: string; fg?: string; weight?: number; glow?: number }) {
  // 그림판(캔버스)과 재질은 판 크기마다 한 번만 만든다. 글 · 색이 바뀌면 같은 그림판에 다시 그린다 (바뀔 때마다 새 텍스처를 올리지 않는다)
  const tex = useMemo(() => canvasTexture(512, Math.max(32, Math.round((512 * h) / w)), () => {}), [w, h]);
  const m = useMemo(() => {
    const x = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6, emissive: "#ffffff", emissiveMap: tex, emissiveIntensity: 0 });
    x.userData.outlineParameters = { visible: false };
    return x;
  }, [tex]);
  useMemo(() => {
    const cv = tex.image as HTMLCanvasElement, g = cv.getContext("2d")!, cw = cv.width, ch = cv.height;
    g.fillStyle = bg; g.fillRect(0, 0, cw, ch);
    g.fillStyle = fg; g.textAlign = "center"; g.textBaseline = "middle";
    const lines = text.split("\n");
    let size = Math.round((ch / lines.length) * 0.66);
    const font = (n: number) => `${weight} ${n}px Pretendard, "Apple SD Gothic Neo", "Malgun Gothic", system-ui, sans-serif`;
    g.font = font(size);
    while (size > 10 && lines.some((l) => g.measureText(l).width > cw - 28)) { size -= 2; g.font = font(size); }
    lines.forEach((l, k) => g.fillText(l, cw / 2, (ch / lines.length) * (k + 0.5) + size * 0.04));
    tex.needsUpdate = true;
  }, [tex, text, bg, fg, weight]);
  m.emissiveIntensity = glow;
  useEffect(() => () => { m.dispose(); tex.dispose(); }, [m, tex]);
  return <mesh position={at} rotation={[0, rotY, 0]} material={m} raycast={() => null}><planeGeometry args={[w, h]} /></mesh>;
}

/** 가로등 (높이 330). lit 0~1 은 매 화면 고칠 수 있게 ref 로 */
export function LampPost({ at, lit, rotY = 0 }: { at: V3; lit: RefObject<number>; rotY?: number }) {
  const bulb = useOwnMat("#fff3cf", { emissive: "#ffd98a", glow: 0, rough: 0.4 });
  const light = useRef<THREE.PointLight>(null);
  useFrame(() => {
    const v = lit.current ?? 0;
    bulb.emissiveIntensity = 0.15 + v * 3;
    if (light.current) light.current.intensity = v * 90000;
  });
  const iron = mat(PAL.dark, { rough: 0.5, metal: 0.5 });
  return (
    <group position={at} rotation={[0, rotY, 0]}>
      <Cyl r={9} r2={6} h={24} at={[0, 12, 0]} mat={iron} seg={10} />
      <Cyl r={4.2} h={310} at={[0, 170, 0]} mat={iron} seg={10} />
      <Box size={[70, 7, 9]} at={[30, 322, 0]} mat={iron} />
      <Box size={[40, 10, 22]} at={[52, 316, 0]} mat={iron} />
      <Box size={[32, 5, 16]} at={[52, 309, 0]} mat={bulb} cast={false} />
      <pointLight ref={light} position={[52, 290, 0]} color="#ffd9a0" intensity={0} distance={700} decay={2} />
      <Glow at={[52, 304, 0]} size={150} color="#ffd98a" power={lit} />
    </group>
  );
}

/** 여러 조각을 한자리에 (자리 · 방향 · 크기) */
export function At({ at, rotY = 0, s = 1, children }: { at: V3; rotY?: number; s?: number; children: ReactNode }) {
  return <group position={at} rotation={[0, rotY, 0]} scale={s}>{children}</group>;
}
