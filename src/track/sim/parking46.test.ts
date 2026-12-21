import { describe, expect, it } from "vitest";
import type { Simulator } from "./engine";
import { device, run, simFor } from "./testing";

/** 46장 주차장 빈자리 안내 동작 (behaviors/ch46.ts) — behaviors 폴더 안에는 ch*.test.ts 를 두지 않는다 */

function park(sim: Simulator, spot1: boolean, spot2: boolean) {
  sim.inputs.distance[device(sim, "ultrasonic").part] = spot1 ? 5 : 30;
  sim.inputs.obstacle[device(sim, "obstacle").part] = spot2;
  run(sim, 0.6);
}
const green = (sim: Simulator) => (sim.outputs.pins[25] ?? 0) > 0.5 && (sim.outputs.pins[27] ?? 0) < 0.1;
const red = (sim: Simulator) => (sim.outputs.pins[27] ?? 0) > 0.5 && (sim.outputs.pins[25] ?? 0) < 0.1;

describe("46장 주차장 빈자리 안내", () => {
  for (const board of ["plus", "devkit", "expansion"] as const) {
    it(`${board}: 초음파(13) · 장애물 감지 센서(17) · 숫자 화면 · RGB 가 장면에 있고 빈자리 수대로 바뀐다`, () => {
      const sim = simFor("46-parking-spots", board);
      expect(device(sim, "ultrasonic").trig).toBe(13);
      expect(device(sim, "obstacle").pin).toBe(17);
      run(sim, 2);
      park(sim, false, false);
      expect(sim.outputs.tm).toBe("   2");
      expect(green(sim)).toBe(true);
      park(sim, true, false);
      expect(sim.outputs.tm).toBe("   1");
      expect(green(sim)).toBe(true);
      park(sim, false, true);
      expect(sim.outputs.tm).toBe("   1");
      expect(green(sim)).toBe(true);
      park(sim, true, true);
      expect(sim.outputs.tm).toBe("   0");
      expect(red(sim)).toBe(true);
      expect(sim.outputs.serial.at(-1)).toContain("FREE 0");
    });
  }
});
