import { useEffect, useMemo, useRef } from "react";
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import * as THREE from "three";
import { Ball, Box, Cyl, Part, Tube } from "../../kit";
import { canvasTexture, noOutline, toon } from "../../materials";
import { useViewerApi, type ViewerState } from "../../store";
import { deviceKind, pinLevel } from "../common";
import { Blob, frameDt } from "./look";
import { M, pbr, pbrOwn, surface, surfaceOwn } from "./textures";

/*
 * 자율 프로젝트의 화분 칸 (책상 위, 1 단위 = 0.5cm): 화분 · 물통 · 펌프 · 릴레이. 44장 스마트 화분(garden.tsx)과 같은 규칙으로 움직인다.
 *   흙 촉촉함 · 물통 물은 시뮬레이션 입력(inputs.soil · inputs.water) — 펌프가 돌면 엔진이 바꾸고, 실물을 따라갈 때는 실물 값이 들어온다.
 *   펌프가 돌면: 펌프가 떨고 물통에 공기 방울이 오르고, 호스 끝에서 물줄기가 흙으로 떨어져 튄다.
 *   흙은 젖을수록 짙고 번들거리고, 잎은 마르면 누렇게 처졌다가 젖으면 다시 선다. 실행 중에는 잎이 바람에 조금 흔들린다.
 * 만지는 것: 물통(누르면 비우기 · 채우기) · 물뿌리개(펌프가 없을 때, 누르면 물을 붓는다). 해는 창밖에 있다(sets.tsx 의 SunButton).
 */

const SOIL_DEFAULT = 0.3, WATER_DEFAULT = 0.8;
const soilOf = (s: ViewerState) => s.sim?.inputs.soil ?? SOIL_DEFAULT;
const waterOf = (s: ViewerState) => s.sim?.inputs.water ?? WATER_DEFAULT;
const relayPin = (s: ViewerState) => deviceKind(s, "relay")?.pin;
const pumping = (s: ViewerState) => s.running && pinLevel(s, relayPin(s)) > 0.5 && waterOf(s) > 0.02;

const DRY = new THREE.Color("#b89068"), WET = new THREE.Color("#3d2819");
const LEAF_OK = new THREE.Color("#3f9b4f"), LEAF_DRY = new THREE.Color("#b3a544");

/** 화분 칸의 폭: 물통까지 있으면 넓게 */
export const plantBayWidth = (tank: boolean) => (tank ? 220 : 120);

/** 값이 바뀔 때만 다시 그리는 작은 글자 판 */
export function useTag(w = 220, h = 64) {
  const tag = useMemo(() => {
    const cv = document.createElement("canvas");
    cv.width = w; cv.height = h;
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    return { cv, tex, mat: noOutline(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, toneMapped: false })), text: "" };
  }, [w, h]);
  useEffect(() => () => { tag.tex.dispose(); tag.mat.dispose(); }, [tag]);
  const draw = (text: string, ink = "#0f2239") => {
    if (tag.text === text + ink) return;
    tag.text = text + ink;
    const c = tag.cv.getContext("2d");
    if (!c) return;
    const { width: cw, height: ch } = tag.cv;
    c.clearRect(0, 0, cw, ch);
    c.fillStyle = "#ffffff"; c.strokeStyle = "rgba(15,34,57,0.75)"; c.lineWidth = 4;
    c.beginPath(); c.roundRect(4, 4, cw - 8, ch - 8, 14); c.fill(); c.stroke();
    c.fillStyle = ink; c.font = `700 ${Math.round(ch * 0.44)}px system-ui, sans-serif`; c.textAlign = "center"; c.textBaseline = "middle";
    c.fillText(text, cw / 2, ch / 2 + 1);
    tag.tex.needsUpdate = true;
  };
  return { mat: tag.mat, draw };
}

/* ── 모양 ── */

let potGeo: THREE.LatheGeometry | null = null;
/** 화분: 아래가 좁고 위에 도톰한 테두리 (돌려 깎은 모양) */
function potGeometry() {
  if (!potGeo) {
    const p = (r: number, y: number) => new THREE.Vector2(r, y);
    potGeo = new THREE.LatheGeometry([p(0, 0), p(21, 0), p(22.4, 1.6), p(29.4, 35), p(32.6, 35.6), p(33.2, 41), p(32.4, 42.2), p(30.2, 42.2), p(29.6, 38.4), p(0, 38.4)], 40);
  }
  return potGeo;
}

let leafGeo: THREE.BufferGeometry | null = null;
/** 잎 한 장: 끝이 뾰족하고 가운데가 접혀 있으며 끝으로 갈수록 휜다 (잎자루가 원점, +z 로 뻗는다) */
export function leafGeometry() {
  if (!leafGeo) {
    const L = 26, W = 6.4;
    const s = new THREE.Shape();
    s.moveTo(0, 0);
    s.bezierCurveTo(W * 1.25, L * 0.18, W * 1.1, L * 0.7, 0, L);
    s.bezierCurveTo(-W * 1.1, L * 0.7, -W * 1.25, L * 0.18, 0, 0);
    const g = new THREE.ShapeGeometry(s, 10);
    // ShapeGeometry 는 xy 평면: y(길이)를 z 로 눕히고, 가운데를 접고(V 자), 끝을 아래로 휜다
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), len = pos.getY(i), t = len / L;
      pos.setXYZ(i, x, Math.abs(x) * 0.34 - t * t * 5.5, len);
    }
    g.computeVertexNormals();
    leafGeo = g;
  }
  return leafGeo;
}

let streakTex: THREE.CanvasTexture | null = null;
/** 물줄기 무늬: 세로로 흐르는 밝고 옅은 줄 (아래로 밀어 흐르게 한다) */
function streakTexture() {
  if (!streakTex) {
    streakTex = canvasTexture(32, 128, (g, w, h) => {
      g.clearRect(0, 0, w, h);
      let a = 3;
      const r = () => { a = (a * 16807) % 2147483647; return a / 2147483647; };
      for (let i = 0; i < 46; i++) {
        const y = r() * h, len = 14 + r() * 40;
        g.fillStyle = `rgba(${200 + Math.floor(r() * 55)},${235 + Math.floor(r() * 20)},255,${0.35 + r() * 0.55})`;
        g.fillRect(r() * w, y, 2 + r() * 5, len);
        g.fillRect(r() * w, y - h, 2 + r() * 5, len);
      }
    });
    streakTex.wrapS = streakTex.wrapT = THREE.RepeatWrapping;
  }
  return streakTex;
}

/* ── 화분 · 식물 · 토양 센서 ── */

const POT = { x: -50, z: -16 }, SOIL_Y = 38.4;
const NODES = 5, SEG = 11;

function PotPlant({ sensor, x = POT.x, flow }: { sensor: boolean; x?: number; flow: { current: number } }) {
  const api = useViewerApi();
  const soilMat = useMemo(() => surfaceOwn("soil", { color: "#b89068", rough: 0.98, bump: 1.6 }), []);
  const leafMat = useMemo(() => pbrOwn("#3f9b4f", { rough: 0.5, side: THREE.DoubleSide }), []);
  useEffect(() => () => { soilMat.dispose(); leafMat.dispose(); }, [soilMat, leafMat]);
  const segs = useRef<(THREE.Group | null)[]>([]);
  const leaves = useRef<(THREE.Group | null)[]>([]);
  const head = useRef<THREE.Group>(null);
  const shown = useRef(SOIL_DEFAULT);
  const clock = useRef(0);
  const tag = useTag();
  useFrame((_, raw) => {
    const s = api.getState(), dt = frameDt(raw);
    const goal = soilOf(s), before = shown.current;
    shown.current = Math.abs(goal - before) < 0.0005 ? goal : before + (goal - before) * Math.min(1, dt * 3);
    const wet = shown.current;
    const damp = THREE.MathUtils.smoothstep(wet, 0.1, 0.75);
    soilMat.color.copy(DRY).lerp(WET, damp);
    soilMat.roughness = 0.98 - damp * 0.42;
    // 마를수록 줄기가 휘고 잎이 처지며 누렇게 된다
    const thirst = THREE.MathUtils.clamp((0.45 - wet) / 0.35, 0, 1);
    leafMat.color.copy(LEAF_OK).lerp(LEAF_DRY, thirst * 0.85);
    if (s.running) clock.current += dt;
    const t = clock.current, splash = flow.current;
    segs.current.forEach((g, k) => {
      if (g) g.rotation.set(Math.sin(t * 1.1 + k * 0.7) * 0.012, 0, thirst * 0.085 * (k + 1) * 0.5 + Math.sin(t * 1.4 + k) * 0.014 + Math.sin(t * 17 + k) * 0.006 * splash);
    });
    leaves.current.forEach((g, k) => {
      if (g) g.rotation.x = -0.5 + thirst * (1.25 + (k % 2) * 0.2) + Math.sin(t * 2.1 + k * 1.7) * 0.05 * (1 - thirst * 0.6) + Math.sin(t * 23 + k * 2.3) * 0.05 * splash;
    });
    if (head.current) head.current.rotation.set(0, 0, thirst * 0.55 + Math.sin(t * 1.4) * 0.03);
    tag.draw(`흙 촉촉함 ${Math.round(goal * 100)}%`, goal < 0.3 ? "#c2410c" : "#1864ab");
    if (shown.current !== before) s.invalidate();
  });
  const clay = surface("concrete", { color: "#c8694a", rough: 0.9, bump: 0.9 });
  const stem = pbr("#4a9150", { rough: 0.6 });
  // 줄기 마디를 차례로 이어 붙인다 (마디마다 조금씩 휘어 전체가 부드럽게 굽는다)
  const chain = (k: number): React.ReactNode => (
    <group ref={(g) => { segs.current[k] = g; }} position={[0, k === 0 ? 0 : SEG, 0]}>
      <mesh position={[0, SEG / 2, 0]} material={stem} castShadow><cylinderGeometry args={[1.5 - k * 0.14, 1.75 - k * 0.14, SEG + 0.6, 8]} /></mesh>
      {k >= 1 && [0, 1].map((j) => (
        <group key={j} position={[0, SEG * 0.55, 0]} rotation={[0, k * 2.4 + j * Math.PI, 0]}>
          <group ref={(g) => { leaves.current[k * 2 + j] = g; }} rotation={[-0.5, 0, 0]} scale={1.08 - k * 0.11}>
            <mesh geometry={leafGeometry()} material={leafMat} castShadow />
          </group>
        </group>
      ))}
      {k < NODES - 1 ? chain(k + 1) : (
        <group ref={head} position={[0, SEG, 0]}>
          {Array.from({ length: 7 }, (_, p) => (
            <mesh key={p} position={[Math.cos((p * 2 * Math.PI) / 7) * 5, 1.2, Math.sin((p * 2 * Math.PI) / 7) * 5]} rotation={[0, -(p * 2 * Math.PI) / 7, 0.35]} scale={[1, 0.28, 0.62]} material={pbr("#f783ac", { rough: 0.6 })} castShadow><sphereGeometry args={[4.6, 12, 8]} /></mesh>
          ))}
          <mesh position={[0, 2, 0]} scale={[1, 0.6, 1]} material={pbr("#ffd43b", { rough: 0.8 })}><sphereGeometry args={[3.2, 12, 8]} /></mesh>
        </group>
      )}
    </group>
  );
  return (
    <group position={[x, 0, POT.z]}>
      <Blob at={[0, 0, 0]} r={46} opacity={0.4} />
      {/* 받침 접시 · 화분 · 흙 */}
      <Cyl r={31} r2={35} h={4} at={[0, 2, 0]} mat={clay} seg={36} />
      <mesh position={[0, 3, 0]} geometry={potGeometry()} material={clay} castShadow receiveShadow />
      <mesh position={[0, 3 + SOIL_Y - 0.6, 0]} scale={[1, 0.11, 1]} material={soilMat} receiveShadow><sphereGeometry args={[29.4, 28, 8, 0, Math.PI * 2, 0, Math.PI / 2]} /></mesh>
      <group position={[0, 3 + SOIL_Y + 1.5, -3]} scale={1.5}>{chain(0)}</group>
      {/* 토양 수분 센서: 두 갈래 다리가 흙에 박혀 있다 */}
      {sensor && (
        <group position={[-15, 3 + SOIL_Y, 15]} rotation={[0, 0.5, 0]} scale={1.5}>
          <Box size={[16, 16, 1.6]} at={[0, 9, 0]} mat={pbr("#1c5fa8", { rough: 0.45 })} />
          {[-4.5, 4.5].map((px) => <Box key={px} size={[3.4, 12, 1.7]} at={[px, -2, 0]} mat={pbr("#d4a72c", { metal: 0.95, rough: 0.28 })} />)}
          <Box size={[10, 5, 5]} at={[0, 19, 0]} mat={M.plastic("#f1f3f5")} />
          {["#212529", "#e03131", "#f59f00"].map((c, k) => <Box key={c} size={[2, 3, 2]} at={[-3 + k * 3, 22.5, 0]} mat={toon(c)} cast={false} />)}
        </group>
      )}
      <sprite material={tag.mat} position={[-30, 158, 0]} scale={[64, 19, 1]} renderOrder={7} raycast={() => null} />
    </group>
  );
}

/* ── 물통 · 수위 센서 · 펌프 · 호스 · 물줄기 ── */

const TANK = { x: 56, z: -18, w: 54, h: 58, d: 44 };

function TankPump({ pump: withPump, sensor, flow }: { pump: boolean; sensor: boolean; flow: { current: number } }) {
  const api = useViewerApi();
  const water = useRef<THREE.Mesh>(null), top = useRef<THREE.Mesh>(null), pump = useRef<THREE.Group>(null);
  const drops = useRef<THREE.Group>(null), splash = useRef<THREE.Group>(null), bubbles = useRef<THREE.Group>(null), stream = useRef<THREE.Mesh>(null);
  const shown = useRef(WATER_DEFAULT);
  const clock = useRef(0);
  const tag = useTag();
  const mats = useMemo(() => {
    const streak = streakTexture().clone();
    streak.needsUpdate = true;
    return {
      streak,
      stream: noOutline(new THREE.MeshStandardMaterial({ map: streak, color: "#bfe6ff", transparent: true, depthWrite: false, roughness: 0.08, opacity: 0.95 })),
      drop: pbrOwn("#8fd0ff", { rough: 0.08, opacity: 0.9, env: 1.5 }),
      hose: pbrOwn("#f1f3f5", { rough: 0.3, opacity: 0.86 }),
    };
  }, []);
  useEffect(() => () => { mats.streak.dispose(); mats.stream.dispose(); mats.drop.dispose(); mats.hose.dispose(); }, [mats]);
  // 호스 끝: 화분 위
  const NOZZLE = useMemo(() => new THREE.Vector3(POT.x + 13, 3 + SOIL_Y + 34, POT.z + 2), []);
  const SOIL = 3 + SOIL_Y + 3;
  const hose = useMemo(() => [
    new THREE.Vector3(TANK.x - 10, 20, TANK.z),
    new THREE.Vector3(TANK.x - 10, TANK.h - 2, TANK.z),
    new THREE.Vector3(TANK.x - 15, TANK.h + 17, TANK.z + 2),
    new THREE.Vector3(TANK.x - 42, TANK.h + 34, TANK.z + 4),
    new THREE.Vector3(POT.x + 32, NOZZLE.y + 13, POT.z + 4),
    new THREE.Vector3(NOZZLE.x + 5, NOZZLE.y + 7, NOZZLE.z),
    NOZZLE.clone(),
  ], [NOZZLE]);
  const toggle = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (e.delta > 4) return;
    const s = api.getState();
    if (!s.sim) return;
    s.sim.inputs.water = waterOf(s) > 0.5 ? 0 : 1;
    s.invalidate();
  };
  const HOSE_DRY = useMemo(() => new THREE.Color("#f1f3f5"), []), HOSE_WET = useMemo(() => new THREE.Color("#8cc8f5"), []);
  useFrame((_, raw) => {
    const s = api.getState(), dt = frameDt(raw);
    const goal = waterOf(s), before = shown.current;
    shown.current = Math.abs(goal - before) < 0.0005 ? goal : before + (goal - before) * Math.min(1, dt * 4);
    const lv = Math.max(0.001, shown.current), H = TANK.h - 7;
    if (water.current) { water.current.scale.y = lv; water.current.position.y = 4 + (H * lv) / 2; water.current.visible = lv > 0.01; }
    const on = withPump && pumping(s);
    const f0 = flow.current;
    flow.current = Math.abs((on ? 1 : 0) - f0) < 0.003 ? (on ? 1 : 0) : f0 + ((on ? 1 : 0) - f0) * Math.min(1, dt * (on ? 3.2 : 4.5));
    const f = flow.current;
    if (f > 0.002 || s.running) clock.current += dt;
    const t = clock.current;
    // 물 위쪽 면: 펌프가 돌면 조금 출렁인다
    if (top.current) { top.current.position.y = 4 + H * lv + 0.1 + Math.sin(t * 9) * 0.35 * f; top.current.rotation.z = Math.sin(t * 6.3) * 0.012 * f; top.current.visible = lv > 0.01; }
    if (pump.current) pump.current.position.set(Math.sin(t * 95) * 0.3 * f, 0, Math.cos(t * 83) * 0.22 * f);
    bubbles.current?.children.forEach((m, k) => {
      const ph = (t * 0.9 + k / 5) % 1;
      m.visible = f > 0.2 && ph < lv;
      m.position.set(TANK.x - 10 + Math.sin(k * 5 + t * 3) * 5, 14 + ph * H, TANK.z + Math.cos(k * 3 + t * 2) * 5);
    });
    mats.hose.color.copy(HOSE_DRY).lerp(HOSE_WET, f);
    // 물줄기: 굵기는 흐르는 양을 따르고 무늬가 아래로 흐른다
    const fall = NOZZLE.y - SOIL;
    if (stream.current) { stream.current.visible = f > 0.05; stream.current.scale.set(0.35 + f * 0.65, 1, 0.35 + f * 0.65); }
    mats.streak.offset.y = (t * 2.6) % 1;
    drops.current?.children.forEach((m, k) => {
      // 떨어질수록 빨라진다 (ph² : 중력)
      const ph = (t * 1.7 + k / 5) % 1;
      m.visible = f > 0.05;
      m.position.set(NOZZLE.x + Math.sin(k * 7.3) * 1.6, NOZZLE.y - 1 - ph * ph * fall, NOZZLE.z + Math.cos(k * 4.1) * 1.6);
      m.scale.set(0.7, 0.9 + ph * 1.3, 0.7).multiplyScalar(0.5 + 0.5 * f);
    });
    // 흙에 닿아 튀는 물방울: 포물선을 그리며 흩어진다
    splash.current?.children.forEach((m, k) => {
      const ph = (t * 2.3 + k / 7) % 1, ang = k * 2.4;
      m.visible = f > 0.3;
      m.position.set(NOZZLE.x + Math.cos(ang) * ph * 9, SOIL + 4 * ph * (1 - ph) * 9, NOZZLE.z + Math.sin(ang) * ph * 9);
      m.scale.setScalar((1 - ph * 0.6) * f);
    });
    tag.draw(goal < 0.05 ? "물통이 비었어요" : `물통 물 ${Math.round(goal * 100)}%`, goal < 0.2 ? "#c2410c" : "#1864ab");
    if (shown.current !== before || f > 0.002 || f !== f0) s.invalidate();
  });
  const black = M.plastic("#22252a");
  return (
    <group>
      <Blob at={[TANK.x, 0, TANK.z]} r={TANK.w / 2 + 12} rz={TANK.d / 2 + 12} opacity={0.3} />
      <Part id="site-tank" label="물통" text={withPump ? "물통을 누르면 물을 비우고, 다시 누르면 가득 채워요. 물이 없으면 펌프가 돌아도 물이 나오지 않아요." : "물통을 누르면 물을 비우고, 다시 누르면 가득 채워요."} card={false} lift={false}>
        <group position={[TANK.x, 0, TANK.z]} onClick={toggle}>
          {/* 바닥 판 · 유리 통 · 위쪽 테두리 */}
          <Box size={[TANK.w + 2, 3, TANK.d + 2]} at={[0, 1.5, 0]} mat={black} />
          <mesh position={[0, 3 + (TANK.h - 3) / 2, 0]} material={M.glass()}><boxGeometry args={[TANK.w, TANK.h - 3, TANK.d]} /></mesh>
          {[-1, 1].map((k) => <Box key={`x${k}`} size={[TANK.w + 2, 2.4, 2.4]} at={[0, TANK.h, k * (TANK.d / 2)]} mat={black} cast={false} />)}
          {[-1, 1].map((k) => <Box key={`z${k}`} size={[2.4, 2.4, TANK.d + 2]} at={[k * (TANK.w / 2), TANK.h, 0]} mat={black} cast={false} />)}
          {[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => <Box key={`${a}${b}`} size={[1.2, TANK.h - 3, 1.2]} at={[a * (TANK.w / 2), 3 + (TANK.h - 3) / 2, b * (TANK.d / 2)]} mat={pbr("#cfe9f7", { rough: 0.1, opacity: 0.55 })} cast={false} />)}
        </group>
        {/* 물 · 물 윗면 */}
        <mesh ref={water} position={[TANK.x, 30, TANK.z]} material={M.water()} raycast={() => null}><boxGeometry args={[TANK.w - 3, TANK.h - 7, TANK.d - 3]} /></mesh>
        <mesh ref={top} position={[TANK.x, 50, TANK.z]} rotation={[-Math.PI / 2, 0, 0]} material={pbr("#a9dbff", { rough: 0.03, opacity: 0.55, env: 2 })} raycast={() => null}><planeGeometry args={[TANK.w - 3, TANK.d - 3]} /></mesh>
      </Part>
      {withPump && (
        <Part id="site-pump" label="미니 워터 펌프" text="릴레이가 붙으면 5V 전기를 받아 돌면서 물통의 물을 호스로 밀어 올려요." card={false} lift={false}>
          <group ref={pump}>
            <Cyl r={7} h={14} at={[TANK.x - 10, 11, TANK.z]} mat={black} seg={18} />
            <Cyl r={2.6} h={6} at={[TANK.x - 10, 20, TANK.z]} mat={M.plastic("#495057")} seg={10} />
            <Box size={[9, 4, 5]} at={[TANK.x - 3, 7, TANK.z]} mat={M.plastic("#343a40")} cast={false} />
          </group>
          <Tube points={hose} radius={1.9} mat={mats.hose} />
          <Cyl r={2.4} h={4} at={[NOZZLE.x, NOZZLE.y + 1, NOZZLE.z]} mat={M.plastic("#495057")} seg={10} />
        </Part>
      )}
      <group ref={bubbles}>
        {[0, 1, 2, 3, 4].map((k) => <mesh key={k} material={pbr("#ffffff", { rough: 0.05, opacity: 0.7 })} visible={false} raycast={() => null}><sphereGeometry args={[0.9 + (k % 3) * 0.35, 8, 6]} /></mesh>)}
      </group>
      <mesh ref={stream} position={[NOZZLE.x, (NOZZLE.y + SOIL) / 2, NOZZLE.z]} material={mats.stream} visible={false} raycast={() => null}><cylinderGeometry args={[1.25, 1.7, NOZZLE.y - SOIL, 10, 1, true]} /></mesh>
      <group ref={drops}>
        {[0, 1, 2, 3, 4].map((k) => <mesh key={k} material={mats.drop} visible={false} raycast={() => null}><sphereGeometry args={[1.5, 10, 8]} /></mesh>)}
      </group>
      <group ref={splash}>
        {[0, 1, 2, 3, 4, 5, 6].map((k) => <mesh key={k} material={mats.drop} visible={false} raycast={() => null}><sphereGeometry args={[1.05, 8, 6]} /></mesh>)}
      </group>
      {sensor && (
        <Part id="site-water" label="수위 센서" text="물에 잠긴 줄무늬가 많을수록 값이 커져요. 물이 바닥나면 펌프를 멈추고 알려 줘요." card={false} lift={false}>
          <group position={[TANK.x + 14, TANK.h - 18, TANK.z + TANK.d / 2 - 4]}>
            <Box size={[16, 44, 1.6]} at={[0, 0, 0]} mat={pbr("#d6336c", { rough: 0.45 })} />
            {Array.from({ length: 9 }, (_, k) => <Box key={k} size={[1.1, 30, 0.4]} at={[-6 + k * 1.5, -5, 1]} mat={pbr("#dee2e6", { metal: 0.9, rough: 0.3 })} cast={false} />)}
            <Box size={[10, 5, 5]} at={[0, 23, 0]} mat={M.plastic("#f1f3f5")} />
          </group>
        </Part>
      )}
      <sprite material={tag.mat} position={[TANK.x, TANK.h + 52, TANK.z]} scale={[64, 19, 1]} renderOrder={7} raycast={() => null} />
    </group>
  );
}

/** 릴레이 모듈: 붙으면 빨간 불이 켜지고 접점 막대가 넘어가며, 「철컥」 하고 살짝 튄다 */
function RelayModule({ at }: { at: [number, number, number] }) {
  const api = useViewerApi();
  const led = useMemo(() => pbrOwn("#ffe3e3", { rough: 0.3, emissive: "#ff2d2d" }), []);
  useEffect(() => () => led.dispose(), [led]);
  const arm = useRef<THREE.Mesh>(null), body = useRef<THREE.Group>(null);
  const st = useRef({ on: false, kick: 0 });
  useFrame((_, raw) => {
    const s = api.getState(), dt = frameDt(raw);
    const on = s.running && pinLevel(s, relayPin(s)) > 0.5;
    if (on !== st.current.on) { st.current.on = on; st.current.kick = 1; }
    const k = st.current.kick;
    if (k > 0) { st.current.kick = Math.max(0, k - dt * 7); s.invalidate(); }
    led.emissiveIntensity = on ? 2.6 : 0;
    if (arm.current) arm.current.position.x = on ? 2 : -2;
    if (body.current) body.current.position.y = Math.sin(k * Math.PI) * 1.1;
  });
  return (
    <Part id="site-relay" label="릴레이 모듈" text="보드가 신호를 보내면 안의 스위치가 철컥 붙어서 펌프에 5V 전기가 흘러요. 붙어 있는 동안 빨간 불이 켜져요." card={false} lift={false}>
      <group position={at}>
        <Blob at={[0, 0, 0]} r={22} rz={24} opacity={0.3} />
        <group ref={body}>
          <Box size={[26, 2, 34]} at={[0, 1, 0]} mat={pbr("#1c5fa8", { rough: 0.45 })} />
          <Box size={[18, 15, 16]} at={[0, 9.5, -4]} mat={pbr("#2f6fdb", { rough: 0.3 })} />
          <Box size={[20, 7, 8]} at={[0, 5.5, 11]} mat={M.plastic("#1971c2")} />
          {[-6, 0, 6].map((x) => <Cyl key={x} r={1.8} h={1} at={[x, 9.4, 11]} mat={M.chrome()} seg={10} />)}
          <Ball r={1.6} at={[-9, 2.6, -14]} mat={led} />
          <mesh ref={arm} position={[-2, 17.4, -4]} material={M.plastic("#ffffff")}><boxGeometry args={[6, 0.4, 1.4]} /></mesh>
        </group>
      </group>
    </Part>
  );
}

/** 물뿌리개: 누르면 화분 위로 들려 기울고, 물을 부어 흙이 촉촉해진다 (펌프가 없는 프로젝트) */
function WateringCan({ home, pot }: { home: [number, number, number]; pot: [number, number, number] }) {
  const api = useViewerApi();
  const g = useRef<THREE.Group>(null), drops = useRef<THREE.Group>(null);
  const st = useRef({ pour: 0, lift: 0, clock: 0 });
  const click = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (e.delta > 4 || st.current.pour > 0) return;
    st.current.pour = 1.5;
    api.getState().invalidate();
  };
  useFrame((_, raw) => {
    const s = api.getState(), dt = frameDt(raw), c = st.current;
    const active = c.pour > 0;
    const before = c.lift;
    c.lift = Math.abs((active ? 1 : 0) - c.lift) < 0.004 ? (active ? 1 : 0) : c.lift + ((active ? 1 : 0) - c.lift) * Math.min(1, dt * 6);
    const e = c.lift * c.lift * (3 - 2 * c.lift);
    const pouring = active && c.lift > 0.8;
    if (pouring) {
      c.pour = Math.max(0, c.pour - dt);
      c.clock += dt;
      if (s.sim) s.sim.inputs.soil = Math.min(1, soilOf(s) + (0.35 * dt) / 1.5);
    }
    if (g.current) {
      // 화분 옆 위로 들어 주둥이(-x 쪽)를 화분 쪽으로 기울인다
      g.current.position.set(home[0] + (pot[0] + 44 - home[0]) * e, home[1] + (pot[1] + 34 - home[1]) * e, home[2] + (pot[2] + 6 - home[2]) * e);
      g.current.rotation.z = e * 0.62;
    }
    drops.current?.children.forEach((m, k) => {
      const ph = (c.clock * 1.9 + k / 6) % 1;
      m.visible = pouring;
      m.position.set(pot[0] + 14 - ph * 8 + Math.sin(k * 5) * 2.2, pot[1] + 46 - ph * ph * 44, pot[2] + 6 + Math.cos(k * 3) * 2.2);
    });
    if (active || c.lift !== before) s.invalidate();
  });
  const body = pbr("#4dabf7", { rough: 0.35, metal: 0.1 });
  return (
    <>
      <group ref={g} position={home} onClick={click}>
        <Part id="site-can" label="물뿌리개" text="누르면 화분에 물을 부어서 흙이 촉촉해져요." card={false} lift={false}>
          <Cyl r={11} h={20} at={[0, 10, 0]} mat={body} seg={22} />
          <Cyl r={2.2} h={22} at={[-15, 16, 0]} rot={[0, 0, 0.9]} mat={body} seg={10} />
          <Cyl r={4.5} h={2} at={[-24, 23, 0]} rot={[0, 0, 0.9]} mat={pbr("#1c7ed6", { rough: 0.35 })} seg={12} />
          <mesh position={[11, 12, 0]} material={body} castShadow><torusGeometry args={[7, 1.6, 8, 16, Math.PI]} /></mesh>
        </Part>
      </group>
      <Blob at={[home[0], home[1], home[2]]} r={17} opacity={0.3} />
      <group ref={drops}>
        {[0, 1, 2, 3, 4, 5].map((k) => <mesh key={k} material={pbr("#8fd0ff", { rough: 0.08, opacity: 0.9 })} visible={false} raycast={() => null}><sphereGeometry args={[1.3, 8, 6]} /></mesh>)}
      </group>
    </>
  );
}

/**
 * 화분 칸. 책상 윗면이 y = 0, 칸 가운데가 원점.
 *   soil  — 흙에 토양 수분 센서를 꽂는다
 *   level — 물통에 수위 센서를 단다
 *   pump  — 릴레이 · 펌프 · 호스 (물통이 함께 놓인다)
 */
export function PlantBay({ soil = false, level = false, pump = false }: { soil?: boolean; level?: boolean; pump?: boolean }) {
  const tank = level || pump;
  const flow = useRef(0);
  // 화분만이면 화분이 가운데에 오게
  const px = tank ? POT.x : -8;
  return (
    <group>
      <PotPlant sensor={soil} x={px} flow={flow} />
      {tank && <TankPump pump={pump} sensor={level} flow={flow} />}
      {pump && <RelayModule at={[14, 0, 46]} />}
      {!pump && <WateringCan home={[px + 50, 0, POT.z + 44]} pot={[px, 3 + SOIL_Y, POT.z]} />}
      {/* 센서에서 보드로 가는 선 (책상 뒤로 넘어간다) */}
      {soil && <Tube points={[new THREE.Vector3(px - 17, 3 + SOIL_Y + 33, POT.z + 14), new THREE.Vector3(px - 34, 30, POT.z + 22), new THREE.Vector3(px - 44, 1.4, POT.z + 6), new THREE.Vector3(px - 50, 1.2, POT.z - 40)]} radius={1} mat={M.rubber("#f59f00")} />}
      {pump && <Tube points={[new THREE.Vector3(14, 8, 40), new THREE.Vector3(26, 1.4, 24), new THREE.Vector3(TANK.x - 6, 1.4, TANK.z + TANK.d / 2 + 5), new THREE.Vector3(TANK.x - 8, TANK.h + 5, TANK.z + 10), new THREE.Vector3(TANK.x - 10, 22, TANK.z + 2)]} radius={1} mat={M.rubber("#e03131")} />}
    </group>
  );
}
