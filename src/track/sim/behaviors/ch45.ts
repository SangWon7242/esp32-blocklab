import { CARDS } from "../engine";
import { program } from "./program";

/**
 * 45장 비밀 금고 — 미션 2 정답(mission_two_step.py)을 그대로 옮긴다.
 * step 1: 등록 카드면 step 2 (아직 열지 않음), 모르는 카드면 WHO? 1초.
 * step 2: 버튼 1 · 2 · 3(14 · 27 · 26, 누르면 0)으로 누른 번호를 모아 세 자리면 비밀번호 [1, 3, 2] 와 비교.
 *   같으면 서보(4) 90도 → 3초 → 0도, wrong 0 · step 1. 다르면 wrong + 1, 3 이면 10초 LOCKED + 880Hz(25) 경고음 뒤 wrong 0 · step 1.
 */
const SECRET = [1, 3, 2];
const BUTTONS: [number, number][] = [[14, 1], [27, 2], [26, 3]];

export default program(function* (b) {
  const show = (a: string, c: string) => b.oled([a, c]);
  const anyDown = () => BUTTONS.some(([pin]) => b.read(pin) === 0);
  let entered: number[] = [];
  let step = 1;
  let wrong = 0;
  b.tone(25, 0);
  b.servo(4, 0);
  show("TAG CARD", "");
  while (true) {
    if (step === 1) {
      const uid = b.card();
      if (uid) {
        if (uid === CARDS.known) {
          step = 2;
          show("CODE", "");
        } else {
          show("WHO?", "");
          yield 1;
          show("TAG CARD", "");
        }
      }
    } else {
      let key = 0;
      for (const [pin, n] of BUTTONS) if (!key && b.read(pin) === 0) key = n;
      if (key > 0) {
        entered.push(key);
        show("CODE", "*".repeat(entered.length));
        while (anyDown()) yield 0.01; // 손을 뗄 때까지
      }
      if (entered.length === 3) {
        if (entered.every((v, i) => v === SECRET[i])) {
          show("OPEN", "");
          b.servo(4, 90);
          yield 3;
          b.servo(4, 0);
          wrong = 0;
          step = 1;
          show("TAG CARD", "");
        } else {
          wrong = wrong + 1;
          show("WRONG", `${wrong} / 3`);
          yield 1;
          if (wrong === 3) {
            for (let i = 0; i < 10; i++) {
              show("LOCKED", `${10 - i} sec`);
              b.tone(25, 880);
              yield 0.5;
              b.tone(25, 0);
              yield 0.5;
            }
            wrong = 0;
            step = 1;
            show("TAG CARD", "");
          } else {
            show("CODE", "");
          }
        }
        entered = [];
      }
    }
    yield 0.05;
  }
});
