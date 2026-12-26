/*
 * 자동문의 치수와 초음파 센서가 보는 범위.
 * 길이는 cm, 문은 z = 0 에 서 있고 길은 +z 쪽이다. 센서는 문틀 기둥에 가슴 높이로 붙어 +z 를 똑바로 본다.
 * 센서 값은 「센서 앞 좁은 부채꼴(±15°) 안에서 가장 가까운 몸까지의 거리」 다 — 화면의 1cm 가 센서의 1cm.
 */

/** 문짝 하나의 폭 · 높이 */
export const LEAF = 65, DOOR_H = 208;
/** 센서의 눈 (문틀 기둥 앞면) */
export const SENSOR: [number, number, number] = [-70, 118, 12];
/** 손님이 걸어오는 줄 (센서 바로 앞) · 문을 지나는 자리 */
export const LANE_X = -52, PASS_X = -40;
/** 몸의 반지름: 센서가 보는 몸 · 문짝에 걸리는 몸 */
export const BODY_R = 22, CLEAR_R = 19;
export const CONE = (15 * Math.PI) / 180;
/** 아무것도 없을 때의 값 */
export const MAX_CM = 400;
/** 몸이 지나갈 만큼 문이 열린 정도 (0~1) */
export const OPEN_OK = (Math.abs(PASS_X) + CLEAR_R) / LEAF;
/** 줄에서 설 수 있는 가장 가까운 자리 · 가장 먼 자리 · 손님이 서서 기다리는 자리 */
export const Z_MIN = 30, Z_FAR = 330, STOP_Z = 32;

const SIN = Math.sin(CONE), COS = Math.cos(CONE);

/** 센서에서 그 몸(바닥의 원)까지 거리. 부채꼴 밖이면 Infinity */
export function seen(x: number, z: number, r = BODY_R): number {
  const dx = x - SENSOR[0], dz = z - SENSOR[2];
  if (dz <= 0) return Infinity;
  const d = Math.hypot(dx, dz);
  if (Math.abs(Math.atan2(dx, dz)) <= CONE) return Math.max(2, d - r);
  // 몸의 가운데는 부채꼴 밖: 부채꼴 가장자리 선이 몸에 닿는 점까지
  const ex = Math.sign(dx) * SIN, along = dx * ex + dz * COS, off2 = d * d - along * along;
  if (along <= 0 || off2 >= r * r) return Infinity;
  return Math.max(2, along - Math.sqrt(r * r - off2));
}

/** 실제 보드가 잰 거리(cm)만큼 떨어진 줄 위의 자리 (z) */
export function laneZFor(cm: number): number {
  let lo = Z_MIN, hi = Z_FAR;
  if (!(cm > seen(LANE_X, lo))) return lo;
  if (cm >= seen(LANE_X, hi)) return hi;
  for (let k = 0; k < 18; k++) {
    const mid = (lo + hi) / 2;
    if (seen(LANE_X, mid) < cm) lo = mid; else hi = mid;
  }
  return (lo + hi) / 2;
}
