import * as THREE from "three";
import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { useStore } from "zustand";
import type { Device } from "@/track/sim/circuit";
import { CARDS, type Inputs } from "@/track/sim/engine";
import { flag, num, type Mission, type MissionStatus, type Observation } from "@/track/world/mission";
import { buzzing, deviceKind, pinLevel, simOut } from "../../track/wiring3d/diorama/common";
import type { ViewerState } from "../../track/wiring3d/store";
import { isReal, newRun, setFact, setInput, UNMEASURED, unmeasured, useTick, useWorldApi, type WorldDef } from "../api";
import { Interactable } from "../interact";
import { Box, Car, Cloud, Cyl, Glow, Ground, Label, PAL, Person, ease, mat, useOwnMat, type CarLook, type Gait } from "../kit";
import { bakedMaterial, Builder } from "./parkingGate/build";
import {
  CAR, FRONT_MAX, GATE, GATE_ZONE, IDLE_MAX, IR_AWAY, LANE, LOT, ROAD, SENSOR, SERVO, SHADE_R, STOP_FRONT, SUN,
  closeAfter, frontOfCm, frontZOf, makePath, needUp, poseAt, sOfFront, senseEnter, senseFreed, sensorCm, toward, upOf,
  type CloseMemo, type Path, type Pose, type Sense,
} from "./parkingGate/logic";
import { BOOTH, ISLAND, Town } from "./parkingGate/town";

/*
 * 우리 집 주차 차단기 (자율 프로젝트: 서보 + 초음파 · 장애물 감지 · 카드 · 버튼 · 터치).
 * 큰길에는 차들이 지나다니고, 주민 차가 진입로로 꺾어 들어와 정지선에 선다. 차단기 팔은 서보 각도만 보고 움직인다 —
 * 팔이 충분히 올라가야 차가 지나가 주차하고, 지나가는 중에 팔이 내려오면 부딪힌다.
 * 차를 알아채는 길은 배선에 있는 부품만 쓴다 (초음파: 차까지 거리 · 장애물 감지: 센서 앞 · 카드: 운전자 카드 · 버튼 · 터치: 경비실 단추).
 *
 * 큰길의 차 · 걷는 사람 · 구름은 배경이라 늘 움직인다. 주민 차(미션에 드는 차)는 실행 중일 때만 움직이고,
 * 새 판이 시작되면 지난 판의 차와 기록(들어간 차 · 부딪힌 횟수 · 기다린 시간)을 처음으로 돌린다.
 */

type Kind = Device["kind"];
type Of<K extends Kind> = Extract<Device, { kind: K }>;
const DRIVES: Kind[] = ["ultrasonic", "obstacle", "rfid", "button", "touch"];

/** 미션 글이 말할 부품: 배선에 있는 것만 (장면이 그려질 때 정해진다) */
type PartKey = "sonic" | "ir" | "card" | "button" | "touch";
const PART_KIND: [Kind, PartKey][] = [["ultrasonic", "sonic"], ["obstacle", "ir"], ["rfid", "card"], ["button", "button"], ["touch", "touch"]];
let parts: PartKey[] = ["sonic"];
/** 사실로 알릴 부품 이름 (부품이 바뀔 때만 다시 잇는다) */
let partsKey = "sonic";
const partsOf = (devices: readonly Device[]): PartKey[] => {
  const k = new Set(devices.map((d) => d.kind)), list = PART_KIND.filter(([kind]) => k.has(kind)).map(([, key]) => key);
  return list.length ? list : ["sonic"];
};

/* ── 세상의 상태 (매 화면 그 자리에서 고친다) ── */

type ResState = "away" | "come" | "jolt" | "back" | "in" | "parked";
type Res = { s: number; v: number; state: ResState; path: Path; t: number };
type Lane = { x: number; v: number; lane: 0 | 1; cruise: number };
/** 단추: 누르고 있는지 · 짧게 눌러도 눌린 채로 남는 시간 · 손을 뗀 때 */
type Press = { held: boolean; t: number; up: number };
/** 배선에 있는 부품 (장치 목록이 바뀔 때만 다시 찾는다) */
type Devs = { list: readonly Device[] | null; servo?: Of<"servo">; sonic?: Of<"ultrasonic">; ir?: Of<"obstacle">; rfid?: Of<"rfid">; button?: Of<"button">; touch?: Of<"touch"> };
type World = {
  res: Res[]; cur: number; traffic: Lane[];
  /** 팔이 올라간 정도: 서보를 따라가는 값 · 화면에 보이는 값 (차에 얹히면 더 못 내려간다) */
  arm: number; armShow: number;
  passed: number; bumped: number; waitSec: number; openIdle: number;
  /** 지금 들어오는 차의 앞머리 z (진입로에 없으면 null) */
  front: number | null;
  spawnT: number; wasRunning: boolean;
  /** 실행 중인지 · 실제 보드 모드인지 (손으로 옮길 수 있는지 볼 때 쓴다) */
  live: boolean; real: boolean;
  /** 실제 보드에서 거리 · 장애물 센서가 차 자리를 정할 때의 상태 */
  sense: Sense;
  dev: Devs;
  drag: { on: boolean; off: number | null; rest: number; last: number };
  pitch: number; pitchV: number; spark: number;
  card: { which: 0 | 1; t: number; at: boolean };
  press: { button: Press; touch: Press };
  /** 가상 센서에 세상을 알리는 함수 (매 화면 새로 만들지 않는다) */
  feed: (i: Inputs) => void;
};

const RES_LOOK: CarLook[] = [{ color: PAL.blue }, { color: PAL.yellow }, { color: "#49b89a" }, { color: "#f4f1ea" }];
const TRAFFIC: { lane: 0 | 1; x: number; cruise: number; look: CarLook }[] = [
  { lane: 0, x: -500, cruise: 470, look: { color: PAL.red } },
  { lane: 0, x: -2900, cruise: 450, look: { color: PAL.white, kind: "van" } },
  { lane: 1, x: -2600, cruise: 480, look: { color: PAL.orange, roofBox: PAL.navy } },
  { lane: 1, x: 300, cruise: 440, look: { color: PAL.navy, kind: "truck" } },
  { lane: 1, x: 2700, cruise: 460, look: { color: "#8e6bbf" } },
];
const PARKED: { x: number; look: CarLook; out?: boolean }[] = [{ x: LOT.parked[0], look: { color: "#8b95a1" } }, { x: LOT.parked[1], look: { color: "#b5533c" }, out: true }];

const CRUISE = 520, TURN_V = 170, GATE_V = 235, LOT_V = 210;
/** 새 판의 첫 차 · 센서를 따르는 차가 큰길에 나타나는 자리: 꺾는 곳에서 이만큼 앞 (금방 진입로에 닿는다) */
const SOON = 900;
/** 운전자가 출발하는 팔 높이: 지붕이 닿지 않는 높이(needUp 의 가장 큰 값 ≈ 0.41)보다 조금 더 올라갔을 때 */
const GO_UP = 0.47;
const CARD_HOLD = { go: 0.25, stay: 0.9, back: 0.25 } as const;
/** 짧게 누른 단추(E 키 · 톡 누르기)가 눌린 채로 남는 시간. 길게 누르면 뗀 순간 바로 떨어진다 */
const TAP_SEC = 0.35;
/** 실제 보드 모드에서 가상 조작 대신 적는 안내 */
const LOCKED = "지금은 실제 보드가 값을 정해요. 실물 센서 앞에서 직접 해 봐요.";

const pressed = (p: Press) => p.held || p.t > 0;

/** 가상 센서에 세상을 알린다: 차까지 거리 · 센서 앞의 차 · 댄 카드 · 누른 단추 */
function feedInputs(w: World, i: Inputs) {
  const d = w.dev;
  if (d.sonic) i.distance[d.sonic.part] = Math.round(Math.min(400, sensorCm(w.front, SENSOR.sonicZ, SENSOR.sonicGap)) * 10) / 10;
  if (d.ir) i.obstacle[d.ir.part] = sensorCm(w.front, SENSOR.irZ, SENSOR.irGap) < 10;
  if (d.rfid) i.card = w.card.at ? (w.card.which === 0 ? CARDS.known : CARDS.unknown) : null;
  if (d.button) i.pressed[d.button.part] = pressed(w.press.button);
  if (d.touch) i.pressed[d.touch.part] = pressed(w.press.touch);
}

function makeWorld(): World {
  const w: World = {
    res: LOT.slots.map((x): Res => ({ s: 0, v: 0, state: "away", path: makePath(x), t: 0 })),
    cur: 0, traffic: TRAFFIC.map((t) => ({ x: t.x, v: t.cruise, lane: t.lane, cruise: t.cruise })),
    arm: 0, armShow: 0, passed: 0, bumped: 0, waitSec: 0, openIdle: 0, front: null, spawnT: 0, wasRunning: false,
    live: false, real: false, sense: { enter: false, hold: false, from: 0 }, dev: { list: null },
    drag: { on: false, off: null, rest: 0, last: 0 }, pitch: 0, pitchV: 0, spark: 0,
    card: { which: 0, t: 0, at: false }, press: { button: { held: false, t: 0, up: 0 }, touch: { held: false, t: 0, up: 0 } },
    feed: (i) => feedInputs(w, i),
  };
  return w;
}

/** 새 판: 주민 차를 모두 거두고(첫 차는 실행이 시작되면 큰길에 나타난다) 기록을 0 으로 돌린다. 큰길의 차와 팔은 그대로 둔다 */
function resetRun(w: World) {
  for (const r of w.res) { r.s = 0; r.v = 0; r.state = "away"; r.t = 0; }
  w.cur = 0;
  w.passed = 0; w.bumped = 0; w.waitSec = 0; w.openIdle = 0;
  w.front = null; w.spawnT = 0;
  w.sense.enter = false; w.sense.hold = false; w.sense.from = 0;
  w.drag.on = false; w.drag.off = null; w.drag.rest = 0; w.drag.last = 0;
  w.pitch = 0; w.pitchV = 0; w.spark = 0;
  w.card.t = 0; w.card.at = false;
  w.press.button.t = 0; w.press.touch.t = 0;
}

function devsOf(w: World, s: ViewerState): Devs {
  const d = w.dev;
  if (d.list !== s.devices) {
    d.list = s.devices;
    d.servo = deviceKind(s, "servo"); d.sonic = deviceKind(s, "ultrasonic"); d.ir = deviceKind(s, "obstacle");
    d.rfid = deviceKind(s, "rfid"); d.button = deviceKind(s, "button"); d.touch = deviceKind(s, "touch");
  }
  return d;
}

const follow = (gap: number, cruise: number) => Math.max(0, Math.min(cruise, (gap - 230) * 1.2));
const wrap = (v: number, m: number) => ((v % m) + m) % m;
const pose: Pose = { x: 0, z: 0, h: 0 };

/** 큰길 먼 쪽 차로의 x0 둘레가 비었는지 (주민 차가 나타날 자리) */
function roadClear(w: World, x0: number): boolean {
  for (const o of w.traffic) if (o.lane === 0 && o.x >= x0 - 900 && o.x <= x0 + 1000) return false;
  return true;
}

/** k 번째 주민 차가 큰길의 s0 자리에 나타난다. 자리가 비어 있지 않으면 false (다음 화면에 다시 본다) */
function spawn(w: World, k: number, s0: number): boolean {
  const n = w.res[k];
  if (!roadClear(w, poseAt(n.path, s0, pose).x)) return false;
  w.cur = k;
  n.s = s0; n.v = CRUISE; n.state = "come"; n.t = 0;
  w.sense.enter = false;
  w.drag.on = false; w.drag.off = null; w.drag.rest = 0; w.drag.last = s0;
  return true;
}

/** 주민 차를 한 화면만큼 움직인다 (실행 중일 때만 부른다): 다가오기 · 부딪힘 · 지나감 · 주차 · 다음 차 */
function stepCars(w: World, dt: number, go: boolean, realFront: number | null, rx: number) {
  const r = w.res[w.cur], p = r.path, s0 = r.s;
  const committed = r.s > p.sArm + 0.5;
  if (r.state === "come") {
    const onLane = r.s >= p.sC - 1 && !committed;
    if (onLane && !w.real && (w.drag.on || w.drag.rest > 0)) {
      // 손으로 옮기는 중 (자리는 끌기가 정했다)
      if (!w.drag.on) w.drag.rest = go ? 0 : w.drag.rest - dt;
      r.v = THREE.MathUtils.clamp((r.s - w.drag.last) / Math.max(dt, 1e-3), -600, 600);
    } else if (onLane && realFront !== null && !senseEnter(w.sense, realFront, go)) {
      // 실제 보드: 차는 실물 센서가 본 자리에 선다. 팔이 올라가 있어도 차단기 앞에 와 있지 않으면 들어가지 않는다
      r.s = toward(r.s, sOfFront(p, realFront), 520 * dt);
      r.v = (r.s - s0) / Math.max(dt, 1e-3);
    } else {
      let vmax = r.s >= p.sC ? GATE_V : r.s >= p.sB ? TURN_V : Math.sqrt(TURN_V ** 2 + 2 * 220 * (p.sB - r.s));
      if (r.s < p.sB) {
        let gap = Infinity;
        for (const o of w.traffic) if (o.lane === 0 && o.x < rx) gap = Math.min(gap, rx - o.x - CAR.len);
        vmax = Math.min(vmax, CRUISE, follow(gap, CRUISE));
      }
      let limit = Infinity;
      if (!committed && !go) {
        // 팔이 내려와 있으면 정지선에 선다. 이미 정지선을 넘었으면 그 자리에 선다 (팔 앞을 넘지 않는다)
        const past = r.s > p.sStop + 0.5;
        limit = past ? p.sArm : p.sStop;
        vmax = past ? 0 : Math.min(vmax, Math.sqrt(2 * 240 * Math.max(0, p.sStop - r.s)));
      }
      r.v = toward(Math.max(0, r.v), vmax, (vmax > r.v ? 280 : 700) * dt);
      r.s = Math.min(limit, r.s + r.v * dt);
      if (r.s >= limit) r.v = 0;
    }
    // 팔 밑을 지나는 중: 팔이 지붕보다 낮으면 부딪힌다
    const f = frontZOf(p, r.s);
    if (r.s > p.sArm + 0.5 && f !== null && needUp(f) > 0 && w.arm < needUp(f) - 0.012) {
      r.state = "jolt"; r.t = 0.75; r.v = 0; r.s -= 3;
      w.bumped += 1; w.pitchV -= 0.8; w.spark = 0.45;
    } else if (r.s >= p.sPass) {
      r.state = "in"; w.passed += 1; w.spawnT = 1;
      // 센서를 따라온 차가 들어갔다: 센서가 이 차를 놓기 전에는 다음 차가 오지 않는다
      w.sense.enter = false; w.sense.hold = realFront !== null;
    }
  } else if (r.state === "jolt") {
    r.t -= dt;
    if (r.t <= 0) r.state = "back";
  } else if (r.state === "back") {
    // 깜짝 놀라 정지선까지 물러난다
    r.v = toward(r.v, -120, 300 * dt);
    r.s += r.v * dt;
    if (r.s <= p.sStop) { r.s = p.sStop; r.v = 0; r.state = "come"; }
  }
  w.drag.last = r.s;
  // 차단기를 지난 차는 자기 칸에 가서 선다
  for (const c of w.res) {
    if (c.state !== "in") continue;
    const left = c.path.len - c.s, vmax = Math.min(LOT_V, Math.sqrt(2 * 170 * Math.max(0, left)) + 5);
    c.v = toward(c.v, vmax, (vmax > c.v ? 200 : 500) * dt);
    c.s += c.v * dt;
    if (c.s >= c.path.len - 0.5) { c.s = c.path.len; c.v = 0; c.state = "parked"; }
  }
  if (r.state === "away") {
    // 새 판의 첫 차: 큰길의 가까운 곳에 나타난다
    spawn(w, w.cur, p.sB - SOON);
  } else if (r.state === "in" || r.state === "parked") {
    // 다음 주민 차: 앞 차가 들어가고 조금 뒤, 큰길 끝이 비었을 때 나타난다.
    // 센서가 차 자리를 정할 때는 센서가 앞 차를 놓은 뒤에야(새로 감지할 수 있게 된 뒤에야) 가까운 곳에 나타난다
    w.spawnT -= dt;
    const free = realFront === null || senseFreed(w.sense, realFront);
    const next = (w.cur + 1) % w.res.length;
    if (free && w.spawnT <= 0) spawn(w, next, realFront === null ? 0 : w.res[next].path.sB - SOON);
  }
}

/** 한 화면만큼 세상을 움직인다: 큰길의 차 · 주민 차 · 팔. 차단기를 여는 판단은 여기 없다 (팔은 서보 각도만 따른다) */
function stepWorld(w: World, s: ViewerState, dt: number) {
  const dev = devsOf(w, s), real = isReal(s), run = s.running, out = simOut(s);
  w.live = run; w.real = real;
  const armDeg = out && dev.servo ? out.servo[dev.servo.pin] ?? SERVO.off : SERVO.off;
  // 팔은 서보 각도를 따라간다 (멈추면 쉬는 각도). 멈췄다 이어 돌 때(실제 보드의 값이 끊겼다 다시 올 때)는 명령한 자리에서 잇는다 —
  // 실물 팔은 그동안 제자리에 있었다. 쉬는 모습에서 다시 올라오다가 밑에 있던 차와 부딪힌 것으로 세지 않게
  w.arm = run && !w.wasRunning ? upOf(armDeg) : toward(w.arm, upOf(armDeg), dt / GATE.travel);
  w.wasRunning = run;
  // 운전자는 팔이 충분히 올라가 있고, 내려오는 중이 아닐 때만 출발한다
  const go = w.arm >= GO_UP && upOf(armDeg) >= GO_UP;

  const r = w.res[w.cur], p = r.path;
  const inLane = r.state === "come" && r.s < p.sB + 190;
  const rx = inLane ? poseAt(p, r.s, pose).x : 0;

  // 큰길 (배경): 앞차와 거리를 두고 달린다 (꺾어 들어가는 주민 차 뒤에서는 속도를 줄인다)
  for (const c of w.traffic) {
    const dir = c.lane === 0 ? -1 : 1;
    let gap = Infinity;
    for (const o of w.traffic) if (o !== c && o.lane === c.lane) gap = Math.min(gap, wrap((o.x - c.x) * dir, ROAD.loop) - CAR.len);
    if (c.lane === 0 && inLane && c.x > rx) gap = Math.min(gap, c.x - rx - CAR.len);
    const goal = follow(gap, c.cruise);
    c.v = toward(c.v, goal, (goal > c.v ? 260 : 700) * dt);
    c.x += dir * c.v * dt;
    if (c.x < -ROAD.loop / 2) c.x += ROAD.loop;
    else if (c.x > ROAD.loop / 2) c.x -= ROAD.loop;
  }

  // 실제 보드: 실물 거리 · 장애물 센서가 잰 값으로 차 자리를 정한다 (그런 센서가 없으면 null — 차가 스스로 다가온다)
  let realFront: number | null = null;
  if (real && dev.sonic) realFront = frontOfCm(s.sim?.inputs.distance[dev.sonic.part]);
  else if (real && dev.ir) realFront = s.sim?.inputs.obstacle[dev.ir.part] ? STOP_FRONT : IR_AWAY;

  // 주민 차: 실행 중일 때만 움직인다 (멈춤 · 실제 보드의 값이 끊긴 동안에는 그 자리에 서 있고, 부딪힘 · 지나감도 세지 않는다)
  const v0 = r.v;
  if (run) stepCars(w, dt, go, realFront, rx);

  // 차 몸이 앞뒤로 끄덕인다 (멈출 때 · 부딪혔을 때)
  const a = w.res[w.cur] === r ? (r.v - v0) / Math.max(dt, 1e-3) : 0;
  const lean = THREE.MathUtils.clamp(a / 14000, -0.03, 0.03);
  w.pitchV += ((lean - w.pitch) * 130 - w.pitchV * 11) * dt;
  w.pitch += w.pitchV * dt;
  w.spark = Math.max(0, w.spark - dt);

  // 팔: 차가 밑에 있으면 차 위로는 못 내려간다
  const cur = w.res[w.cur];
  w.front = cur.state === "come" || cur.state === "jolt" || cur.state === "back" ? frontZOf(cur.path, cur.s) : null;
  w.armShow = ease(w.armShow, Math.max(w.arm, w.front !== null ? needUp(w.front) : 0), dt, 18);

  // 가상 센서에 세상을 알린다 (실제 보드 모드에서는 아무것도 하지 않는다)
  w.press.button.t = Math.max(0, w.press.button.t - dt);
  w.press.touch.t = Math.max(0, w.press.touch.t - dt);
  setInput(s, w.feed);

  // 사실
  const near = w.front !== null || (cur.state === "come" && cur.s >= cur.path.sC - 200);
  const waiting = cur.state === "come" && w.front !== null && w.front >= 11 && w.front <= GATE_ZONE && Math.abs(cur.v) < 60 && !w.drag.on;
  if (run) {
    w.waitSec = waiting ? w.waitSec + dt : 0;
    w.openIdle = w.armShow <= 0.25 ? 0 : near ? w.openIdle : w.openIdle + dt;
  }
  const cm = dev.sonic
    ? (real ? s.sim?.inputs.distance[dev.sonic.part] ?? 400 : Math.min(400, sensorCm(w.front, SENSOR.sonicZ, SENSOR.sonicGap)))
    : w.front === null ? 400 : Math.max(0, w.front - STOP_FRONT);
  setFact(s, "carCm", Math.round(cm * 10) / 10);
  setFact(s, "armDeg", armDeg);
  setFact(s, "armUp", Math.round(w.armShow * 1000) / 1000);
  setFact(s, "waiting", waiting);
  setFact(s, "waitSec", Math.round(w.waitSec * 10) / 10);
  setFact(s, "passed", w.passed);
  setFact(s, "bumped", w.bumped);
  setFact(s, "openIdle", Math.round(w.openIdle * 10) / 10);
  setFact(s, "near", near);
  setFact(s, "senseHold", w.sense.hold);
  setFact(s, "part", partsKey);
}

/* ── 차단기 팔 · 신호등 ── */

function Arm({ w }: { w: World }) {
  const g = useRef<THREE.Group>(null);
  const made = useMemo(() => {
    const b = new Builder(), n = 8, len = (GATE.arm - 10) / n;
    for (let k = 0; k < n; k++) b.box([len, GATE.thick, 6], [10 + len * (k + 0.5), 0, 3], k % 2 ? PAL.white : PAL.red);
    b.box([6, GATE.thick + 3, 8], [GATE.arm + 1, 0, 3], PAL.red);
    b.box([52, 17, 10], [-18, 0, 3], PAL.dark);
    // 가운데 매단 멈춤 표지
    for (const dx of [-11, 11]) b.box([2.4, 14, 2.4], [150 + dx, -10, 3], PAL.dark);
    b.cyl(21, 4, [150, -34, 3], PAL.red, 18, 21, [Math.PI / 2, 0, 0]);
    b.box([27, 7, 1.2], [150, -34, 5.6], PAL.white);
    return { geo: b.build(), m: bakedMaterial({ rough: 0.55 }) };
  }, []);
  useEffect(() => () => { made.geo.dispose(); made.m.dispose(); }, [made]);
  useTick(() => { if (g.current) g.current.rotation.z = w.armShow * GATE.max; });
  return (
    <group position={[GATE.pivotX, GATE.pivotY, 0]}>
      <Cyl r={14} h={18} at={[0, 0, -2]} rot={[Math.PI / 2, 0, 0]} mat={mat(PAL.dark, { rough: 0.5, metal: 0.4 })} seg={14} />
      <group ref={g}><mesh geometry={made.geo} material={made.m} castShadow raycast={() => null} /></group>
    </group>
  );
}

/** 차단기 몸통 위의 신호등: LED 핀 · RGB 색 그대로 (핀은 배선에서 읽은 장치의 것) */
function SignalLamp({ dev }: { dev: Of<"led"> | Of<"rgb"> }) {
  const m = useOwnMat("#ffffff", { emissive: "#ffffff", glow: 0, rough: 0.35 });
  const power = useRef(0), color = dev.kind === "led" ? dev.color : "#ffffff", c = useMemo(() => new THREE.Color(color), [color]);
  useTick((s) => {
    if (dev.kind === "led") {
      const lv = pinLevel(s, dev.pin);
      m.color.copy(c).multiplyScalar(0.3 + 0.7 * lv);
      m.emissive.copy(c); m.emissiveIntensity = lv * 2.6; power.current = lv * 0.75;
    } else {
      const r = pinLevel(s, dev.r), g = pinLevel(s, dev.g), b = pinLevel(s, dev.b), on = Math.max(r, g, b);
      m.color.setRGB(0.22 + 0.78 * r, 0.22 + 0.78 * g, 0.22 + 0.78 * b);
      m.emissive.setRGB(r, g, b); m.emissiveIntensity = on * 2.4; power.current = on * 0.6;
    }
  });
  return (
    <group position={[GATE.pivotX, ISLAND + 113, -30]}>
      <Cyl r={9} h={10} at={[0, 5, 0]} mat={mat(PAL.dark, { rough: 0.5 })} seg={12} />
      <mesh position={[0, 21, 0]} material={m}><sphereGeometry args={[13, 18, 12]} /></mesh>
      <Glow at={[0, 21, 0]} size={110} color={dev.kind === "led" ? color : "#fff4d6"} power={power} />
    </group>
  );
}

/* ── 센서 소품 (배선에 있을 때만 선다) ── */

/** 초음파 센서: 진입로 가장자리 기둥에서 들어오는 차 쪽을 본다. 바닥의 눈금은 50cm 마다 */
function SonicProp() {
  const made = useMemo(() => {
    const b = new Builder();
    for (let k = 1; SENSOR.sonicZ + k * 50 <= FRONT_MAX; k++) b.flat([k % 2 ? 16 : 30, 5], [LANE.half - (k % 2 ? 10 : 17), 1.5, SENSOR.sonicZ + k * 50], "#ffe08a");
    return { geo: b.build(), m: bakedMaterial({ rough: 0.9 }) };
  }, []);
  useEffect(() => () => { made.geo.dispose(); made.m.dispose(); }, [made]);
  const x = CAR.side + SENSOR.sonicGap, iron = mat(PAL.dark, { rough: 0.5, metal: 0.4 }), eye = mat("#d5dbe2", { rough: 0.3, metal: 0.7 });
  return (
    <>
      <mesh geometry={made.geo} material={made.m} receiveShadow raycast={() => null} />
      <Cyl r={4.5} h={70} at={[x + 28, ISLAND + 35, SENSOR.sonicZ - 6]} mat={iron} seg={10} />
      <Box size={[34, 6, 6]} at={[x + 14, ISLAND + 56, SENSOR.sonicZ - 6]} mat={iron} />
      <Box size={[32, 16, 5]} at={[x + 16, ISLAND + 56, SENSOR.sonicZ - 2.5]} mat={mat("#2a6fb8", { rough: 0.6 })} />
      {[8, 24].map((dx) => <Cyl key={dx} r={6} h={7} at={[x + dx, ISLAND + 56, SENSOR.sonicZ + 2]} rot={[Math.PI / 2, 0, 0]} mat={eye} seg={14} />)}
    </>
  );
}

/** 장애물 감지 센서: 정지선 옆 낮은 기둥에서 진입로를 가로질러 본다. 앞에 차가 있으면 표시등이 켜진다 */
function IrProp({ part }: { part: number }) {
  const led = useOwnMat("#3a1512", { emissive: "#ff5a3c", glow: 0, rough: 0.4 });
  useTick((s) => { led.emissiveIntensity = s.sim?.inputs.obstacle[part] ? 2.6 : 0; });
  const x = -(CAR.side + SENSOR.irGap), iron = mat(PAL.dark, { rough: 0.5, metal: 0.4 });
  return (
    <>
      <Cyl r={4.5} h={44} at={[x - 20, ISLAND + 22, SENSOR.irZ]} mat={iron} seg={10} />
      <Box size={[26, 15, 24]} at={[x - 13, ISLAND + 40, SENSOR.irZ]} mat={mat("#24558f", { rough: 0.6 })} />
      <Cyl r={3.4} h={6} at={[x - 1, ISLAND + 40, SENSOR.irZ - 6]} rot={[0, 0, Math.PI / 2]} mat={mat("#eef6ff", { rough: 0.2 })} seg={10} />
      <Cyl r={3.4} h={6} at={[x - 1, ISLAND + 40, SENSOR.irZ + 6]} rot={[0, 0, Math.PI / 2]} mat={mat("#1c2026", { rough: 0.3 })} seg={10} />
      <mesh position={[x - 13, ISLAND + 50, SENSOR.irZ]} material={led}><sphereGeometry args={[3.2, 10, 8]} /></mesh>
    </>
  );
}

/** 카드 리더기 기둥과 운전자의 카드 두 장 (등록된 카드 · 모르는 카드). 차가 정지선 가까이 오면 카드가 보인다 */
function CardReader({ w }: { w: World }) {
  const face = useOwnMat("#1d2a3a", { emissive: "#6fd3ff", glow: 0, rough: 0.35 });
  const cards = useRef<(THREE.Group | null)[]>([]), tags = useRef<THREE.Group>(null);
  const show = useRef(false);
  const X = -(CAR.side + 34), Z = STOP_FRONT + 150, Y = ISLAND + 108;
  const home = useMemo(() => [new THREE.Vector3(X - 38, Y + 96, Z + 6), new THREE.Vector3(X + 38, Y + 96, Z - 6)], [X, Y, Z]);
  const at = useMemo(() => new THREE.Vector3(X + 12, Y + 2, Z), [X, Y, Z]);
  useTick((s, dt) => {
    const c = w.card, real = isReal(s);
    let which = -1, k = 0;
    if (real) {
      // 실물 리더기에 댄 카드를 그대로 보여 준다
      const id = s.sim?.inputs.card ?? null;
      which = id === CARDS.known ? 0 : id ? 1 : -1;
      k = which >= 0 ? 1 : 0;
      c.t = 0; c.at = false;
    } else if (c.t > 0) {
      c.t = Math.max(0, c.t - dt);
      const total = CARD_HOLD.go + CARD_HOLD.stay + CARD_HOLD.back, u = total - c.t;
      c.at = u >= CARD_HOLD.go && u <= CARD_HOLD.go + CARD_HOLD.stay;
      which = c.which;
      k = u < CARD_HOLD.go ? u / CARD_HOLD.go : c.at ? 1 : Math.max(0, c.t / CARD_HOLD.back);
    } else c.at = false;
    show.current = which >= 0 || (!real && w.front !== null && w.front <= 170 && w.front >= 11);
    for (let n = 0; n < home.length; n++) {
      const g = cards.current[n];
      if (!g) continue;
      g.visible = show.current;
      const goal = n === which ? k : 0;
      g.position.lerpVectors(home[n], at, goal * goal * (3 - 2 * goal));
      g.rotation.y = Math.PI / 4 + goal * (Math.PI / 4);
    }
    if (tags.current) tags.current.visible = show.current && which < 0;
    face.emissiveIntensity = ease(face.emissiveIntensity, (real ? which >= 0 : c.at) ? 2.4 : 0.15, dt, 14);
  });
  const iron = mat(PAL.dark, { rough: 0.5, metal: 0.4 });
  const tap = (n: 0 | 1) => () => { if (w.card.t <= 0) w.card = { which: n, t: CARD_HOLD.go + CARD_HOLD.stay + CARD_HOLD.back, at: false }; };
  const usable = () => show.current && w.card.t <= 0;
  return (
    <>
      <Box size={[12, 100, 12]} at={[X, ISLAND + 50, Z]} mat={iron} />
      <Box size={[14, 44, 36]} at={[X + 3, Y, Z]} rot={[0, 0, -0.22]} mat={mat("#e9edf2", { rough: 0.5 })} />
      <Box size={[3, 30, 26]} at={[X + 10.5, Y + 1.5, Z]} rot={[0, 0, -0.22]} mat={face} cast={false} />
      {([[PAL.blue, "등록된 카드예요. 누르면 리더기에 대요."], [PAL.orange, "등록하지 않은 카드예요. 누르면 리더기에 대요."]] as const).map(([color, hint], n) => (
        <group key={n} ref={(g) => { cards.current[n] = g; }} position={home[n]} rotation={[0, Math.PI / 4, 0]} visible={false}>
          <Interactable hint={hint} realHint={LOCKED} virtual beacon beaconY={40} active={usable} onUse={tap(n as 0 | 1)}>
            <Box size={[52, 34, 2.4]} at={[0, 0, 0]} mat={mat(color, { rough: 0.45 })} />
            <Box size={[15, 11, 2.8]} at={[-12, 4, 0]} mat={mat("#f3d27a", { rough: 0.35, metal: 0.5 })} cast={false} />
          </Interactable>
        </group>
      ))}
      <group ref={tags} visible={false}>
        <Label text="등록 카드" w={62} h={18} at={[home[0].x, home[0].y - 30, home[0].z + 2]} rotY={Math.PI / 4} bg="#ffffff" fg={PAL.navy} />
        <Label text="모르는 카드" w={62} h={18} at={[home[1].x, home[1].y - 30, home[1].z + 2]} rotY={Math.PI / 4} bg="#ffffff" fg="#5c6875" />
      </group>
    </>
  );
}

/** 경비실 단추 (버튼 · 터치 판): 누르고 있는 동안 눌린다. 톡 누르거나 E 키로 누르면 잠깐(TAP_SEC) 눌린 채로 남는다 */
function BoothButton({ w, kind, part, slot }: { w: World; kind: "button" | "touch"; part: number; slot: number }) {
  const cap = useRef<THREE.Group>(null);
  const m = useOwnMat(kind === "button" ? "#3fae5a" : "#c9a54a", { emissive: kind === "button" ? "#3fae5a" : "#ffd36b", glow: 0.1, rough: 0.4, metal: kind === "touch" ? 0.6 : 0 });
  useTick((s, dt) => {
    const on = s.sim?.inputs.pressed[part] === true;
    if (cap.current) cap.current.position.z = ease(cap.current.position.z, on ? -5 : 0, dt, 22);
    m.emissiveIntensity = ease(m.emissiveIntensity, on ? 1.8 : 0.1, dt, 18);
  });
  const x = BOOTH.x + BOOTH.w / 2 - 30 - slot * 62, y = ISLAND + 132, z = BOOTH.z + BOOTH.d / 2 + 1;
  const p = w.press[kind];
  return (
    <group position={[x, y, z]}>
      <Interactable
        hint={kind === "button" ? "경비실 버튼이에요. 누르고 있는 동안 눌려요." : "경비실 터치 판이에요. 손을 대고 있는 동안 닿아 있어요."}
        realHint={LOCKED} virtual beacon beaconY={62}
        onHold={(down) => { p.held = down; if (down) p.t = TAP_SEC; else p.up = performance.now(); }}
        onUse={() => { if (performance.now() - p.up > 80) p.t = TAP_SEC; }}
      >
        <Box size={[52, 66, 8]} at={[0, 0, 3]} mat={mat("#39424e", { rough: 0.6 })} />
        <group ref={cap}>
          {kind === "button"
            ? <Cyl r={16} h={12} at={[0, 0, 12]} rot={[Math.PI / 2, 0, 0]} mat={m} seg={20} />
            : <Box size={[34, 34, 5]} at={[0, 0, 9]} mat={m} />}
        </group>
      </Interactable>
    </group>
  );
}

/**
 * 진입로 옆 안내 전광판: OLED 에 적은 글 그대로.
 * 글이 바뀔 때만 이 작은 조각만 다시 그린다 (장면 전체는 그대로). 코드가 글을 아주 빨리 바꿔도 1초에 여섯 번쯤만 따라간다.
 */
function BoothScreen() {
  const [text, setText] = useState("");
  const st = useRef({ seen: null as readonly string[] | null, text: "", wait: 0 });
  useTick((s, dt) => {
    const o = simOut(s)?.oled ?? null, m = st.current;
    m.wait = Math.max(0, m.wait - dt);
    // 줄 묶음은 글이 바뀔 때만 새것이 온다 — 같은 묶음이면 볼 것이 없다 (매 화면 줄을 이어 붙이지 않는다)
    if (o === m.seen || m.wait > 0) return;
    m.seen = o; m.wait = 0.16;
    const t = o ? o.join("\n") : "";
    if (t !== m.text) { m.text = t; setText(t); }
  });
  const iron = mat(PAL.dark, { rough: 0.5 });
  return (
    <group position={[236, ISLAND, 64]}>
      {[-50, 50].map((dx) => <Box key={dx} size={[7, 150, 7]} at={[dx, 75, 0]} mat={iron} />)}
      <Box size={[150, 62, 9]} at={[0, 172, 0]} mat={iron} />
      <Label text={text} w={138} h={50} at={[0, 172, 5]} bg="#0c1524" fg="#8fe3ff" glow={0.9} />
    </group>
  );
}

/** 경비실 지붕 모서리의 부저: 울리는 동안 둥근 물결이 퍼진다 */
function Beeper() {
  const rings = useRef<(THREE.Mesh | null)[]>([]);
  const m = useMemo(() => [0, 1].map(() => new THREE.MeshBasicMaterial({ color: "#ffb02e", transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide })), []);
  useEffect(() => () => m.forEach((x) => x.dispose()), [m]);
  const t = useRef(0);
  useTick((s, dt) => {
    const on = buzzing(s);
    t.current += dt * 1.6;
    for (let k = 0; k < m.length; k++) {
      const r = rings.current[k];
      if (!r) continue;
      const u = (t.current + k * 0.5) % 1;
      r.visible = on;
      r.scale.setScalar(1 + u * 2.6);
      m[k].opacity = (1 - u) * 0.9;
    }
  });
  return (
    <group position={[BOOTH.x + BOOTH.w / 2 - 6, ISLAND + BOOTH.h + 20, BOOTH.z + BOOTH.d / 2 - 4]}>
      <Box size={[10, 20, 10]} at={[0, 10, 0]} mat={mat(PAL.dark, { rough: 0.5 })} />
      <Cyl r={15} h={22} at={[0, 32, 2]} rot={[Math.PI / 2, 0, 0]} mat={mat("#23272e", { rough: 0.5 })} seg={18} />
      <Cyl r={5} h={23} at={[0, 32, 2.6]} rot={[Math.PI / 2, 0, 0]} mat={mat("#ffb02e", { rough: 0.4 })} seg={10} />
      {[0, 1].map((k) => <mesh key={k} ref={(r) => { rings.current[k] = r; }} position={[0, 32, 16]} material={m[k]} visible={false} raycast={() => null}><ringGeometry args={[17, 21, 28]} /></mesh>)}
    </group>
  );
}

/** 부딪힌 자리의 반짝임 */
function Spark({ w }: { w: World }) {
  const g = useRef<THREE.Mesh>(null);
  const m = useMemo(() => new THREE.MeshBasicMaterial({ color: "#ffd23f", transparent: true, opacity: 0, depthWrite: false }), []);
  useEffect(() => () => m.dispose(), [m]);
  useTick(() => {
    if (!g.current) return;
    const u = w.spark / 0.45;
    g.current.visible = u > 0;
    g.current.scale.setScalar(0.6 + (1 - u) * 2.2);
    g.current.rotation.z = (1 - u) * 1.4;
    m.opacity = u;
  });
  return <mesh ref={g} position={[-CAR.body + 20, CAR.h + 10, 4]} material={m} visible={false} raycast={() => null}><octahedronGeometry args={[26, 0]} /></mesh>;
}

/** 보도를 오가는 사람 */
function Walker({ z, x0, x1, start, look }: { z: number; x0: number; x1: number; start: number; look: { shirt: string; pants: string; bag?: string } }) {
  const g = useRef<THREE.Group>(null), gait = useRef<Gait>({ speed: 86 });
  const st = useRef({ x: start, dir: 1 });
  useTick((_, dt) => {
    const s = st.current;
    s.x += s.dir * 86 * dt;
    if (s.x > x1) s.dir = -1;
    else if (s.x < x0) s.dir = 1;
    if (g.current) { g.current.position.x = s.x; g.current.rotation.y = s.dir * (Math.PI / 2); }
  });
  return <group ref={g} position={[start, 12, z]}><Person look={look} gait={gait} /></group>;
}

/* ── 장면 ── */

function Scene() {
  const api = useWorldApi();
  const devices = useStore(api, (s) => s.devices);
  const kinds = useMemo(() => new Set<Kind>(devices.map((d) => d.kind)), [devices]);
  parts = partsOf(devices);
  partsKey = parts.join("+");
  const w = useMemo(makeWorld, []);
  const seen = useRef({ run: -1 });
  const resG = useRef<(THREE.Group | null)[]>([]), tilt = useRef<(THREE.Group | null)[]>([]), lane = useRef<(THREE.Group | null)[]>([]);
  const resV = useMemo<RefObject<number>[]>(() => RES_LOOK.map(() => ({ current: 0 })), []);
  const laneV = useMemo<RefObject<number>[]>(() => TRAFFIC.map(() => ({ current: 0 })), []);

  useTick((s, dt, wr) => {
    // 새 판(실행을 새로 시작 · 다시 도전 · 모드 바꿈): 지난 판의 주민 차와 기록을 처음으로
    if (newRun(wr, seen.current)) resetRun(w);
    stepWorld(w, s, dt);
    for (let k = 0; k < w.res.length; k++) {
      const r = w.res[k], g = resG.current[k];
      if (!g) continue;
      g.visible = r.state !== "away";
      if (!g.visible) continue;
      poseAt(r.path, r.s, pose);
      g.position.set(pose.x, 0, pose.z);
      g.rotation.y = pose.h;
      // 멈춰 선 동안에는 바퀴도 돌지 않는다
      resV[k].current = w.live ? r.v : 0;
      const t = tilt.current[k];
      if (t) t.rotation.z = k === w.cur ? w.pitch : ease(t.rotation.z, 0, dt, 8);
    }
    for (let k = 0; k < w.traffic.length; k++) {
      const c = w.traffic[k], g = lane.current[k];
      if (g) g.position.x = c.x;
      laneV[k].current = c.v;
    }
  });

  // 손으로 옮길 수 있는 차: 실행 중이고, 진입로에 들어와 아직 팔 밑으로 들어가지 않은 지금 차
  const grab = (k: number) => () => {
    const r = w.res[k];
    return w.live && w.cur === k && r.state === "come" && r.s >= r.path.sC - 2 && r.s <= r.path.sArm + 1;
  };
  const drag = (k: number) => (pt: THREE.Vector3) => {
    const r = w.res[k], p = r.path, top = FRONT_MAX + CAR.half;
    // 실제 보드로 바꾼 뒤에는, 그 전에 잡고 있던 손도 차를 옮기지 못한다
    if (w.real || !grab(k)()) return;
    if (w.drag.off === null) w.drag.off = top - (r.s - p.sC) - pt.z;
    const z = THREE.MathUtils.clamp(pt.z + w.drag.off, 12 + CAR.half, top);
    r.s = p.sC + (top - z);
  };
  const dev = <K extends Kind>(kind: K) => devices.find((d): d is Of<K> => d.kind === kind);
  const lamp = dev("rgb") ?? dev("led"), ir = dev("obstacle");
  const pads = [dev("button"), dev("touch")].filter((d) => d !== undefined);
  return (
    <>
      <Ground r={7600} />
      <Town />
      <Arm w={w} />
      <Spark w={w} />
      {lamp && <SignalLamp dev={lamp} />}
      {kinds.has("ultrasonic") && <SonicProp />}
      {ir && <IrProp part={ir.part} />}
      {kinds.has("rfid") && <CardReader w={w} />}
      {pads.map((d, n) => <BoothButton key={d.kind} w={w} kind={d.kind} part={d.part} slot={n} />)}
      {kinds.has("oled") && <BoothScreen />}
      {kinds.has("buzzer") && <Beeper />}

      {RES_LOOK.map((look, k) => (
        <group key={k} ref={(g) => { resG.current[k] = g; }} visible={false}>
          <Interactable
            hint="주민 차예요. 끌어서 차단기 쪽으로 가까이, 또는 멀리 움직여 봐요."
            realHint={LOCKED} virtual beacon beaconY={196} ring={205} active={grab(k)}
            onHold={(down) => { w.drag.on = down && !w.real && grab(k)(); w.drag.off = null; if (!down) w.drag.rest = 1.2; }}
            onDrag={(d) => drag(k)(d.hit)}
          >
            <group ref={(g) => { tilt.current[k] = g; }}><Car look={look} speed={resV[k]} /></group>
          </Interactable>
        </group>
      ))}
      {TRAFFIC.map((t, k) => (
        <group key={k} ref={(g) => { lane.current[k] = g; }} position={[t.x, 0, t.lane === 0 ? ROAD.far : ROAD.near]} rotation={[0, t.lane === 0 ? Math.PI : 0, 0]}>
          <Car look={t.look} speed={laneV[k]} />
        </group>
      ))}
      {PARKED.map((c) => (
        <group key={c.x} position={[c.x, 0, LOT.slotZ + (c.out ? 10 : 0)]} rotation={[0, c.out ? -Math.PI / 2 : Math.PI / 2, 0]}><Car look={c.look} /></group>
      ))}

      <Walker z={530} x0={-1700} x1={-560} start={-900} look={{ shirt: PAL.orange, pants: PAL.navy, bag: PAL.green }} />
      <Walker z={ROAD.z1 + 60} x0={-1600} x1={1500} start={420} look={{ shirt: PAL.pink, pants: "#5a6472" }} />
      <Cloud at={[-900, 1900, -3000]} s={3.4} drift={9} />
      <Cloud at={[1100, 2300, -3400]} s={4.2} drift={6} />
      <Cloud at={[200, 1700, -2500]} s={2.6} drift={12} />
    </>
  );
}

/* ── 미션: 사실만 보고 판정한다. 글은 배선에 있는 부품에 맞춘다 ── */

const SAY: Record<PartKey, { name: string; by: string; goal: string; look: string; wait: string }> = {
  sonic: { name: "초음파 센서가", by: "초음파 센서로", goal: "주민 차가 초음파 센서 가까이 오면", look: "차가 정지선에 섰을 때 「초음파 거리」 가 몇 cm 인지 봐요. 내가 정한 기준보다 작은가요?", wait: "차가 정지선에서 기다리고 있어요" },
  ir: { name: "장애물 감지 센서가", by: "장애물 감지 센서로", goal: "주민 차가 장애물 감지 센서 앞에 서면", look: "차가 센서 앞에 섰을 때 「장애물 감지」 값이 바뀌는지 봐요.", wait: "차가 센서 앞에서 기다리고 있어요" },
  card: { name: "카드 리더기가", by: "등록된 카드로", goal: "주민 차가 정지선에 서고 운전자가 등록된 카드를 대면", look: "차가 서면 카드 두 장이 떠올라요. 카드를 눌러 리더기에 대고 「카드」 값이 바뀌는지 봐요.", wait: "차가 기다리고 있어요. 등록된 카드를 리더기에 대 봐요" },
  button: { name: "버튼이", by: "경비실 버튼으로", goal: "주민 차가 정지선에 섰을 때 경비실 버튼을 누르면", look: "경비실 버튼을 누르고 있는 동안 「버튼」 값이 바뀌는지 봐요.", wait: "차가 기다리고 있어요. 경비실 버튼을 눌러 봐요" },
  touch: { name: "터치 판이", by: "경비실 터치 판으로", goal: "주민 차가 정지선에 섰을 때 경비실 터치 판에 손을 대면", look: "경비실 터치 판에 손을 대고 있는 동안 「터치」 값이 바뀌는지 봐요.", wait: "차가 기다리고 있어요. 경비실 터치 판에 손을 대 봐요" },
};

/** 글 조각: 부품이 하나면 그 부품의 말, 둘이면 둘을 함께 말한다 */
const text = {
  goal: () => parts.length > 1
    ? `주민 차가 오면 ${parts.slice(0, -1).map((k) => SAY[k].by.replace(/으?로$/, "")).join(" · ")} · ${SAY[parts[parts.length - 1]].by} 차단기를 열어서 주차장으로 들여보내요.`
    : `${SAY[parts[0]].goal} 차단기를 열어서 주차장으로 들여보내요.`,
  look: () => parts.map((k) => SAY[k].look).join(" "),
  name: () => (parts.length > 1 ? "입력 부품들이" : SAY[parts[0]].name),
  /** 기다리는 차 앞에서 할 일: 손으로 해야 하는 부품(카드 · 버튼 · 터치)이 있으면 그것부터 */
  wait: () => SAY[parts.find((k) => k === "card" || k === "button" || k === "touch") ?? parts[0]].wait,
};

const BUMP = "차단기가 내려와서 차와 부딪혔어요. 차가 다 지나간 뒤에 닫아요.";

/** 미션을 시작한 뒤로 들어간 차 · 부딪힌 차 */
function since(o: Observation, memo: Record<string, unknown>) {
  if (memo.p0 === undefined) { memo.p0 = num(o.facts, "passed"); memo.b0 = num(o.facts, "bumped"); }
  return { got: num(o.facts, "passed") - (memo.p0 as number), hit: num(o.facts, "bumped") - (memo.b0 as number) };
}
function nowLine(o: Observation): string {
  if (flag(o.facts, "waiting")) {
    const cmd = upOf(num(o.facts, "armDeg"));
    return cmd > 0.03 && cmd < GO_UP ? "차단기가 덜 올라가서 차가 못 지나가요. 여는 각도를 더 크게 해 봐요" : text.wait();
  }
  if (flag(o.facts, "near")) return num(o.facts, "armUp") > 0.5 ? "차가 차단기를 지나가고 있어요" : "차가 진입로로 들어왔어요";
  // 실제 보드: 센서가 들어간 차를 아직 보고 있다 (센서 앞이 비어야 다음 차가 온다)
  if (flag(o.facts, "senseHold")) return "차가 들어갔어요. 센서 앞을 비우면 다음 차가 와요";
  return "주민 차가 큰길에서 오고 있어요";
}

const missions: Mission[] = [
  {
    id: "one-car", title: "차 한 대 들여보내기",
    get goal() { return text.goal(); },
    success: "차 한 대가 부딪히지 않고 차단기를 지나가면 성공이에요.",
    get hints() { return [text.look(), "조건이 맞을 때 「서보 명령 각도」 가 여는 각도로 바뀌어야 차단기가 올라가요.", "차가 다 지나가기 전에 닫는 각도를 명령하면 부딪혀요. 닫는 때를 살펴봐요."]; },
    get explain() { return `${text.name()} 알려 준 값이 조건에 맞자 코드가 서보에 여는 각도를 명령했어요. 차단기가 충분히 올라간 뒤에야 차가 지나갈 수 있었어요.`; },
    check: (o, memo): MissionStatus => {
      const { got, hit } = since(o, memo);
      if (hit > 0) return { progress: 0, failed: BUMP };
      const up = num(o.facts, "armUp");
      return { progress: got >= 1 ? 1 : flag(o.facts, "near") ? 0.3 + up * 0.5 : 0.1, done: got >= 1, now: nowLine(o) };
    },
  },
  {
    id: "three-cars", title: "세 대를 안전하게",
    goal: "주민 차 세 대를 차례로 들여보내요. 한 대도 부딪히면 안 되고, 10초 넘게 기다리게 해도 안 돼요.",
    success: "세 대가 모두 부딪히지 않고, 기다린 시간이 10초를 넘지 않으면 성공이에요.",
    hints: ["한 대를 들여보낸 뒤 차단기가 다음 차를 맞을 준비가 되는지 봐요.", "차가 정지선에 선 뒤 몇 초 만에 차단기가 올라가는지 세어 봐요.", "값을 다시 확인하기까지 쉬는 시간이 너무 길면 차를 늦게 알아채요."],
    explain: "반복문이 계속 돌면서 입력을 다시 확인하기 때문에, 차가 올 때마다 같은 동작을 되풀이할 수 있어요.",
    check: (o, memo): MissionStatus => {
      const { got, hit } = since(o, memo);
      if (hit > 0) return { progress: got / 3, failed: BUMP };
      const wait = flag(o.facts, "waiting") ? ((memo.wait as number | undefined) ?? 0) + o.dt : 0;
      memo.wait = wait;
      if (wait > 10) return { progress: got / 3, failed: "차가 10초 넘게 기다렸어요. 차가 오면 바로 열리게 해 봐요." };
      return { progress: Math.min(1, got / 3), done: got >= 3, now: `${Math.min(got, 3)}대 들어갔어요. ${nowLine(o)}${wait > 3 ? ` (${Math.floor(wait)}초째)` : ""}` };
    },
  },
  {
    id: "close-after", title: "지나가면 다시 닫기",
    goal: "차가 지나간 뒤에는 차단기를 다시 닫아요. 차가 없는데 5초 넘게 열려 있으면 안 돼요. 두 대를 이어서 해내요.",
    success: "두 대가 지나가고, 그때마다 차단기가 5초 안에 끝까지 다시 내려오면 성공이에요.",
    hints: ["차가 없는데도 차단기가 올라가 있는 때가 있는지 지켜봐요.", "조건이 맞지 않을 때, 또는 열고 나서 얼마 뒤에 서보에 어떤 각도를 명령하는지 봐요.", "닫는 명령이 너무 빠르면 차와 부딪히고, 아예 없으면 계속 열려 있어요."],
    explain: "차가 지나간 뒤 서보에 닫는 각도를 다시 명령했기 때문에 차단기가 제자리로 내려왔어요. 열기만 하고 닫지 않으면 아무 차나 들어올 수 있어요.",
    check: (o, memo): MissionStatus => {
      const { got, hit } = since(o, memo);
      if (hit > 0) return { progress: 0, failed: BUMP };
      // 차가 지나갈 때마다 그 뒤에 팔이 다 내려온 것을 봐야 한 대로 센다 (덜 닫은 채 다음 차를 들이면 앞 차는 세지 않는다)
      const up = num(o.facts, "armUp"), m = memo as CloseMemo;
      closeAfter(m, got, up, flag(o.facts, "near"), o.dt);
      const sure = Math.min(2, m.sure ?? 0), idle = m.idle ?? 0, part = sure * 0.4 + (m.open ? 0.1 : 0);
      if (idle > IDLE_MAX) {
        return { progress: part, failed: up > 0.25 ? "차가 없는데 차단기가 계속 열려 있어요. 차가 지나가면 다시 닫아요." : "차단기가 다 내려오지 않았어요. 닫는 각도를 다시 봐요." };
      }
      return {
        progress: sure >= 2 ? 1 : part, done: sure >= 2,
        now: idle > 1 ? `차가 없는데 차단기가 ${up > 0.25 ? "열려" : "덜 닫혀"} 있어요 (${Math.floor(idle)}초째)`
          : m.open ? "차가 지나갔어요. 차단기가 끝까지 내려오는지 봐요"
          : `${sure > 0 ? `${sure}대를 들여보내고 닫았어요. ` : ""}${nowLine(o)}`,
      };
    },
  },
];

/* ── 값 칸: 배선에 있는 부품만 ── */

function readings(s: ViewerState): [string, string][] {
  const i = s.sim?.inputs, f = s.world?.facts ?? {}, out: [string, string][] = [];
  const sonic = deviceKind(s, "ultrasonic"), ir = deviceKind(s, "obstacle"), rfid = deviceKind(s, "rfid"), button = deviceKind(s, "button"), touch = deviceKind(s, "touch");
  // 실제 보드에서 실물 값이 아직 오지 않은 센서는 처음 값이 아니라 「측정 전」 으로 적는다 (카드 리더는 월드가 값을 받지 못한다)
  if (i && sonic) { const cm = i.distance[sonic.part] ?? 400; out.push(["초음파 거리", unmeasured(s, sonic) ? UNMEASURED : cm >= 400 ? "400 cm (차 없음)" : `${Math.round(cm)} cm`]); }
  if (i && ir) out.push(["장애물 감지", unmeasured(s, ir) ? UNMEASURED : i.obstacle[ir.part] ? "차가 있어요" : "없어요"]);
  if (i && rfid) out.push(["카드", isReal(s) ? "월드가 받지 못해요" : i.card === CARDS.known ? "등록된 카드" : i.card ? "모르는 카드" : "없어요"]);
  if (i && button) out.push(["버튼", unmeasured(s, button) ? UNMEASURED : i.pressed[button.part] ? "눌렀어요" : "뗐어요"]);
  if (i && touch) out.push(["터치", unmeasured(s, touch) ? UNMEASURED : i.pressed[touch.part] ? "닿았어요" : "뗐어요"]);
  out.push(["서보 명령 각도", s.running ? `${Math.round(num(f, "armDeg"))}°` : "멈춤"]);
  out.push(["들어간 차", `${num(f, "passed")}대`]);
  if (num(f, "bumped") > 0) out.push(["부딪힌 횟수", `${num(f, "bumped")}번`]);
  else if (flag(f, "waiting")) out.push(["기다린 시간", `${Math.floor(num(f, "waitSec"))}초`]);
  return out.slice(0, 5);
}

const def: WorldDef = {
  id: "parking-gate",
  title: "우리 집 주차 차단기",
  about: "주민 차가 오면 차단기를 열고, 지나가면 다시 닫아요.",
  look: { sky: ["#7fbdf0", "#e8f3fb"], sun: SUN, fog: [3200, 7400] },
  // 미션 칸에 가리지 않게, 볼 것을 화면 가운데보다 조금 옆으로 둔다
  shots: [
    { id: "wide", name: "전체", pos: [948, 730, 1717], look: [-172, 40, 377] },
    { id: "gate", name: "차단기 앞", pos: [142, 600, 1157], look: [-247, 60, 142] },
    { id: "lot", name: "주차장 쪽", pos: [625, 340, -527], look: [145, 80, 173] },
    { id: "top", name: "위에서", pos: [-230, 1900, 800], look: [-230, 0, 150] },
  ],
  bounds: { min: [-1100, -1100], max: [1400, 1350] },
  radius: SHADE_R,
  Scene, missions, drives: DRIVES, readings,
};
export default def;
