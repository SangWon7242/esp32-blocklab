import { useRef } from "react";
import { DoubleSide, type Group } from "three";
import { useTick } from "../../api";
import { At, Ball, Box, Car, Cyl, Label, Person, Slab, ease, mat } from "../../kit";
import { Block, Meter, Park, gold, ink, ivory, orange, out, pair, seq, teal } from "./kit";
import { Bunch, Cut, type Piece } from "./shapes";

/*
 * 18 컨테이너 부두. 모두 같은 축척이다: 컨테이너 폭 25 = 2.4m, 그래서 사람 키는 약 18, 트럭 길이는 약 76.
 */
const BOX = [62, 26, 25] as const;
const steel = mat("#8d98a3", { rough: 0.5, metal: 0.4 }), glass = mat("#27405a", { rough: 0.25 }), yellow = mat("#f6b53d", { rough: 0.6 });

/** 골이 진 컨테이너 (긴 쪽이 x, 바닥이 y = 0). 문은 +x 쪽 */
export function Container({ c }: { c: string }) {
  const [l, h, w] = BOX;
  return (
    <>
      <Box size={[l - 2, h - 2, w - 2]} at={[0, h / 2, 0]} mat={mat(c)} />
      <Bunch c={c} of={[
        // 옆면의 골
        ...pair.flatMap((z) => seq(14).map((i): Piece => ({ p: [(i - 6.5) * 4.1, h / 2, z * (w / 2 - 0.9)], d: [2, h - 4, 1.2] }))),
        // 모서리 기둥 · 테
        ...pair.flatMap((x) => pair.map((z): Piece => ({ p: [x * (l / 2 - 1), h / 2, z * (w / 2 - 1)], d: [2, h, 2] }))),
        ...[1, h - 1].flatMap((y) => pair.flatMap((k): Piece[] => [{ p: [0, y, k * (w / 2 - 1)], d: [l, 2, 2] }, { p: [k * (l / 2 - 1), y, 0], d: [2, 2, w] }])),
      ]} />
      {/* 문의 빗장 */}
      <Bunch m={steel} of={[-7, -2.4, 2.4, 7].map((z): Piece => ({ p: [l / 2 - 0.4, h / 2, z], d: [0.8, h - 5, 0.8] }))} />
    </>
  );
}

const hull = (k: number, back = -126, bow = 132): [number, number][] => [
  [-52 * k, -back], [52 * k, -back], [52 * k, -60], [46 * k, -92], [32 * k, -(bow - 18)], [0, -bow], [-32 * k, -(bow - 18)], [-46 * k, -92], [-52 * k, -60],
];

/** 화물선 (뱃머리가 +z, 갑판 높이 16) */
export function Ship() {
  const up: [number, number, number] = [-Math.PI / 2, 0, 0];
  return (
    <>
      <Cut flat p={[0, -1.5, 0]} rot={up} w={9} c="#b8412f" pts={hull(0.95, -122, 124)} />
      <Cut flat p={[0, 9, 0]} rot={up} w={12} c="#2f4f7a" pts={hull(1)} />
      <Cut flat p={[0, 15.4, 0]} rot={up} w={1.6} c={ivory} pts={hull(1.01, -127, 133.4)} />
      <Cut flat p={[0, 16.3, 0]} rot={up} w={0.6} c="#a85d43" pts={hull(0.93, -120, 124)} />
      <Label at={[52.3, 9, 20]} rotY={Math.PI / 2} w={62} h={10} text="해솔 18호" bg="#2f4f7a" fg="#ffffff" />
      {/* 뱃머리 난간 · 닻줄 감개 */}
      <Bunch m={steel} of={[...pair.map((x): Piece => ({ p: [x * 14, 19, 98], d: [7, 6, 7] })), { p: [0, 18, 98], d: [28, 2, 2] }]} />
      <Cyl r={0.9} h={24} at={[0, 28, 112]} mat={steel} seg={8} />
      {/* 짐칸 테두리: 가운데 한 칸은 비어 있다 */}
      <Bunch m={steel} of={[-33, 33].map((z): Piece => ({ p: [0, 18, z], d: [88, 3, 2] }))} />
      <Slab at={[12, 0]} size={[28, 62]} y={16.8} color={gold} />
      {/* 실린 컨테이너 */}
      {([[-31, 0, teal], [-31, 68, orange], [-3, 68, "#4d74b8"], [25, 68, "#5f9a63"]] as const).map(([x, z, c]) => (
        <At key={x + ":" + z} at={[x, 16.6, z * 0.98]} rotY={Math.PI / 2}><Container c={c} /></At>
      ))}
      {/* 선교: 창은 벽에 붙은 얇은 면 */}
      <At at={[0, 16, -88]}>
        <Box size={[88, 26, 46]} at={[0, 13, 0]} mat={mat(ivory)} />
        <Box size={[76, 20, 36]} at={[0, 36, -3]} mat={mat(ivory)} />
        <Box size={[96, 17, 26]} at={[0, 54, -3]} mat={mat("#ffffff")} />
        <Box size={[100, 2.4, 31]} at={[0, 63.6, -3]} mat={mat("#d9533e")} />
        <Bunch m={glass} of={[
          ...seq(7).map((i): Piece => ({ p: [(i - 3) * 13, 55, 10.1], d: [10.6, 8, 0.4] })),
          ...pair.flatMap((x) => [-9, 3].map((z): Piece => ({ p: [x * 48.1, 55, z], d: [0.4, 8, 9] }))),
          ...seq(5).map((i): Piece => ({ p: [(i - 2) * 14, 37, 15.1], d: [6, 6, 0.4] })),
          ...seq(6).map((i): Piece => ({ p: [(i - 2.5) * 13.6, 15, 23.1], d: [6, 6, 0.4] })),
        ]} />
        <Cyl r={8.4} r2={7} h={30} at={[0, 74, -16]} mat={mat("#d9533e")} />
        <Cyl r={7.3} h={6} at={[0, 86, -16]} mat={mat(ink)} />
        <Cyl r={1} h={26} at={[26, 77, 0]} mat={steel} seg={8} />
        <Box size={[16, 1.6, 2]} at={[26, 86, 0]} mat={steel} />
      </At>
    </>
  );
}

/** 부두 기중기: 서보 각도만큼 운전실과 팔이 함께 돈다 (0° 는 배, 180° 는 부두) */
function Crane() {
  const arm = useRef<Group>(null);
  useTick((s, dt) => {
    const angle = out(s)?.angle;
    if (arm.current && angle !== undefined) arm.current.rotation.y = ease(arm.current.rotation.y, ((angle - 90) * Math.PI) / 180, dt, 9);
  });
  // 팔: 위 한 줄 · 아래 두 줄과 그 사이를 잇는 살
  const rungs = seq(9);
  return (
    <>
      <Bunch m={yellow} of={[
        ...pair.flatMap((x) => pair.map((z): Piece => ({ p: [x * 24, 35, z * 24], d: [6, 60, 6], rot: [z * 0.1, 0, -x * 0.1] }))),
        ...pair.flatMap((k): Piece[] => [{ p: [k * 25, 24, 0], d: [4, 4, 50] }, { p: [0, 24, k * 25], d: [50, 4, 4] }]),
        { p: [0, 66, 0], d: [52, 6, 52] },
      ]} />
      <Bunch c={ink} of={pair.flatMap((x) => pair.map((z): Piece => ({ p: [x * 27, 7, z * 27], d: [12, 5, 15] })))} />
      <Cyl r={17} h={7} at={[0, 72, 0]} mat={mat(ink)} seg={30} />
      <group ref={arm} position={[0, 113, 0]}>
        {/* 기계실 · 운전실 · 균형추 */}
        <Box size={[38, 30, 44]} at={[0, -22, -8]} mat={mat("#ffffff")} />
        <Box size={[39, 5, 45]} at={[0, -9, -8]} mat={mat(orange)} />
        <Box size={[17, 23, 17]} at={[27, -22, 10]} mat={mat(orange)} />
        <Bunch m={glass} of={[{ p: [27, -19, 18.7], d: [14, 14, 0.4] }, { p: [35.7, -19, 10], d: [0.4, 14, 13] }]} />
        <Box size={[34, 20, 13]} at={[0, -20, -36]} mat={mat("#59636e")} />
        <Bunch m={yellow} of={[
          ...pair.map((x): Piece => ({ p: [x * 6, -3, 44], d: [2.6, 2.6, 132] })),
          { p: [0, 8, 40], d: [2.6, 2.6, 122] },
          ...rungs.flatMap((i): Piece[] => [
            { p: [0, -3, i * 15 - 14], d: [12, 1.6, 1.6] },
            ...pair.map((x): Piece => ({ p: [x * 3, 2.5, i * 15 - 14], d: [1.4, 13, 1.4], rot: [i % 2 ? 0.5 : -0.5, 0, x * 0.5] })),
          ]),
          // 줄을 잡는 기둥
          ...pair.map((x): Piece => ({ p: [x * 6, 15, -14], d: [2.6, 40, 2.6], rot: [0, 0, x * 0.13] })),
          { p: [0, 35, -14], d: [10, 3, 4] },
        ]} />
        <Bunch c={ink} of={[{ p: [0, 20, 40], d: [0.9, 0.9, 112], rot: [0.255, 0, 0] }, { p: [0, 11, -26], d: [0.9, 0.9, 54], rot: [-1.1, 0, 0] }]} />
        {/* 줄 · 집게 · 컨테이너 */}
        <At at={[0, 0, 106]}>
          <Box size={[13, 5, 9]} at={[0, -5.5, 0]} mat={mat(ink)} />
          <Bunch c={ink} of={pair.flatMap((x) => pair.map((z): Piece => ({ p: [x * 5, -22, z * 3], d: [0.8, 32, 0.8] })))} />
          <Box size={[54, 3.4, 9]} at={[0, -39, 0]} mat={yellow} />
          <Bunch m={yellow} of={pair.map((x): Piece => ({ p: [x * 27, -40, 0], d: [3.4, 5, 24] }))} />
          <At at={[0, -68, 0]}><Container c="#d9533e" /></At>
        </At>
      </group>
    </>
  );
}

export function Lighthouse() {
  return (
    <>
      <Ball r={52} scale={[1.3, 0.3, 1]} at={[0, -4, 0]} mat={mat("#8f938b")} />
      <Cyl r={17} r2={11} h={92} at={[0, 54, 0]} mat={mat("#ffffff")} />
      <Cyl r={15.6} r2={13.9} h={24} at={[0, 48, 0]} mat={mat("#d9533e")} />
      <Cyl r={16} h={3} at={[0, 101, 0]} mat={mat(ink)} />
      <Cyl r={8} h={15} at={[0, 110, 0]} mat={mat("#ffe39a", { emissive: "#ffd45e", glow: 0.5 })} />
      <Cyl r={12} r2={1} h={10} at={[0, 122, 0]} mat={mat("#d9533e")} />
    </>
  );
}

export function Port() {
  return (
    <>
      <Park sea />
      {/* 부두 바닥 · 테두리 · 완충재 */}
      <Block p={[100, -5, 0]} d={[276, 20, 330]} c="#a9aaa2" />
      <Block p={[-36, 5.6, 0]} d={[5, 2, 330]} c={gold} />
      {seq(7).map((i) => <Cyl key={i} r={5} h={12} at={[-40, 0, i * 46 - 138]} rot={[0, 0, Math.PI / 2]} mat={mat("#262b33", { side: DoubleSide })} seg={16} />)}
      {[-110, 110].map((z) => <Cyl key={z} r={3} r2={4.6} h={9} at={[-26, 9, z]} mat={mat(ink)} />)}
      {pair.map((k) => <Block key={k} p={[k * 27, 5.4, 0]} d={[2, 1.4, 320]} c="#6d7378" />)}
      <At at={[-118, 0, 0]}><Ship /></At>
      <Crane />
      {/* 내려놓을 자리 · 쌓인 컨테이너 */}
      <Slab at={[106, 0]} size={[33, 70]} color={gold} y={5.3} />
      <Slab at={[106, 0]} size={[28, 65]} color="#a9aaa2" y={5.6} />
      {([[92, 5, -92, teal], [122, 5, -92, orange], [152, 5, -92, "#4d74b8"], [106, 31.2, -92, gold], [138, 31.2, -92, "#5f9a63"], [192, 5, 20, "#5f9a63"], [192, 5, 88, teal], [192, 31.2, 54, orange]] as const).map(([x, y, z, c]) => (
        <At key={x + ":" + y + ":" + z} at={[x, y, z]} rotY={Math.PI / 2}><Container c={c} /></At>
      ))}
      <At at={[58, 5.2, -73]} s={0.15} rotY={-Math.PI / 2}><Car look={{ kind: "truck", color: "#4d74b8" }} /></At>
      {([[40, 51, -2.4, orange], [54, 55, -2.8, teal]] as const).map(([x, z, turn, shirt]) => (
        <At key={x} at={[x, 5, z]} s={0.12} rotY={turn}><Person look={{ shirt, cap: gold, pants: "#3d4d6b" }} /></At>
      ))}
      <At at={[170, 0, -360]}><Lighthouse /></At>
      {/* 각도 표시판 */}
      <Block p={[30, 18, 146]} d={[70, 27, 4]} c={ink} />
      <Meter p={[30, 18, 148.3]} w={64} h={22} read={(s) => { const a = out(s)?.angle; return a === undefined ? "—" : Math.round(a) + "°"; }} />
    </>
  );
}
