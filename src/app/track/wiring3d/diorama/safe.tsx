import { M, surface } from "./realism/textures";
import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { Box, Cyl } from "../kit";
import { toon, toonOwn } from "../materials";
import { useViewerApi } from "../store";
import { buzzing, ease, servoAngle } from "./common";
import { LiveOled, Sign } from "./pieces";
import { CardPair, PressPad } from "./controls";
import { Corner, Desk, wallFront } from "./rooms";

/*
 * 45장 비밀 금고: 책상 위 작은 금고. 문 오른쪽 모서리의 서보(4번)가 노란 잠금쇠를 돌린다 —
 * 0도면 잠금쇠가 문 앞을 가로막고(잠김), 90도면 위로 비켜서고 문이 살짝 열린다.
 * 문에는 OLED, 금고 앞 판에는 버튼 1 · 2 · 3(14 · 27 · 26), 옆에는 RFID 리더기와 카드 둘, 금고 위에는 부저(울리면 빨갛게).
 */
export const SAFE_ROOM = { w: 200, d: 170 };

const TOP = 46; // 책상 윗면 높이
const SAFE = { x: -22, w: 72, h: 66, d: 56, z: -14 }; // 금고 몸통 (가운데 x · z)
const FRONT = SAFE.z + SAFE.d / 2; // 금고 앞면 z

export function SecretSafe() {
  const api = useViewerApi();
  const latch = useRef<THREE.Group>(null);
  const door = useRef<THREE.Group>(null);
  const latchA = useRef(0);
  const doorA = useRef(0);
  const beeper = useMemo(() => toonOwn({ color: "#343a40", emissive: "#ff3b30", emissiveIntensity: 0 }), []);
  useEffect(() => () => beeper.dispose(), [beeper]);
  const clock = useRef(0);
  useFrame((_, dt) => {
    const s = api.getState();
    // 서보 0도 = 잠금쇠가 옆으로 누워 문을 막음, 90도 = 위로 섬(열림)
    const ang = servoAngle(s, 0);
    const before = latchA.current + doorA.current;
    latchA.current = ease(latchA.current, THREE.MathUtils.degToRad(Math.min(Math.max(ang, 0), 180)), dt, 10);
    // 잠금쇠가 거의 다 비켜선 뒤에만 문이 열린다
    doorA.current = ease(doorA.current, latchA.current > 1.2 ? 0.75 : 0, dt, latchA.current > 1.2 ? 3 : 8);
    if (latch.current) latch.current.rotation.z = -latchA.current;
    if (door.current) door.current.rotation.y = -doorA.current;
    const on = buzzing(s);
    clock.current += dt;
    beeper.emissiveIntensity = on ? 0.6 + 0.6 * Math.sin(clock.current * 14) : 0;
    if (on || Math.abs(latchA.current + doorA.current - before) > 1e-4) s.invalidate();
  });
  const hingeX = SAFE.x - SAFE.w / 2 + 4;
  const doorW = SAFE.w - 12;
  return (
    <group>
      <Corner w={200} d={170} h={120} />
      <Desk w={170} d={110} top={TOP} />
      <Sign w={50} h={13} at={[62, 98, wallFront(170) + 0.6]} paint={(g, cw, ch) => { g.fillStyle = "#fff4e6"; g.fillRect(0, 0, cw, ch); g.fillStyle = "#d9480f"; g.font = `700 ${Math.round(ch * 0.62)}px system-ui`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("카드 + 비밀번호", cw / 2, ch / 2 + 1); }} />
      <group position={[0, TOP, 0]}>
        {/* 금고 몸통: 뒤 · 옆 · 위 · 아래 판 (앞은 문) */}
        <Box size={[SAFE.w, SAFE.h, 4]} at={[SAFE.x, SAFE.h / 2, SAFE.z - SAFE.d / 2 + 2]} mat={M.iron()} />
        <Box size={[4, SAFE.h, SAFE.d]} at={[SAFE.x - SAFE.w / 2 + 2, SAFE.h / 2, SAFE.z]} mat={M.iron()} />
        <Box size={[4, SAFE.h, SAFE.d]} at={[SAFE.x + SAFE.w / 2 - 2, SAFE.h / 2, SAFE.z]} mat={M.iron()} />
        <Box size={[SAFE.w, 4, SAFE.d]} at={[SAFE.x, SAFE.h - 2, SAFE.z]} mat={M.iron()} />
        <Box size={[SAFE.w, 4, SAFE.d]} at={[SAFE.x, 2, SAFE.z]} mat={M.iron()} />
        {/* 안에 든 보물 상자 */}
        <Box size={[22, 14, 16]} at={[SAFE.x, 11, SAFE.z]} mat={toon("#fab005")} />
        {/* 문: 왼쪽 모서리 경첩으로 돈다. OLED 는 문에 붙어 함께 돈다 */}
        <group ref={door} position={[hingeX, 0, FRONT + 1.5]}>
          <Box size={[doorW, SAFE.h - 8, 3]} at={[doorW / 2, SAFE.h / 2, 0]} mat={surface("steel",{metal:.6,rough:.34,bump:.08})} />
          <Cyl r={4} h={4} at={[doorW - 8, SAFE.h / 2 - 14, 3]} rot={[Math.PI / 2, 0, 0]} mat={toon("#343a40")} seg={14} />
          {[13,SAFE.h-13].map(y=><Cyl key={y} r={2} h={11} at={[0,y,1.5]} mat={M.chrome()}/>)}
          <Box size={[44,24,2]} at={[doorW/2-2,SAFE.h/2+8,1.45]} mat={M.rubber("#182331")} />
          <LiveOled w={40} h={20} at={[doorW / 2 - 2, SAFE.h / 2 + 8, 2.5]} />
        </group>
        {/* 서보(오른쪽 옆판 앞쪽) · 노란 잠금쇠 */}
        <Box size={[10, 16, 12]} at={[SAFE.x + SAFE.w / 2 + 5, SAFE.h / 2, FRONT - 6]} mat={toon("#1971c2")} />
        <group ref={latch} position={[SAFE.x + SAFE.w / 2 + 5, SAFE.h / 2 + 4, FRONT + 5]}>
          <Cyl r={3} h={3} at={[0, 0, 0]} rot={[Math.PI / 2, 0, 0]} mat={toon("#f8f9fa")} seg={12} />
          <Box size={[22, 4, 3]} at={[-11, 0, 0]} mat={toon("#fab005")} />
        </group>
        {/* 부저: 금고 위 (울리면 빨갛게 깜빡) */}
        <Cyl r={6} h={6} at={[SAFE.x + 20, SAFE.h + 3, SAFE.z]} mat={beeper} seg={16} />
        {/* 버튼 판: 1 · 2 · 3 */}
        <Box size={[54, 6, 26]} at={[48, 3, 22]} mat={toon("#343a40")} />
        {([[14, "1번 버튼"], [27, "2번 버튼"], [26, "3번 버튼"]] as const).map(([pin, n], k) => (
          <PressPad key={pin} pin={pin} at={[32 + k * 16, 6, 22]} label={n} color={["#fa5252", "#40c057", "#228be6"][k]} size={6} />
        ))}
        {/* RFID 리더기 */}
        <Box size={[40, 4, 30]} at={[48, 2, -24]} mat={toon("#1971c2")} />
        <Box size={[16, 0.6, 16]} at={[48, 4.3, -24]} mat={toon("#a5d8ff", { outline: false })} cast={false} />
      </group>
      <CardPair reader={[48, TOP + 5, -24]} homes={[[-62, TOP + 1, 40], [-22, TOP + 1, 42]]} />
    </group>
  );
}
