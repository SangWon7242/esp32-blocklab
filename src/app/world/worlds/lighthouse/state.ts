import * as THREE from "three";
import type { V3 } from "./parts";

/*
 * 등대 항구의 자리와 상태.
 *   자리 — 부두 · 잔교 · 등대 바위섬 · 뱃길 (길이 cm, 바다 면이 y = 0, 보는 사람 쪽이 +z)
 *   상태 — 장면의 조각들이 매 화면 함께 보는 값 (React 상태가 아니다 — 그 자리에서 고친다)
 * 배는 등대 불빛만 보고 움직인다: 불빛이 보이면 들어오고, 오래 안 보이면 멈추거나 바위 쪽으로 밀린다.
 * 수업 코드가 어떤 박자로 깜빡이는지는 여기서 알지 못한다.
 */

/** 부두 바닥 높이 · 부두 앞 끝 */
export const QUAY_Y = 130, QUAY_Z = -1500;
/** 잔교 (부두에서 바다로 뻗은 나무 다리) */
export const PIER = { x: -200, w: 260, y: 122, z0: QUAY_Z, z1: 130 } as const;
/** 등대가 선 바위섬: 가운데 · 풀밭 높이 */
export const HEAD: V3 = [1500, 0, -800], HEAD_H = 270;
/** 등대 발 자리 · 등불 높이 (등대 발에서) */
export const TOWER: V3 = [1500, HEAD_H, -470], LAMP_UP = 1452;
/** 뱃길 앞의 암초 (불빛을 못 보면 배가 이쪽으로 밀린다) */
export const REEF: V3 = [1480, 0, 300];

/** 뱃길: 먼바다 → 기다리는 곳 → 섬을 돌아 → 잔교 옆 */
const LANE_POINTS: V3[] = [[6800, 0, 2500], [2100, 0, 1650], [1450, 0, 1200], [700, 0, 500], [230, 0, -120], [140, 0, -640]];
export const LANE = new THREE.CatmullRomCurve3(LANE_POINTS.map((p) => new THREE.Vector3(...p)), false, "centripetal");
LANE.arcLengthDivisions = 400;
export const LANE_LEN = LANE.getLength();
/** 기다리는 곳까지가 뱃길의 얼마인지 (둘째 점) */
export const U_HOLD = LANE.getLengths(200)[200 / (LANE_POINTS.length - 1)] / LANE_LEN;

/** 불빛이 이만큼(초) 안 보이면 배가 길을 잃는다 (깜빡이는 사이의 어둠은 기다려 준다) */
const SIGNAL_GAP = 1.6;
const CRUISE = 260, FAR_SPEED = 680, BACK_SPEED = 130, DRIFT_SPEED = 46;

export type ShipMode = "far" | "wait" | "sail" | "drift" | "back" | "docked";
export type Ship = {
  /** 뱃길 위의 자리 0(먼바다) ~ 1(잔교) */
  u: number;
  mode: ShipMode;
  /** 지금 빠르기 cm/초 (물러날 때는 음수) */
  speed: number;
  /** 암초 쪽으로 밀린 거리 cm */
  drift: number;
  /** 불빛을 못 본 시간(초) · 마지막으로 본 밝기 */
  dark: number;
  bright: number;
  /** 몇 번째 배인지 (색이 달라진다) */
  n: number;
  /** 0~1: 배를 바꿀 때 작아졌다 커진다 */
  size: number;
  swap: boolean;
  /** 잔교에 닿고 지난 초 */
  cheer: number;
};

export type World = {
  /** 장식(파도 · 갈매기)이 쓰는 시계 */
  t: number;
  /** 장치가 낸 밝기 0~1 그대로 · 눈에 보이는 밝기 (아주 조금 부드럽게) */
  lamp: number;
  glow: number;
  /** 저녁인지 · 지금 어두운 정도 0~1 · 창과 가로등이 켜진 정도 */
  dusk: boolean;
  night: number;
  lit: number;
  ship: Ship;
  shipsIn: number;
};

/*
 * 등불 신호: LED 핀의 밝기(0~1)에서 「켜져 있다 · 꺼져 있다」 를 하나로 정한다.
 * 배 · 미션 · 깜빡인 횟수 · 값 칸이 모두 이 하나(on)를 본다 — 밝기를 저마다 다른 기준으로 다시 가르지 않는다.
 */

/** 켜짐 · 꺼짐을 가르는 기준 (사이 값에서는 바뀌지 않는다 — 흐린 불빛이 떨려도 여러 번 세지 않게) */
export const ON_ABOVE = 0.12, OFF_BELOW = 0.06;

export type Signal = {
  /** 지금 켜져 있는지 */
  on: boolean;
  /** 재는 시계(초, 실행 중에만 간다) · 지금 박자(켜짐 또는 꺼짐)가 시작된 때 */
  clock: number;
  since: number;
  /** 이번 판에서 꺼졌다가 켜진 횟수 (쉬던 등대가 실행을 시작해 처음 켜진 것도 한 번이다) */
  blinks: number;
  /** 방금 끝난 켜짐 · 꺼짐의 길이(초). 아직 못 쟀으면 0 */
  onSec: number;
  offSec: number;
  /** 이번 실행에서 꺼지는 것을 본 적이 있는지 (그 뒤에야 꺼져 있던 시간을 잴 수 있다) */
  fell: boolean;
};

export const newSignal = (): Signal => ({ on: false, clock: 0, since: 0, blinks: 0, onSec: 0, offSec: 0, fell: false });

/**
 * 새 판을 시작한다.
 *   restarted — 프로그램이 처음부터 다시 돈다 (실행을 새로 시작 · 모드 바꿈): 모두 처음으로. 등대는 꺼진 데서 시작한다.
 *   아니면 돌던 프로그램 그대로 판만 새로 (다시 도전): 횟수만 0 으로. 이미 켜져 있는 불은 깜빡인 것으로 세지 않고, 재던 박자는 이어서 잰다.
 */
export function restartSignal(k: Signal, restarted: boolean) {
  k.blinks = 0;
  if (!restarted) return;
  k.on = false; k.clock = 0; k.since = 0; k.onSec = 0; k.offSec = 0; k.fell = false;
}

/** 실행 중인 한 화면: 밝기를 읽어 켜짐 · 꺼짐과 박자를 잰다. step 은 재는 시계의 걸음(초). 멈춰 있는 동안에는 부르지 않는다 */
export function readSignal(k: Signal, level: number, step: number) {
  k.clock += step;
  if (!k.on && level > ON_ABOVE) {
    k.on = true;
    k.blinks += 1;
    if (k.fell) k.offSec = k.clock - k.since;
    k.since = k.clock;
  } else if (k.on && level < OFF_BELOW) {
    k.on = false;
    k.fell = true;
    k.onSec = k.clock - k.since;
    k.since = k.clock;
  }
}

export const DUSK = 0.76;
const freshShip = (u: number, n: number): Ship => ({ u, mode: u < U_HOLD ? "far" : "wait", speed: 0, drift: 0, dark: 99, bright: 0, n, size: 1, swap: false, cheer: 99 });
export const newWorld = (): World => ({ t: 0, lamp: 0, glow: 0, dusk: true, night: DUSK, lit: 1, ship: freshShip(U_HOLD, 0), shipsIn: 0 });

/** 실행을 새로 시작했을 때: 같은 배가 기다리는 곳에서 다시 들어온다 */
export function restartShip(w: World) {
  w.ship = { ...freshShip(U_HOLD, w.ship.n), size: w.ship.size };
  w.shipsIn = 0;
}

/** 다음 배 부르기: 지금 배가 사라지고 먼바다에서 새 배가 온다 */
export function callNextShip(w: World) { w.ship.swap = true; }

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const toward = (cur: number, goal: number, dt: number, rate: number) => cur + (goal - cur) * Math.min(1, dt * rate);
const P = new THREE.Vector3();

/**
 * 배를 한 화면만큼 움직인다.
 *   on · level — 지금 등대 불이 켜져 있는지(Signal.on)와 밝기 (장치가 낸 값)
 *   step — 불빛을 재는 시계의 걸음(초), dt — 화면의 걸음(초)
 * 멈춰 있는 동안(running 이 false)에는 불빛을 못 본 시간이 흐르지 않는다 — 배는 그 자리에서 기다린다.
 * 잔교에 막 닿았으면 true.
 */
export function sailShip(w: World, running: boolean, on: boolean, level: number, dt: number, step: number): boolean {
  const sh = w.ship;
  // 멈춰 있는 동안에는 배가 그 자리에 선다: 자리 · 빠르기 · 상태 어느 것도 바꾸지 않는다 (다시 실행하면 하던 대로 이어 간다)
  if (!running) return false;
  if (on) { sh.dark = 0; sh.bright = level; } else sh.dark += step;
  const sees = sh.dark < SIGNAL_GAP;

  if (sh.swap) {
    sh.size = Math.max(0, sh.size - dt * 4);
    if (sh.size <= 0) w.ship = { ...freshShip(0, sh.n + 1), size: 0, dark: sh.dark, bright: sh.bright };
    return false;
  }
  sh.size = Math.min(1, sh.size + dt * 2.5);
  if (sh.mode === "docked") { sh.cheer += dt; sh.speed = 0; return false; }

  // f: 기다리는 곳(0)에서 잔교(1)까지
  const f = (sh.u - U_HOLD) / (1 - U_HOLD), left = (1 - sh.u) * LANE_LEN;
  let goal = 0;
  if (f < 0) {
    // 먼바다: 불빛이 없어도 기다리는 곳까지는 온다
    sh.mode = "far";
    const toHold = (U_HOLD - sh.u) * LANE_LEN;
    goal = sees ? Math.max(CRUISE, Math.min(FAR_SPEED, toHold * 0.8 + CRUISE)) : Math.min(FAR_SPEED, toHold * 0.8 + 30);
  } else if (sees) {
    sh.mode = "sail";
    goal = CRUISE * (0.45 + 0.55 * clamp(sh.bright, 0, 1)) * clamp(left / 460, 0.3, 1);
    sh.drift = Math.max(0, sh.drift - 70 * dt);
  } else if (f < 0.1 || f > 0.72) {
    // 먼 곳 · 항구 안: 그 자리에서 기다린다
    sh.mode = "wait";
    sh.drift = Math.max(0, sh.drift - 30 * dt);
  } else if (sh.mode === "back") {
    goal = -BACK_SPEED;
    sh.drift = Math.max(0, sh.drift - 60 * dt);
    if (sh.drift <= 12) sh.mode = "drift";
  } else {
    // 섬 앞에서 불빛을 잃었다: 암초 쪽으로 밀리다가, 가까워지면 물러난다
    sh.mode = "drift";
    sh.drift += DRIFT_SPEED * dt;
    LANE.getPointAt(sh.u, P);
    const room = clamp(Math.hypot(P.x - REEF[0], P.z - REEF[2]) - 600, 110, 260);
    if (sh.drift >= room) sh.mode = "back";
  }
  sh.speed = toward(sh.speed, goal, dt, goal === 0 ? 1.8 : 1.5);
  sh.u = clamp(sh.u + (sh.speed * dt) / LANE_LEN, 0, 1);
  if (sh.u >= 0.9995 && sees) {
    sh.u = 1; sh.mode = "docked"; sh.speed = 0; sh.drift = 0; sh.cheer = 0;
    w.shipsIn += 1;
    return true;
  }
  return false;
}

/** 배의 자리와 방향 (장면에 놓을 때) */
const TAN = new THREE.Vector3();
export function shipPose(sh: Ship, out: { x: number; z: number; yaw: number }) {
  LANE.getPointAt(sh.u, P);
  LANE.getTangentAt(sh.u, TAN);
  // 밀릴 때는 암초 쪽으로 자리를 옮기고 뱃머리도 조금 돌아간다
  const dx = REEF[0] - P.x, dz = REEF[2] - P.z, d = Math.hypot(dx, dz) || 1;
  out.x = P.x + (dx / d) * sh.drift;
  out.z = P.z + (dz / d) * sh.drift;
  const yaw = Math.atan2(-TAN.z, TAN.x);
  let turn = Math.atan2(-dz, dx) - yaw;
  turn = Math.atan2(Math.sin(turn), Math.cos(turn));
  out.yaw = yaw + clamp(turn, -1, 1) * 0.32 * (sh.drift / 260);
}
