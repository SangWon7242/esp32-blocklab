import { describe, expect, it } from "vitest";
import { behaviorFor } from "./index";
import { device, run, simFor } from "../testing";

describe("F24 택배함 알리미", () => {
  it("동작이 등록되어 있다", () => {
    expect(behaviorFor("61-parcel-box")).toBeTypeOf("function");
  });
  for (const board of ["plus", "devkit", "expansion"] as const) {
    it(`${board}: 택배 감지 → 색 · 폰, 열기 → 3초 뒤 잠금, OPEN 페이지는 다시 열지 않음`, () => {
      const sim = simFor("61-parcel-box", board);
      const eye = device(sim, "obstacle");
      expect(eye.pin).toBe(17);
      expect(device(sim, "servo").pin).toBe(4);
      const rgb = device(sim, "rgb");
      expect([rgb.r, rgb.g, rgb.b]).toEqual([27, 25, 26]);

      run(sim, 1.5);
      expect(sim.outputs.servo[4]).toBe(0);
      expect(sim.outputs.phone?.lines).toEqual(["비어 있음"]);
      expect(sim.outputs.pins[25]).toBeCloseTo(1000 / 1023);
      expect(sim.outputs.pins[26] ?? 0).toBe(0);

      sim.inputs.obstacle[eye.part] = true;
      run(sim, 2.5);
      expect(sim.outputs.phone?.lines).toEqual(["택배 도착"]);
      expect(sim.outputs.pins[26]).toBeCloseTo(1000 / 1023);
      expect(sim.outputs.pins[25]).toBe(0);

      sim.inputs.web.push("/cmd?open=yes");
      run(sim, 0.5);
      expect(sim.outputs.servo[4]).toBe(90);
      expect(sim.outputs.phone?.lines).toEqual(["OPEN"]);
      run(sim, 3);
      expect(sim.outputs.servo[4]).toBe(0);
      // 새로고침 0: 그대로 두어도 다시 열리지 않는다
      run(sim, 5);
      expect(sim.outputs.servo[4]).toBe(0);
      expect(sim.outputs.phone?.lines).toEqual(["OPEN"]);

      sim.inputs.obstacle[eye.part] = false;
      sim.inputs.web.push("/cmd?home=1");
      run(sim, 0.5);
      expect(sim.outputs.phone?.lines).toEqual(["비어 있음"]);
      expect(sim.outputs.phone?.buttons.map((x) => x.path)).toEqual(["/cmd?open=yes"]);
    });
  }
});
