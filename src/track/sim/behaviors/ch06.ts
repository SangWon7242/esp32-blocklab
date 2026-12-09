import type { Behavior } from "../engine";
import { program } from "./program";

/**
 * 6장 초시계와 타이머 — 파트 2 타이머에 미션 둘을 더한 꼴 (mission_beep3.py + extra2_reset.py):
 * 숫자 화면(TM1637)에 분:초. a 버튼(14)을 누를 때마다 10초 더하고, b 버튼(27)을 누르면 1초씩 줄인다.
 * 0 이 되는 순간 25번 수동 부저가 세 번 울린다. 줄어드는 동안 두 버튼을 함께 누르면 소리 없이 0:00 으로.
 */
const behavior: Behavior = program(function* (b) {
  const show = (total: number) => {
    const m = Math.floor(total / 60), s = total % 60;
    b.tm(`${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`); // tm.numbers(total // 60, total % 60, True)
  };
  b.tone(25, 0);
  let total = 0;
  for (;;) {
    // ① 시간 정하기: b 버튼을 누를 때까지
    while (b.read(27) === 1) {
      if (b.read(14) === 0) {
        total = total + 10;
        yield 0.3;
      }
      show(total);
      yield 0.05;
    }
    // ② 1초마다 하나씩 줄이기
    while (total > 0) {
      yield 1;
      total = total - 1;
      show(total);
      if (total === 0) {
        // ③ 세 번 울리기
        for (let i = 0; i < 3; i++) {
          b.tone(25, 880);
          yield 0.3;
          b.tone(25, 0);
          yield 0.2;
        }
      }
      if (b.read(14) === 0 && b.read(27) === 0) {
        total = 0;
        show(0);
      }
    }
    // 두 반복문을 모두 건너뛰면(b 를 누른 채 0:00) 보드는 곧바로 다시 돈다 — 여기서는 아주 잠깐 쉬어 멈추지 않게
    yield 0;
  }
});
export default behavior;
