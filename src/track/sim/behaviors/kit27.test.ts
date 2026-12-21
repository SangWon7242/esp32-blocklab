import { describe, expect, it } from "vitest";
import { SR_PIN_BASE } from "../circuit";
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
