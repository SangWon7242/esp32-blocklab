import { describe, expect, it } from "vitest";
import type { Simulator } from "./engine";
import { run, simFor } from "./testing";

/** 48장 리듬 게임 동작 (behaviors/ch48.ts) — behaviors 폴더 안에는 ch*.test.ts 를 두지 않는다 */

const SR = 100; // 첫 74HC595 의 Q0 가짜 핀 (Q0 ~ Q7 = 100 ~ 107)

function buttonAt(sim: Simulator, pin: number) {
  const d = sim.devices.find((x) => x.kind === "button" && x.pin === pin);
  if (!d) throw new Error(`버튼이 없어요: ${pin}`);
  return d.part;
}
/** 지금 켜진 LED 칸 번호 (없으면 -1) */
function lit(sim: Simulator) {
  for (let k = 0; k < 8; k++) if ((sim.outputs.pins[SR + k] ?? 0) >= 0.5) return k;
  return -1;
}
/** 음표 하나: 바닥 칸(0)이 켜진 뒤 pin 을 누르면 맞힘 (pin 이 없으면 누르지 않음), early 면 4번 칸에서 누른다 */
function playNote(sim: Simulator, pin: number | null, { early = false } = {}) {
  const want = early ? 4 : 0;
  let guard = 0;
  while (lit(sim) !== want && guard++ < 400) run(sim, 0.01);
  if (pin !== null) {
    const part = buttonAt(sim, pin);
    sim.inputs.pressed[part] = true;
    run(sim, early ? 1.0 : 0.1);
    sim.inputs.pressed[part] = false;
  }
  // 판정 · 소리 · 쉬기를 지나 다음 음표 화면까지
  run(sim, 0.7);
}

describe("48장 리듬 게임", () => {
  for (const board of ["plus", "devkit", "expansion"] as const) {
    it(`${board}: 배선 장면에 버튼 넷(13 · 14 · 27 · 26)과 74HC595 가 있다`, () => {
      const sim = simFor("48-rhythm-game", board);
      for (const pin of [13, 14, 27, 26]) expect(() => buttonAt(sim, pin)).not.toThrow();
      expect(sim.devices.some((d) => d.kind === "shift595")).toBe(true);
    });
  }

  it("불빛 음표가 7번 칸에서 0번 칸으로 떨어진다", () => {
    const sim = simFor("48-rhythm-game");
    run(sim, 0.05);
    expect(sim.outputs.oled).toEqual(["PRESS 3", "SCORE 0", "COMBO 0", "BEST 0"]);
    expect(lit(sim)).toBe(7);
    run(sim, 0.6);
    expect(lit(sim)).toBe(4);
    run(sim, 0.8);
    expect(lit(sim)).toBe(0);
  });

  it("바닥에서 맞는 버튼이면 점수 · 콤보가 오르고 그 음이 울리며, 놓치면 콤보만 0", () => {
    const sim = simFor("48-rhythm-game");
    run(sim, 0.05);
    // 첫 음표 3(미)
    let guard = 0;
    while (lit(sim) !== 0 && guard++ < 400) run(sim, 0.01);
    const part = buttonAt(sim, 27);
    sim.inputs.pressed[part] = true;
    run(sim, 0.25);
    expect(sim.outputs.tone[25]).toBe(330);
    sim.inputs.pressed[part] = false;
    run(sim, 0.5);
    expect(sim.outputs.oled).toEqual(["PRESS 2", "SCORE 1", "COMBO 1", "BEST 1"]);
    playNote(sim, 14); // 2(레) 맞힘
    expect(sim.outputs.oled).toEqual(["PRESS 1", "SCORE 2", "COMBO 2", "BEST 2"]);
    playNote(sim, 26); // 1 차례인데 4번 버튼 → 놓침
    expect(sim.outputs.oled).toEqual(["PRESS 2", "SCORE 2", "COMBO 0", "BEST 2"]);
    playNote(sim, 14, { early: true }); // 일찍 눌러 버티면 놓침
    expect(sim.outputs.oled).toEqual(["PRESS 3", "SCORE 2", "COMBO 0", "BEST 2"]);
    playNote(sim, null); // 안 누르면 놓침
    expect(sim.outputs.oled?.[2]).toBe("COMBO 0");
  });
});
