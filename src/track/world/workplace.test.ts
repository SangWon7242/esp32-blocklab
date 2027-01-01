import { expect, it } from "vitest";
import { run, simFor } from "../sim/testing";
import { response } from "./response";
import { bagTarget, beltOffset, moveBag, bake, clockSeconds, newBaking } from "./workplace";

it("숫자판의 글을 초로 읽는다", () => {
  expect(clockSeconds("01:20")).toBe(80);
  expect(clockSeconds("00:05")).toBe(5);
  expect(clockSeconds("--:--")).toBeUndefined();
  expect(clockSeconds(undefined)).toBeUndefined();
});

it("시간을 더하는 동안은 굽지 않고, 줄어드는 만큼 빵이 익는다", () => {
  let b = ["00:00", "00:10", "00:20"].reduce(bake, newBaking());
  expect(b).toMatchObject({ brown: 0, baking: false });
  b = ["00:19", "00:15"].reduce(bake, b);
  expect(b).toMatchObject({ brown: 0.25, baking: true });
  b = bake(b, "00:00");
  expect(b).toMatchObject({ brown: 1, baking: false });
  // 다시 시간을 더하면 새 반죽
  expect(bake(b, "00:10")).toMatchObject({ brown: 0, baking: false });
});

it("숫자가 커지기만 하는 초시계 코드로는 빵이 익지 않는다", () => {
  expect(["00:01", "00:02", "00:03"].reduce(bake, newBaking())).toMatchObject({ brown: 0, baking: false });
});

it("06강 예제 코드의 실제 출력으로 빵이 구워진다", () => {
  const s = simFor("06-seven-segment");
  let b = newBaking();
  const step = (seconds: number) => {
    for (let i = 0; i < seconds * 10; i++) {
      run(s, 0.1);
      b = bake(b, response(s.devices, s.outputs).digits);
    }
  };
  const press = (pin: number) => {
    const part = s.devices.find((d) => d.kind === "button" && d.pin === pin)!.part;
    s.inputs.pressed[part] = true;
    step(0.2);
    s.inputs.pressed[part] = false;
    step(0.5);
  };
  step(0.5);
  press(14);
  expect(b.peak).toBeGreaterThan(0);
  expect(b.baking).toBe(false);
  press(27);
  step(3);
  expect(b.baking).toBe(true);
  expect(b.brown).toBeGreaterThan(0);
});

it("가방은 켜진 안내등을 따라가고, 모두 꺼진 틈에는 그 자리를 지킨다", () => {
  expect(bagTarget([0, 0, 0, 0, 0], undefined, 60)).toBeUndefined();
  expect(bagTarget([1, 0, 0, 0, 0], undefined, 60)).toBe(-120);
  expect(bagTarget([0, 0, 0, 0, 0], -120, 60)).toBe(-120);
  expect(bagTarget([0, 0, 1, 0, 0], -120, 60)).toBe(0);
});

it("가방은 반대쪽 안내등까지 속도 제한을 지키고 이음선은 반 칸 이내를 유지한다", () => {
  for (const fps of [24, 60, 120]) {
    let x = 132;
    for (const target of [-132, 132]) {
      for (let i = 0; i < fps * 2; i++) {
        const next = moveBag(x, target, 1 / fps);
        expect(Math.abs(next - x)).toBeLessThanOrEqual(540 / fps + 1e-9);
        expect(Math.abs(beltOffset(next, 24))).toBeLessThanOrEqual(12);
        x = next;
      }
      expect(x).toBeCloseTo(target);
    }
  }
});
