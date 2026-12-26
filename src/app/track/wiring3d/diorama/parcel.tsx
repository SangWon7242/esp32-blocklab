import { M, surface } from "./realism/textures";
import { Blob } from "./realism/look";
import { useEffect, useMemo, useRef } from "react";
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import * as THREE from "three";
import { Box, Cyl, Part } from "../kit";
import { toon, toonOwn } from "../materials";
import { useViewerApi } from "../store";
import { ease, rgbOf, servoAngle } from "./common";
import { partOf } from "./controls";
import { Sign } from "./pieces";
import { useHaloMat } from "./rooms";

/*
 * 61장 택배함 알리미: 현관문 앞 바닥에 놓인 택배함(키트 플라스틱 상자).
 *   안쪽 벽의 장애물 감지 센서(17)가 바닥 가운데를 보고, 뚜껑 앞 가장자리의 서보(4)가 노란 잠금쇠를 돌린다 —
 *   0도면 잠금쇠가 뚜껑 위를 누르고(잠김), 90도면 위로 비켜서고 뚜껑이 들린다. 앞면의 RGB 상태 등은 회로의 RGB 색 그대로.
 * 학생이 만지는 것: 현관 앞 택배 상자(누르면 택배함에 넣고, 다시 누르면 꺼낸다 → 센서 입력 inputs.obstacle).
 * 폰 화면(open=yes 버튼)은 회로 보기의 폰 패널을 쓴다.
 */

export const PARCEL_ROOM = { w: 240, d: 200 };

const BOX = { x: 10, w: 90, h: 52, d: 64, z: -8 }; // 택배함 몸통 (가운데 x · z, 바닥에서 높이)
const FRONT = BOX.z + BOX.d / 2;
const INSIDE: [number, number, number] = [BOX.x - 8, 19, BOX.z]; // 택배 상자가 들어간 자리
const OUTSIDE: [number, number, number] = [-78, 16, 48]; // 현관 앞 바닥

export function ParcelBox() {
  const api = useViewerApi();
  const lid = useRef<THREE.Group>(null);
  const latch = useRef<THREE.Group>(null);
  const parcel = useRef<THREE.Group>(null);
  const latchA = useRef(0);
  const lidA = useRef(0);
  const travel = useRef(0);
  const shell = useMemo(() => toonOwn({ color: "#dee2e6", transparent: true, opacity: 0.55, depthWrite: false }), []);
  const lamp = useMemo(() => toonOwn({ color: "#343a40", emissive: "#ffffff", emissiveIntensity: 0 }), []);
  const halo = useHaloMat("#ffffff");
  useEffect(() => () => { shell.dispose(); lamp.dispose(); }, [shell, lamp]);

  const inBox = () => {
    const s = api.getState();
    const p = partOf(s, "obstacle", 17) ?? partOf(s, "obstacle");
    return { s, p, on: Boolean(p !== undefined && s.sim?.inputs.obstacle[p]) };
  };
  const click = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (e.delta > 4) return;
    const { s, p, on } = inBox();
    if (s.sim && p !== undefined) s.sim.inputs.obstacle[p] = !on;
    s.invalidate();
  };

  useFrame((_, dt) => {
    const { s, on } = inBox();
    const before = latchA.current + lidA.current + travel.current;
    // 서보 0도 = 잠금쇠가 뚜껑 위로 누움(잠김), 90도 = 위로 섬(풀림)
    latchA.current = ease(latchA.current, THREE.MathUtils.degToRad(Math.min(Math.max(servoAngle(s, 0), 0), 180)), dt, 10);
    // 잠금쇠가 거의 다 비켜선 뒤에만 뚜껑이 들린다
    lidA.current = ease(lidA.current, latchA.current > 1.2 ? 0.9 : 0, dt, latchA.current > 1.2 ? 3 : 8);
    if (latch.current) latch.current.rotation.x = -latchA.current;
    if (lid.current) lid.current.rotation.x = -lidA.current;
    // 상자는 측면 투입구에 맞춰 먼저 정렬한 다음 밀어 넣는다. 중간에 방향을 바꿔도 같은 길을 따른다.
    const step = Math.min(dt, .05) * 1.25;
    const t = travel.current = THREE.MathUtils.clamp(travel.current + (on ? step : -step), 0, 1);
    const align = THREE.MathUtils.smoothstep(t, 0, .48);
    if (parcel.current) parcel.current.position.set(
      THREE.MathUtils.lerp(OUTSIDE[0], INSIDE[0], THREE.MathUtils.smoothstep(t, .42, 1)),
      THREE.MathUtils.lerp(OUTSIDE[1], INSIDE[1], align),
      THREE.MathUtils.lerp(OUTSIDE[2], INSIDE[2], align)
    );
    const [r, g, b] = rgbOf(s);
    const lit = Math.max(r, g, b);
    const c = new THREE.Color(r, g, b);
    lamp.emissive.copy(lit > 0.01 ? c : new THREE.Color("#000000"));
    lamp.emissiveIntensity = lit > 0.01 ? 0.6 + 1.2 * lit : 0;
    halo.color.copy(c);
    halo.opacity = lit * 0.8;
    if (s.running || Math.abs(latchA.current + lidA.current + travel.current - before) > 1e-4) s.invalidate();
  });

  const wall = -PARCEL_ROOM.d / 2 + 8;
  const hingeZ = BOX.z - BOX.d / 2;
  return (
    <group>
      {/* 현관 바닥 · 벽 · 현관문 */}
      <Box size={[240, 4, 200]} at={[0, 2, 0]} mat={surface("tiles",{repeat:[2,2]})} />
      <Box size={[240, 150, 8]} at={[0, 75, wall - 4]} mat={surface("stucco")} />
      <Box size={[66, 128, 4]} at={[-74, 68, wall + 2]} mat={surface("walnut")} />
      <Box size={[50, 46, 1]} at={[-74, 98, wall + 4.4]} mat={surface("oak")} />
      <Box size={[50, 50, 1]} at={[-74, 40, wall + 4.4]} mat={surface("oak")} />
      <Cyl r={3} h={4} at={[-50, 68, wall + 5]} rot={[Math.PI / 2, 0, 0]} mat={toon("#adb5bd")} seg={12} />
      <Sign w={44} h={12} at={[BOX.x, 112, wall + 0.6]} paint={(g, cw, ch) => { g.fillStyle = "#fff4e6"; g.fillRect(0, 0, cw, ch); g.fillStyle = "#d9480f"; g.font = `700 ${Math.round(ch * 0.62)}px system-ui`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("택배함", cw / 2, ch / 2 + 1); }} />

      <Blob at={[BOX.x,4,BOX.z]} r={77} rz={57} opacity={.5}/>
      {/* 택배함 몸통: 반투명 플라스틱 (안이 보이게) */}
      <group position={[BOX.x, 4, 0]}>
        <Box size={[BOX.w, 3, BOX.d]} at={[0, 1.5, BOX.z]} mat={toon("#adb5bd")} />
        <Box size={[BOX.w, BOX.h, 2]} at={[0, BOX.h / 2, BOX.z - BOX.d / 2 + 1]} mat={shell} cast={false} />
        <Box size={[BOX.w, BOX.h, 2]} at={[0, BOX.h / 2, FRONT - 1]} mat={shell} cast={false} />
        <Box size={[2,20,BOX.d]} at={[-BOX.w/2+1,42,BOX.z]} mat={shell} cast={false} />
        {[-1,1].map(k=><Box key={k} size={[2,32,14]} at={[-BOX.w/2+1,16,BOX.z+k*25]} mat={shell} cast={false} />)}
        <Box size={[2, BOX.h, BOX.d]} at={[BOX.w / 2 - 1, BOX.h / 2, BOX.z]} mat={shell} cast={false} />
        {/* 안쪽 벽(오른쪽)의 장애물 감지 센서: 바닥 가운데를 본다 */}
        <group position={[BOX.w / 2 - 4, 16, BOX.z]}>
          <Box size={[2, 22, 12]} at={[0, 0, 0]} mat={toon("#1c5fa8")} />
          <Cyl r={2} h={4} at={[-2.5, -8, -3]} rot={[0, 0, Math.PI / 2]} mat={toon("#e7f5ff")} seg={10} />
          <Cyl r={2} h={4} at={[-2.5, -8, 3]} rot={[0, 0, Math.PI / 2]} mat={toon("#212529")} seg={10} />
        </group>
        {[-1,1].map(k=><group key={k}>
          <Box size={[3,BOX.h,3]} at={[k*(BOX.w/2-1),BOX.h/2,FRONT-1]} mat={M.iron()}/>
          <Cyl r={2.5} h={18} at={[k*29,BOX.h,hingeZ]} rot={[0,0,Math.PI/2]} mat={M.chrome()}/>
        </group>)}
        {/* 앞면 RGB 상태 등 */}
        <Box size={[16, 12, 2]} at={[-BOX.w / 2 + 14, BOX.h - 12, FRONT + 0.6]} mat={toon("#212529")} />
        <Cyl r={3.5} h={2} at={[-BOX.w / 2 + 14, BOX.h - 12, FRONT + 2]} rot={[Math.PI / 2, 0, 0]} mat={lamp} seg={16} />
        <sprite material={halo} position={[-BOX.w / 2 + 14, BOX.h - 12, FRONT + 5]} scale={[40, 40, 1]} raycast={() => null} />
        {/* 뚜껑: 뒤 모서리 경첩으로 들린다 */}
        <group ref={lid} position={[0, BOX.h, hingeZ]}>
          <Box size={[BOX.w + 4, 3, BOX.d + 4]} at={[0, 1.5, BOX.d / 2]} mat={surface("steel",{metal:.55,rough:.32,bump:.1})} />
        </group>
        {/* 서보(앞면 오른쪽 위, 뚜껑 바로 아래) · 노란 잠금쇠 */}
        <Box size={[16, 12, 10]} at={[BOX.w / 2 - 14, BOX.h - 7, FRONT + 5]} mat={toon("#1c7ed6")} />
        <group ref={latch} position={[BOX.w / 2 - 14, BOX.h + 1, FRONT + 7]}>
          <Cyl r={2.5} h={2} at={[0, 0, 0]} rot={[0, 0, Math.PI / 2]} mat={toon("#f8f9fa")} seg={12} />
          <Box size={[4, 3, 16]} at={[0, 1.5, -8]} mat={toon("#fab005")} />
        </group>
      </group>

      {/* 택배 상자: 누르면 택배함에 넣고, 다시 누르면 꺼낸다 */}
      <group ref={parcel} position={OUTSIDE}>
        <Part id="site-parcel" label="택배 상자" text="누르면 택배함에 넣어요(센서 앞에 물건이 생겨요). 다시 누르면 꺼내요." card={false} lift={false}>
          <group onClick={click}>
            <Box size={[18,10,.4]} at={[-5,2,15.2]} mat={toon("#fffdf6")} cast={false}/>
            {[0,1,2,3,4,5,6,7].map(i=><Box key={i} size={[i%3?.7:1.3,5,.25]} at={[-11+i*1.7,2,15.5]} mat={M.iron()} cast={false}/>)}
            <Box size={[40, 24, 30]} at={[0, 0, 0]} mat={toon("#d8a46c")} />
            <Box size={[41, 2, 8]} at={[0, 11.6, 0]} mat={toon("#c08a52", { outline: false })} cast={false} />
          </group>
        </Part>
      </group>
    </group>
  );
}
