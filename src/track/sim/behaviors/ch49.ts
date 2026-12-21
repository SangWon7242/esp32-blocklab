import type { Behavior } from "../engine";
import { program } from "./program";

/**
 * F22 자동 블라인드 — mission_blind.py (통합 미션 정답): 누른 순간(전 1 · 지금 0)에만 모드를 바꾸고,
 * 자동(0)은 빛 값 1500 · 3000 으로 0 · 90 · 180도, 수동(1)은 손잡이 0~4095 → 0~180도.
 */
const behavior: Behavior = program(function* (b) {
  b.servo(4, 0);
  let mode = 0;
  let previous = 1;
  for (;;) {
    const pressed = b.read(14);
    if (pressed === 0 && previous === 1) {
      mode = 1 - mode;
      b.print(String(mode));
      yield 0.2;
    }
    previous = pressed;
    if (mode === 0) {
      const value = b.adc(34);
      b.servo(4, value < 1500 ? 0 : value < 3000 ? 90 : 180);
    } else {
      b.servo(4, Math.floor((b.adc(35) * 180) / 4095));
    }
    yield 0.05;
  }
});
export default behavior;
