import { useMemo, useRef } from "react";
import * as THREE from "three";
import type { ViewerState } from "../../../track/wiring3d/store";
import { join } from "../../../track/wiring3d/carModel";
import { once, Solid } from "../../../track/wiring3d/shapes";
import { useTick } from "../../api";
import { At, Ball, Box, Cyl, Ground, mat, Person, Slab, useOwnMat } from "../../kit";
import { gold, ink, Light, Meter, Motion, orange, out, pair, seq, Sign, type Pos } from "./kit";
import { Plant } from "../../../track/wiring3d/plants";
import { Bunch, Cut, Painted, Soft, Turn } from "./shapes";

/*
 * 41강 우주 정거장: 창밖으로 운석이 떨어지고 작은 우주선이 피한다.
 * OLED 다섯 줄을 그대로 옮긴다: "#" 칸마다 운석, "@" 칸에 우주선, "X" 칸에 부딪힌 불꽃.
 */
const LANE = 52, ROW = 23, FLOOR = 150, VIEW = -150;
const laneX = (i: number) => (i - 2) * LANE;
const rowY = (j: number) => FLOOR + (4 - j) * ROW;
const rows = (s: ViewerState) => (s.running ? s.sim?.outputs.oled ?? [] : []);
/** OLED 한 칸의 글자. 칸 사이에는 빈칸이 하나씩 있다 */
const cell = (s: ViewerState, j: number, i: number) => rows(s)[j]?.[i * 2];

const hullWhite = "#e7e9ec", panel = "#4a5a7d", trim = "#8fa0bd";

/** 울퉁불퉁한 운석. 모양은 셋 */
function rock(k: number) {
  return once("rock|" + k, () => {
    const g = new THREE.IcosahedronGeometry(10, 2), p = g.getAttribute("position"), v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      const n = v.clone().normalize();
      // 큰 굴곡 + 움푹 팬 자리 셋
      let r = 10 + 1.5 * Math.sin(n.x * 4 + k * 2) + 1.3 * Math.sin(n.y * 5 - k) + Math.sin(n.z * 6 + k * 3);
      for (const c of [[0.4, 0.5, 0.77], [-0.7, -0.1, 0.7], [0.3, -0.8, 0.5]]) r -= 2.4 * Math.max(0, 1 - n.distanceTo(new THREE.Vector3(...c)) / 0.42);
      v.copy(n.multiplyScalar(r));
      p.setXYZ(i, v.x, v.y, v.z);
    }
    g.computeVertexNormals();
    return g;
  });
}
const ROCKS = ["#a98468", "#b8876a", "#94786a"];

/** 한 칸의 운석: 켜질 때 윗줄에서 내려와 자리를 잡는다 */
function Rock({ j, i }: { j: number; i: number }) {
  const drop = useRef(0), k = (i + j) % 3;
  return (
    <Motion
      update={(g, s, dt) => {
        const on = cell(s, j, i) === "#";
        if (on && !g.visible) drop.current = j ? 1 : 0;
        g.visible = on;
        drop.current *= Math.exp(-dt / 0.06);
        g.position.set(laneX(i), rowY(j) + drop.current * ROW, VIEW);
        g.rotation.set((g.rotation.x + dt * 0.7) % 6.283, (g.rotation.y + dt * (0.5 + k * 0.3)) % 6.283, i + j);
      }}
    >
      <Solid g={rock(k)} m={mat(ROCKS[k], { rough: 0.95, flat: true })} />
    </Motion>
  );
}

/** 작은 우주선 (뱃머리가 위, 키 34) */
function Shuttle() {
  const flame = useOwnMat("#ffb347", { emissive: "#ff7a2c" }), plume = useRef<THREE.Group>(null), clock = useRef(0);
  useTick((s, dt) => {
    clock.current += dt;
    flame.emissiveIntensity = s.running ? 1.6 : 0;
    if (plume.current) plume.current.scale.y = s.running ? 0.85 + 0.25 * Math.sin(clock.current * 31) : 0.001;
  });
  return (
    <>
      <Turn pts={[[0, -13], [4.4, -13], [6.6, -7], [7, 1], [5.4, 9], [2.6, 15], [0, 17.5]]} c={hullWhite} />
      <Turn pts={[[5.5, 8.7], [5.55, 9], [2.66, 15.1], [0, 17.7]]} c={orange} />
      <Ball r={4} at={[0, 3.4, 4.4]} scale={[0.86, 1.3, 0.8]} mat={mat("#1f5873", { rough: 0.15 })} />
      {pair.map((k) => (
        <group key={k}>
          <Cut flat w={1.8} pts={[[k * 5, 2], [k * 18, -9], [k * 18, -14], [k * 5, -9]]} c={orange} />
          <Cyl r={2.5} r2={2} h={10} at={[k * 15, -10, 0]} mat={mat(trim)} seg={12} />
          <Cyl r={2.6} r2={2} h={3} at={[k * 3.2, -14, 0]} mat={mat(ink)} seg={12} />
        </group>
      ))}
      <group ref={plume} position={[0, -15, 0]}>
        {pair.map((k) => <Cyl key={k} r={0.2} r2={1.9} h={9} at={[k * 3.2, -4.5, 0]} mat={flame} seg={10} />)}
      </group>
    </>
  );
}

/** 창틀: 네모 판에 둥근 창을 뚫는다 */
function wall(w: number, y0: number, y1: number, hole: [number, number, number, number], r: number, depth: number, key: string) {
  return once("hull|" + key, () => {
    const s = new THREE.Shape([new THREE.Vector2(-w / 2, y0), new THREE.Vector2(w / 2, y0), new THREE.Vector2(w / 2, y1), new THREE.Vector2(-w / 2, y1)]);
    const [x0, h0, x1, h1] = hole, p = new THREE.Path();
    p.moveTo(x0 + r, h0);
    p.lineTo(x1 - r, h0); p.absarc(x1 - r, h0 + r, r, -Math.PI / 2, 0, false);
    p.lineTo(x1, h1 - r); p.absarc(x1 - r, h1 - r, r, 0, Math.PI / 2, false);
    p.lineTo(x0 + r, h1); p.absarc(x0 + r, h1 - r, r, Math.PI / 2, Math.PI, false);
    p.lineTo(x0, h0 + r); p.absarc(x0 + r, h0 + r, r, Math.PI, Math.PI * 1.5, false);
    s.holes.push(p);
    return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 10 });
  });
}
const WINDOW: [number, number, number, number] = [-142, 127, 142, 266];

/** 창밖: 별 · 고리 행성 · 달 */
function DeepSpace() {
  const stars = useMemo(() => once("stars", () => join(seq(150).map((i) => {
    const r = 0.8 + ((i * 7) % 5) * 0.55;
    return new THREE.OctahedronGeometry(r, 0).translate(((i * 379) % 1500) - 700, ((i * 211) % 700) + 20, -560 - ((i * 53) % 90));
  }))), []);
  const glow = useMemo(() => new THREE.MeshBasicMaterial({ color: "#fff6da", fog: false }), []);
  return (
    <>
      <mesh geometry={stars} material={glow} dispose={null} raycast={() => null} />
      <group position={[92, 268, -470]} rotation={[0.35, 0, -0.3]} scale={0.62}>
        <Ball r={74} at={[0, 0, 0]} mat={mat("#e6a15c", { rough: 1 })} />
        {([[24, 71.6, 7], [-8, 75, 5], [-34, 67.4, 9]] as const).map(([y, r, h]) => <Cyl key={y} r={r} h={h} at={[0, y, 0]} mat={mat("#cf7f4a", { rough: 1 })} seg={40} />)}
        <mesh rotation={[-Math.PI / 2, 0, 0]} material={mat("#f2d7a4", { side: THREE.DoubleSide, rough: 1 })} raycast={() => null}><ringGeometry args={[96, 132, 64]} /></mesh>
      </group>
      <Ball r={20} at={[-120, 290, -430]} mat={mat("#b9c2d6", { rough: 1, flat: true })} />
    </>
  );
}

/** 창 아래 줄 표시등: 그 줄에 운석이 가까이 오면 붉어진다 */
function LaneLamps() {
  return seq(5).map((i) => (
    <Light key={i} p={[laneX(i), 121, -108]} d={[LANE - 12, 5, 4]} color="#ff4b3a" read={(s) => (["#", "X"].some((c) => [2, 3, 4].some((j) => cell(s, j, i) === c)) ? 1 : 0)} />
  ));
}

export function SpaceStation({ read }: { read: (s: ViewerState) => string }) {
  const tilt = useRef(0), blast = useOwnMat("#ff9d3c", { emissive: "#ff5a1f" });
  const ring = mat(trim, { rough: 0.5, metal: 0.3 });
  return (
    <>
      <Ground r={1700} y={-7} color="#1a2140" />
      {/* 갑판: 금속 판과 이음새 */}
      <Box at={[0, -4, 60]} size={[760, 6, 420]} mat={mat("#56617f", { rough: 0.8 })} />
      <Bunch c="#3d4766" of={[...seq(9).map((i) => ({ p: [(i - 4) * 80, -0.8, 60] as Pos, d: [2, 1, 420] as Pos })), ...seq(5).map((i) => ({ p: [0, -0.8, i * 80 - 90] as Pos, d: [760, 1, 2] as Pos }))]} />
      {pair.map((k) => <Slab key={k} at={[k * 122, 40]} size={[5, 330]} color={gold} y={0.2} />)}
      <DeepSpace />
      {/* 정거장 벽과 창 */}
      <Solid g={wall(780, -4, 330, WINDOW, 34, 12, "wall")} p={[0, 0, -131]} m={mat(panel, { rough: 0.85 })} />
      <Solid g={wall(302, 118, 275, WINDOW, 34, 6, "rim")} p={[0, 0, -120]} m={ring} />
      <Bunch c="#3c4a6b" of={[...pair.flatMap((k) => [170, 262, 354].map((x) => ({ p: [k * x, 165, -117] as Pos, d: [6, 334, 5] as Pos }))), ...pair.flatMap((k) => [64, 208].map((y) => ({ p: [k * 262, y, -117.5] as Pos, d: [184, 5, 4] as Pos })))]} />
      {/* 벽의 둥근 해치와 손잡이 */}
      <Cyl r={34} h={6} at={[217, 136, -115]} rot={[Math.PI / 2, 0, 0]} mat={ring} seg={36} />
      <Cyl r={27} h={7} at={[217, 136, -114]} rot={[Math.PI / 2, 0, 0]} mat={mat("#6b7a9c")} seg={36} />
      <Bunch c={gold} of={[{ p: [217, 136, -109], d: [30, 4, 3] }, { p: [217, 136, -109], d: [4, 30, 3] }]} />
      <Sign p={[217, 184, -114]} w={62} h={15} text="탑승구 2" />
      <Meter p={[0, 292, -116]} read={read} w={190} h={24} />
      <LaneLamps />
      {/* 줄을 나누는 가는 선 */}
      <Bunch c="#4c6791" of={seq(4).map((i) => ({ p: [(i - 1.5) * LANE, 197, VIEW - 14] as Pos, d: [0.9, 138, 0.9] as Pos }))} />
      {seq(5).flatMap((j) => seq(5).map((i) => <Rock key={j + ":" + i} j={j} i={i} />))}
      {/* 우주선 */}
      <Motion
        update={(g, s, dt) => {
          const line = rows(s)[4] ?? "", at = line.search(/[@X]/);
          g.visible = !s.running || at < 0 || line[at] === "@";
          const goal = at < 0 ? 0 : laneX(at / 2), was = g.position.x;
          g.position.set(goal + (was - goal) * Math.exp(-dt / 0.07), rowY(4) + 1, VIEW);
          tilt.current += (Math.max(-0.5, Math.min(0.5, (was - goal) * 0.02)) - tilt.current) * Math.min(1, dt * 16);
          g.rotation.z = tilt.current;
        }}
      >
        <Shuttle />
      </Motion>
      {/* 부딪힌 자리 */}
      <Motion
        update={(g, s, _dt, t) => {
          const at = rows(s)[4]?.indexOf("X") ?? -1;
          g.visible = at >= 0;
          blast.emissiveIntensity = 1.8;
          if (at >= 0) g.position.set(laneX(at / 2), rowY(4), VIEW);
          g.scale.setScalar(1 + 0.12 * Math.sin(t * 24));
        }}
      >
        <Solid g={once("blast", () => join(seq(9).map((i) => new THREE.ConeGeometry(4, 22, 5).translate(0, 10, 0).rotateZ(i * 0.698).rotateY(((i % 3) - 1) * 0.5))))} m={blast} cast={false} />
      </Motion>
      <Motion update={(g, s) => { const v = out(s); g.visible = !!v?.screen && /END|GAME OVER/.test(v.screen); }}>
        <Sign p={[0, 208, -112]} text="다시 도전" w={120} h={28} c="#9c283b" />
      </Motion>
      {/* 우주인: 흰 우주복과 유리 헬멧 */}
      <At at={[150, 0, 4]} s={0.82} rotY={-0.5}>
        <Person look={{ shirt: hullWhite, pants: hullWhite, bag: "#aeb8c8" }} />
        <Ball r={26} at={[0, 137, 1]} mat={mat("#bfe4f2", { opacity: 0.24, rough: 0.1 })} />
        <Cyl r={22} h={6} at={[0, 115, 0]} mat={mat(orange)} />
        <Bunch c={orange} of={[...pair.map((k) => ({ p: [k * 27, 84, 0] as Pos, d: [13.4, 4, 14.4] as Pos })), ...pair.map((k) => ({ p: [k * 10, 40, 0] as Pos, d: [16.4, 4, 17.4] as Pos }))]} />
        <Painted p={[0, 95, 13.3]} w={24} h={14} paint={(g, w, h) => { g.fillStyle = "#2c3b58"; g.fillRect(0, 0, w, h); ["#55dcc5", "#ffbd3e", "#fa6379"].forEach((c, i) => { g.fillStyle = c; g.beginPath(); g.arc(w * (0.2 + i * 0.3), h / 2, h * 0.17, 0, 7); g.fill(); }); }} />
      </At>
      {/* 산소통 · 화물함 · 정거장에서 키우는 화분 */}
      {[218, 240].map((x) => (
        <At key={x} at={[x, 0, -72]}>
          <Turn pts={[[0, 0], [10, 0], [10, 62], [7, 70], [3, 73], [3, 78], [0, 78]]} c={x === 218 ? hullWhite : "#58b0a7"} />
          <Cyl r={10.4} h={3} at={[0, 46, 0]} mat={ring} />
        </At>
      ))}
      {pair.map((k) => (
        <At key={k} at={[k * 206, 0, k < 0 ? -40 : 74]} rotY={k * -0.12}>
          <Soft p={[0, 23, 0]} d={[58, 46, 46]} r={5} c={k < 0 ? "#58b0a7" : "#c9d0dc"} />
          <Bunch c="#5a6785" of={[...pair.map((x) => ({ p: [x * 18, 23, 0] as Pos, d: [5, 47, 47] as Pos })), { p: [0, 30, 23.4], d: [14, 5, 2] }]} />
        </At>
      ))}
      <At at={[-206, 46, -40]} s={0.72}><Plant kind="lettuce" /></At>
    </>
  );
}
