import { useMemo } from "react";
import * as THREE from "three";
import { Ball, Box, Cyl, Decal } from "./kit";
import { COLOR, toon } from "./materials";
import { Bunch, once, Soft, Solid, Turn, type Pos } from "./shapes";

/*
 * 키트 부품의 생김새 (움직임과 다리 자리는 parts.tsx 가 맡는다).
 * 좌표는 부품 가운데가 원점, 위가 +y. 크기는 브레드보드 구멍 자리에 맞춘다 (구멍 한 칸 = 2.54mm = 16).
 */
const pair = [-1, 1];
const bare = (color: string, o: { rough?: number; metal?: number } = {}) => toon(color, { outline: false, ...o });
const tin = () => bare("#c3c8cf", { rough: 0.32, metal: 0.75 });

/** LED 의 투명한 몸 (바닥이 y = 0, 키 25). 짧은 다리(−) 쪽 테두리가 깎여 있고, 안에 금속 받침이 비친다. flat: − 쪽 방향 */
export function LedGlass({ glass, flat }: { glass: THREE.Material; flat: 1 | -1 }) {
  const rim = once("led-rim", () => {
    const s = new THREE.Shape();
    s.absarc(0, 0, 11, 0.62, Math.PI * 2 - 0.62, false);
    return new THREE.ExtrudeGeometry(s, { depth: 2.6, bevelEnabled: true, bevelSize: 0.3, bevelThickness: 0.3, bevelSegments: 2, curveSegments: 32 }).rotateX(-Math.PI / 2);
  });
  const metal = tin();
  return (
    <>
      {/* 안쪽: 넓은 받침은 −, 가는 기둥은 + */}
      <Bunch m={metal} cast={false} of={[
        { p: [flat * 2.6, 5.5, 0], d: [2.4, 9, 1.4] }, { p: [flat * 1.6, 10.6, 0], d: [5.6, 2.6, 2.4] },
        { p: [flat * -3.4, 6, 0], d: [1.6, 10, 1.4] }, { p: [flat * -2.8, 11.6, 0], d: [2.6, 1.4, 1.6] },
      ]} />
      <Solid g={rim} rot={[0, flat > 0 ? 0 : Math.PI, 0]} m={glass} />
      <Turn m={glass} seg={32} pts={[[9.4, 2.6], [9.3, 15], [8.9, 18], [7.7, 20.8], [5.7, 23.1], [3.1, 24.5], [0, 25]]} />
      <Ball r={2} at={[-4.9, 17.6, 6]} mat={bare("#ffffff")} scale={[0.8, 1.7, 0.6]} />
    </>
  );
}

/** 택트 버튼의 몸 (바닥이 y = 0): 검은 몸통 · 금속 덮개 · 네 귀의 눌린 자국. legs 는 가운데에서 다리까지 */
export function TactBody({ legs }: { legs: [number, number][] }) {
  return (
    <>
      <Soft p={[0, 4, 0]} d={[36, 8, 36]} r={1.6} m={toon(COLOR.plastic)} />
      <Soft p={[0, 8.4, 0]} d={[35, 1.6, 35]} r={0.7} m={tin()} />
      {pair.flatMap((x) => pair.map((z) => <Cyl key={x + ":" + z} r={2.2} h={0.9} at={[x * 13, 9.4, z * 13]} mat={toon(COLOR.plastic, { outline: false })} seg={14} />))}
      <Cyl r={13} h={0.8} at={[0, 9.4, 0]} mat={toon(COLOR.plastic, { outline: false })} seg={30} />
      {/* 옆으로 나와 아래로 꺾인 다리 */}
      <Bunch m={tin()} of={legs.flatMap(([x, z]): { p: Pos; d: Pos }[] => {
        const side = Math.abs(z) >= Math.abs(x), k = Math.sign(side ? z : x);
        const reach = Math.max(1, Math.abs(side ? z : x) - 17), at = k * (17 + reach / 2);
        return [{ p: side ? [x, 2.4, at] : [at, 2.4, z], d: side ? [4, 1.4, reach + 1.4] : [reach + 1.4, 1.4, 4] }];
      })} />
    </>
  );
}
/** 누르는 단추 (가운데가 y = 0, 두께 7) */
export function TactCap({ color }: { color: string }) {
  return <Turn seg={30} m={toon(color)} pts={[[0, -3.5], [11, -3.5], [11, 2.5], [10, 3.5], [8.6, 3.5], [7.8, 3], [0, 3]]} />;
}

/** 부저의 몸 (바닥이 y = 0, 키 18): 소리 구멍과 + 표시. plus: 가운데에서 + 다리 쪽 */
export function BuzzerBody({ plus, sticker }: { plus: [number, number]; sticker: boolean }) {
  const n = Math.hypot(...plus) || 1, x = (plus[0] / n) * 10.4, z = (plus[1] / n) * 10.4;
  return (
    <>
      <Turn seg={40} m={toon(COLOR.plastic)} pts={[[0, 0], [16.2, 0], [17, 0.9], [17, 3], [16.5, 3.4], [16.5, 4.2], [17, 4.6], [17, 16.6], [15.8, 18], [4.6, 18], [3.6, 17.2], [3.6, 12], [0, 12]]} />
      <Cyl r={3.6} h={0.4} at={[0, 12.3, 0]} mat={bare("#08080a")} seg={20} />
      {sticker && <Cyl r={8} h={0.5} at={[0, 18.3, 0]} mat={bare(COLOR.white)} seg={28} />}
      <Bunch m={bare("#f1f3f5")} cast={false} of={[{ p: [x, 18.2, z], d: [5.6, 0.5, 1.5] }, { p: [x, 18.2, z], d: [1.5, 0.5, 5.6] }]} />
    </>
  );
}

/** 가변저항의 파란 몸 (바닥이 y = 0, 윗면 16) */
export function PotBody() {
  return (
    <>
      <Soft p={[0, 8, 0]} d={[46, 16, 30]} r={1.5} m={toon("#1f6fc0")} />
      <Turn seg={36} p={[0, 16, 0]} m={toon("#185a9e", { outline: false })} pts={[[14, 0], [14, 1.4], [12.8, 1.4], [12.4, 0.2], [0, 0.2]]} />
      {/* 아래 네 귀의 받침 */}
      <Bunch m={toon("#185a9e", { outline: false })} of={pair.flatMap((x) => pair.map((z) => ({ p: [x * 20, 0.2, z * 12] as Pos, d: [5, 2.4, 5] as Pos })))} />
    </>
  );
}
/** 가변저항의 흰 손잡이 (가운데가 y = 0): 둘레의 홈과 화살표 홈. 화살표는 −z 를 본다 */
export function PotDial() {
  const gear = once("pot-gear", () => {
    const n = 26, s = new THREE.Shape(Array.from({ length: n * 4 }, (_, i) => {
      const r = i % 4 < 2 ? 11 : 10.1, a = (i / (n * 4)) * Math.PI * 2;
      return new THREE.Vector2(Math.cos(a) * r, Math.sin(a) * r);
    }));
    return new THREE.ExtrudeGeometry(s, { depth: 10, bevelEnabled: true, bevelSize: 0.5, bevelThickness: 0.8, bevelSegments: 2 }).rotateX(-Math.PI / 2).translate(0, -5, 0);
  });
  const arrow = once("pot-arrow", () => {
    const s = new THREE.Shape([[-1.5, 7], [1.5, 7], [1.5, -1.5], [4.4, -1.5], [0, -8.6], [-4.4, -1.5], [-1.5, -1.5]].map(([x, y]) => new THREE.Vector2(x, -y)));
    return new THREE.ExtrudeGeometry(s, { depth: 0.6, bevelEnabled: false }).rotateX(-Math.PI / 2);
  });
  return (
    <>
      <Solid g={gear} m={toon(COLOR.white)} />
      <Solid g={arrow} p={[0, 5.5, 0]} m={bare("#3b4048")} cast={false} />
    </>
  );
}

/** 조이스틱 모듈의 아래쪽 (기판 윗면이 y = 0): 금속 틀 · 두 방향 가변저항 · 누름 스위치 */
export function StickBase() {
  const screws = pair.flatMap((x) => pair.map((z) => [x * 18.4, z * 18.4] as const));
  return (
    <>
      <Soft p={[0, 7.5, 0]} d={[42, 15, 42]} r={1.6} m={toon("#aeb4bd", { metal: 0.6, rough: 0.38 })} />
      <Cyl r={17} h={0.8} at={[0, 15.2, 0]} mat={bare("#1b1c20")} seg={36} />
      {screws.map(([x, z]) => <Cyl key={x + ":" + z} r={1.6} h={0.7} at={[x, 15.3, z]} mat={bare("#70767f", { metal: 0.6, rough: 0.4 })} seg={10} />)}
      {/* X · Y 방향 가변저항 */}
      <Soft p={[24, 7, 0]} d={[6, 13, 27]} r={1} m={toon("#2f8f6b", { outline: false })} />
      <Soft p={[0, 7, 24]} d={[27, 13, 6]} r={1} m={toon("#2f8f6b", { outline: false })} />
      <Cyl r={4} h={0.9} at={[27.2, 8, 0]} rot={[0, 0, Math.PI / 2]} mat={tin()} seg={18} />
      <Cyl r={4} h={0.9} at={[0, 8, 27.2]} rot={[Math.PI / 2, 0, 0]} mat={tin()} seg={18} />
      <Soft p={[-24, 5, 0]} d={[6, 9, 14]} r={0.8} m={toon(COLOR.plastic, { outline: false })} />
    </>
  );
}
/** 조이스틱 막대와 함께 기우는 둥근 덮개 (중심이 원점) */
export const StickSkirt = () => <Turn seg={36} m={toon(COLOR.plastic)} pts={[[15.8, 1.6], [15.4, 5], [13.4, 9], [10, 12.4], [6, 14.4], [5, 16], [5, 21], [0, 21]]} />;
/** 엄지로 미는 머리 (밑면이 y = 0): 가운데가 오목하다 */
export const StickThumb = () => <Turn seg={40} m={toon("#2b2c32", { rough: 0.9 })} pts={[[0, 0], [8, 0], [13.4, 2.2], [15.4, 5], [15.2, 7.4], [13.6, 9], [11.4, 9.2], [7, 7.6], [0, 7]]} />;

/** 키패드의 키 하나 (가운데가 y = 0) */
export const KeyCap = ({ color }: { color: string }) => <Soft p={[0, 0, 0]} d={[29, 5, 20]} r={2} m={toon(color)} />;

/** 리모컨의 몸 (바닥이 y = 0, 52 × 120): 앞(−z)에 적외선 LED */
export function RemoteBody() {
  return (
    <>
      <Soft p={[0, 5, 0]} d={[52, 10, 120]} r={4.4} m={toon("#2a2c31")} />
      <Soft p={[0, 9.7, 0]} d={[45, 1.4, 110]} r={0.65} m={toon("#393c43", { outline: false })} />
      <Cyl r={3.6} h={4} at={[0, 5.4, -60.6]} rot={[Math.PI / 2, 0, 0]} mat={bare("#5a1a24", { rough: 0.2 })} seg={20} />
      <Ball r={3.6} at={[0, 5.4, -62.4]} mat={bare("#5a1a24", { rough: 0.2 })} />
      <Box size={[10, 0.4, 1.2]} at={[0, 10.5, 49]} mat={bare("#6c727c")} cast={false} />
    </>
  );
}
/** 리모컨의 말랑한 단추 (밑면이 y = 0) */
export const RubberKey = ({ color }: { color: string }) => <Turn seg={26} m={toon(color, { rough: 0.85 })} pts={[[0, 0], [6.2, 0], [6.2, 1.4], [5.4, 2.4], [0, 2.7]]} />;

/** 인쇄 글자 여럿: [글자, x, z, 크기] */
export function Print({ w, d, y, marks, color }: { w: number; d: number; y: number; marks: [string, number, number, number][]; color: string }) {
  const at = useMemo<Pos>(() => [0, y, 0], [y]);
  return (
    <Decal w={w} d={d} at={at} px={Math.round(w * 6)} paint={(g, cw, ch) => {
      g.fillStyle = color; g.textAlign = "center"; g.textBaseline = "middle";
      for (const [text, x, z, size] of marks) {
        g.font = `700 ${Math.round((size / w) * cw)}px system-ui, sans-serif`;
        g.fillText(text, (0.5 + x / w) * cw, (0.5 + z / d) * ch);
      }
    }} />
  );
}
