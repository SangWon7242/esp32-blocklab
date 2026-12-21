import { useEffect, useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import { Ball, Box, Cyl } from "../kit";
import { toon, toonOwn } from "../materials";
import { useViewerApi } from "../store";
import { buzzing, deviceKind, pinLevel } from "./common";
import { LiveOled, Sign } from "./pieces";
import { PressPad } from "./controls";
import { Corner, Desk, wallFront } from "./rooms";

/*
 * 48장 리듬 게임: 책상 위 작은 오락기 상자.
 * 앞판에 LED 8개가 세로 한 줄(74HC595 Q7 맨 위 → Q0 바닥), 그 옆에 OLED(PRESS · SCORE · COMBO · BEST),
 * 앞 받침에 버튼 1 · 2 · 3 · 4(13 · 14 · 27 · 26 = 도 레 미 솔), 위에 스피커(수동 부저 25)가 울리면 빛난다.
 */
export const RHYTHM_ROOM = { w: 210, d: 180 };

const LED_COLORS = ["#e03131", "#e03131", "#fab005", "#fab005", "#2f9e44", "#2f9e44", "#1c7ed6", "#1c7ed6"];
const PADS: [number, string, string][] = [
  [13, "#2f9e44", "1번 버튼 (도)"],
  [14, "#fab005", "2번 버튼 (레)"],
  [27, "#0c8599", "3번 버튼 (미)"],
  [26, "#7048e8", "4번 버튼 (솔)"],
];

/** 74HC595 Q k 가 켜지면 빛나는 음표 칸 */
function NoteLamp({ k, at }: { k: number; at: [number, number, number] }) {
  const api = useViewerApi();
  const m = useMemo(() => toonOwn({ color: "#f1f3f5", emissive: LED_COLORS[k], emissiveIntensity: 0 }), [k]);
  useEffect(() => () => m.dispose(), [m]);
  useFrame(() => {
    const s = api.getState();
    const base = deviceKind(s, "shift595")?.base ?? 100;
    m.emissiveIntensity = pinLevel(s, base + k) * 2.6;
  });
  return <Ball r={3.6} at={at} mat={m} />;
}

/** 부저가 울리면 빛나는 스피커 망 */
function Speaker({ at }: { at: [number, number, number] }) {
  const api = useViewerApi();
  const m = useMemo(() => toonOwn({ color: "#343a40", emissive: "#ffd43b", emissiveIntensity: 0 }), []);
  useEffect(() => () => m.dispose(), [m]);
  useFrame(() => { m.emissiveIntensity = buzzing(api.getState()) ? 1.6 : 0; });
  return <Cyl r={7} h={2} at={at} rot={[Math.PI / 2, 0, 0]} mat={m} seg={20} />;
}

export function RhythmArcade() {
  const top = 46;
  return (
    <group>
      <Corner w={RHYTHM_ROOM.w} d={RHYTHM_ROOM.d} h={130} />
      <Desk w={180} d={110} top={top} />
      <group position={[0, top, -8]}>
        {/* 오락기 몸통 · 앞판(앞이 +z) */}
        <Box size={[110, 92, 34]} at={[0, 46, -12]} mat={toon("#5f3dc4")} />
        <Box size={[100, 80, 2]} at={[0, 50, 6]} mat={toon("#212529")} />
        {/* 음표 길: 세로 LED 8개 (Q7 맨 위 → Q0 바닥), 바닥 칸 테두리 */}
        <Box size={[14, 74, 1]} at={[-36, 50, 7.5]} mat={toon("#343a40")} />
        {Array.from({ length: 8 }, (_, k) => <NoteLamp key={k} k={k} at={[-36, 17 + k * 9, 9]} />)}
        <Box size={[16, 1.4, 1]} at={[-36, 11.5, 8.5]} mat={toon("#fab005")} />
        <Box size={[16, 1.4, 1]} at={[-36, 22.5, 8.5]} mat={toon("#fab005")} />
        {/* OLED 점수판 */}
        <LiveOled w={54} h={30} at={[14, 62, 8]} />
        {/* 스피커 */}
        <Speaker at={[14, 26, 8]} />
        {/* 앞 받침과 버튼 넷 */}
        <Box size={[110, 8, 30]} at={[0, 4, 20]} mat={toon("#7048e8")} />
        {PADS.map(([pin, color, label], i) => <PressPad key={pin} pin={pin} at={[-39 + i * 26, 8, 22]} label={label} color={color} size={8} />)}
      </group>
      <Sign w={64} h={14} at={[0, 118, wallFront(RHYTHM_ROOM.d) + 0.6]} paint={(g, cw, ch) => { g.fillStyle = "#fff3bf"; g.fillRect(0, 0, cw, ch); g.fillStyle = "#5f3dc4"; g.font = `700 ${Math.round(ch * 0.62)}px system-ui`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("리듬 게임", cw / 2, ch / 2 + 1); }} />
    </group>
  );
}
