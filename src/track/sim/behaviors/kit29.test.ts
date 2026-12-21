import { describe, expect, it } from "vitest";
import { run, simFor } from "../testing";

describe("29장(S26) 센서 일기장", () => {
  for (const board of ["plus", "devkit", "expansion"] as const) {
    it(`${board}: 배선 장면에 DHT11(13) · 조도 센서(34) · OLED`, () => {
      const sim = simFor("29-sensor-diary", board);
      expect(sim.devices.some((d) => d.kind === "dht" && d.pin === 13)).toBe(true);
      expect(sim.devices.some((d) => d.kind === "photo" && d.pin === 34)).toBe(true);
      expect(sim.devices.some((d) => d.kind === "oled")).toBe(true);
    });
  }

  it("10초마다 적고, 둘이 되면 가장 높은 온도를 보인다", () => {
    const sim = simFor("29-sensor-diary");
    sim.inputs.temp = 24;
    run(sim, 1);
    expect(sim.outputs.oled?.[3]).toBe("WAIT...");
    sim.inputs.temp = 27;
    run(sim, 10);
    expect(sim.outputs.oled?.[0]).toBe("MAX 27C");
    sim.inputs.temp = 25;
    run(sim, 10);
    expect(sim.outputs.oled).toEqual(["MAX 27C", "NOW 25C", "REC 3"]);
  });

  it("최근 20개만 남긴다", () => {
    const sim = simFor("29-sensor-diary");
    sim.inputs.temp = 30;
    run(sim, 1);
    sim.inputs.temp = 22;
    run(sim, 10 * 21);
    expect(sim.outputs.oled).toEqual(["MAX 22C", "NOW 22C", "REC 20"]);
  });
});
