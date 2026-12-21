import type { Behavior } from "../engine";
import { idiv, program, randint } from "./program";

/**
 * 30장(S27) 버튼 다섯 개 메뉴 — 파트 2 의 완성 꼴 (mission2_dice.py + extra_stopwatch.py):
 * 다음(14) · OK(27) · 뒤로(26) · A(25) · B(33) 풀업 버튼 다섯 개와 OLED. 지금 상태(mode)를 기억하고,
 * 버튼은 상태만 바꾸고 화면은 상태를 보고 그린다.
 *   - MENU: 다음 = 가리키는 칸(cursor) 옮기기(손을 뗄 때까지 기다림), OK = 그 칸의 상태로
 *   - COUNTER: A = +1(한 번 누르면 하나), B = 0 / STOPWATCH: A = 시작(처음부터), B = 멈춤 / DICE: A = 1~6 굴리기
 *   - MENU 가 아닌 상태에서 뒤로 = MENU
 * OLED 그림은 글자로: 한 줄이 한 글줄(y 0 · 16 · 32 · 48)
 */
const ITEMS = ["COUNTER", "STOPWATCH", "DICE"];

const behavior: Behavior = program(function* (b) {
  let mode = "MENU";
  let cursor = 0;
  let count = 0;
  let dice = 1;
  let running = false;
  let start = 0;
  let sec = 0;
  for (;;) {
    if (mode === "MENU") {
      if (b.read(14) === 0) {
        cursor = cursor + 1;
        if (cursor === 3) cursor = 0;
        while (b.read(14) === 0) yield 0.01;
      }
      if (b.read(27) === 0) mode = ITEMS[cursor];
    } else if (b.read(26) === 0) {
      mode = "MENU";
    }
    if (mode === "COUNTER") {
      if (b.read(25) === 0) {
        count = count + 1;
        while (b.read(25) === 0) yield 0.01;
      }
      if (b.read(33) === 0) count = 0;
    }
    if (mode === "DICE" && b.read(25) === 0) dice = randint(1, 6);
    if (mode === "STOPWATCH") {
      if (b.read(25) === 0) {
        start = b.t;
        running = true;
      }
      if (b.read(33) === 0) running = false;
    }
    if (running) sec = idiv(Math.round((b.t - start) * 1000), 1000);

    if (mode === "MENU") b.oled(["", ...ITEMS.map((name, i) => `${i === cursor ? ">" : " "} ${name}`)]);
    else if (mode === "COUNTER") b.oled(["COUNTER", "", String(count), "A +1  B 0"]);
    else if (mode === "DICE") b.oled(["DICE", "", String(dice), "A = ROLL"]);
    else b.oled(["STOPWATCH", "", `${sec} s`, "A START  B STOP"]);
    yield 0.1;
  }
});
export default behavior;
