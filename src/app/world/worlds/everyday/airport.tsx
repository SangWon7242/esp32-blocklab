import { useRef } from "react";
import type { Group } from "three";
import { bagTarget, beltOffset, moveBag } from "@/track/world/workplace";
import { newRun, useTick } from "../../api";
import { At, Box, Cyl, Label, Person, mat } from "../../kit";
import { Block, Light, Room, gold, ink, ivory, orange, out, pair, seq, teal } from "./kit";
import { ROOM_SCALE } from "./furniture";
import { Bunch, Painted, Soft, type Piece } from "./shapes";

const steel = mat("#c4cdd3", { rough: 0.35, metal: 0.6 }), rubber = mat("#363d47", { rough: 0.9 }), black = mat("#22272f");
/** 벨트 윗면 높이 · 안내등 사이 · 벨트 이음매 사이 */
const BELT = 45, GAP = 66, SEAM = 24;

/** 바퀴 달린 여행 가방 (너비 38 · 높이 56, 바닥이 y = 0). pull: 손잡이를 뽑아 둔 모습 */
function Suitcase({ c, pull = false }: { c: string; pull?: boolean }) {
  return (
    <>
      <Soft p={[0, 29, 0]} d={[38, 50, 21]} r={5} c={c} />
      {/* 골 · 지퍼 */}
      <Bunch m={mat("#ffffff", { opacity: 0.28 })} of={pair.flatMap((z) => [-12, -4, 4, 12].map((x): Piece => ({ p: [x, 29, z * 10.5], d: [1.6, 38, 0.5] })))} />
      <Bunch m={black} of={[
        ...pair.flatMap((x) => pair.map((z): Piece => ({ p: [x * 13, 2, z * 6.4], d: [3, 4, 4.4] }))),
        { p: [0, 57.4, 0], d: [15, 2, 3.4] }, ...pair.map((x): Piece => ({ p: [x * 6.6, 55.4, 0], d: [2, 4, 3.4] })),
      ]} />
      {pull && <Bunch m={steel} of={[...pair.map((x): Piece => ({ p: [x * 8, 66, -7], d: [1.6, 26, 1.6] })), { p: [0, 79, -7], d: [18, 3, 3] }]} />}
    </>
  );
}

/** 가방 수레 (앞이 -x) */
function Trolley() {
  return (
    <>
      <Bunch m={steel} of={[
        ...pair.map((z): Piece => ({ p: [0, 9, z * 17], d: [74, 2.6, 2.6] })),
        ...seq(5).map((i): Piece => ({ p: [i * 17 - 34, 9, 0], d: [2.6, 2.6, 34] })),
        ...pair.map((z): Piece => ({ p: [37, 42, z * 17], d: [2.6, 68, 2.6], rot: [0, 0, -0.08] })),
        { p: [39, 76, 0], d: [3.6, 3.6, 40] }, { p: [37.4, 44, 0], d: [2, 2, 34] },
      ]} />
      {pair.flatMap((x) => pair.map((z) => <Cyl key={x + ":" + z} r={4} h={3} at={[x * 28, 4, z * 16]} rot={[Math.PI / 2, 0, 0]} mat={black} />))}
      <At at={[-6, 10, 0]} rotY={Math.PI / 2}><Suitcase c="#4d74b8" /></At>
      <Soft p={[20, 23, 0]} d={[24, 24, 33]} r={6} c={gold} />
    </>
  );
}

function paintApron(g: CanvasRenderingContext2D, w: number, h: number) {
  const sky = g.createLinearGradient(0, 0, 0, h * 0.7);
  sky.addColorStop(0, "#7cc4ec"); sky.addColorStop(1, "#dff1f7"); g.fillStyle = sky; g.fillRect(0, 0, w, h);
  g.fillStyle = "#93ba83"; g.fillRect(0, h * 0.66, w, h * 0.1); g.fillStyle = "#8c98a3"; g.fillRect(0, h * 0.74, w, h * 0.26);
  g.fillStyle = "#fff3d5"; for (let i = 0; i < 9; i++) g.fillRect(w * (0.02 + i * 0.12), h * 0.88, w * 0.07, h * 0.02);
  // 서 있는 여객기 (옆모습)
  const x = (k: number) => w * k, y = (k: number) => h * k;
  g.fillStyle = "#ffffff"; g.beginPath(); g.moveTo(x(0.24), y(0.55)); g.lineTo(x(0.7), y(0.55)); g.quadraticCurveTo(x(0.8), y(0.56), x(0.81), y(0.64)); g.quadraticCurveTo(x(0.78), y(0.71), x(0.7), y(0.71)); g.lineTo(x(0.36), y(0.71)); g.closePath(); g.fill();
  g.fillStyle = "#e8553a"; g.beginPath(); g.moveTo(x(0.24), y(0.55)); g.lineTo(x(0.21), y(0.3)); g.lineTo(x(0.265), y(0.3)); g.lineTo(x(0.35), y(0.55)); g.fill();
  g.fillRect(x(0.3), y(0.645), x(0.49), h * 0.016);
  g.fillStyle = "#c3ced6"; g.beginPath(); g.moveTo(x(0.47), y(0.67)); g.lineTo(x(0.6), y(0.67)); g.lineTo(x(0.46), y(0.84)); g.lineTo(x(0.41), y(0.84)); g.fill();
  g.fillStyle = "#38506a"; for (let i = 0; i < 14; i++) g.fillRect(x(0.37 + i * 0.025), y(0.59), w * 0.011, h * 0.034);
  g.fillRect(x(0.75), y(0.585), w * 0.035, h * 0.035);
  g.fillStyle = "#2b333d"; for (const k of [0.42, 0.72]) { g.fillRect(x(k), y(0.71), w * 0.005, h * 0.07); g.beginPath(); g.arc(x(k + 0.002), y(0.79), h * 0.026, 0, 7); g.fill(); }
}

function paintFlights(g: CanvasRenderingContext2D, w: number, h: number) {
  g.fillStyle = "#16233a"; g.fillRect(0, 0, w, h);
  g.textBaseline = "middle";
  const font = (n: number) => `700 ${h * n}px Pretendard, "Apple SD Gothic Neo", sans-serif`;
  g.fillStyle = "#ffbd3e"; g.font = font(0.15); g.fillText("도착 안내", w * 0.06, h * 0.15);
  [["10:20", "제주", "도착"], ["10:35", "부산", "수하물"], ["10:50", "여수", "예정"]].forEach((row, i) => {
    g.font = font(0.13);
    row.forEach((t, k) => { g.fillStyle = k === 2 ? "#70fada" : "#fff3d5"; g.fillText(t, w * [0.06, 0.36, 0.66][k], h * (0.4 + i * 0.21)); });
  });
}

/** 안내등을 따라 벨트가 가방을 나른다. 이음매는 가방과 똑같이 움직인다 */
function Belt() {
  const bag = useRef<Group>(null), seams = useRef<Group>(null), seen = useRef({ run: -1 }), goal = useRef<number | undefined>(undefined);
  useTick((s, dt, w) => {
    if (!bag.current || !seams.current) return;
    if (newRun(w, seen.current)) { goal.current = undefined; bag.current.position.x = -2 * GAP; }
    if (!s.running) return;
    goal.current = bagTarget(out(s)?.leds ?? [], goal.current, GAP);
    if (goal.current === undefined) return;
    const x = bag.current.position.x;
    bag.current.position.x = moveBag(x, goal.current, dt);
    seams.current.position.x = beltOffset(bag.current.position.x, SEAM);
  });
  return (
    <>
      <group ref={seams}>
        <Bunch c="#59626e" of={seq(13).map((i): Piece => ({ p: [(i - 6) * SEAM, BELT + 0.15, -2], d: [1.6, 0.5, 72] }))} />
      </group>
      <group ref={bag} position={[-2 * GAP, BELT + 0.4, -4]}><Suitcase c={orange} /></group>
    </>
  );
}

/** 04 공항 수하물 찾는 곳 */
export function Baggage() {
  return (
    <>
      <Room wall="#dbe6e8" window={false} plant={false} />
      <Painted p={[0, 0.3, 55]} rot={[-Math.PI / 2, 0, 0]} w={560} h={350} paint={(g, w, h) => {
        g.fillStyle = "#d5dcdf"; g.fillRect(0, 0, w, h); g.fillStyle = "#c6cfd4";
        for (let y = 0; y < 5; y++) for (let x = 0; x < 8; x++) if ((x + y) % 2) g.fillRect((x * w) / 8, (y * h) / 5, w / 8, h / 5);
        g.fillStyle = "#f0c14c"; g.fillRect(w * 0.14, h * 0.545, w * 0.72, h * 0.016);
      }} />
      {/* 활주로가 보이는 창 */}
      <Block p={[-20, 122, -119]} d={[250, 118, 5]} c={ink} />
      <Painted p={[-20, 122, -116]} w={240} h={108} paint={paintApron} />
      <Bunch c={ink} of={[-60, 20].map((x): Piece => ({ p: [x, 122, -115.6], d: [3, 108, 1] }))} />
      <Block p={[176, 132, -118]} d={[110, 76, 7]} c={ink} />
      <Painted p={[176, 132, -114.2]} w={102} h={68} paint={paintFlights} />
      {/* 매달린 안내판 */}
      {pair.map((k) => <Cyl key={k} at={[k * 84 + 40, 222, -62]} r={1} h={52} mat={steel} seg={8} />)}
      <Block p={[40, 186, -62]} d={[204, 27, 6]} c={ink} />
      <Label at={[40, 186, -58.6]} w={198} h={22} text="1   수하물 찾는 곳" bg="#ffbd3e" fg={ink} glow={0.2} />
      {/* 벨트: 다리 · 몸통 · 고무 · 양 끝 굴림대 */}
      <Bunch m={steel} of={[-1, 0, 1].flatMap((x) => pair.map((z): Piece => ({ p: [x * 142, 9, z * 32 - 2], d: [9, 18, 9] })))} />
      <Bunch m={steel} of={[
        { p: [0, 30, 41], d: [350, 26, 7] }, { p: [0, 30, -43], d: [350, 26, 5] },
        { p: [0, 45, 41], d: [352, 5, 9] }, { p: [0, 45, -43], d: [352, 5, 7] },
      ]} />
      <Box size={[340, 20, 78]} at={[0, BELT - 10, -2]} mat={rubber} />
      {pair.map((k) => <Cyl key={k} r={10} h={78} at={[k * 170, BELT - 10, -2]} rot={[Math.PI / 2, 0, 0]} mat={rubber} />)}
      {seq(5).map((i) => (
        <group key={i}>
          <Box size={[50, 17, 1]} at={[(i - 2) * GAP, 30, 44.8]} mat={black} />
          <Light p={[(i - 2) * GAP, 30, 45.4]} d={[44, 11, 1.4]} color="#4affe3" read={(s) => out(s)?.leds[i] ?? 0} />
        </group>
      ))}
      <Belt />
      {/* 기다리는 손님과 짐 */}
      <At at={[104, 0, -78]} rotY={-0.25} s={ROOM_SCALE}><Person look={{ shirt: teal, pants: "#3d4d6b", hair: "#5a3b26" }} /></At>
      <At at={[196, 0, 44]} rotY={-0.4} s={0.86}><Suitcase c="#c9563f" pull /></At>
      <At at={[186, 0, -76]} rotY={0.2}><Trolley /></At>
      <At at={[40, 0, -80]} rotY={0.15} s={ROOM_SCALE * 0.8}><Person look={{ shirt: ivory, cap: gold, pants: "#5f7f62" }} /></At>
    </>
  );
}
