import { useMemo, useRef } from "react";
import type { MeshBasicMaterial, PointLight } from "three";
import { useTick } from "../../api";
import { At, Ball, Box, Cyl, Person, mat } from "../../kit";
import { Star } from "../star";
import { Block, Light, Meter, Motion, Room, Sign, gold, ink, ivory, orange, out, pair, seq, teal } from "./kit";
import { Bookcase, BookPile, Desktop, Frame, OpenBook, ROOM_SCALE, Rug, Seated, dark, oak } from "./furniture";
import { Bunch, Cut, Painted, Soft, Turn, type Piece } from "./shapes";

const steel = mat("#c3ccd2", { rough: 0.35, metal: 0.7 });

/** 곰 인형 (앉은키 32) */
function Bear() {
  const fur = mat("#b9804e"), pale = mat("#ecd2a8");
  return (
    <>
      <Ball r={9} scale={[1, 1.1, 0.9]} at={[0, 9.5, 0]} mat={fur} />
      <Ball r={5.6} scale={[1, 1.1, 0.5]} at={[0, 9, 6]} mat={pale} />
      <Ball r={7.6} at={[0, 23, 0]} mat={fur} />
      <Ball r={3.4} scale={[1.1, 0.8, 0.7]} at={[0, 21.4, 6.2]} mat={pale} />
      <Ball r={1.1} at={[0, 22.6, 8.4]} mat={mat("#3a2a20")} />
      {pair.map((k) => (
        <group key={k}>
          <Ball r={2.9} at={[k * 5.8, 29, -0.5]} mat={fur} />
          <Ball r={0.9} at={[k * 2.8, 25, 6.8]} mat={mat("#2a2f36")} />
          <Ball r={3.6} scale={[0.9, 1.5, 0.9]} at={[k * 9, 13, 2.5]} mat={fur} />
          <Ball r={4.2} scale={[1, 1, 1.4]} at={[k * 6, 4, 8]} mat={fur} />
        </group>
      ))}
    </>
  );
}

/** 02 달빛 수면방: 수면등 밝기(PWM)에 맞춰 이불도 숨 쉬듯 오르내린다 */
export function Sleep() {
  useTick((s) => { if (s.world) s.world.facts.night = 0.4; });
  return (
    <>
      <Room wall="#515a89" floor="#986348" pane="#26305f" plant={false} />
      {/* 창밖의 달 */}
      <Cyl r={11} h={0.5} at={[-108, 152, -109.4]} rot={[Math.PI / 2, 0, 0]} mat={mat("#fff3c9", { emissive: "#fff3c9", glow: 0.7 })} seg={28} />
      <At at={[34, 0, 78]}><Rug r={78} c="#d9a08a" sx={1.25} /></At>
      {/* 침대 */}
      <At at={[-78, 0, -20]}>
        <Cut p={[0, 0, -86]} w={7} c={oak} pts={[[-62, 0], [62, 0], [62, 62], [50, 74], [24, 80], [-24, 80], [-50, 74], [-62, 62]]} />
        <Soft p={[0, 19, 0]} d={[120, 16, 172]} r={3} c={oak} />
        <Soft p={[0, 20, 86]} d={[122, 32, 6]} r={2.6} c={oak} />
        {pair.flatMap((x) => pair.map((z) => <Cyl key={x + ":" + z} r={3} r2={4.6} h={12} at={[x * 52, 6, z * 78]} mat={mat(dark)} />))}
        <Soft p={[0, 34, 0]} d={[113, 18, 166]} r={6} c="#fff6e4" />
        <Soft p={[0, 47, -62]} d={[74, 14, 36]} r={6.8} c="#ffffff" rot={[0.16, 0, 0]} />
        {/* 자는 아이: 얼굴이 천장을 본다 */}
        <group position={[0, 59, -58]} rotation={[-1.25, 0, 0]}>
          <Ball r={15.6} at={[0, 0, 0]} mat={mat("#f3c9a3", { rough: 0.7 })} />
          <mesh position={[0, 3.4, -1.6]} castShadow material={mat("#3b2b22", { rough: 0.9 })}><sphereGeometry args={[16.8, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.56]} /></mesh>
          {pair.map((k) => <Box key={k} size={[5, 1, 1]} at={[k * 5.8, 0, 15]} mat={mat("#5b4030")} cast={false} />)}
        </group>
        <At at={[0, 42, 0]}>
          <Motion update={(g, s) => { g.scale.y = 1 + 0.16 * (out(s)?.leds[0] ?? 0); }}>
            <Soft p={[0, 5, 21]} d={[122, 20, 134]} r={8} c="#69babc" />
            <Ball r={26} scale={[0.95, 0.5, 2.1]} at={[0, 11, 14]} mat={mat("#69babc")} />
            <Soft p={[0, 10, -40]} d={[122.6, 14, 24]} r={6.5} c="#e9f4ee" />
          </Motion>
        </At>
      </At>
      {/* 침대 옆 서랍장과 달 등 */}
      <At at={[38, 0, -76]}>
        <Soft p={[0, 30, 0]} d={[72, 46, 48]} r={3} c={oak} />
        <Soft p={[0, 54.5, 0]} d={[78, 5, 54]} r={2.2} c={dark} />
        {pair.flatMap((x) => pair.map((z) => <Cyl key={x + ":" + z} r={2.4} r2={3.4} h={8} at={[x * 29, 4, z * 18]} mat={mat(dark)} />))}
        <Soft p={[0, 19, 24]} d={[63, 18, 2.4]} r={1} c="#dba774" />
        <Ball r={2.3} at={[0, 19, 26.5]} mat={mat(gold)} />
        <Meter p={[0, 41, 24.6]} w={63} h={17} read={(s) => "PWM " + Math.round((out(s)?.leds[0] ?? 0) * 100) + "%"} />
        <Turn p={[0, 57, 0]} pts={[[0, 0], [19, 0], [20, 2], [17, 6], [13, 8], [11, 11], [0, 8]]} c={dark} />
        <Light p={[0, 88, 0]} d={[50, 50, 50]} round shine />
      </At>
      {/* 장난감 장 */}
      <At at={[158, 0, -92]}>
        <Bunch c={ivory} of={[
          ...[-1, 0, 1].map((x): Piece => ({ p: [x * 53, 36, 0], d: [4, 72, 42] })),
          ...[4, 37, 70].map((y): Piece => ({ p: [0, y, 0], d: [110, 4, 42] })),
        ]} />
        <Block p={[0, 37, -20]} d={[106, 66, 2]} c="#d8cdb6" />
        <Soft p={[-27, 20, 3]} d={[40, 26, 32]} r={3} c={teal} />
        <Soft p={[27, 20, 3]} d={[40, 26, 32]} r={3} c={orange} />
        <Bunch c={gold} of={[{ p: [-36, 47, 4], d: [16, 16, 16] }, { p: [-34, 60.5, 4], d: [11, 11, 11], rot: [0, 0.4, 0] }]} />
        <Bunch c="#c9563f" of={[{ p: [-18, 47, 6], d: [15, 16, 15], rot: [0, -0.2, 0] }]} />
        <Ball r={13} at={[27, 52, 2]} mat={mat("#4d74b8")} />
        <At at={[-24, 72, 0]} rotY={-0.1}><Bear /></At>
        <At at={[28, 72, 0]}><BookPile /></At>
      </At>
      {seq(7).map((i) => (
        <group key={i} position={[i * 30 - 16, 164 + 18 * Math.sin(i * 2.1), -113]} rotation={[0, 0, i * 0.5]}><Star s={0.36 + (i % 3) * 0.17} /></group>
      ))}
      {/* 실내화 */}
      {pair.map((k) => <Soft key={k} p={[4 + k * 7, 4, 44]} d={[10, 6, 22]} r={2.8} rot={[0, k * 0.08, 0]} c="#f0a9a0" />)}
    </>
  );
}

/** 관절이 있는 책상 등. LED 가 갓 안의 전구다 */
function DeskLamp() {
  return (
    <>
      <Turn p={[0, 0, 0]} pts={[[0, 0], [15, 0], [15.6, 2], [13, 4.4], [4, 6], [0, 6]]} c={teal} />
      <Bunch c={ink} of={[{ p: [-6.4, 24, 0], d: [2.6, 42, 2.6], rot: [0, 0, 0.3] }, { p: [7, 55, 0], d: [2.6, 44, 2.6], rot: [0, 0, -0.98] }]} />
      {([[-0.4, 5], [-12.6, 43.5], [25, 67]] as const).map(([x, y]) => <Cyl key={x} r={3.2} h={5} at={[x, y, 0]} rot={[Math.PI / 2, 0, 0]} mat={mat(gold)} />)}
      <Turn p={[29, 48, 0]} pts={[[19, 0], [18, 0.4], [8, 15], [5, 21], [0, 21.6]]} c={teal} />
      <Turn p={[29, 47.6, 0]} pts={[[18.4, 0.2], [7.8, 14.6], [0, 15]]} m={shadeInside} />
      <Light p={[29, 51, 0]} d={[15, 15, 15]} round shine />
    </>
  );
}
const shadeInside = mat("#fff6df", { side: 2 });

/** 11 도서관 열람실 */
export function Library() {
  return (
    <>
      <Room wall="#c29a73" window={false} plant={false} />
      {[-1, 0, 1, 2].map((i) => <At key={i} at={[i * 122 - 61, 0, -100]}><Bookcase w={116} seed={i + 3} /></At>)}
      <Block p={[0, 191, -108]} d={[176, 30, 5]} c={dark} />
      <Sign p={[0, 191, -105]} text="도서관   ·   열람실" w={168} h={24} />
      <At at={[0, 0, 8]}>
        <Desktop w={236} d={88} />
        <At at={[-72, 59, -14]}><DeskLamp /></At>
        <At at={[8, 59, 14]}><OpenBook s={1.05} /></At>
        <At at={[92, 59, -10]} rotY={-0.25}><BookPile /></At>
        <At at={[62, 59, 22]}>
          <Bunch c="#fffdf5" of={[{ p: [0, 0.6, 0], d: [22, 1, 29], rot: [0, 0.25, 0] }]} />
          <Bunch c={gold} of={[{ p: [3, 1.8, 2], d: [1.8, 1.8, 20], rot: [0, -0.6, 0] }]} />
        </At>
      </At>
      <At at={[8, 0, -50]} s={ROOM_SCALE}><Seated look={{ shirt: orange, pants: "#3d4d6b" }} bow={0.34} /></At>
    </>
  );
}

/** 벽에 건 공구 */
function Tools() {
  return (
    <>
      <Painted p={[0, 0, 2.6]} w={262} h={92} paint={(g, w, h) => {
        g.fillStyle = "#e3c79c"; g.fillRect(0, 0, w, h); g.fillStyle = "#b98f5d";
        for (let y = 14; y < h; y += 22) for (let x = 14; x < w; x += 22) { g.beginPath(); g.arc(x, y, 2.8, 0, 7); g.fill(); }
      }} />
      <Block p={[0, 0, 0]} d={[270, 100, 5]} c={dark} />
      <At at={[0, 0, 5]}>
        {/* 망치 */}
        <Bunch c={dark} of={[{ p: [-104, -8, 0], d: [5, 48, 4] }]} />
        <Bunch m={steel} of={[{ p: [-104, 20, 0], d: [24, 10, 8] }, { p: [-119, 20, 0], d: [7, 6, 5], rot: [0, 0, 0.25] }]} />
        {/* 톱 */}
        <Cut p={[-52, 4, 0]} w={1.6} flat m={steel} pts={[[-34, 12], [30, 12], [30, -10], ...seq(16).flatMap((i): [number, number][] => [[26 - i * 3.7, -9 + i * 0.85], [24.2 - i * 3.7, -5.6 + i * 0.85]]), [-34, 5]]} />
        <Cut p={[-12, 3, 0]} w={5} flat c={orange} pts={[[-10, 13], [8, 13], [11, 4], [7, -14], [-6, -14], [-10, -8]]} />
        {/* 드라이버 셋 */}
        {[orange, teal, gold].map((c, i) => (
          <group key={c}>
            <Cyl r={3.6} h={18} at={[20 + i * 14, 19, 0]} mat={mat(c)} seg={8} />
            <Cyl r={1.1} h={25 - i * 4} at={[20 + i * 14, -1 + i * 2, 0]} mat={steel} seg={8} />
          </group>
        ))}
        {/* 스패너 */}
        <Bunch m={steel} of={[{ p: [76, 0, 0], d: [5, 44, 2.4] }, { p: [72, 25, 0], d: [4, 11, 2.4], rot: [0, 0, 0.2] }, { p: [80, 25, 0], d: [4, 11, 2.4], rot: [0, 0, -0.2] }]} />
        <mesh position={[76, -25, 0]} material={steel} castShadow><torusGeometry args={[5, 2, 6, 16]} /></mesh>
        {/* 줄자 */}
        <Cyl r={11} h={5} at={[110, 14, 0]} rot={[Math.PI / 2, 0, 0]} mat={mat(gold)} seg={28} />
        <Cyl r={5} h={5.6} at={[110, 14, 0]} rot={[Math.PI / 2, 0, 0]} mat={mat(ink)} seg={24} />
        <Bunch c={ivory} of={[{ p: [110, -22, 0], d: [30, 7, 1.6] }]} />
      </At>
    </>
  );
}

/** 13 박수로 켜는 작업실 */
export function Workshop() {
  const pot: [number, number][] = [[0, 0], [9, 0], [9, 1], [8.6, 1.4], [8.6, 17], [9.2, 18], [8, 18.4], [0, 17]];
  return (
    <>
      <Room wall="#577b86" window={false} plant={false} />
      <At at={[18, 132, -118]}><Tools /></At>
      {/* 작업대: 서랍 · 아래 선반 */}
      <Soft p={[0, 57, 8]} d={[252, 9, 88]} r={2.6} c={oak} />
      <Bunch c={dark} of={[
        ...pair.map((z): Piece => ({ p: [114, 26, 8 + z * 34], d: [9, 53, 9] })),
        ...pair.map((z): Piece => ({ p: [-116, 26, 8 + z * 34], d: [6, 53, 9] })),
        { p: [32, 15, 8], d: [160, 5, 72] }, { p: [32, 48, 46], d: [160, 9, 4] },
      ]} />
      <Soft p={[-80, 29, 8]} d={[66, 47, 76]} r={2} c={teal} />
      {seq(3).map((i) => (
        <group key={i}>
          <Soft p={[-80, 15 + i * 15, 46.5]} d={[58, 12.4, 2.6]} r={1} c="#339aa1" />
          <Block p={[-80, 16 + i * 15, 49]} d={[18, 2.4, 2.6]} c={ivory} />
        </group>
      ))}
      <Soft p={[8, 28, 6]} d={[44, 21, 44]} r={2} c={orange} />
      <Soft p={[70, 26, 6]} d={[52, 17, 40]} r={2} c="#d9b98c" />
      {/* 만들고 있는 새집 */}
      <At at={[-6, 61.5, 14]} rotY={-0.22}>
        <Cut p={[0, 0, 0]} w={26} c="#e6bd84" pts={[[-16, 0], [16, 0], [16, 25], [0, 41], [-16, 25]]} />
        {pair.map((k) => <Box key={k} size={[29, 3, 34]} at={[k * 9.6, 34.6, 0]} rot={[0, 0, -k * 0.785]} mat={mat("#c9563f")} />)}
        <Cyl r={5.6} h={1} at={[0, 22, 13.2]} rot={[Math.PI / 2, 0, 0]} mat={mat("#4a3022")} seg={24} />
        <Cyl r={1.1} h={9} at={[0, 12, 16]} rot={[Math.PI / 2, 0, 0]} mat={mat(dark)} seg={10} />
      </At>
      {/* 바이스 */}
      <At at={[-88, 61.5, 30]}>
        <Bunch m={mat("#4d74b8", { rough: 0.5, metal: 0.3 })} of={[{ p: [0, 3, 0], d: [24, 6, 24] }, { p: [0, 13, -6], d: [26, 15, 7] }, { p: [0, 13, 9], d: [26, 15, 6] }]} />
        <Cyl r={2} h={20} at={[0, 11, 20]} rot={[Math.PI / 2, 0, 0]} mat={steel} seg={12} />
        <Cyl r={1.2} h={20} at={[0, 11, 28]} rot={[0, 0, 0.6]} mat={steel} seg={10} />
      </At>
      {/* 물감통 · 붓 · 나무 판 */}
      {([[62, 12, "#c9563f"], [84, -4, gold]] as const).map(([x, z, c]) => (
        <At key={x} at={[x, 61.5, z]}>
          <Turn p={[0, 0, 0]} pts={pot} m={steel} />
          <Cyl r={8} h={0.6} at={[0, 17.8, 0]} mat={mat(c)} />
          <Cyl r={9} h={9} at={[0, 9, 0]} mat={mat(c)} seg={28} />
        </At>
      ))}
      <Bunch c="#d9a868" of={seq(3).map((i): Piece => ({ p: [38, 63 + i * 3, 34], d: [46 - i * 7, 2.6, 13], rot: [0, 0.12 - i * 0.12, 0] }))} />
      <At at={[62, 0, -64]} s={ROOM_SCALE}><Person look={{ shirt: gold, pants: "#3d4d6b", cap: "#c9563f" }} /></At>
      {/* 천장에서 내려온 등 */}
      {pair.map((k) => <Cyl key={k} at={[k * 62 - 10, 226, 0]} r={0.9} h={78} mat={mat(ink)} seg={8} />)}
      <Cut p={[-10, 178, 0]} w={174} rot={[0, Math.PI / 2, 0]} c={ink} pts={[[-19, 0], [19, 0], [9, 12], [-9, 12]]} />
      <Light p={[-10, 176.4, 0]} d={[162, 4, 26]} shine />
    </>
  );
}

function paintShow(g: CanvasRenderingContext2D, w: number, h: number) {
  const sky = g.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, "#4aa9e0"); sky.addColorStop(0.62, "#ffe2ac"); g.fillStyle = sky; g.fillRect(0, 0, w, h);
  g.fillStyle = "#fff6cf"; g.beginPath(); g.arc(w * 0.72, h * 0.34, h * 0.12, 0, 7); g.fill();
  const hill = (c: string, y: number, a: number, k: number) => { g.fillStyle = c; g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= w; x += 8) g.lineTo(x, h * y - Math.sin(x / w * k + a) * h * 0.1); g.lineTo(w, h); g.fill(); };
  hill("#6fa38b", 0.66, 0.4, 7); hill("#3f8a5e", 0.8, 2, 5);
  g.fillStyle = "#ffffff"; g.font = `700 ${h * 0.13}px Pretendard, "Apple SD Gothic Neo", sans-serif`; g.fillText("숲속 여행", w * 0.06, h * 0.2);
}

/** 20 거실 미디어 센터: 전원 LED 가 켜지면 TV 가 켜진다. 키패드에서 온 글자는 탁자 위 표시기에 적힌다 */
export function LivingRoom() {
  const screen = useRef<MeshBasicMaterial>(null), glow = useRef<PointLight>(null);
  useTick((s) => {
    const on = out(s)?.leds[0] ?? 0;
    screen.current?.color.setScalar(on);
    if (glow.current) glow.current.intensity = on * 26000;
  });
  const keys = useMemo(() => seq(16).map((i): Piece => ({ p: [(i % 4) * 7.4 - 11.1, 3.6, Math.floor(i / 4) * 7.4 - 11.1], d: [5.8, 2, 5.8] })), []);
  return (
    <>
      <Room wall="#a2b6c9" window={false} plant={false} />
      <Frame p={[-158, 142, -117]} w={62} h={48} c="#e9a06a" />
      <Frame p={[-158, 88, -117]} w={44} h={40} c="#6fa38b" />
      {/* TV 와 장식장 */}
      <At at={[14, 0, -86]}>
        <Soft p={[0, 25, 0]} d={[214, 32, 46]} r={2.6} c={oak} />
        <Soft p={[0, 42, 0]} d={[220, 4, 50]} r={1.8} c={dark} />
        {pair.flatMap((x) => pair.map((z) => <Cyl key={x + ":" + z} r={2.2} r2={3.4} h={10} at={[x * 94, 5, z * 16]} mat={mat(dark)} />))}
        {[-1, 0, 1].map((i) => (
          <group key={i}>
            <Soft p={[i * 70, 25, 23]} d={[66, 26, 2.4]} r={1} c="#dba774" />
            <Block p={[i * 70, 33, 25]} d={[20, 2.2, 2]} c={ink} />
          </group>
        ))}
        {pair.map((k) => <Bunch key={k} c={ink} of={[{ p: [k * 48, 46, 0], d: [5, 6, 22] }]} />)}
        <Soft p={[0, 95, 0]} d={[164, 94, 5]} r={2.2} c="#22272f" />
        <Painted p={[0, 95.5, 2.8]} w={156} h={86} paint={paintShow} onMaterial={(m) => { screen.current = m; }} />
        <Light p={[74, 50.6, 2.8]} round d={[3.4, 3.4, 3.4]} color="#40ff82" />
        <pointLight ref={glow} position={[0, 90, 40]} color="#ffe6bd" intensity={0} distance={190} />
        {/* 소리 막대 */}
        <Soft p={[0, 48, 16]} d={[84, 7, 9]} r={3} c="#39424f" />
        <Meter p={[0, 48, 20.8]} w={30} h={5.6} read={(s) => (out(s)?.leds[0] ? "TV ON" : "대기")} />
        {/* 스피커 */}
        {pair.map((k) => (
          <At key={k} at={[k * 134, 0, 0]}>
            <Soft p={[0, 45, 0]} d={[29, 90, 28]} r={2.4} c="#3b332f" />
            {([[26, 9.6], [52, 9.6], [75, 5]] as const).map(([y, r]) => (
              <group key={y}>
                <Cyl r={r + 1.6} h={1} at={[0, y, 14]} rot={[Math.PI / 2, 0, 0]} mat={mat("#6b737c")} seg={26} />
                <Cyl r={r} r2={r * 0.45} h={1.4} at={[0, y, 14.4]} rot={[-Math.PI / 2, 0, 0]} mat={mat("#1e2229")} seg={26} />
              </group>
            ))}
          </At>
        ))}
      </At>
      <At at={[10, 0, 58]}><Rug r={86} c="#d97b5c" sx={1.4} /></At>
      {/* 낮은 탁자: 키패드 · 표시기 · 리모컨 */}
      <At at={[0, 1, 62]}>
        <Desktop w={132} d={58} h={31} />
        <At at={[-30, 31, 4]}>
          <Soft p={[0, 1.4, 0]} d={[34, 2.8, 34]} r={1.2} c="#22272f" />
          <Bunch c="#4d74b8" of={keys.filter((_, i) => i % 4 < 3)} />
          <Bunch c="#d9493a" of={keys.filter((_, i) => i % 4 === 3)} />
          <Soft p={[0, 8, -21]} d={[62, 16, 7]} r={2} c={ink} />
          <Meter p={[0, 8.4, -17.3]} w={58} h={13} read={(s) => "키패드  " + (s.sim?.outputs.serial.at(-1) ?? "—")} />
        </At>
        <group position={[34, 32.8, 6]} rotation={[0, -0.3, 0]}>
          <Soft p={[0, 0, 0]} d={[13, 3.6, 38]} r={1.6} c="#2d333c" />
          <Cyl r={4} h={1} at={[0, 2, -8]} mat={mat(orange)} />
          <Bunch c={ivory} of={seq(9).map((i): Piece => ({ p: [(i % 3) * 3.6 - 3.6, 2.1, Math.floor(i / 3) * 5 + 2], d: [2.6, 0.8, 2.6] }))} />
        </group>
      </At>
      {/* 안락의자 */}
      <At at={[178, 0, 28]} rotY={-0.95}>
        <Soft p={[0, 22, 0]} d={[70, 20, 62]} r={6} c={teal} />
        <Soft p={[0, 36, 4]} d={[50, 13, 54]} r={5.6} c="#3aa4aa" />
        <Soft p={[0, 52, -26]} d={[70, 58, 16]} r={7} rot={[-0.12, 0, 0]} c={teal} />
        {pair.map((k) => <Soft key={k} p={[k * 32, 36, 2]} d={[13, 28, 60]} r={6} c={teal} />)}
        <Soft p={[8, 53, -10]} d={[28, 26, 9]} r={4.4} rot={[-0.3, 0.1, 0.18]} c={gold} />
        {pair.flatMap((x) => pair.map((z) => <Cyl key={x + ":" + z} r={2.4} r2={3} h={13} at={[x * 27, 6.5, z * 24]} mat={mat(dark)} />))}
      </At>
      {/* 스탠드 등 (장식) */}
      <At at={[224, 0, -82]}>
        <Turn p={[0, 0, 0]} pts={[[0, 0], [15, 0], [15, 2], [3, 4], [1.6, 8], [1.6, 118], [0, 118]]} c={ink} />
        <Turn p={[0, 108, 0]} pts={[[23, 0], [15, 29], [14.4, 29], [22.4, 0]]} m={lampShade} />
      </At>
    </>
  );
}
const lampShade = mat("#fff0d0", { side: 2, emissive: "#ffd792", glow: 0.25 });
