import * as THREE from "three";
import type { Board } from "@/track/sim/engine";
import { outputById } from "@/track/projects/modules";

/*
 * 주차 차단기 월드의 자리와 길 (cm). 차단기는 z = 0 에 가로놓여 있고, 차는 큰길(+z 쪽)에서 들어와 -z 쪽 주차장으로 간다.
 * 여기에는 「세상의 모양」 만 있다 — 차단기를 언제 여는지는 보드(시뮬레이션)가 정한다.
 */

export const CAR = { len: 380, half: 190, h: 138, side: 93, body: 88 } as const;

/** 큰길: 먼 쪽 차로(-x 로 달린다) · 가까운 쪽 차로(+x 로 달린다) */
export const ROAD = { z0: 590, z1: 1230, far: 750, near: 1070, mid: 910, half: 4900, loop: 9200 } as const;
/** 진입로 */
export const LANE = { half: 118, walk0: 470, lotZ: -110 } as const;
export const LOT = { x: 820, z0: -1050, z1: -110, slotZ: -760, slots: [-125, 125, -375, 375], parked: [-625, 625] } as const;

/** 차단기: 축 자리 · 팔 길이 · 다 올라갔을 때의 각 */
export const GATE = { pivotX: -150, pivotY: 102, arm: 300, thick: 9, max: THREE.MathUtils.degToRad(86), travel: 0.7 } as const;
/** 정지선에 섰을 때 차 앞머리의 z */
export const STOP_FRONT = 60;
/** 센서 자리: z 와 차 옆면까지의 틈 */
export const SENSOR = { sonicZ: 51, sonicGap: 8, irZ: 55, irGap: 6 } as const;

/** 해가 있는 쪽 · 그림자가 덮는 반지름 (장면 정의와 동네 굽기가 함께 쓴다) */
export const SUN: [number, number, number] = [-0.45, 1, 0.55];
export const SHADE_R = 1700;

/** 서보의 닫힌 각 · 열린 각: 부품 목록(modules.ts)의 끄기 · 켜기가 실제로 명령하는 각을 읽는다 */
export const SERVO = (() => {
  const servo = outputById("servo");
  const probe = (fn: ((b: Board, p: Record<string, number>, word: string) => void) | undefined, fallback: number) => {
    let angle = fallback;
    try { fn?.({ servo: (_pin: number, a: number) => { angle = a; } } as unknown as Board, { pin: 0 }, ""); } catch { /* 읽지 못하면 기본값 */ }
    return angle;
  };
  const off = probe(servo?.sim.off, 0), on = probe(servo?.sim.on, 180);
  return { off, on: on === off ? off + 180 : on };
})();

/** 서보 각도 → 팔이 올라간 정도 0~1 */
export const upOf = (deg: number) => THREE.MathUtils.clamp((deg - SERVO.off) / (SERVO.on - SERVO.off), 0, 1);

/** 차 옆모습(kit 의 Car 와 같은 꼴): 앞머리에서 p cm 뒤의 높이 */
const PROFILE: [number, number][] = [[0, 60], [8, 69], [91, 83], [148, 138], [289, 138], [338, 80], [380, 72]];
export function roofAt(p: number): number {
  if (p <= 0 || p >= CAR.len) return 0;
  for (let k = 1; k < PROFILE.length; k++) {
    const [p1, h1] = PROFILE[k];
    if (p <= p1) { const [p0, h0] = PROFILE[k - 1]; return h0 + ((h1 - h0) * (p - p0)) / (p1 - p0); }
  }
  return 0;
}

/** 차 앞머리가 frontZ 에 있을 때, 팔이 차에 닿지 않으려면 올라가 있어야 하는 정도 (0 이면 닿을 것이 없다) */
export function needUp(frontZ: number): number {
  const top = roofAt(-frontZ) + 3, under = GATE.pivotY - GATE.thick / 2;
  if (top <= under) return 0;
  return Math.atan2(top - under, -CAR.body - GATE.pivotX) / GATE.max;
}

/** 길 옆 센서에서 차까지의 거리: 차가 다가올 때는 앞머리까지, 옆을 지날 때는 옆면까지. 지나갔거나 없으면 Infinity */
export function sensorCm(frontZ: number | null, sensorZ: number, gap: number): number {
  if (frontZ === null) return Infinity;
  const d = frontZ - sensorZ;
  if (d > 0) return Math.hypot(d, gap);
  return d >= -CAR.len ? gap : Infinity;
}

/* ── 주민 차가 달리는 길: 큰길 → 돌아 들어오기 → 진입로 → 주차 칸 ── */

export type Path = {
  x: Float32Array; z: Float32Array; h: Float32Array; s: Float32Array; len: number;
  /** 돌기 시작 · 진입로 시작 · 정지선 · 차단기 바로 앞 · 다 지나감 */
  sB: number; sC: number; sStop: number; sArm: number; sPass: number;
};

const TURN = 230, START_X = 3000, C_Z0 = 520, C_Z1 = -210;
export const FRONT_MAX = C_Z0 - CAR.half;

export function makePath(slotX: number): Path {
  const px: number[] = [], pz: number[] = [];
  const push = (x: number, z: number) => { px.push(x); pz.push(z); };
  push(START_X, ROAD.far);
  const cx = TURN, cz = ROAD.far - TURN;
  for (let k = 0; k <= 26; k++) { const a = Math.PI / 2 + (Math.PI / 2) * (k / 26); push(cx + TURN * Math.cos(a), cz + TURN * Math.sin(a)); }
  const sBn = 1, sCn = px.length - 1;
  push(0, C_Z1);
  const b0 = new THREE.Vector2(0, C_Z1), b1 = new THREE.Vector2(0, C_Z1 - 220), b2 = new THREE.Vector2(slotX, LOT.slotZ + 290), b3 = new THREE.Vector2(slotX, LOT.slotZ);
  const curve = new THREE.CubicBezierCurve(b0, b1, b2, b3);
  for (let k = 1; k <= 30; k++) { const p = curve.getPoint(k / 30); push(p.x, p.y); }
  const n = px.length, s = new Float32Array(n), h = new Float32Array(n);
  for (let k = 1; k < n; k++) s[k] = s[k - 1] + Math.hypot(px[k] - px[k - 1], pz[k] - pz[k - 1]);
  for (let k = 0; k < n; k++) {
    const a = Math.max(0, k - 1), b = Math.min(n - 1, k + 1);
    let ang = Math.atan2(-(pz[b] - pz[a]), px[b] - px[a]);
    // 각이 끊기지 않게 (큰길에서는 π, 진입로에서는 π/2 둘레)
    if (ang < -Math.PI / 2) ang += Math.PI * 2;
    h[k] = ang;
  }
  h[0] = Math.PI; h[sBn] = Math.PI; h[sCn] = Math.PI / 2; h[sCn + 1] = Math.PI / 2; h[n - 1] = Math.PI / 2;
  const sC = s[sCn];
  return {
    x: Float32Array.from(px), z: Float32Array.from(pz), h, s, len: s[n - 1],
    sB: s[sBn], sC, sStop: sC + (FRONT_MAX - STOP_FRONT), sArm: sC + (FRONT_MAX - 12), sPass: sC + (FRONT_MAX + CAR.len + 15),
  };
}

export type Pose = { x: number; z: number; h: number };
export function poseAt(p: Path, s: number, out: Pose): Pose {
  const v = Math.max(0, Math.min(p.len, s));
  let lo = 0, hi = p.s.length - 1;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (p.s[mid] <= v) lo = mid; else hi = mid; }
  const span = p.s[hi] - p.s[lo], t = span > 0 ? (v - p.s[lo]) / span : 0;
  out.x = p.x[lo] + (p.x[hi] - p.x[lo]) * t;
  out.z = p.z[lo] + (p.z[hi] - p.z[lo]) * t;
  out.h = p.h[lo] + (p.h[hi] - p.h[lo]) * t;
  return out;
}

/** 진입로 위(차단기를 다 지나기 전)에 있으면 앞머리의 z, 아니면 null */
export function frontZOf(p: Path, s: number): number | null {
  if (s < p.sC || s > p.sPass + 40) return null;
  return FRONT_MAX - (s - p.sC);
}
/** 앞머리가 frontZ 에 오는 길 위의 자리 */
export const sOfFront = (p: Path, frontZ: number) => p.sC + (FRONT_MAX - frontZ);

/** 목표로 한 걸음 (넘지 않게) */
export const toward = (cur: number, goal: number, step: number) => (cur < goal ? Math.min(goal, cur + step) : Math.max(goal, cur - step));

/* ── 실제 보드에서 거리 · 장애물 센서가 차 자리를 정할 때 ── */

/** 차단기 앞: 앞머리가 이 안에 있으면 「차단기 앞에 와 있다」 (정지선 둘레) */
export const GATE_ZONE = 110;
/** 장애물 감지 센서가 아무것도 못 볼 때 차를 세워 두는 자리 (센서에 닿기 전) */
export const IR_AWAY = 230;
/** 들어간 차를 센서가 「놓았다」 고 보는 거리: 들어갈 때보다 이만큼 넘게 멀어져야 한다 */
export const SENSE_LEAVE = 40;

/** 실물 초음파가 잰 거리(cm) → 차 앞머리의 z. 아직 잰 값이 없으면 진입로 끝(가장 먼 자리) */
export function frontOfCm(cm: number | undefined): number {
  if (cm === undefined) return FRONT_MAX;
  return THREE.MathUtils.clamp(SENSOR.sonicZ + Math.sqrt(Math.max(0, cm * cm - SENSOR.sonicGap ** 2)), 12, FRONT_MAX);
}

/**
 * 센서가 차 자리를 정하는 동안의 상태.
 *   enter — 차가 차단기로 들어가기 시작했다 (그 뒤로는 센서가 놓쳐도 팔이 올라가 있는 동안 계속 간다)
 *   hold  — 차가 들어갔다. 센서가 그 차를 놓기 전에는 다음 차가 오지 않는다 (새로 감지한 것이 없는데 또 지나가지 않게)
 *   from  — 들어가기 시작할 때 센서가 본 앞머리 z
 */
export type Sense = { enter: boolean; hold: boolean; from: number };

/** 팔이 올라가 있고(go) 센서가 본 차가 차단기 앞에 있을 때만 들어가기 시작한다. 팔이 내려오면 다시 센서를 따른다 */
export function senseEnter(sn: Sense, front: number, go: boolean): boolean {
  if (!go) sn.enter = false;
  else if (!sn.enter && front <= GATE_ZONE) { sn.enter = true; sn.from = front; }
  return sn.enter;
}

/** 다음 차가 와도 되는지: 들어간 차를 센서가 놓았다 (들어갈 때보다 SENSE_LEAVE 넘게 멀어졌다) */
export function senseFreed(sn: Sense, front: number): boolean {
  if (sn.hold && front >= sn.from + SENSE_LEAVE) sn.hold = false;
  return !sn.hold;
}

/* ── 「지나가면 다시 닫기」 판정 ── */

/** 팔이 이보다 낮으면 다 닫힌 것으로 본다 */
export const CLOSED_UP = 0.1;
/** 차가 없는데 열려 있어도 되는 시간(초) */
export const IDLE_MAX = 5;

/** 판정이 기억하는 것: 지난 화면까지 지나간 차 · 닫힌 것을 본 차 · 닫힘을 기다리는 중인지 · 차 없이 열려 있던 시간 */
export type CloseMemo = { last?: number; sure?: number; open?: boolean; idle?: number };

/**
 * 차가 지나갈 때마다 그 뒤에 팔이 다 내려왔는지 본다 (memo 를 그 자리에서 고친다). 닫힌 것을 본 차만 sure 에 센다 —
 * 앞 차 뒤에 닫지 않은 채 다음 차가 지나가면 앞 차는 세지 않는다.
 *   got — 이번 미션에서 지나간 차 수 · up — 팔이 올라간 정도 0~1 · near — 진입로에 차가 있는지
 */
export function closeAfter(memo: CloseMemo, got: number, up: number, near: boolean, dt: number): void {
  const closed = up < CLOSED_UP;
  if (got > (memo.last ?? 0)) memo.open = true;
  memo.last = got;
  if (memo.open && closed) { memo.open = false; memo.sure = (memo.sure ?? 0) + 1; }
  else memo.sure = memo.sure ?? 0;
  memo.idle = closed ? 0 : near ? memo.idle ?? 0 : (memo.idle ?? 0) + dt;
}
