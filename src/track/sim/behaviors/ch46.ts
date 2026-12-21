import type { Behavior } from "../engine";
import { program, setColor } from "./program";

/**
 * 46장 주차장 빈자리 안내 — 미션 2 정답 mission2_sign.py:
 * 바퀴마다 빈자리 2 에서 1번 칸(초음파 trig 13, 10cm 안)과 2번 칸(장애물 감지 센서 17번, 0 이면 차)에 차가 있으면 하나씩 빼고,
 * 숫자 화면(TM1637 18 · 19)에 빈자리 수, RGB(27 · 25 · 26)는 빈자리가 있으면 초록 · 없으면 빨강. 0.5초마다
 */
const RGB: [number, number, number] = [27, 25, 26];

const behavior: Behavior = program(function* (b) {
  yield 2;
  for (;;) {
    const d = Math.floor(b.distance(13));
    let free = 2;
    if (d < 10) free -= 1;
    if (b.read(17) === 0) free -= 1;
    b.print(`FREE ${free}`);
    b.tm(String(free).padStart(4, " "));
    setColor(b, RGB, free > 0 ? [0, 100, 0] : [100, 0, 0]);
    yield 0.5;
  }
});
export default behavior;
