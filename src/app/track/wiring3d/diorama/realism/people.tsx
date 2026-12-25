import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { Ball, Box, Cyl } from "../../kit";
import { toon } from "../../materials";
import { useViewerApi } from "../../store";
import { frameDt, Blob } from "./look";
import { pbr } from "./textures";

/*
 * 현장 모형의 사람과 손 (자율 프로젝트). 키 약 120 = 초등학생 150cm (1 단위 = 1.25cm). 앞은 +z.
 *   SitePerson — 자리가 바뀌면 걷는다: 엉덩이 · 무릎 · 팔이 엇갈려 흔들리고 몸이 걸음마다 오르내린다.
 *                가는 쪽으로 몸을 돌리고, 멈추면 rest 쪽(센서 · 문)을 본다. 실행 중에는 가만히 서서 숨을 쉰다.
 *   ReachHand  — 옆에서 뻗어 와 덮는 손 (빛 센서 가리기 · 터치). amount 0(치움) ~ 1(덮음)
 */

const SKIN = "#f2c9a0", HAIR = "#3b2a20", PANTS = "#2b3a55", SHOE = "#f4f4f1", SOLE = "#495057";

/**
 * 걷는 사람. 이 묶음의 부모를 옮기면(끌기 · 실물 값 따라가기) 저절로 걷는다.
 * rest: 서 있을 때 보는 쪽 (y 축 각도, 0 이면 +z). 기본은 뒤쪽(-z, 센서 · 문 쪽)
 */
export function SitePerson({ shirt = "#3b82c4", bag = true, rest = Math.PI }: { shirt?: string; bag?: boolean; rest?: number }) {
  const api = useViewerApi();
  const root = useRef<THREE.Group>(null), body = useRef<THREE.Group>(null), chest = useRef<THREE.Group>(null), head = useRef<THREE.Group>(null);
  const hips = [useRef<THREE.Group>(null), useRef<THREE.Group>(null)];
  const knees = [useRef<THREE.Group>(null), useRef<THREE.Group>(null)];
  const arms = [useRef<THREE.Group>(null), useRef<THREE.Group>(null)];
  const elbows = [useRef<THREE.Group>(null), useRef<THREE.Group>(null)];
  const st = useRef({ last: null as THREE.Vector3 | null, here: new THREE.Vector3(), phase: 0, swing: 0, yaw: rest, clock: 0 });
  useFrame((_, raw) => {
    const g = root.current, s = st.current;
    if (!g?.parent) return;
    const dt = frameDt(raw);
    // 부모(끌려 다니는 묶음)가 바닥에서 움직인 만큼 걸음이 나아간다
    g.parent.getWorldPosition(s.here);
    const dx = s.last ? s.here.x - s.last.x : 0, dz = s.last ? s.here.z - s.last.z : 0;
    const moved = Math.hypot(dx, dz);
    (s.last ??= new THREE.Vector3()).copy(s.here);
    s.phase += moved * 0.105;
    const walking = moved > 0.04;
    s.swing += ((walking ? 1 : 0) - s.swing) * Math.min(1, dt * (walking ? 10 : 5));
    // 가는 쪽을 본다. 멈추면 천천히 rest 쪽으로
    const want = walking ? Math.atan2(dx, dz) : rest;
    let turn = want - s.yaw;
    turn = Math.atan2(Math.sin(turn), Math.cos(turn));
    s.yaw += turn * Math.min(1, dt * (walking ? 9 : 4));
    g.rotation.y = s.yaw;
    const sw = s.swing, p = s.phase;
    for (const k of [0, 1]) {
      const ph = p + k * Math.PI;
      // 앞으로 내딛는 다리는 무릎을 접고, 딛는 다리는 편다
      if (hips[k].current) hips[k].current!.rotation.x = -Math.sin(ph) * 0.62 * sw;
      if (knees[k].current) knees[k].current!.rotation.x = Math.max(0, Math.cos(ph)) * 0.95 * sw;
      // 팔은 다리와 엇갈려 흔들고 팔꿈치를 조금 접는다
      if (arms[k].current) arms[k].current!.rotation.set(Math.sin(ph) * 0.5 * sw, 0, k ? -0.07 : 0.07);
      if (elbows[k].current) elbows[k].current!.rotation.x = -(0.12 + Math.max(0, Math.sin(ph)) * 0.5) * sw;
    }
    // 걸음마다 몸이 두 번 오르내리고 앞으로 조금 숙인다
    const running = api.getState().running;
    if (running) s.clock += dt;
    const breath = running ? Math.sin(s.clock * 1.9) : 0;
    if (body.current) { body.current.position.y = -Math.abs(Math.sin(p)) * 1.7 * sw; body.current.rotation.x = 0.07 * sw; }
    if (chest.current) { chest.current.scale.set(1 + breath * 0.012 * (1 - sw), 1 + breath * 0.008 * (1 - sw), 0.68 + breath * 0.012 * (1 - sw)); chest.current.rotation.y = Math.sin(p) * 0.12 * sw; }
    if (head.current) head.current.rotation.y = -Math.sin(p) * 0.06 * sw;
    if (sw > 0.01 && sw < 0.99) api.getState().invalidate();
  });
  const skin = toon(SKIN), pants = toon(PANTS), top = pbr(shirt, { rough: 0.78 });
  return (
    <group ref={root} rotation={[0, rest, 0]}>
      <Blob at={[0, 0, 0]} r={19} rz={15} opacity={0.42} />
      <group ref={body}>
        {[-7, 7].map((x, k) => (
          <group key={x} ref={hips[k]} position={[x, 52, 0]}>
            <mesh position={[0, -12, 0]} material={pants} castShadow><capsuleGeometry args={[5.5, 14, 4, 12]} /></mesh>
            <group ref={knees[k]} position={[0, -24, 0]}>
              <mesh position={[0, -11, 0]} material={pants} castShadow><capsuleGeometry args={[4.8, 13, 4, 12]} /></mesh>
              <Box size={[11, 6, 17]} at={[0, -24, 3]} mat={toon(SHOE)} />
              <Box size={[11.4, 2, 17.4]} at={[0, -27, 3]} mat={toon(SOLE)} />
            </group>
          </group>
        ))}
        <Cyl r={12.4} h={5} at={[0, 55, 0]} mat={pants} seg={20} />
        <group ref={chest} position={[0, 70, 0]} scale={[1, 1, 0.68]}>
          <mesh material={top} castShadow><capsuleGeometry args={[13, 20, 6, 16]} /></mesh>
          {bag && (
            <group position={[0, 2, -19]}>
              <Box size={[21, 25, 13]} at={[0, 0, 0]} mat={pbr("#f59f00", { rough: 0.7 })} />
              <Box size={[15, 9, 2]} at={[0, -5, -7]} mat={pbr("#e67700", { rough: 0.7 })} cast={false} />
            </group>
          )}
        </group>
        {[-17, 17].map((x, k) => (
          <group key={x} ref={arms[k]} position={[x, 82, 0]}>
            <mesh position={[0, -8, 0]} material={top} castShadow><capsuleGeometry args={[4.6, 10, 4, 10]} /></mesh>
            <group ref={elbows[k]} position={[0, -16, 0]}>
              <mesh position={[0, -7, 0]} material={skin} castShadow><capsuleGeometry args={[3.8, 11, 4, 10]} /></mesh>
              <Ball r={4.4} at={[0, -15.5, 0]} mat={skin} />
            </group>
          </group>
        ))}
        <Cyl r={4.2} h={6} at={[0, 89, 0]} mat={skin} seg={12} />
        <group ref={head} position={[0, 103, 0]}>
          <Ball r={11.5} at={[0, 0, 0]} mat={skin} />
          <Ball r={12.2} at={[0, 3, -2.2]} mat={pbr(HAIR, { rough: 0.9 })} scale={[1, 0.86, 1]} half />
          {[-4.2, 4.2].map((x) => <Ball key={x} r={1.5} at={[x, 1, 10.6]} mat={pbr("#1b1b1f", { rough: 0.2 })} />)}
          {[-8, 8].map((x) => <Ball key={x} r={2.2} at={[x * 1.38, -0.5, 0]} mat={skin} />)}
          <Box size={[5, 1.2, 1]} at={[0, -4.4, 11.2]} mat={toon("#c2410c")} cast={false} />
        </group>
      </group>
    </group>
  );
}

/**
 * 옆(+x · 앞쪽)에서 뻗어 와 손바닥으로 덮는 손. 원점이 덮을 자리(손바닥 아래 가운데).
 * amount(): 0 이면 치운 자리(보이지 않음), 1 이면 덮은 자리. 부드럽게 따라간다
 */
export function ReachHand({ amount, scale = 1 }: { amount: () => number; scale?: number }) {
  const api = useViewerApi();
  const g = useRef<THREE.Group>(null);
  const shown = useRef(0);
  useFrame((_, raw) => {
    const goal = amount(), before = shown.current;
    shown.current = Math.abs(goal - before) < 0.004 ? goal : before + (goal - before) * Math.min(1, frameDt(raw) * 7);
    const t = shown.current, e = t * t * (3 - 2 * t);
    if (g.current) {
      g.current.visible = t > 0.01;
      // 위 · 옆에서 호를 그리며 내려온다
      g.current.position.set((1 - e) * 46, (1 - e) * 26 + Math.sin(e * Math.PI) * 6, (1 - e) * 30);
      g.current.rotation.z = (1 - e) * 0.5;
    }
    if (shown.current !== before) api.getState().invalidate();
  });
  const skin = toon(SKIN), sleeve = pbr("#3b82c4", { rough: 0.78 });
  return (
    <group ref={g} visible={false} scale={scale}>
      {/* 손바닥 (아래를 본다) · 손가락 넷 (-x 쪽으로 뻗는다) · 엄지 */}
      <mesh position={[2, 3.4, 0]} scale={[1.15, 0.36, 1]} material={skin} castShadow><sphereGeometry args={[8, 18, 12]} /></mesh>
      {[-5.4, -1.8, 1.8, 5.4].map((z, k) => (
        <mesh key={z} position={[-9.5 - (k === 1 || k === 2 ? 1 : 0), 2.9, z]} rotation={[0, 0, Math.PI / 2 - 0.12]} material={skin} castShadow><capsuleGeometry args={[1.75, 7 + (k === 1 || k === 2 ? 1.6 : 0), 4, 8]} /></mesh>
      ))}
      <mesh position={[-2, 2.6, 9]} rotation={[Math.PI / 2 - 0.5, 0, 0.5]} material={skin} castShadow><capsuleGeometry args={[1.9, 6, 4, 8]} /></mesh>
      {/* 손목 · 소매 (오른쪽 위 앞으로 빠진다) */}
      <group position={[9, 4, 2]} rotation={[0.25, 0, -Math.PI / 2 - 0.42]}>
        <mesh position={[0, 9, 0]} material={skin} castShadow><capsuleGeometry args={[4.2, 12, 4, 10]} /></mesh>
        <mesh position={[0, 28, 0]} material={sleeve} castShadow><capsuleGeometry args={[6, 20, 4, 12]} /></mesh>
      </group>
    </group>
  );
}
