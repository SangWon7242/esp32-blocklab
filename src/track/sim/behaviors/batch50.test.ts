import { describe, expect, it } from "vitest";
import { behaviorFor } from "./index";
import { sparkline } from "./ch50";
import { device, run, simFor } from "../testing";

describe("F23 교실 쾌적 지킴이 2", () => {
  it("동작이 등록되어 있다", () => {
    expect(behaviorFor("50-climate-keeper")).toBeTypeOf("function");
  });

  it("그래프 글자: 10도 = ▁, 40도 = █, 범위 밖은 끝에 붙는다", () => {
    expect(sparkline([10, 25, 40, 5, 50])).toBe("▁▅█▁█");
  });

  for (const board of ["plus", "devkit", "expansion"] as const) {
    it(`${board}: 2초마다 기록 · 최근 10개 · 28도부터 팬 · 폰에 막대`, () => {
      const sim = simFor("50-climate-keeper", board);
      expect(device(sim, "dht").pin).toBe(4);
      const f = device(sim, "fan");
      expect([f.inP, f.inM]).toEqual([13, 12]);
      sim.inputs.temp = 24;
      run(sim, 3.5);
      expect(sim.outputs.serial).toContain("192.168.0.50");
      expect(sim.outputs.phone?.title).toBe("교실 쾌적 지킴이");
      expect(sim.outputs.oled?.[0]).toBe("T:24 MAX:24");
      expect(sim.outputs.phone?.lines[0]).toBe("24C ##############");
      expect(sim.outputs.pins[13] ?? 0).toBe(0);
      sim.inputs.temp = 30;
      run(sim, 2.2);
      expect(sim.outputs.oled?.[0]).toBe("T:30 MAX:30");
      expect(sim.outputs.pins[13]).toBe(1);
      sim.inputs.temp = 26;
      run(sim, 2.2);
      expect(sim.outputs.oled?.[0]).toBe("T:26 MAX:30");
      expect(sim.outputs.pins[13]).toBe(0);
      run(sim, 30);
      expect(sim.outputs.phone?.lines).toHaveLength(10);
      expect(sim.outputs.oled?.[0]).toBe("T:26 MAX:26");
    });
  }
});
