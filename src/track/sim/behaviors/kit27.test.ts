import { describe, expect, it } from "vitest";
import { SR_PIN_BASE } from "../circuit";
import { fileOf, gradeMission, missionAnswers } from "../kitMission.testutil";
import { device, run, simFor } from "../testing";

/** 27장(S24 LED 막대 그래프) 동작 — 실제 배선 장면(세 보드)으로: 다이얼을 돌리면 막대가 0~8칸 */
describe("27장 LED 막대 그래프", () => {
  for (const board of ["plus", "devkit", "expansion"] as const) {
    it(`${board}: 74HC595(23 · 5 · 2) + LED 8개, 35번 다이얼 값만큼 왼쪽부터 막대`, () => {
      const sim = simFor("27-led-bar", board);
      expect(device(sim, "shift595")).toMatchObject({ ds: 23, shcp: 5, stcp: 2 });
      const pot = device(sim, "pot");
      expect(pot.pin).toBe(35);
      const lit = () => [0, 1, 2, 3, 4, 5, 6, 7].map((k) => sim.outputs.pins[SR_PIN_BASE + k] ?? 0);
      sim.inputs.knob[pot.part] = 0;
      run(sim, 0.5);
      expect(lit()).toEqual([0, 0, 0, 0, 0, 0, 0, 0]);
      sim.inputs.knob[pot.part] = 0.55;
      run(sim, 0.5);
      expect(lit()).toEqual([1, 1, 1, 1, 0, 0, 0, 0]);
      // 끝까지 돌리면 늘 8칸 (value * 9 // 4096 — 시뮬레이션 다이얼이 ±12 흔들려도 깜빡이지 않는다)
      sim.inputs.knob[pot.part] = 1;
      for (let i = 0; i < 30; i++) {
        run(sim, 0.1);
        expect(lit()).toEqual([1, 1, 1, 1, 1, 1, 1, 1]);
      }
      // 가운데(값 약 2048)도 4칸에서 흔들리지 않는다
      sim.inputs.knob[pot.part] = 0.5;
      for (let i = 0; i < 30; i++) {
        run(sim, 0.1);
        expect(lit()).toEqual([1, 1, 1, 1, 0, 0, 0, 0]);
      }
    });
  }
});

describe("27장 미션 채점 (교차 검토 1)", () => {
  it("미션 1: 정답은 통과, 시작 코드의 다른 무늬 줄(1 · 2 · 5 · 0)을 남기면 떨어진다", () => {
    for (const code of missionAnswers("27-led-bar", "mission1")) expect(gradeMission("27-led-bar", "mission1", code).pass).toBe(true);
    const start = fileOf("27-led-bar", "step1_bits.py");
    // 255 줄만 129 · 24 로 바꾸고 나머지(1 · 2 · 5 · 0)는 남긴 오답
    const wrong = start.replace("show_bits(255)  # 모두 켜기\n    time.sleep(1)", "show_bits(129)\n    time.sleep(1)\n    show_bits(24)\n    time.sleep(1)");
    expect(wrong).not.toBe(start);
    expect(gradeMission("27-led-bar", "mission1", wrong).pass).toBe(false);
  });
});
