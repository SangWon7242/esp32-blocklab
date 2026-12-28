import { useRef, useState } from "react";
import { Color, type Group, type PointLight } from "three";
import { bake, newBaking, type Baking } from "@/track/world/workplace";
import { newRun, useTick } from "../../api";
import { At, Ball, Box, Cyl, Label, Person, mat, useOwnMat, type Gait } from "../../kit";
import { Block, Light, Meter, Room, Sign, gold, ink, ivory, orange, out, pair, seq, teal } from "./kit";
import { Chair, Cup, ROOM_SCALE, Seated, dark, oak } from "./furniture";
import { Bunch, Painted, Soft, Turn, type Piece } from "./shapes";

const steel = mat("#cfd6da", { rough: 0.34, metal: 0.6 }), chrome = mat("#aeb8bf", { rough: 0.25, metal: 0.85 }), black = mat("#262b33", { rough: 0.6 });

/** 남은 시간 표시창 */
function Clock() {
  const [text, set] = useState("--:--"), last = useRef("--:--");
  useTick((s) => {
    const next = out(s)?.digits ?? "--:--";
    if (next !== last.current) set((last.current = next));
  });
  return <Label at={[0, 0, 0]} w={92} h={30} text={text} bg="#101b2b" fg="#70fada" glow={0.75} />;
}

/** 식빵 · 둥근 빵의 자리 */
const LOAVES = [[-50, 63], [-17, 63], [17, 63], [50, 63], [-50, 96], [-17, 96], [17, 96], [50, 96]] as const;

/** 06 베이커리: 숫자판의 남은 시간이 줄어드는 동안 오븐이 켜지고, 줄어든 만큼 빵이 노릇해진다 */
export function Bakery() {
  const oven = useRef<Baking>(newBaking()), seen = useRef({ run: -1 }), light = useRef<PointLight>(null), heat = useRef(0);
  const dough = useOwnMat("#f7e6c4", { rough: 0.7 }), inside = useOwnMat("#3a2a26", { emissive: "#ff7a22" });
  const raw = useRef(new Color("#f7e6c4")).current, done = useRef(new Color("#c9782f")).current;
  useTick((s, dt, w) => {
    if (newRun(w, seen.current)) oven.current = newBaking();
    if (s.running) oven.current = bake(oven.current, out(s)?.digits);
    const { brown, baking } = oven.current;
    heat.current += ((baking && s.running ? 1 : 0) - heat.current) * Math.min(1, dt * 4);
    dough.color.copy(raw).lerp(done, brown);
    inside.emissiveIntensity = heat.current * 0.55;
    if (light.current) light.current.intensity = heat.current * 11000;
  });
  return (
    <>
      <Room wall="#f2b986" window={false} plant={false} />
      {/* 타일 벽 */}
      <Painted p={[-20, 78, -119.6]} w={330} h={100} paint={(g, w, h) => {
        g.fillStyle = "#fff4df"; g.fillRect(0, 0, w, h); g.strokeStyle = "#e3cfae"; g.lineWidth = 3;
        for (let y = 0, r = 0; y < h; y += h / 7, r++) { g.strokeRect(-9, y, w + 18, h / 7); for (let x = r % 2 ? -w / 28 : 0; x < w; x += w / 14) g.strokeRect(x, y, w / 14, h / 7); }
      }} />
      {/* 오븐 몸통: 가운데가 실제로 비어 있다 */}
      <At at={[2, 0, -56]}>
        <Bunch m={steel} of={[
          ...pair.map((k): Piece => ({ p: [k * 92, 78, 0], d: [30, 136, 92] })),
          { p: [0, 25, 0], d: [156, 30, 92] }, { p: [0, 134, 0], d: [156, 24, 92] }, { p: [0, 80, -44], d: [156, 90, 4] },
        ]} />
        <Soft p={[0, 149, 0]} d={[218, 7, 96]} r={2.6} c="#d9533e" />
        <Soft p={[0, 25, 46.6]} d={[208, 24, 2.4]} r={1} c="#d9533e" />
        {pair.flatMap((x) => pair.map((z) => <Cyl key={x + ":" + z} r={4.4} h={11} at={[x * 94, 5.4, z * 34]} mat={black} />))}
        <Box size={[155, 81, 1]} at={[0, 81, -40]} mat={inside} />
        <Box size={[155, 1, 82]} at={[0, 41, 0]} mat={inside} />
        <pointLight ref={light} position={[0, 112, 14]} color="#ff9a45" intensity={0} distance={130} />
        {/* 선반과 빵 */}
        {[54, 87].map((y) => (
          <group key={y}>
            <Bunch m={chrome} of={[...seq(23).map((i): Piece => ({ p: [i * 7 - 77, y, 2], d: [1, 1, 74] })), { p: [0, y, 39], d: [155, 1.6, 1.6] }]} />
            <Soft p={[0, y + 1.8, 2]} d={[142, 2.2, 58]} r={1} c="#4a4f57" />
          </group>
        ))}
        {LOAVES.map(([x, y], i) => (
          <group key={i} position={[x, y, 8]}>
            <Soft p={[0, 0, 0]} d={[28, 15, 40]} r={7.2} m={dough} />
            {[-1, 0, 1].map((k) => <Box key={k} size={[17, 0.8, 2.4]} at={[0, 7.3, k * 9]} rot={[0, 0.5, 0]} mat={mat("#f3dcae")} cast={false} />)}
          </group>
        ))}
        {/* 유리문: 테 · 손잡이 */}
        <Bunch m={black} of={[{ p: [0, 118, 47], d: [156, 8, 4] }, { p: [0, 43, 47], d: [156, 8, 4] }, ...pair.map((k): Piece => ({ p: [k * 74, 80.5, 47], d: [8, 67, 4] }))]} />
        <Box size={[140, 67, 0.6]} at={[0, 80.5, 46]} mat={mat("#a9d4e0", { opacity: 0.13, rough: 0.1 })} cast={false} />
        <Cyl r={2} h={112} at={[0, 118, 55]} rot={[0, 0, Math.PI / 2]} mat={chrome} />
        {pair.map((k) => <Cyl key={k} r={1.8} h={8} at={[k * 50, 118, 51]} rot={[Math.PI / 2, 0, 0]} mat={chrome} />)}
        {/* 조작판 */}
        <Box size={[98, 34, 1.4]} at={[0, 137.5, 47]} mat={black} />
        <At at={[0, 137.5, 48]}><Clock /></At>
        <Cyl r={6.6} h={2} at={[70, 137.5, 47]} rot={[Math.PI / 2, 0, 0]} mat={black} />
        <Light p={[70, 137.5, 48.4]} color="#ffb029" round d={[9, 9, 9]} read={(s) => (out(s)?.hz ? 1 : 0)} />
        {seq(2).map((i) => (
          <group key={i} position={[-64 - i * 20, 137.5, 47.6]}>
            <Cyl r={6.4} h={4} at={[0, 0, 0]} rot={[Math.PI / 2, 0, 0]} mat={black} />
            <Box size={[1.6, 8, 1]} at={[0, 1, 2.4]} mat={mat(ivory)} cast={false} />
          </group>
        ))}
      </At>
      {/* 빵 진열대 */}
      <Sign p={[186, 168, -118]} text="오늘의 빵" w={96} h={28} c={dark} />
      <At at={[186, 0, -80]}>
        <Bunch c={oak} of={[
          ...pair.flatMap((x) => pair.map((z): Piece => ({ p: [x * 50, 66, z * 22], d: [5, 132, 5] }))),
          ...[14, 56, 98].map((y): Piece => ({ p: [0, y, 0], d: [100, 4, 48] })),
        ]} />
        {/* 바게트 바구니 */}
        <Turn p={[-24, 16, 2]} pts={[[0, 0], [14, 0], [19, 24], [17.4, 24], [13, 2], [0, 2]]} c="#b98a55" />
        {seq(5).map((i) => <Ball key={i} r={4} scale={[1, 5.6, 1]} at={[-24 + Math.cos(i * 1.26) * 7, 35, 2 + Math.sin(i * 1.26) * 7]} mat={mat("#d59443")} />)}
        {seq(3).map((i) => <Soft key={i} p={[24, 23, i * 13 - 12]} d={[30, 13, 12]} r={5.6} c="#c98338" />)}
        {/* 둥근 빵 */}
        {seq(6).map((i) => <Ball key={i} r={8.4} scale={[1, 0.72, 1]} at={[(i % 3) * 30 - 30, 64, i < 3 ? 11 : -11]} mat={mat(i % 2 ? "#dba04f" : "#c97f37")} />)}
        {/* 크루아상 */}
        {seq(3).map((i) => (
          <mesh key={i} position={[i * 30 - 30, 104, 6]} rotation={[-Math.PI / 2, 0, 0.5]} material={mat("#d99a48")} castShadow><torusGeometry args={[8, 4.4, 8, 14, Math.PI * 1.15]} /></mesh>
        ))}
      </At>
      <At at={[128, 0, 22]} rotY={-0.35} s={ROOM_SCALE}><Person look={{ cap: "#ffffff", shirt: "#fffaf0", pants: "#6a7686" }} /></At>
    </>
  );
}

/** 카페 커피 기계 (너비 92, 받침 바닥이 y = 0) */
function Espresso() {
  return (
    <>
      <Soft p={[0, 27, -6]} d={[92, 42, 34]} r={4} m={steel} />
      <Soft p={[0, 45, 0]} d={[94, 8, 46]} r={3} c="#d9533e" />
      <Soft p={[0, 5, 4]} d={[92, 9, 48]} r={2.4} m={steel} />
      <Bunch m={black} of={seq(17).map((i): Piece => ({ p: [i * 4.8 - 38.4, 9.7, 12], d: [2, 0.8, 24] }))} />
      {pair.map((k) => (
        <At key={k} at={[k * 21, 0, 14]}>
          <Cyl r={7} h={9} at={[0, 37, 0]} mat={chrome} />
          <Cyl r={8} h={4.6} at={[0, 30.4, 0]} mat={chrome} />
          <Cyl r={1.9} r2={2.5} h={21} at={[0, 30.4, 16]} rot={[Math.PI / 2, 0, 0]} mat={black} />
          <Bunch m={chrome} of={pair.map((x): Piece => ({ p: [x * 2.4, 26.4, 0], d: [1.6, 4.4, 1.6] }))} />
          <At at={[0, 9.8, 0]} s={0.72}><Cup c={ivory} saucer={false} /></At>
        </At>
      ))}
      {/* 압력계 · 단추 · 스팀 막대 */}
      <Cyl r={5} h={1.6} at={[0, 38, 11.4]} rot={[Math.PI / 2, 0, 0]} mat={mat("#ffffff")} />
      <Box size={[0.9, 4.4, 0.4]} at={[1, 39, 12.5]} rot={[0, 0, -0.6]} mat={mat("#d9493a")} cast={false} />
      {pair.map((k) => <Cyl key={k} r={1.1} h={25} at={[k * 41, 27, 18]} rot={[0.16, 0, k * 0.1]} mat={chrome} seg={10} />)}
      {/* 위에 데우는 잔 */}
      <Bunch m={chrome} of={[{ p: [0, 54, 21], d: [90, 1.2, 1.2] }, ...pair.flatMap((x) => [{ p: [x * 45, 51.6, 21], d: [1.2, 6, 1.2] } as Piece])]} />
      {seq(10).map((i) => <Turn key={i} p={[(i % 5) * 16 - 32, 49, i < 5 ? 8 : -8]} pts={[[0, 0], [3.4, 0], [5.6, 2.4], [6.2, 9], [5.4, 9], [0, 2]]} c={i % 3 ? "#ffffff" : teal} />)}
    </>
  );
}

/** 원두 가는 기계 */
function Grinder() {
  return (
    <>
      <Soft p={[0, 4, 4]} d={[24, 8, 34]} r={2.4} m={black} />
      <Soft p={[0, 24, -4]} d={[20, 36, 20]} r={4} m={black} />
      <Soft p={[0, 26, 11]} d={[9, 7, 12]} r={2.4} m={chrome} />
      <Turn p={[0, 42, -4]} pts={[[0, 0], [5, 0], [13, 11], [13, 14], [0, 14]]} c="#5b3822" />
      <Turn p={[0, 42, -4]} pts={[[6, 0], [14, 11.4], [14, 25], [13.6, 25], [13.4, 11.6], [5.6, 0]]} m={mat("#cfe6ee", { opacity: 0.35, rough: 0.15, side: 2 })} />
      <Cyl r={14.6} h={2.4} at={[0, 68, -4]} mat={black} />
    </>
  );
}

const HOME = 206, CALL = 204, OUT = 62;
/** 직원: 호출등이 켜지면 계산대를 돌아 손님 쪽으로 나오고, 꺼지면 기계 앞으로 돌아간다 */
function Barista() {
  const gait = useRef<Gait>({ speed: 0 }), way = useRef(0), seen = useRef({ run: -1 }), body = useRef<Group>(null);
  useTick((s, dt, w) => {
    const g = body.current;
    if (!g) return;
    if (newRun(w, seen.current)) way.current = 0;
    const goal = out(s)?.leds[0] ? CALL + OUT : 0, before = way.current;
    if (s.running) way.current += Math.sign(goal - before) * Math.min(Math.abs(goal - before), dt * 88);
    const d = way.current, moving = d !== before, back = d < before;
    gait.current.speed = moving ? 88 : 0;
    g.position.set(HOME - Math.min(d, CALL), 0, -99 + Math.max(0, d - CALL));
    const face = moving ? (d > CALL ? (back ? Math.PI : 0) : back ? Math.PI / 2 : -Math.PI / 2) : d > 0 ? -0.35 : 0;
    g.rotation.y += Math.atan2(Math.sin(face - g.rotation.y), Math.cos(face - g.rotation.y)) * Math.min(1, dt * 9);
  });
  return <group ref={body} scale={ROOM_SCALE}><Person gait={gait} look={{ shirt: teal, cap: ink, pants: "#3d4d6b" }} /></group>;
}

/** 24 카페 직원 호출벨 */
export function Cafe() {
  return (
    <>
      <Room wall="#f7bd86" window={false} plant={false} />
      {/* 메뉴판 */}
      <Block p={[118, 158, -118]} d={[178, 66, 5]} c={dark} />
      <Painted p={[118, 158, -115.2]} w={168} h={56} paint={(g, w, h) => {
        g.fillStyle = "#28403d"; g.fillRect(0, 0, w, h); g.fillStyle = "#fff3d5"; g.textBaseline = "middle";
        const f = (n: number) => `700 ${n}px Pretendard, "Apple SD Gothic Neo", sans-serif`;
        g.font = f(h * 0.2); g.fillText("오늘의 메뉴", w * 0.06, h * 0.2);
        g.font = f(h * 0.15);
        ["아메리카노", "카페 라떼", "코코아", "레몬차"].forEach((t, i) => g.fillText(t, w * (i % 2 ? 0.55 : 0.06), h * (i < 2 ? 0.52 : 0.78)));
      }} />
      {/* 계산대와 기계 */}
      <At at={[152, 0, -56]}>
        <Soft p={[0, 34, 0]} d={[206, 68, 44]} r={2.4} c="#2f7d80" />
        <Bunch c="#3b9296" of={seq(13).map((i): Piece => ({ p: [i * 15.6 - 93.6, 35, 22.4], d: [12.6, 54, 1.6] }))} />
        <Soft p={[0, 70, 0]} d={[214, 6, 54]} r={2.2} c={oak} />
        <At at={[-32, 73, 0]}><Espresso /></At>
        <At at={[36, 73, 0]}><Grinder /></At>
        {/* 케이크 */}
        <At at={[76, 73, 4]}>
          <Turn p={[0, 0, 0]} pts={[[0, 0], [9, 0], [3, 3], [3, 9], [19, 11], [19, 12.4], [0, 12.4]]} c={ivory} />
          <Cyl r={13} h={9} at={[0, 17, 0]} mat={mat("#fff3e4")} seg={30} />
          <Cyl r={13.2} h={2.4} at={[0, 17, 0]} mat={mat("#d9798a")} seg={30} />
          {seq(6).map((i) => <Ball key={i} r={2} at={[Math.cos(i * 1.047) * 9, 22.6, Math.sin(i * 1.047) * 9]} mat={mat("#d9493a")} />)}
          <mesh position={[0, 12.6, 0]} material={mat("#dff2f7", { opacity: 0.22, rough: 0.1 })}><sphereGeometry args={[17.6, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2]} /></mesh>
          <Ball r={2.2} at={[0, 31, 0]} mat={mat(gold)} />
        </At>
      </At>
      <Barista />
      {/* 손님 자리 */}
      <At at={[-58, 0, 34]}>
        <Turn p={[0, 0, 0]} pts={[[0, 0], [25, 0], [25, 2], [6, 4.4], [3.6, 8], [3.6, 52], [12, 56], [0, 56]]} c={ink} />
        <Cyl r={50} h={4.6} at={[0, 57.6, 0]} mat={mat(oak)} seg={44} />
        <At at={[-6, 60, -9]}><Cup c={teal} /></At>
        <At at={[12, 60, -28]} rotY={0.5}><Cup c={orange} drink="#c99b6c" /></At>
        {/* 호출등: 받침 · 기둥 · 등 */}
        <At at={[36, 60, 5]}>
          <Turn p={[0, 0, 0]} pts={[[0, 0], [12, 0], [12, 3], [3, 5], [2, 8], [2, 27], [7, 29], [0, 29]]} c={ink} />
          <Light p={[0, 37, 0]} d={[17, 17, 17]} round shine color="#ee5229" />
        </At>
        <At at={[-24, 60, 25]} rotY={0.1}>
          <Block p={[0, 9.4, 0]} d={[46, 19, 4]} c={ink} />
          <Meter p={[0, 13, 2.2]} w={42} h={9.6} read={(s) => (out(s)?.leds[0] ? "직원 호출" : "대기")} />
          <Label at={[0, 4.4, 2.2]} w={42} h={7} text="07번 테이블" bg={ink} fg="#ffdf9a" />
        </At>
      </At>
      <At at={[-66, 0, -34]} s={ROOM_SCALE} rotY={0.12}><Seated look={{ shirt: gold, hair: "#5a3b26" }} chair="#c9563f" bow={0.06} /></At>
      <At at={[12, 0, 22]} rotY={-1.75}><Chair c="#c9563f" /></At>
      {/* 화분 하나는 바닥에 */}
      <At at={[-168, 0, -84]}>
        <Turn p={[0, 0, 0]} pts={[[0, 0], [15, 0], [20, 32], [18, 32], [14, 3], [0, 3]]} c={ivory} />
        <Cyl r={17.6} h={1} at={[0, 29, 0]} mat={mat("#5b4030")} />
        <Cyl r={1.8} h={58} at={[0, 56, 0]} mat={mat(dark)} seg={8} />
        {seq(9).map((i) => <Ball key={i} r={15} scale={[0.46, 1, 0.2]} at={[Math.cos(i * 2.4) * (9 + i), 62 + i * 7.4, Math.sin(i * 2.4) * (9 + i)]} mat={mat(i % 2 ? "#3f8a5e" : "#5fa564")} />)}
      </At>
    </>
  );
}
