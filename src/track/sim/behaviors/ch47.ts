import type { Behavior } from "../engine";
import { program, randint } from "./program";

/** 47장: design_reaction.py 와 같은 차례. 반칙(먼저 누름 · 다른 번호 · 9999ms 넘김)은 횟수에 넣지 않고, 끝나면 평균과 가장 빠른 기록을 번갈아 보여 준다. */
const behavior: Behavior = program(function* (b) {
  const buttons = [14, 27, 26, 25, 33];
  const leds = [13, 16, 17, 23, 32];
  const pressed = () => buttons.findIndex((pin) => b.read(pin) === 0) + 1;
  const light = (target: number) => leds.forEach((pin, i) => b.write(pin, Number(target === i + 1)));
  let count = 0;
  let total = 0;
  let best = 9999;
  b.write(4, 0);
  light(0);
  while (count < 5) {
    while (pressed() !== 0) yield 0.01;
    const target = randint(1, 5);
    const wait = randint(1000, 3000);
    let start = b.t;
    let foul = false;
    b.tm("    ");
    while (Math.round((b.t - start) * 1000) < wait && !foul) {
      if (pressed() !== 0) foul = true;
      yield 0.001;
    }
    let elapsed = 0;
    if (!foul) {
      light(target);
      start = b.t;
      let hit = 0;
      while (hit === 0 && elapsed < 9999) {
        hit = pressed();
        elapsed = Math.round((b.t - start) * 1000);
        yield 0.001;
      }
      light(0);
      if (hit !== target || elapsed >= 9999) foul = true;
    }
    if (foul) {
      b.tm("----");
      b.print("반칙이에요, 다시 해요");
      b.write(4, 1);
      yield 0.3;
      b.write(4, 0);
      yield 0.7;
    } else {
      count += 1;
      total += elapsed;
      if (elapsed < best) best = elapsed;
      b.tm(String(elapsed));
      b.print(`기록 ms ${elapsed}`);
      yield 1;
    }
  }
  const average = Math.floor(total / 5);
  b.print(`평균 ms ${average}`);
  b.print(`가장 빠른 ms ${best}`);
  for (;;) {
    b.tm(String(average));
    yield 2;
    b.tm(String(best));
    yield 2;
  }
});
export default behavior;
