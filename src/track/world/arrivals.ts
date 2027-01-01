import { BIKE } from "./roadScale";
/*
 * 코드의 출력을 따라 움직이는 탈것의 자리 계산 (화면을 모른다).
 *   기차(12강): 부저에서 소리가 나면 들어와 서고, 조용해지면 떠난다
 *   비행기(52강): 초록 · 노랑 · 빨강 LED 를 따라 달리고, 천천히 가고, 선다
 */

export type Train = { x: number; quiet: number; called: boolean };
/** 화면 밖에서 기다리는 자리 · 지나가 사라지는 자리 (승강장 가운데가 0, 기차는 +x 에서 -x 로 간다) */
export const SUBWAY_LENGTH = 510;
export const CARRIAGES = 3;
export const carriageCentre = (index: number) => index * (SUBWAY_LENGTH + 10) - 40;
const tail = carriageCentre(CARRIAGES - 1) + SUBWAY_LENGTH / 2;
export const TRAIN_FROM = 980, TRAIN_TO = -800 - tail;
/** 이 시간(초)만큼 조용하면 떠난다. 음 사이의 짧은 쉼에는 떠나지 않는다 */
export const TRAIN_WAIT = 3;
const CRUISE = 430;

export const newTrain = (): Train => ({ x: TRAIN_FROM, quiet: 0, called: false });

export function moveTrain(t: Train, sounding: boolean, dt: number): Train {
  const quiet = sounding ? 0 : t.quiet + dt;
  const called = t.called || sounding;
  if (!called) return { x: t.x, quiet, called };
  // 떠나기 시작한 기차는 다 지나간 뒤에야 다시 부를 수 있다
  if (t.x < 0 || (t.x === 0 && quiet >= TRAIN_WAIT)) {
    const x = t.x - Math.min(CRUISE, 40 - t.x * 1.6) * dt;
    return x > TRAIN_TO ? { x, quiet, called } : newTrain();
  }
  // 가까워질수록 천천히
  const x = t.x - Math.min(CRUISE, 14 + t.x * 1.5) * dt;
  return { x: Math.max(0, x), quiet: x > 0 ? 0 : quiet, called };
}

/** 지상 유도 신호(LED 밝기 0~1)에 맞는 비행기 빠르기 (초당) */
export function taxiSpeed({ red, yellow, green }: { red: number; yellow: number; green: number }): number {
  if (red) return 0;
  return yellow ? 22 : green ? 58 : 0;
}

/** 자전거 산책(14강): 화면 안의 길을 왕복하고 양 끝에서 둥글게 돌아선다. d = 달린 거리 */
export function ridePath(d: number, from = -44, to = 104, z = BIKE.centre, r = BIKE.lane): { x: number; z: number; turn: number } {
  const straight = to - from, bend = Math.PI * r;
  const half = straight + bend, leg = ((d % (half * 2)) + half * 2) % (half * 2);
  const back = leg >= half, p = back ? leg - half : leg, side = back ? -1 : 1;
  if (p <= straight) return { x: back ? to - p : from + p, z: z + side * r, turn: back ? Math.PI : 0 };
  const a = (p - straight) / r;
  return { x: (back ? from : to) + side * Math.sin(a) * r, z: z + side * Math.cos(a) * r, turn: a + (back ? Math.PI : 0) };
}
