import type { Behavior, Board } from "../engine";
import { program, webAccept } from "./program";

/**
 * 50장 교실 쾌적 지킴이 2 — 통합 미션 mission_keeper.py:
 * 폰 페이지가 2초마다 새로 고칠 때마다 한 바퀴. 2초가 지났으면 4번 DHT11 온도를 재서 리스트(최근 10개)에 붙이고,
 * OLED 에 맨 위 「T:24 MAX:26」 + 꺾은선 그래프(시뮬레이터 OLED 는 글자 화면이라 높이 글자 ▁~█ 로), 28도 이상이면 팬(13 · 12)을 돌린다.
 * 폰에는 기록 한 줄마다 「24C ##############」(# = 온도 − 10 개)
 */
const IP = "192.168.0.50";
const TITLE = "교실 쾌적 지킴이";
const SPARK = "▁▂▃▄▅▆▇█";

/** plot(temps, 10, 40) 를 글자 한 줄로: 10도 = ▁, 40도 = █ */
export function sparkline(values: number[], low = 10, high = 40): string {
  return values
    .map((v) => SPARK[Math.max(0, Math.min(SPARK.length - 1, Math.round(((v - low) * (SPARK.length - 1)) / (high - low))))])
    .join("");
}

/** 폰 한 줄. 화면 목록이 줄 글을 열쇠로 쓰므로 같은 온도 줄이 겹치지 않게 보이지 않는 글자(폭 0)를 덧붙인다 */
const row = (v: number, k: number) => `${v}C ${"#".repeat(Math.max(0, v - 10))}${"\u200b".repeat(k)}`;

function fan(b: Board, on: boolean) {
  b.pwm(13, on ? 1 : 0); // forward(1023) · stop()
  b.pwm(12, 0);
}

const behavior: Behavior = program(function* (b) {
  yield 1; // wifi_connect: 공유기에 붙을 때까지
  b.print(`IP: ${IP}`);
  b.print(IP);
  const temps: number[] = [];
  let saved = b.t;
  for (;;) {
    yield* webAccept(b, ["/"]); // 페이지가 2초마다 새로 고쳐 / 를 다시 요청한다
    if (b.t - saved >= 1.99) { // ticks_diff(…) >= 2000 (폰 요청 간격과 딱 맞아도 놓치지 않게 조금 여유)
      saved = b.t;
      const t = Math.round(b.dht().temp);
      temps.push(t);
      if (temps.length > 10) temps.shift();
      b.oled([`T:${t} MAX:${Math.max(...temps)}`, "", sparkline(temps)]);
      fan(b, t >= 28);
    }
    b.page(TITLE, [], temps.map(row));
  }
});
export default behavior;
