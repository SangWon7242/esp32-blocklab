import { afterEach, expect, it, vi } from "vitest";
import type { Device } from "./circuit";
import { defaultInputs, Simulator } from "./engine";
import { run } from "./testing";
import { behaviorFor } from "./behaviors";

const pins = [14, 27, 26, 25, 33];
const leds = [13, 16, 17, 23, 32];
const make = () => new Simulator(pins.map((pin, part): Device => ({ kind: "button", pin, part, activeLow: true })), behaviorFor("47-reaction-timer"), defaultInputs());
afterEach(() => vi.restoreAllMocks());

it("47장: 무작위 표적 다섯 개가 대응 버튼으로 기록되고, 평균과 가장 빠른 기록을 번갈아 보여 준다", () => {
  vi.spyOn(Math, "random").mockReturnValue(0);
  const sim = make();
  expect(sim.behavior).toBeDefined();
  const values: number[] = [];
  for (let k = 0; k < 5; k++) {
    // 매 시도 다른 표적, 기다림은 최소 1초
    vi.mocked(Math.random).mockReturnValueOnce(k / 5).mockReturnValueOnce(0);
    run(sim, k === 0 ? 1.1 : 2.1);
    expect(leds.map((pin) => sim.outputs.pins[pin])).toEqual(leds.map((_, i) => Number(i === k)));
    run(sim, 0.2 + k * 0.05);
    sim.inputs.pressed[k] = true;
    run(sim, 0.02);
    values.push(Number(sim.outputs.tm));
    expect(values[k]).toBeGreaterThan(0);
    expect(leds.every((pin) => sim.outputs.pins[pin] === 0)).toBe(true);
    sim.inputs.pressed[k] = false;
  }
  const average = String(Math.floor(values.reduce((a, b) => a + b, 0) / 5));
  const best = String(Math.min(...values));
  run(sim, 1.1);
  expect(sim.outputs.tm).toBe(average);
  run(sim, 2);
  expect(sim.outputs.tm).toBe(best);
  run(sim, 2);
  expect(sim.outputs.tm).toBe(average);
  expect(sim.outputs.serial.some((s) => s.includes(`평균 ms ${average}`))).toBe(true);
  expect(sim.outputs.serial.some((s) => s.includes(`가장 빠른 ms ${best}`))).toBe(true);
});

it("47장: 조기 누름 · 잘못된 버튼은 반칙, 누른 채면 새 불이 켜지지 않는다", () => {
  vi.spyOn(Math, "random").mockReturnValue(0);
  const sim = make();
  run(sim, 0.2);
  sim.inputs.pressed[1] = true;
  run(sim, 0.02);
  expect(sim.outputs.pins[4]).toBe(1);
  expect(sim.outputs.tm).toBe("----");
  run(sim, 4);
  expect(sim.outputs.pins[4]).toBe(0);
  expect(leds.every((pin) => sim.outputs.pins[pin] === 0)).toBe(true);
  sim.inputs.pressed[1] = false;
  run(sim, 1.1);
  expect(sim.outputs.pins[13]).toBe(1);
  sim.inputs.pressed[2] = true;
  run(sim, 0.02);
  expect(sim.outputs.pins[4]).toBe(1);
  expect(sim.outputs.tm).toBe("----");
  expect(sim.outputs.serial.filter((s) => s.includes("반칙"))).toHaveLength(2);
});

it("47장: 9999ms 를 넘겨 기다리면 기록 없이 재시도한다", () => {
  vi.spyOn(Math, "random").mockReturnValue(0);
  const sim = make();
  run(sim, 11.1);
  expect(sim.outputs.tm).toBe("----");
  expect(sim.outputs.pins[4]).toBe(1);
  expect(sim.outputs.serial.some((s) => s.includes("반칙"))).toBe(true);
});
