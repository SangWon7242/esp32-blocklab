import { useMemo } from "react";
import { At, Ball, Box, Cyl, PAL, mat, type PersonLook } from "../../kit";
import { Block, gold, ivory, pair, seq, teal, wood, type Pos } from "./kit";
import { Bunch, Soft, Turn, type Piece } from "./shapes";

/*
 * 방에 놓는 가구. 크기는 사람(Person)을 0.82 로 놓은 방에 맞췄다: 책상 높이 59, 의자 자리 36, 책장 높이 164.
 */
export const ROOM_SCALE = 0.82;
export const oak = "#c98f58", dark = "#8a5532";

/** 네 다리 책상 · 탁자. 윗면 높이 h */
export function Desktop({ w, d, h = 59, c = oak, leg = dark }: { w: number; d: number; h?: number; c?: string; leg?: string }) {
  return (
    <>
      <Soft p={[0, h - 3, 0]} d={[w, 6, d]} r={2.4} c={c} />
      <Bunch c={leg} of={[
        ...pair.map((z): Piece => ({ p: [0, h - 9.5, z * (d / 2 - 9)], d: [w - 24, 8, 3] })),
        ...pair.map((x): Piece => ({ p: [x * (w / 2 - 11), h - 9.5, 0], d: [3, 8, d - 18] })),
      ]} />
      {pair.flatMap((x) => pair.map((z) => <Cyl key={x + ":" + z} at={[x * (w / 2 - 11), (h - 6) / 2, z * (d / 2 - 9)]} r={2.6} r2={4.2} h={h - 6} mat={mat(leg)} />))}
    </>
  );
}

/** 등받이 의자 (앞이 +z, 자리 높이 36) */
export function Chair({ c = teal }: { c?: string }) {
  return (
    <>
      <Soft p={[0, 35, 0]} d={[36, 5, 36]} r={2.4} c={c} />
      <Soft p={[0, 61, -17]} d={[36, 24, 4.5]} r={2.2} rot={[-0.1, 0, 0]} c={c} />
      <Bunch c={dark} of={[
        ...pair.flatMap((x) => pair.map((z): Piece => ({ p: [x * 14, 16.5, z * 14], d: [3.4, 33, 3.4] }))),
        ...pair.map((x): Piece => ({ p: [x * 13, 48, -15.5], d: [3, 32, 3], rot: [-0.1, 0, 0] })),
      ]} />
    </>
  );
}

const BANDS = "#fff8e4";
/** 책 한 줄을 색깔별 묶음 into 에 담는다 (선반 윗면이 y, 등이 +z). 너비 w 를 채우고 마지막 권은 기댄다 */
function shelve(into: Record<string, Piece[]>, w: number, seed: number, y: number) {
  const colors = [teal, "#c9563f", gold, ivory, "#4d74b8", "#7a9a5b"];
  const put = (c: string, piece: Piece) => (into[c] ??= []).push(piece);
  let x = -w / 2;
  for (let i = 0; ; i++) {
    const k = (seed * 37 + i * 53) % 97, thick = 4.6 + (k % 4) * 1.1, h = 19 + (k % 5) * 1.7, c = colors[(k + i) % 6];
    if (x + thick > w / 2 - 12) return put(c, { p: [x + 5.6, y + h / 2 - 0.3, 1], d: [thick, h, 15], rot: [0, 0, 0.22] });
    // 드문드문 비워 숨을 틔운다
    if (k % 11 !== 3) {
      put(c, { p: [x + thick / 2, y + h / 2, 1], d: [thick - 0.5, h, 15] });
      if (k % 3 === 0) put(BANDS, { p: [x + thick / 2, y + h * 0.72, 8.55], d: [thick - 0.5, 1.8, 0.3] });
    }
    x += thick;
  }
}

/** 책장 (너비 w, 높이 164, 깊이 26, 뒤가 벽) */
export function Bookcase({ w = 116, seed = 1, shelves = 5 }: { w?: number; seed?: number; shelves?: number }) {
  const h = 164, gap = (h - 14) / shelves;
  const books = useMemo(() => {
    const all: Record<string, Piece[]> = {};
    seq(shelves).forEach((i) => shelve(all, w - 10, seed * 7 + i, 11.5 + i * gap));
    return Object.entries(all);
  }, [w, seed, shelves, gap]);
  return (
    <>
      <Bunch c={oak} of={[
        ...pair.map((x): Piece => ({ p: [x * (w / 2 - 2), h / 2, 0], d: [4, h, 26] })),
        { p: [0, h - 2, 0], d: [w + 5, 4, 29] },
        ...seq(shelves).map((i): Piece => ({ p: [0, 10 + i * gap, 0], d: [w - 6, 3, 25] })),
      ]} />
      <Block p={[0, h / 2, -12]} d={[w - 6, h - 6, 2]} c="#a8713f" />
      <Block p={[0, 4, 1]} d={[w - 2, 8, 24]} c={dark} />
      {books.map(([c, of]) => <Bunch key={c} c={c} of={of} />)}
    </>
  );
}

/** 펼친 책 (가운데가 원점, 읽는 사람이 -z 쪽) */
export function OpenBook({ s = 1 }: { s?: number }) {
  return (
    <group scale={s}>
      <Block p={[0, 0.6, 0]} d={[42, 1, 28]} c="#c9563f" />
      {pair.map((k) => <Soft key={k} p={[k * 10, 2.4, 0]} d={[19.5, 2.6, 26]} r={1.2} rot={[0, 0, k * 0.07]} c="#fffaf0" />)}
      <Bunch c="#b9b2a4" of={pair.flatMap((k) => seq(6).map((i): Piece => ({ p: [k * 10, 4 + 0.02, i * 3.6 - 9], d: [14 - (i === 5 ? 6 : 0), 0.3, 0.9], rot: [0, 0, k * 0.07] })))} />
    </group>
  );
}

/** 쌓아 둔 책 */
export function BookPile() {
  return <>{[[teal, 30, 5, 0.1], [gold, 27, 4, -0.18], ["#c9563f", 24, 5.5, 0.26]].map(([c, w, h, turn], i) => (
    <group key={i} position={[0, [2.5, 7, 11.8][i], 0]} rotation={[0, turn as number, 0]}>
      <Box size={[w as number, h as number, 20]} at={[0, 0, 0]} mat={mat(c as string)} />
      <Box size={[(w as number) - 1.5, (h as number) - 1.6, 20.4]} at={[1, 0, 0]} mat={mat("#fffaf0")} />
    </group>
  ))}</>;
}

/** 자리에 앉은 사람 (의자까지, 앞이 +z). Person 과 같은 몸집이고 두 손은 책상 위에 놓는다 */
export function Seated({ look = {}, chair = teal, bow = 0.2 }: { look?: PersonLook; chair?: string; bow?: number }) {
  const { shirt = PAL.blue, pants = PAL.navy, skin = PAL.skin, hair = PAL.hair, cap = null } = look;
  const mSkin = mat(skin, { rough: 0.7 });
  return (
    <>
      <At at={[0, 0, -4]} s={1 / ROOM_SCALE}><Chair c={chair} /></At>
      {pair.map((x) => (
        <group key={x}>
          <Box size={[15, 16, 46]} at={[x * 10, 54, 16]} mat={mat(pants)} />
          <Box size={[14, 44, 15]} at={[x * 10, 26, 33]} mat={mat(pants)} />
          <Box size={[16, 9, 25]} at={[x * 10, 4.5, 37]} mat={mat("#f5f1e8")} />
          <Box size={[11, 12, 42]} at={[x * 22, 87, 18]} rot={[0.14, -x * 0.3, 0]} mat={mat(shirt)} />
          <Ball r={6.6} at={[x * 15, 84, 39]} mat={mSkin} />
        </group>
      ))}
      <Box size={[42, 50, 26]} at={[0, 78, 0]} mat={mat(shirt)} />
      <group position={[0, 106, 1]} rotation={[bow, 0, 0]}>
        <Cyl r={7} h={8} at={[0, 0, 0]} mat={mSkin} seg={10} />
        <Ball r={19} at={[0, 18, 0]} mat={mSkin} />
        <mesh position={[0, 22, -2]} castShadow material={mat(hair, { rough: 0.9 })}><sphereGeometry args={[20.5, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.56]} /></mesh>
        {cap && <><Cyl r={21.5} r2={21} h={14} at={[0, 36.6, 0]} mat={mat(cap)} seg={16} /><Box size={[26, 3, 16]} at={[0, 31, 20]} mat={mat(cap)} /></>}
        {[-7, 7].map((x) => <Ball key={x} r={2.3} at={[x, 19, 17.5]} mat={mat("#2a2f36", { rough: 0.4 })} />)}
      </group>
    </>
  );
}

/** 벽에 거는 액자 */
export function Frame({ p, w, h, c }: { p: Pos; w: number; h: number; c: string }) {
  return (
    <At at={p}>
      <Box size={[w, h, 3]} at={[0, 0, 0]} mat={mat(wood)} />
      <Box size={[w - 5, h - 5, 0.6]} at={[0, 0, 1.6]} mat={mat("#fffaf0")} cast={false} />
      <Box size={[w - 15, h - 15, 0.6]} at={[0, 0, 2]} mat={mat(c)} cast={false} />
    </At>
  );
}

/** 둥근 깔개 */
export function Rug({ r, c, line = ivory, sx = 1 }: { r: number; c: string; line?: string; sx?: number }) {
  return (
    <group scale={[sx, 1, 1]}>
      <Cyl r={r} h={1.2} at={[0, 0.6, 0]} mat={mat(line)} seg={44} />
      <Cyl r={r - 5} h={1.4} at={[0, 0.7, 0]} mat={mat(c)} seg={44} />
    </group>
  );
}

/** 물이 담기는 잔 · 찻잔 (손잡이까지) */
export function Cup({ c = teal, drink = "#6e4329", saucer = true }: { c?: string; drink?: string; saucer?: boolean }) {
  return (
    <>
      {saucer && <Turn p={[0, 0, 0]} pts={[[0, 0], [6, 0], [12, 2], [12.4, 2.6], [6, 1.4], [0, 1.4]]} c={ivory} />}
      <Turn p={[0, 1.4, 0]} pts={[[0, 0], [4.5, 0], [6.6, 3], [7.8, 11], [7, 11], [6, 3.4], [0, 2]]} c={c} />
      <Cyl r={6.7} h={0.4} at={[0, 10.6, 0]} mat={mat(drink)} />
      <mesh position={[8.6, 7.4, 0]} material={mat(c)} castShadow><torusGeometry args={[3, 0.9, 8, 18]} /></mesh>
    </>
  );
}
