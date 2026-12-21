import type { Behavior } from "../engine";
import { program } from "./program";

/**
 * 28장 두 가지 부저 — 미션 2 사이렌 (mission_siren.py):
 * 버튼(14)을 누르고 있는 동안 32번 수동 부저가 960 Hz · 770 Hz 를 0.3초씩 번갈아 울리고, 떼면 조용하다.
 * 25번 능동 부저는 준비만 하고 쓰지 않는다 (꺼진 채).
 */
const behavior: Behavior = program(function* (b) {
  b.write(25, 0);
  b.tone(32, 0);
  for (;;) {
    if (b.read(14) === 0) {
      b.tone(32, 960);
      yield 0.3;
      b.tone(32, 0);
      b.tone(32, 770);
      yield 0.3;
      b.tone(32, 0);
    } else {
      b.tone(32, 0);
    }
    yield 0.01;
  }
});
export default behavior;
