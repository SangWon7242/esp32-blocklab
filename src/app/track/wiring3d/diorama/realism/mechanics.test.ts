import { expect, it } from "vitest";
import { fall, rotorSpeed, servoTravel } from "./mechanics";
it("모터 가속과 관성 감속은 프레임 수에 무관하다", () => {
  const run = (fps: number) => {
    let v = 0;
    for (let n = 0; n < fps; n++) v = rotorSpeed(v, n < fps / 2 ? 1 : 0, 1 / fps);
    return v;
  };
  expect(run(30)).toBeCloseTo(run(120), 6);
  expect(run(60)).toBeGreaterThan(0);
  expect(rotorSpeed(1, 0, 0.1)).toBeGreaterThan(1 - rotorSpeed(0, 1, 0.1));
});
it("서보는 한 프레임에 목표로 순간 이동하거나 지나치지 않는다", () => {
  let angle = 0;
  for (const goal of [Math.PI, 0, Math.PI / 2]) {
    for (let i = 0; i < 180; i++) {
      const next = servoTravel(angle, goal, 1 / 60);
      expect(Math.abs(next - angle)).toBeLessThanOrEqual(0.08001);
      expect(Math.abs(next - goal)).toBeLessThanOrEqual(Math.abs(angle - goal));
      angle = next;
    }
    expect(angle).toBeCloseTo(goal, 5);
  }
});
it("물방울은 흙에 닿기까지 가속한다", () => {
  expect([fall(0), fall(0.5), fall(1)]).toEqual([0, 0.25, 1]);
});
