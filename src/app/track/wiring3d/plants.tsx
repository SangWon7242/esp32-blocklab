import type { ReactNode } from "react";
import * as THREE from "three";
import { join } from "./carModel";
import { Ball, Cyl } from "./kit";
import { noOutline } from "./materials";
import { Bunch, once, Soft, Solid, Turn, type Pos } from "./shapes";

/*
 * 화분 · 텃밭의 식물. 현장 모형과 체험 월드가 함께 쓴다. 화분 하나의 키는 95 ~ 125 로, 사람(150)의 허리에서 가슴쯤이다.
 * 잎은 모두 한 장의 띠(blade)를 휘어 만들고, 같은 색 잎은 한 덩어리로 묶는다.
 */
const seq = (n: number) => Array.from({ length: n }, (_, i) => i);
const pair = [-1, 1];
const mats = new Map<string, THREE.MeshStandardMaterial>();
function mat(color: string, { rough = 0.82, flat = false, side = THREE.FrontSide }: { rough?: number; flat?: boolean; side?: THREE.Side } = {}) {
  const key = `${color}|${rough}|${flat}|${side}`;
  let m = mats.get(key);
  if (!m) mats.set(key, (m = noOutline(new THREE.MeshStandardMaterial({ color, roughness: rough, flatShading: flat, side }))));
  return m;
}
const At = ({ at, s = 1, rotY = 0, children }: { at: Pos; s?: number; rotY?: number; children: ReactNode }) => <group position={at} rotation={[0, rotY, 0]} scale={s}>{children}</group>;

export type PlantKind = "rubber" | "snake" | "monstera" | "fern" | "tomato" | "tulip" | "lavender" | "olive" | "cactus" | "sunflower" | "lettuce";

/** 잎 한 장: at 에서 yaw 쪽으로, 곧게 선 각도 lean[0] 에서 시작해 lean[1] 까지 휜다 (0 = 위, π/2 = 옆) */
type Leaf = { at: Pos; yaw: number; l: number; w: number; lean: [number, number]; notch?: boolean; blunt?: boolean };
function blade({ at, yaw, l, w, lean, notch = false, blunt = false }: Leaf): THREE.BufferGeometry {
  const n = notch ? 14 : 6, pos: number[] = [], rows: THREE.Vector3[][] = [];
  const out = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw)), side = new THREE.Vector3(out.z, 0, -out.x), c = new THREE.Vector3(...at);
  for (let i = 0; i <= n; i++) {
    const t = i / n, a = lean[0] + (lean[1] - lean[0]) * t;
    // 가운데가 넓고 끝이 뾰족한 잎. blunt 는 밑동부터 넓다
    let half = (w / 2) * (blunt ? Math.min(1, (1 - t) * 2.4) : Math.sin(Math.PI * Math.pow(t, 0.72)));
    if (notch && i % 2 && i < n - 1) half *= 0.5;
    const fold = out.clone().multiplyScalar(-Math.cos(a)).add(new THREE.Vector3(0, Math.sin(a), 0)).multiplyScalar(half * 0.24);
    rows.push([c.clone().addScaledVector(side, -half).add(fold), c.clone(), c.clone().addScaledVector(side, half).add(fold)]);
    c.addScaledVector(out, (Math.sin(a) * l) / n).add(new THREE.Vector3(0, (Math.cos(a) * l) / n, 0));
  }
  const tri = (...v: THREE.Vector3[]) => v.forEach((q) => pos.push(q.x, q.y, q.z));
  for (let i = 0; i < n; i++)
    for (let k = 0; k < 2; k++) {
      const [a, b, d, e] = [rows[i][k], rows[i][k + 1], rows[i + 1][k], rows[i + 1][k + 1]];
      tri(a, b, e);
      tri(a, e, d);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}
const leafMat = (c: string) => mat(c, { rough: 0.75, side: THREE.DoubleSide });
/** 같은 색 잎 묶음. name 은 모양의 이름 (한 번만 만든다) */
function Leaves({ name, c, of }: { name: string; c: string; of: () => Leaf[] }) {
  return <Solid g={once("leaves|" + name, () => join(of().map(blade)))} m={leafMat(c)} />;
}
/** 정해진 흔들림 -1 ~ 1 (볼 때마다 같은 모양) */
const vary = (i: number, k = 1) => Math.sin(i * 12.9898 * k + k * 4.1);
const GOLDEN = 2.39996;
const soil = "#5a4030";

/** 화분: clay 토분 · round 둥근 도자기 · tall 곧은 도자기. 흙의 높이 36 */
function Vase({ kind = "clay", c }: { kind?: "clay" | "round" | "tall"; c?: string }) {
  const pts: Record<string, [number, number][]> = {
    clay: [[0, 0], [15.5, 0], [21, 31], [24, 31], [24.4, 40], [21.4, 40], [20.6, 34], [0, 34]],
    round: [[0, 0], [13, 0], [22, 9], [25, 21], [22.4, 34], [20, 39], [18, 39], [19.6, 33], [0, 33]],
    tall: [[0, 0], [18.6, 0], [20, 1.4], [21.6, 39], [20.6, 40], [19, 39], [18.4, 33], [0, 33]],
  };
  return (
    <>
      <Turn pts={pts[kind]} m={mat(c ?? "#cf7148")} />
      <Cyl r={kind === "clay" ? 21 : 19} h={1.4} at={[0, 35.6, 0]} mat={mat(soil, { rough: 1 })} />
      {kind !== "round" && <Turn pts={[[0, 0], [22, 0], [25, 3.4], [23.6, 3.4], [21, 1.6], [0, 1.6]]} m={mat(c ?? "#b9603b")} />}
    </>
  );
}

const TULIPS: [number, number, number, string][] = [[0, 0, 44, "#e8553a"], [10, 5, 36, "#ffbd3e"], [-10, 6, 38, "#f28bb0"], [7, -10, 40, "#f28bb0"], [-8, -9, 34, "#ffbd3e"], [-1, 12, 31, "#e8553a"]];
/** 화분 없이 흙(y = 0)에서 자란 모습 */
export function Sprout({ kind }: { kind: PlantKind }) {
  const stem = mat("#6f8f43"), bark = mat("#7d5a3c", { rough: 0.95 });
  switch (kind) {
    case "rubber":
      return (
        <>
          <Cyl r={2} r2={1.2} h={78} at={[0, 38, 0]} mat={bark} seg={8} />
          <Leaves name="rubber-a" c="#2f7a4f" of={() => seq(9).map((i) => ({ at: [0, 13 + i * 7.6, 0], yaw: i * GOLDEN, l: 36 - i * 1.3, w: 19, lean: [0.55, 1.75] }))} />
          <Leaves name="rubber-b" c="#57a05c" of={() => seq(4).map((i) => ({ at: [0, 70 + i * 3, 0], yaw: i * GOLDEN + 1, l: 27 - i * 3, w: 13, lean: [0.12, 0.9] }))} />
        </>
      );
    case "snake":
      return (
        <>
          <Leaves name="snake-a" c="#3f7d52" of={() => seq(9).map((i) => ({ at: [vary(i) * 9, 0, vary(i, 2) * 9], yaw: i * GOLDEN, l: 52 + 13 * vary(i, 3), w: 11, lean: [0.06, 0.24], blunt: true }))} />
          <Leaves name="snake-b" c="#c8cf72" of={() => seq(6).map((i) => ({ at: [vary(i, 4) * 10, 0, vary(i, 5) * 10], yaw: i * GOLDEN + 0.8, l: 43 + 12 * vary(i, 2), w: 9, lean: [0.1, 0.36], blunt: true }))} />
        </>
      );
    case "monstera":
      return (
        <>
          <Leaves name="monstera-stem" c="#6f8f43" of={() => seq(8).map((i) => ({ at: [0, 0, 0], yaw: i * GOLDEN, l: 34 + (i % 4) * 9, w: 3, lean: [0.1, 0.55], blunt: true }))} />
          <Leaves name="monstera" c="#2f8a55" of={() => seq(8).map((i) => {
            // 줄기 끝: 곧게 0.1 에서 0.55 까지 휜 자리
            const l = 34 + (i % 4) * 9, yaw = i * GOLDEN, a = 0.32;
            return { at: [Math.sin(yaw) * l * Math.sin(a), l * Math.cos(a) - 1, Math.cos(yaw) * l * Math.sin(a)], yaw, l: 33, w: 38, lean: [0.9, 2], notch: true };
          })} />
        </>
      );
    case "fern":
      return (
        <>
          <Leaves name="fern-a" c="#4f9a4e" of={() => seq(13).map((i) => ({ at: [0, 0, 0], yaw: i * GOLDEN, l: 56 + 9 * vary(i), w: 15, lean: [0.2, 2.15], notch: true }))} />
          <Leaves name="fern-b" c="#86bd5a" of={() => seq(8).map((i) => ({ at: [0, 0, 0], yaw: i * GOLDEN + 0.5, l: 47 + 7 * vary(i, 2), w: 12, lean: [0.05, 1.25], notch: true }))} />
        </>
      );
    case "tomato":
      return (
        <>
          <Bunch m={mat("#c79a62")} of={[...pair.map((k) => ({ p: [k * 11, 42, 0] as Pos, d: [2, 84, 2] as Pos })), ...[24, 48, 72].map((y) => ({ p: [0, y, 0] as Pos, d: [24, 1.6, 1.6] as Pos }))]} />
          <Cyl r={1.6} r2={1} h={76} at={[0, 38, 2]} mat={stem} seg={8} />
          <Leaves name="tomato" c="#4a9148" of={() => seq(17).map((i) => ({ at: [0, 9 + i * 4.2, 2], yaw: i * GOLDEN, l: 27 - i * 0.6, w: 15, lean: [0.8, 1.9], notch: true }))} />
          {([[13, 25, 9, "#d9402c"], [18, 20, 4, "#d9402c"], [-13, 33, 10, "#e2542f"], [-8, 27, 14, "#d9402c"], [8, 47, 13, "#ef9a3a"], [13, 53, 8, "#d9402c"], [-11, 58, 11, "#8db64c"]] as const).map(([x, y, z, c]) => <Ball key={y} r={5} scale={[1, 0.88, 1]} at={[x, y, z]} mat={mat(c, { rough: 0.35 })} />)}
        </>
      );
    case "tulip":
      return (
        <>
          <Leaves name="tulip" c="#5d9f56" of={() => TULIPS.flatMap(([x, z, h], i) => [0, 1].map((k): Leaf => ({ at: [x, 0, z], yaw: i * 1.7 + k * 2.8, l: h * 0.78, w: 7, lean: [0.12, 0.75] })))} />
          {TULIPS.map(([x, z, h, c]) => (
            <At key={x} at={[x, 0, z]}>
              <Cyl r={0.9} h={h} at={[0, h / 2, 0]} mat={stem} seg={7} />
              <Turn p={[0, h - 1, 0]} seg={6} pts={[[0, 0], [4, 1], [6.4, 5], [6, 10], [4.4, 14], [3.4, 11], [0, 5]]} m={mat(c, { flat: true, side: THREE.DoubleSide })} />
            </At>
          ))}
        </>
      );
    case "lavender":
      return (
        <>
          <Leaves name="lavender-leaf" c="#8fae7e" of={() => seq(26).map((i) => ({ at: [vary(i) * 8, 0, vary(i, 2) * 8], yaw: i * GOLDEN, l: 27 + 6 * vary(i, 3), w: 3.4, lean: [0.1, 0.7] }))} />
          <Leaves name="lavender-stem" c="#8fae7e" of={() => seq(17).map((i) => ({ at: [vary(i, 4) * 6, 0, vary(i, 5) * 6], yaw: i * GOLDEN, l: 44 + 6 * vary(i, 3), w: 1.6, lean: [0.06, 0.42], blunt: true }))} />
          <Leaves name="lavender" c="#8c6fc4" of={() => seq(17).flatMap((i) => {
            const l = 40 + 6 * vary(i, 3), yaw = i * GOLDEN, a = 0.22;
            const at: Pos = [vary(i, 4) * 6 + Math.sin(yaw) * l * Math.sin(a), l * Math.cos(a), vary(i, 5) * 6 + Math.cos(yaw) * l * Math.sin(a)];
            return [0, 1.57].map((k): Leaf => ({ at, yaw: yaw + k, l: 16, w: 6.4, lean: [0.24, 0.42], notch: true }));
          })} />
        </>
      );
    case "olive":
      return (
        <>
          <Cyl r={2.8} r2={1.8} h={40} at={[0, 20, 0]} mat={bark} seg={8} />
          {pair.map((k) => <Cyl key={k} r={1.4} r2={0.8} h={26} at={[k * 6, 47, k * 2]} rot={[0, 0, -k * 0.5]} mat={bark} seg={7} />)}
          {([["#6d9568", 0], ["#94b387", 1]] as const).map(([c, k]) => (
            <Leaves key={c} name={"olive-" + k} c={c} of={() => seq(80).map((i) => {
              const y = 1 - (2 * (i + 0.5)) / 80, r = Math.sqrt(1 - y * y), yaw = i * GOLDEN + k;
              const size = 0.72 + 0.28 * Math.abs(vary(i, 3 + k));
              return { at: [Math.sin(yaw) * r * 23 * size, 62 + y * 21 * size, Math.cos(yaw) * r * 23 * size], yaw, l: 14, w: 6, lean: [0.5 + k * 0.3 - y * 0.4, 1.3 - y * 0.5] };
            })} />
          ))}
        </>
      );
    case "cactus": {
      const skin = mat("#4c9463", { flat: true, rough: 0.85 });
      const column = (r: number, h: number): [number, number][] => [[r * 0.7, 0], [r, h * 0.2], [r, h * 0.8], [r * 0.72, h * 0.95], [0, h]];
      return (
        <>
          <Turn seg={11} pts={column(11, 62)} m={skin} />
          {([[1, 22, 25], [-1, 32, 19]] as const).map(([k, y, h]) => (
            <group key={k}>
              <Cyl r={5} h={13} at={[k * 14, y, 0]} rot={[0, 0, Math.PI / 2]} mat={skin} seg={9} />
              <Turn seg={9} p={[k * 20, y - 4, 0]} pts={column(6, h)} m={skin} />
            </group>
          ))}
          <Leaves name="cactus-flower" c="#ef6f92" of={() => seq(7).map((i) => ({ at: [0, 60, 0], yaw: i * 0.9, l: 10, w: 6, lean: [0.3, 1.2] }))} />
        </>
      );
    }
    case "sunflower":
      return (
        <>
          <Cyl r={1.8} r2={1.3} h={82} at={[0, 41, 0]} mat={stem} seg={8} />
          <Leaves name="sunflower-leaf" c="#4f9550" of={() => seq(7).map((i) => ({ at: [0, 13 + i * 9, 0], yaw: i * GOLDEN + 0.4, l: 28 - i, w: 18, lean: [0.7, 1.9] }))} />
          <group position={[0, 83, 2]} rotation={[1.25, 0, 0]}>
            <Leaves name="sunflower" c="#ffc02e" of={() => seq(30).map((i) => ({ at: [Math.sin(i * 0.4189) * 8, i % 2 ? 0.8 : 0, Math.cos(i * 0.4189) * 8], yaw: i * 0.4189, l: 13, w: 5.4, lean: [1.35, 1.6] }))} />
            <Turn pts={[[0, -3], [9, -1], [10, 1], [8, 3], [0, 3.6]]} m={mat("#6b4328")} />
          </group>
        </>
      );
    case "lettuce":
      return (
        <>
          <Leaves name="lettuce-a" c="#7fb84f" of={() => seq(11).map((i) => ({ at: [0, 0, 0], yaw: i * GOLDEN, l: 17, w: 14, lean: [0.7, 1.5], notch: true }))} />
          <Leaves name="lettuce-b" c="#a9d268" of={() => seq(7).map((i) => ({ at: [0, 1, 0], yaw: i * GOLDEN + 0.6, l: 13, w: 11, lean: [0.15, 0.85], notch: true }))} />
        </>
      );
  }
}

const POTS: Record<PlantKind, { kind?: "clay" | "round" | "tall"; c?: string }> = {
  rubber: { kind: "tall", c: "#f2ead8" }, snake: { kind: "round", c: "#e9b44c" }, monstera: { kind: "tall", c: "#39797e" }, fern: { kind: "round", c: "#d9d2c3" },
  tomato: {}, tulip: { kind: "round", c: "#5b8fb5" }, lavender: {}, olive: { kind: "tall", c: "#c9c3b6" }, cactus: { kind: "clay", c: "#dc8a5c" }, sunflower: {}, lettuce: {},
};
/** 화분에 심은 식물 */
export function Plant({ kind = "rubber" }: { kind?: PlantKind }) {
  return (
    <>
      <Vase {...POTS[kind]} />
      <At at={[0, 34, 0]}><Sprout kind={kind} /></At>
    </>
  );
}

/** 텃밭 상자 (너비 w · 깊이 d, 흙 높이 21). crops: [가운데에서 x, z, 식물, 크기] */
export function Bed({ w, d, crops }: { w: number; d: number; crops: [number, number, PlantKind, number][] }) {
  return (
    <>
      <Bunch m={mat("#b07c4a")} of={[...[7, 18].flatMap((y) => pair.flatMap((k) => [{ p: [0, y, (k * d) / 2] as Pos, d: [w, 9.6, 3.4] as Pos }, { p: [(k * w) / 2, y, 0] as Pos, d: [3.4, 9.6, d] as Pos }]))]} />
      <Bunch m={mat("#855a35")} of={pair.flatMap((x) => pair.map((z) => ({ p: [x * (w / 2 - 1), 12, z * (d / 2 - 1)] as Pos, d: [6, 25, 6] as Pos })))} />
      <Soft p={[0, 13, 0]} d={[w - 3, 17, d - 3]} r={1.4} m={mat(soil, { rough: 1 })} />
      {crops.map(([x, z, kind, s]) => <At key={x + ":" + z} at={[x, 20.6, z]} s={s} rotY={x + z}><Sprout kind={kind} /></At>)}
    </>
  );
}
