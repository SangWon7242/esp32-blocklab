import { program } from "./program";

/**
 * 48장 리듬 게임 — 설계 코드(design_rhythm.py)를 그대로 옮긴다.
 * 노래(떴다 떴다 비행기)의 음표마다 OLED 에 PRESS · SCORE · COMBO · BEST 를 띄우고,
 * 74HC595 LED 8개(DS 23 · SHCP 5 · STCP 2)에 불빛 음표를 7번 칸 → 0번 칸으로 0.2초씩 떨어뜨린다(0.02초씩 10번 살피기).
 * 처음 누른 순간의 칸이 0 이고 맞는 버튼(1 · 2 · 3 · 4 = 13 · 14 · 27 · 26, 누르면 0)이면 점수 · 콤보 + 1, 기록 갱신,
 * 그 버튼의 음(도 262 · 레 294 · 미 330 · 솔 392Hz)을 수동 부저(25)로 0.15초. 아니면 콤보 0. 손을 뗄 때까지 기다리고 0.25초 쉰다.
 */
const BUTTONS = [13, 14, 27, 26];
const PITCH = [262, 294, 330, 392];
const SONG = [3, 2, 1, 2, 3, 3, 3, 2, 2, 2, 3, 4, 4];

export default program(function* (b) {
  const readKey = () => {
    for (let i = 0; i < BUTTONS.length; i++) if (b.read(BUTTONS[i]) === 0) return i + 1;
    return 0;
  };
  let score = 0;
  let combo = 0;
  let best = 0;
  b.tone(25, 0);
  b.shift595(0);
  while (true) {
    for (const note of SONG) {
      b.oled([`PRESS ${note}`, `SCORE ${score}`, `COMBO ${combo}`, `BEST ${best}`]);
      let pressedAt = -1;
      let key = 0;
      for (let pos = 7; pos >= 0; pos--) {
        b.shift595(1 << pos);
        for (let i = 0; i < 10; i++) {
          const k = readKey();
          if (k > 0 && pressedAt === -1) {
            pressedAt = pos;
            key = k;
          }
          yield 0.02;
        }
      }
      b.shift595(0);
      if (pressedAt === 0 && key === note) {
        score = score + 1;
        combo = combo + 1;
        if (combo > best) best = combo;
        b.tone(25, PITCH[note - 1]);
        yield 0.15;
        b.tone(25, 0);
      } else {
        combo = 0;
      }
      while (readKey() > 0) yield 0.01;
      yield 0.25;
    }
  }
});
