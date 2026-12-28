import { useRef } from "react";
import type * as THREE from "three";
import { useTick } from "../../api";
import { At, Box, Cyl, mat, Slab } from "../../kit";
import { gold, ink, ivory, orange, out, pair, Park, seq, Sign, teal, type Pos } from "./kit";
import { Lighthouse, Ship } from "./harbor";
import { Bunch, Cut, Soft, Turn } from "./shapes";

/*
 * 55강 원격 작업 로봇 부두: 손 높이로 정한 서보 각도를 큰 로봇 팔이 그대로 따라 한다.
 * 탁자 위 작은 팔과 같은 방향: 0° 는 아래, 90° 는 옆, 180° 는 위.
 */
const steel = mat("#c4ccd4", { rough: 0.35, metal: 0.55 }), dark = mat("#38424f", { rough: 0.6 });
const PIVOT = 148, REACH = 58;
/** 관절: 앞에서 보이는 둥근 덮개와 볼트 */
function Joint({ r, w }: { r: number; w: number }) {
  return (
    <>
      <Cyl r={r} h={w} rot={[Math.PI / 2, 0, 0]} at={[0, 0, 0]} mat={mat(orange)} seg={30} />
      <Cyl r={r * 0.66} h={w + 2.4} rot={[Math.PI / 2, 0, 0]} at={[0, 0, 0]} mat={dark} seg={24} />
      {seq(6).map((i) => <Cyl key={i} r={1} h={1.2} rot={[Math.PI / 2, 0, 0]} at={[Math.sin(i * 1.047) * r * 0.48, Math.cos(i * 1.047) * r * 0.48, w / 2 + 1.6]} mat={steel} seg={8} />)}
    </>
  );
}

/** 화물 상자 (바닥이 y = 0) */
function Cargo({ c, d = [30, 26, 28] }: { c: string; d?: Pos }) {
  const [w, h, l] = d;
  return (
    <>
      <Soft p={[0, h / 2, 0]} d={[w - 1, h - 1, l - 1]} r={1.6} c={c} />
      <Bunch c={ink} of={[...pair.flatMap((x) => pair.map((z) => ({ p: [x * (w / 2 - 1.4), h / 2, z * (l / 2 - 1.4)] as Pos, d: [3, h, 3] as Pos }))), ...[1.4, h - 1.4].flatMap((y) => pair.flatMap((k) => [{ p: [0, y, k * (l / 2 - 1.4)] as Pos, d: [w, 2.8, 3] as Pos }, { p: [k * (w / 2 - 1.4), y, 0] as Pos, d: [3, 2.8, l] as Pos }]))]} />
      <Bunch c={ivory} of={[{ p: [0, h * 0.52, l / 2 - 0.4], d: [w * 0.42, h * 0.32, 0.6] }]} />
    </>
  );
}

function BigArm() {
  const boom = useRef<THREE.Group>(null), hand = useRef<THREE.Group>(null), angle = useRef(0);
  useTick((s, dt) => {
    const goal = (Math.max(0, Math.min(180, out(s)?.angle ?? 0)) * Math.PI) / 180;
    // 무거운 팔이라 조금 늦게 따라온다. 멈추면 그 자리에 선다
    if (s.running) angle.current += (goal - angle.current) * (1 - Math.exp(-dt / 0.16));
    if (boom.current) boom.current.rotation.z = angle.current;
    if (hand.current) hand.current.rotation.z = -angle.current;
  });
  return (
    <>
      <Turn pts={[[0, 0], [34, 0], [34, 6], [26, 11], [20, 26], [17, 30], [0, 30]]} c="#3f4b5c" />
      {seq(8).map((i) => <Cyl key={i} r={1.8} h={2} at={[Math.sin(i * 0.785) * 29.5, 9.4, Math.cos(i * 0.785) * 29.5]} mat={steel} seg={6} />)}
      <Cut p={[0, 0, -4]} w={24} c={orange} pts={[[-16, 28], [16, 28], [12, 120], [16, PIVOT + 10], [9, PIVOT + 19], [-9, PIVOT + 19], [-16, PIVOT + 10], [-12, 120]]} />
      <Bunch m={dark} of={[{ p: [0, 74, 8.6], d: [13, 58, 1.4] }]} />
      <Sign p={[0, 108, 10.2]} text="1호기" w={21} h={9} c={ink} />
      {/* 각도 눈금: 팔이 가리키는 쪽 */}
      {([["0°", 27, -47, "#c03949"], ["90°", 46, 19, "#236abc"], ["180°", 29, 45, "#148660"]] as const).map(([text, x, y, c]) => (
        <Sign key={text} p={[x, PIVOT + y, 9]} text={text} w={23} h={11} c={c} />
      ))}
      <group position={[0, PIVOT, 19]} ref={boom}>
        <Joint r={16} w={16} />
        <Cut w={13} c={orange} pts={[[-9, 0], [-6.5, -REACH + 4], [6.5, -REACH + 4], [9, 0]]} />
        <Cyl r={3.2} h={24} at={[0, -24, 8.4]} mat={dark} seg={14} />
        <Cyl r={1.8} h={20} at={[0, -44, 8.4]} mat={steel} seg={12} />
        <group position={[0, -REACH, 0]} ref={hand}>
          <Joint r={10} w={14} />
          <Cyl r={4} h={12} at={[0, -13, 0]} mat={steel} seg={14} />
          <Box size={[37, 5, 12]} at={[0, -20, 0]} mat={dark} />
          {pair.map((k) => <Cut key={k} flat w={9} pts={[[k * 15.6, -20], [k * 19, -20], [k * 19, -40], [k * 15.6, -36]]} m={steel} />)}
          <At at={[0, -49, 0]}><Cargo c={teal} /></At>
        </group>
      </group>
    </>
  );
}

export function RobotDock() {
  return (
    <>
      <Park sea />
      <Box at={[0, -6, 0]} size={[560, 12, 410]} mat={mat("#a9aaa2", { rough: 0.95 })} />
      <Bunch c="#93958e" of={[...seq(5).map((i) => ({ p: [(i - 2) * 112, 0.1, 0] as Pos, d: [1.6, 0.6, 406] as Pos })), ...seq(3).map((i) => ({ p: [0, 0.1, (i - 1) * 124] as Pos, d: [556, 0.6, 1.6] as Pos }))]} />
      {/* 물가: 노란 턱 · 배를 묶는 말뚝 */}
      <Box at={[0, 2, -199]} size={[560, 5, 9]} mat={mat(gold)} />
      {[-190, -30, 205].map((x) => (
        <At key={x} at={[x, 0, -182]}><Turn pts={[[0, 0], [9, 0], [9, 3], [5, 6], [5, 15], [9, 18], [9, 23], [0, 24]]} c={ink} /></At>
      ))}
      <At at={[-70, 4, -640]} s={2.5} rotY={Math.PI / 2}><Ship /></At>
      <At at={[330, 0, -700]} s={1.7}><Lighthouse /></At>
      {/* 큰 로봇 팔과 짐 받침 */}
      <Slab at={[120, -76]} size={[104, 88]} color={gold} y={0.6} />
      <Slab at={[120, -76]} size={[96, 80]} color="#8b8f8d" y={0.9} />
      <At at={[120, 0, -96]}><BigArm /></At>
      {([[205, 0, -52, orange], [205, 0, -20, "#4d74b8"], [207, 26, -37, gold], [-166, 0, -60, orange], [-166, 0, -28, teal], [-168, 26, -46, "#5f9a63"], [-200, 0, -46, "#4d74b8"]] as const).map(([x, y, z, c]) => (
        <At key={x + ":" + y + ":" + z} at={[x, y, z]}><Cargo c={c} /></At>
      ))}
    </>
  );
}
