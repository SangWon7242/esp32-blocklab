import type { Behavior } from "../engine";
import { program } from "./program";

/**
 * 27장 LED 막대 그래프 — 미션 「다이얼로 막대」 (mission_dial_bar.py):
 * 35번 다이얼 값(0~4095)을 읽어 bar = value * 9 // 4096 칸으로 바꾸고, 74HC595(DS 23 · SHCP 5 · STCP 2)의 LED 막대를
 * 왼쪽(Q0)부터 bar 칸 켠다 (show_bar(bar) = show_bits(2 ** bar - 1)). 0.1초마다 되풀이.
 */
const behavior: Behavior = program(function* (b) {
  for (;;) {
    const value = b.adc(35);
    const bar = Math.floor((value * 9) / 4096);
    b.shift595(2 ** bar - 1);
    b.print(`${value} ${bar}`);
    yield 0.1;
  }
});
export default behavior;
