import { expect, it } from "vitest";
import { simulationReadings } from "./readings";
import { run, simFor } from "./testing";

it("빛을 가리면 실제 읽은 값과 서보 결과를 함께 표시한다", () => {
  const id = "49-auto-blind";
  const sim = simFor(id, "expansion");
  sim.inputs.light = 0;
  run(sim, 0.4);
  expect(simulationReadings(id, sim)).toEqual([["자동 · 빛 센서", sim.readings.get("34번 아날로그")], ["값 ≥ 3000", "서보 180°"]]);
});
it("양손이 올라가면 노랑을 우선한다", () => {
  const id = "52-arm-signal";
  const sim = simFor(id, "devkit");
  sim.inputs.body = { head: 70, left: 90, right: 90 };
  run(sim, 0.4);
  expect(simulationReadings(id, sim)).toContainEqual(["머리보다 높은 손", "양손 → 노랑"]);
});
