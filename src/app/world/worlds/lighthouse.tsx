import { useEffect, useMemo, useRef, type RefObject } from "react";
import * as THREE from "three";
import { flag, num } from "@/track/world/mission";
import { deviceKind, pinLevel } from "../../track/wiring3d/diorama/common";
import { canvasTexture, glowTexture } from "../../track/wiring3d/materials";
import { isReal, newRun, setFact, useTick, type WorldDef } from "../api";
import { Interactable } from "../interact";
import { Ball, Box, Cyl, Glow, PAL, ease, mat, useOwnMat } from "../kit";
import { ClockTower, Land, Moored, Pier, Sea, Sky, Town } from "./lighthouse/harbor";
import { missions, sec } from "./lighthouse/missions";
import { Instances, UNIT_BOX, VCOL_PAINT, hullGeo, type Inst } from "./lighthouse/parts";
import { DUSK, LAMP_UP, LANE_LEN, QUAY_Y, TOWER, callNextShip, newSignal, newWorld, readSignal, restartShip, restartSignal, sailShip, shipPose, type ShipMode, type World } from "./lighthouse/state";

/*
 * 등대 항구 (1장 LED 켜기): 바위섬 등대의 등불이 곧 LED 다.
 *   등불 밝기 = LED 핀의 값(0~1) 그대로. 켜지면 빛줄기가 뻗고 바위와 물에 빛이 번진다.
 *   먼바다에서 온 배는 등대 불빛이 보일 때만 항구로 들어온다 — 불이 오래 꺼져 있으면 멈추거나 암초 쪽으로 밀렸다가 물러난다.
 * 장면은 핀이 언제 켜지고 꺼졌는지만 잰다 (켜져 있던 시간 · 꺼져 있던 시간 · 깜빡인 횟수).
 * 밝기(lamp)와 「켜져 있다」(lit)는 따로다: 켜졌는지는 state.ts 의 Signal 하나가 정하고, 배 · 미션 · 횟수 · 값 칸이 모두 그것을 본다.
 * 수업 코드의 박자(2초 · 1초)는 장면이 아니라 미션(lighthouse/missions.ts)이 그 잰 값으로 판정한다.
 */

/** 핀을 읽어 등불 · 깜빡임 · 배를 움직이고, 미션이 볼 사실을 알린다 */
function Logic({ W, lit }: { W: World; lit: RefObject<number> }) {
  const sig = useMemo(newSignal, []);
  const seen = useRef({ run: -1 });
  const m = useRef({ running: false, pins: null as unknown, wall: performance.now() });
  useTick((s, dt, w) => {
    // pins: 장치의 핀 값 묶음. 실행을 새로 시작하면(시뮬레이션을 비우면 · 모드를 바꾸면) 새 묶음으로 바뀐다
    const k = m.current, led = deviceKind(s, "led"), pins = s.sim?.outputs.pins ?? null;
    if (newRun(w, seen.current)) {
      // 새 판: 지난 판의 횟수와 배를 처음으로 돌린다. 프로그램이 처음부터 다시 도는지(실행을 새로 시작 · 모드 바꿈),
      // 돌던 채로 판만 새로 시작했는지(다시 도전 — 이미 켜져 있는 불을 깜빡인 것으로 세지 않는다)를 가린다
      restartSignal(sig, !s.running || !k.running || pins !== k.pins);
      restartShip(W);
    }
    k.running = s.running;
    k.pins = pins;
    // 재는 시계: 가상 실행은 시뮬레이션과 같은 걸음, 실제 보드는 벽시계 (화면이 느려도 초가 맞게)
    const wall = performance.now(), step = isReal(s) ? Math.min(1, (wall - k.wall) / 1000) : dt;
    k.wall = wall;

    const level = pinLevel(s, led?.pin);
    // 멈춰 있는 동안(멈춤 · 실제 보드의 값이 끊김)에는 켜짐 · 꺼짐도 박자도 재지 않는다 — 다시 이어지면 그 자리에서 이어서 잰다
    if (s.running) readSignal(sig, level, step);
    W.t += dt;
    W.lamp = level;
    W.glow = ease(W.glow, Math.pow(level, 0.8), dt, 24);
    W.night = ease(W.night, W.dusk ? DUSK : 0, dt, 1.6);
    W.lit = THREE.MathUtils.smoothstep(W.night, 0.25, 0.6);
    lit.current = W.lit;
    sailShip(W, s.running, sig.on, level, dt, step);

    setFact(s, "lamp", level);
    setFact(s, "lit", sig.on);
    setFact(s, "blinks", sig.blinks);
    setFact(s, "onSec", sig.onSec);
    setFact(s, "offSec", sig.offSec);
    setFact(s, "phaseSec", sig.clock - sig.since);
    setFact(s, "night", W.night);
    setFact(s, "shipsIn", W.shipsIn);
    setFact(s, "ship", W.ship.mode);
    setFact(s, "shipCm", Math.round((1 - W.ship.u) * LANE_LEN));
  });
  return null;
}

/* ── 등대 ── */

const BEAM_LEN = 3400;
/** 빛줄기: 등불에서 멀어질수록 넓어지고 옅어진다 (+x 쪽으로 뻗는다) */
function beamGeo(): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(26, 340, BEAM_LEN, 20, 1, true);
  g.rotateZ(Math.PI / 2);
  g.translate(BEAM_LEN / 2, 0, 0);
  return g;
}

function Lighthouse({ W }: { W: World }) {
  const lamp = useOwnMat("#fff4d2", { emissive: "#ffd36b", glow: 0, rough: 0.35 });
  const glass = useOwnMat("#d5edf6", { emissive: "#ffd98a", glow: 0, rough: 0.15, opacity: 0.4 });
  const win = useOwnMat("#3c566d", { emissive: "#ffc96b", glow: 0, rough: 0.35 });
  const beam = useMemo(() => {
    const tex = canvasTexture(8, 128, (g, w, h) => {
      const v = g.createLinearGradient(0, 0, 0, h);
      v.addColorStop(0, "rgba(255,255,255,0.85)"); v.addColorStop(0.25, "rgba(255,255,255,0.42)"); v.addColorStop(1, "rgba(255,255,255,0)");
      g.fillStyle = v; g.fillRect(0, 0, w, h);
    });
    return { tex, geo: beamGeo(), mat: new THREE.MeshBasicMaterial({ map: tex, color: "#ffe2a0", transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }) };
  }, []);
  useEffect(() => () => { beam.tex.dispose(); beam.geo.dispose(); beam.mat.dispose(); }, [beam]);
  const light = useRef<THREE.PointLight>(null), sweep = useRef<THREE.Group>(null);
  const core = useRef(0), halo = useRef(0);
  useTick(() => {
    const g = W.glow;
    lamp.emissiveIntensity = 0.04 + g * 3.4;
    glass.emissiveIntensity = g * 1.1;
    win.emissiveIntensity = W.lit * 1.7;
    // 낮에는 하늘이 밝아 빛줄기가 묻히므로 조금 더 진하게, 번짐은 하늘이 하얗게 뜨지 않게 줄인다
    beam.mat.opacity = g * (0.4 + 0.12 * (1 - W.night));
    if (light.current) light.current.intensity = g * 2.6e6;
    if (sweep.current) {
      sweep.current.visible = g > 0.01;
      // 빛줄기는 바다 쪽을 천천히 훑는다 (렌즈가 도는 것 — 켜고 끄는 것은 오직 LED 핀이다)
      sweep.current.rotation.y = -0.22 + Math.sin(W.t * 0.4) * 0.4;
    }
    core.current = Math.min(1, g * 1.15);
    halo.current = g * (0.3 + 0.4 * W.night);
  });
  const white = mat(PAL.white, { rough: 0.75 }), red = mat(PAL.red, { rough: 0.7 }), iron = mat(PAL.dark, { rough: 0.5, metal: 0.4 }), stone = mat("#cfc6b5", { rough: 0.95, flat: true });
  // 몸통: 위로 갈수록 가늘어지는 다섯 띠 (흰색 · 빨강)
  const bands = [0, 1, 2, 3, 4].map((k) => ({ y: 60 + k * 250, r: 150 - k * 10.4, r2: 150 - (k + 1) * 10.4, m: k % 2 ? red : white }));
  const TOP = 1310;
  const posts = useMemo<Inst[]>(() => Array.from({ length: 8 }, (_, k) => {
    const a = (k / 8) * Math.PI * 2;
    return { p: [Math.cos(a) * 84, TOP + 50, Math.sin(a) * 84], s: [7, 150, 7] };
  }), []);
  return (
    <group position={TOWER}>
      <Cyl r={205} r2={185} h={64} at={[0, 30, 0]} mat={stone} seg={12} />
      {bands.map((b) => <Cyl key={b.y} r={b.r} r2={b.r2} h={250} at={[0, b.y + 125, 0]} mat={b.m} seg={18} />)}
      {/* 문 · 창 (등대지기가 있다) */}
      <Box size={[78, 150, 10]} at={[0, 136, 147]} mat={mat("#7a5236")} cast={false} />
      {[470, 800, 1110].map((y) => <Box key={y} size={[44, 70, 10]} at={[0, y, 149 - (y - 60) * 0.0416]} mat={win} cast={false} />)}
      {/* 난간이 있는 발코니 */}
      <Cyl r={152} r2={160} h={22} at={[0, TOP + 11, 0]} mat={iron} seg={18} />
      {[34, 62].map((y) => <mesh key={y} position={[0, TOP + 22 + y, 0]} rotation={[Math.PI / 2, 0, 0]} material={iron}><torusGeometry args={[154, 3.4, 5, 24]} /></mesh>)}
      {/* 등실: 유리 안에 등불 */}
      <Cyl r={96} h={30} at={[0, TOP + 37, 0]} mat={white} seg={16} />
      <Instances geo={UNIT_BOX} material={iron} items={posts} cast={false} />
      <mesh position={[0, LAMP_UP + 16, 0]} material={glass}><cylinderGeometry args={[84, 84, 150, 16, 1, true]} /></mesh>
      <Ball r={44} at={[0, LAMP_UP, 0]} mat={lamp} />
      <Cyl r={12} h={40} at={[0, LAMP_UP - 60, 0]} mat={iron} seg={8} />
      <mesh position={[0, TOP + 252, 0]} castShadow material={red}><coneGeometry args={[118, 100, 16]} /></mesh>
      <Ball r={15} at={[0, TOP + 310, 0]} mat={iron} />
      {/* 빛: 번짐 · 빛줄기 · 바위와 물에 비치는 진짜 빛 */}
      <Glow at={[0, LAMP_UP, 0]} size={520} color="#ffe9b0" power={core} />
      <Glow at={[0, LAMP_UP, 0]} size={2100} color="#ffc56a" power={halo} />
      <group ref={sweep} position={[0, LAMP_UP, 0]} visible={false}>
        {/* 바다 쪽은 길게, 뭍 쪽은 짧게 */}
        {[[0, 1], [Math.PI, 0.55]].map(([a, k]) => (
          <group key={a} rotation={[0, a, 0]} scale={k}><mesh geometry={beam.geo} material={beam.mat} rotation={[0, 0, -0.06]} raycast={() => null} /></group>
        ))}
      </group>
      <pointLight ref={light} position={[0, LAMP_UP + 30, 0]} color="#ffcf8a" intensity={0} distance={7500} decay={2} />
    </group>
  );
}

/* ── 항구로 들어오는 배 ── */

/** 만질 수 있다는 표지: 넓은 항구에서도 보이게 큰 보석 모양 */
const GEM = (
  <mesh material={mat("#ffd43b", { emissive: "#ffc21a", glow: 0.9, flat: true })} raycast={() => null}>
    <octahedronGeometry args={[40, 0]} />
  </mesh>
);

const SHIP = { L: 1300, B: 340, H: 200, draft: 66 };
const SHIP_LOOKS = [
  { side: "#2c4770", band: "#fbf9f4", accent: "#e5533d" },
  { side: "#2f6b5a", band: "#f6e7a8", accent: "#f08c2e" },
  { side: "#8c3b3b", band: "#fbf9f4", accent: "#3f86d9" },
];

/** 물살: 뱃머리에서 갈라지는 두 줄과 배 뒤로 남는 두 줄 */
function wakeGeo(): THREE.BufferGeometry {
  const v: number[] = [], y = 20;
  const strip = (x0: number, z0: number, w0: number, x1: number, z1: number, w1: number) => {
    for (const s of [1, -1]) v.push(x0, y, s * z0, x1, y, s * z1, x1, y, s * (z1 + w1), x0, y, s * z0, x1, y, s * (z1 + w1), x0, y, s * (z0 + w0));
  };
  strip(655, 6, 30, 120, 300, 70);
  strip(-640, 110, 60, -1380, 290, 16);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(v, 3));
  return g;
}

function Ship({ W }: { W: World }) {
  const hulls = useMemo(() => SHIP_LOOKS.map((l) => hullGeo(SHIP.L, SHIP.B, SHIP.H, { band: l.band, side: l.side, bottom: "#a8483a", deck: "#d8c3a0" })), []);
  const wake = useMemo(() => ({ geo: wakeGeo(), mat: new THREE.MeshBasicMaterial({ color: "#f4fbff", transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }) }), []);
  useEffect(() => () => { hulls.forEach((g) => g.dispose()); wake.geo.dispose(); wake.mat.dispose(); }, [hulls, wake]);
  const accent = useOwnMat(SHIP_LOOKS[0].accent, { rough: 0.6 });
  const cabin = useOwnMat("#3c566d", { emissive: "#ffd98a", glow: 0, rough: 0.3 });
  const signal = useOwnMat("#ffffff", { emissive: "#58e08a", glow: 1, rough: 0.4 });
  const root = useRef<THREE.Group>(null), body = useRef<THREE.Group>(null), hull = useRef<THREE.Mesh>(null);
  const halo = useMemo(() => new THREE.SpriteMaterial({ map: glowTexture(), color: "#58e08a", transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.5 }), []);
  useEffect(() => () => halo.dispose(), [halo]);
  const pose = useRef({ x: 0, z: 0, yaw: 0 }), look = useRef(-1);
  useTick(() => {
    const sh = W.ship, t = W.t, p = pose.current;
    shipPose(sh, p);
    if (root.current) { root.current.position.set(p.x, 0, p.z); root.current.rotation.y = p.yaw; root.current.scale.setScalar(Math.max(0.001, sh.size)); }
    // 길을 잃으면 더 크게 흔들린다
    const lost = sh.mode === "drift" || sh.mode === "back", sway = lost ? 2.4 : 1;
    if (body.current) {
      body.current.position.y = Math.sin(t * 1.1) * 6 * sway - SHIP.draft;
      body.current.rotation.x = Math.sin(t * 0.9 + 1) * 0.02 * sway;
      body.current.rotation.z = Math.sin(t * 0.7) * 0.008 * sway;
    }
    if (look.current !== sh.n && hull.current) {
      look.current = sh.n;
      const l = SHIP_LOOKS[sh.n % SHIP_LOOKS.length];
      hull.current.geometry = hulls[sh.n % hulls.length];
      accent.color.set(l.accent);
    }
    cabin.emissiveIntensity = W.lit * 1.8;
    // 돛대 등: 등대 불빛이 보이면 초록, 안 보이면 주황
    const sees = sh.mode === "sail" || sh.mode === "docked" || (sh.mode === "far" && sh.dark < 1.6);
    signal.emissive.set(sees ? "#58e08a" : "#ffab3d");
    halo.color.set(sees ? "#58e08a" : "#ffab3d");
    halo.opacity = 0.4 + W.night * 0.45;
    wake.mat.opacity = Math.min(1, Math.abs(sh.speed) / 230) * 0.7;
  });
  const white = mat(PAL.white, { rough: 0.6 }), iron = mat(PAL.dark, { rough: 0.5 });
  const H = SHIP.H;
  return (
    <group ref={root}>
      <Interactable hint="배 — 눌러서 다음 배를 불러요" onUse={() => callNextShip(W)} leaveOnUse beacon beaconY={SHIP.H + 520} beaconBob={16} mark={GEM}>
        <group ref={body}>
          <mesh ref={hull} geometry={hulls[0]} material={VCOL_PAINT} castShadow receiveShadow />
          {/* 뒤쪽 선실 · 조타실 · 굴뚝 */}
          <Box size={[330, 130, 236]} at={[-360, H + 65, 0]} mat={white} />
          <Box size={[230, 104, 200]} at={[-310, H + 182, 0]} mat={white} />
          <Box size={[236, 42, 206]} at={[-310, H + 194, 0]} mat={cabin} cast={false} />
          <Box size={[262, 12, 226]} at={[-310, H + 240, 0]} mat={accent} />
          <Cyl r={40} r2={36} h={118} at={[-478, H + 189, 0]} mat={accent} seg={12} />
          <Cyl r={38} h={20} at={[-478, H + 256, 0]} mat={iron} seg={12} />
          <Cyl r={7} h={230} at={[-300, H + 360, 0]} mat={iron} seg={6} />
          <Ball r={17} at={[-300, H + 482, 0]} mat={signal} />
          <sprite position={[-300, H + 482, 0]} scale={[190, 190, 1]} material={halo} raycast={() => null} />
          {/* 앞 갑판의 짐 */}
          <Box size={[200, 92, 128]} at={[20, H + 46, -70]} mat={accent} />
          <Box size={[200, 92, 128]} at={[20, H + 46, 70]} mat={mat(PAL.yellow, { rough: 0.6 })} />
          <Box size={[200, 92, 128]} at={[24, H + 138, 4]} mat={mat("#3f86d9", { rough: 0.6 })} />
          <Box size={[190, 92, 128]} at={[252, H + 54, 0]} mat={mat("#4caf6a", { rough: 0.6 })} />
          <Cyl r={12} h={44} at={[520, H + 62, 0]} mat={iron} seg={8} />
        </group>
      </Interactable>
      <mesh geometry={wake.geo} material={wake.mat} raycast={() => null} />
    </group>
  );
}

/* ── 장면 ── */

function Scene() {
  const W = useMemo(newWorld, []);
  const lit = useRef(1);
  const clock = (
    <group position={[700, QUAY_Y + 3, -1830]}>
      <Interactable hint="시계탑 — 눌러서 낮과 저녁을 바꿔요" onUse={() => { W.dusk = !W.dusk; }} leaveOnUse beacon beaconY={1040} beaconBob={16} mark={GEM}>
        <ClockTower W={W} />
      </Interactable>
    </group>
  );
  return (
    <>
      <Logic W={W} lit={lit} />
      <Sky W={W} />
      <Sea W={W} />
      <Land />
      <Town W={W} clock={clock} />
      <Pier W={W} lit={lit} />
      <Moored W={W} />
      <Lighthouse W={W} />
      <Ship W={W} />
    </>
  );
}

const SHIP_SAYS: Record<ShipMode, string> = {
  far: "먼바다에서 오는 중", wait: "불빛을 기다리는 중", sail: "항구로 들어오는 중",
  drift: "암초 쪽으로 밀리는 중", back: "뒤로 물러나는 중", docked: "부두에 닿았어요",
};

const def: WorldDef = {
  id: "lighthouse",
  title: "등대 항구",
  about: "LED 가 등대의 등불이에요. 불빛을 보고 배가 항구로 들어와요.",
  look: { sky: ["#5aa6e4", "#f8e7cc"], sun: [-0.55, 0.72, 0.5], sunColor: "#fff0d6", fog: [5600, 20000] },
  shots: [
    { id: "wide", name: "전체", pos: [-200, 1400, 5400], look: [950, 450, -100] },
    { id: "lamp", name: "등대 가까이", pos: [3700, 1500, 2300], look: [1450, 1150, -400] },
    { id: "quay", name: "부두에서", pos: [-1500, 450, -1900], look: [1050, 880, -300] },
    { id: "top", name: "하늘에서", pos: [500, 5200, 2700], look: [500, 0, -150] },
  ],
  bounds: { min: [-2600, -2000], max: [3000, 2800] },
  radius: 3600,
  Scene,
  missions,
  readings: (s) => {
    const f = s.world?.facts ?? {}, lamp = num(f, "lamp"), on = num(f, "onSec"), off = num(f, "offSec");
    const mode = typeof f.ship === "string" && f.ship in SHIP_SAYS ? (f.ship as ShipMode) : "wait";
    // 켜짐 · 꺼짐은 장면이 정한 하나(lit)를 그대로 적는다. 밝기가 끝 값이 아니면 옆에 덧붙인다
    const state = flag(f, "lit") ? "켜짐" : "꺼짐", dim = lamp > 0.03 && lamp < 0.97;
    return [
      ["등대 불 (명령)", !s.running ? "멈춤" : dim ? `${state} · 밝기 ${Math.round(lamp * 100)}%` : state],
      ["켜져 있던 시간", on > 0 ? sec(on) : "-"],
      ["꺼져 있던 시간", off > 0 ? sec(off) : "-"],
      ["깜빡인 횟수", `${num(f, "blinks")}번`],
      ["배", SHIP_SAYS[mode]],
    ];
  },
};
export default def;
