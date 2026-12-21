import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { Box, Cyl } from "../kit";
import { toon, toonOwn } from "../materials";
import { useViewerApi } from "../store";
import { ease, servoAngle } from "./common";
import { CoverToggle, KnobDial, PressPad } from "./controls";

/*
 * 49장 자동 블라인드: 창틀 · 블라인드 통 끝의 서보 · 주름 블라인드 · 창턱 앞 조절판(버튼 · 손잡이).
 *   서보 0도 = 닫힘(날개가 다 내려옴), 90도 = 반 열림, 180도 = 열림(통 안으로 말려 올라감). 회로의 서보 출력을 그대로 따른다.
 *   바깥 햇빛(inputs.light, 도구 줄 「빛」 밀대)이 셀수록 유리가 밝고, 블라인드가 열린 만큼 바닥에 햇빛 자국이 생긴다.
 * 학생이 만지는 것: 창틀 바깥 빛 센서(눌러서 손으로 가리기) · 버튼(14, 자동 ↔ 수동) · 손잡이(35, 수동 각도).
 */

export const BLIND_ROOM = { w: 250, d: 190 };

const SKY_DIM = new THREE.Color("#5f7487"), SKY_BRIGHT = new THREE.Color("#bfe6fb");

export function AutoBlind() {
  const api = useViewerApi();
  const blind = useRef<THREE.Group>(null);
  const horn = useRef<THREE.Group>(null);
  const angle = useRef(0);
  const glass = useMemo(() => toonOwn({ color: "#b8e0f5" }), []);
  const sun = useMemo(() => toonOwn({ color: "#ffe066", transparent: true, opacity: 0, depthWrite: false }), []);
  useEffect(() => () => { glass.dispose(); sun.dispose(); }, [glass, sun]);
  useFrame((_, dt) => {
    const s = api.getState();
    const before = angle.current;
    angle.current = ease(before, servoAngle(s, 0), dt, 6);
    const open = angle.current / 180;
    if (blind.current) blind.current.scale.y = 1 - open * 0.93;
    if (horn.current) horn.current.rotation.z = -angle.current * Math.PI / 180;
    const day = Math.min(1, s.sim?.inputs.light ?? 0.75);
    glass.color.copy(SKY_DIM).lerp(SKY_BRIGHT, day);
    sun.opacity = Math.min(0.7, day * (0.06 + open * 0.75));
    if (Math.abs(angle.current - before) > 1e-4) s.invalidate();
  });
  const frame = toon("#c99a6b");
  return (
    <group>
      {/* 바닥 */}
      <Box size={[250, 6, 190]} at={[0, 3, 0]} mat={toon("#e7ddd0")} />
      {/* 창 유리 · 창틀 · 창턱 */}
      <Box size={[182, 152, 5]} at={[0, 102, -61]} mat={glass} />
      {[-96, 96].map((x) => <Box key={x} size={[10, 174, 12]} at={[x, 101, -55]} mat={frame} />)}
      {[16, 186].map((y) => <Box key={y} size={[202, 10, 12]} at={[0, y, -55]} mat={frame} />)}
      <Box size={[210, 7, 30]} at={[0, 13, -47]} mat={frame} />
      {/* 바닥의 햇빛 자국 (블라인드가 열린 만큼) */}
      <mesh position={[0, 6.4, -6]} rotation={[-Math.PI / 2, 0, 0]} material={sun} renderOrder={2} raycast={() => null}>
        <planeGeometry args={[170, 70]} />
      </mesh>
      {/* 블라인드 통 · 주름 블라인드 */}
      <Box size={[180, 12, 16]} at={[0, 180, -43]} mat={toon("#495057")} />
      <group ref={blind} position={[0, 174, -40]}>
        {Array.from({ length: 9 }, (_, k) => <Box key={k} size={[174, 14, 6]} at={[0, -8 - k * 17, 0]} mat={toon(k % 2 ? "#e9ecef" : "#ffffff")} />)}
        {[-70, 70].map((x) => <Box key={x} size={[1.5, 148, 2]} at={[x, -77, 4]} mat={toon("#868e96")} />)}
      </group>
      {/* 서보 (통 끝) · 혼 */}
      <Box size={[22, 28, 16]} at={[111, 174, -43]} mat={toon("#1c5fa8")} />
      <group ref={horn} position={[111, 181, -32]}>
        <Box size={[4, 22, 3]} at={[0, -7, 0]} mat={toon("#f8f9fa")} />
      </group>
      <Cyl r={4} h={3} at={[111, 181, -30]} rot={[Math.PI / 2, 0, 0]} mat={toon("#ced4da")} />
      {/* 창턱 앞 조절판: 버튼 · 손잡이 */}
      <Box size={[110, 14, 42]} at={[0, 13, 48]} mat={toon("#495057")} />
      <PressPad pin={14} at={[-30, 20, 48]} label="자동 · 수동 바꾸기 (버튼)" />
      <KnobDial pin={35} at={[28, 20, 48]} label="수동 각도 손잡이 (가변저항)" />
      {/* 창틀 바깥쪽의 빛 센서 */}
      <CoverToggle pin={34} at={[-109, 40, -44]} label="창가의 빛 센서" />
    </group>
  );
}
