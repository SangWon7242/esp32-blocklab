import { expect, it } from "vitest";
import { moveTrain, newTrain, ridePath, taxiSpeed, TRAIN_FROM, TRAIN_WAIT } from "./arrivals";

const dt = 1 / 60;
const play = (t: ReturnType<typeof newTrain>, seconds: number, sounding: (time: number) => boolean) => {
  for (let i = 0; i < seconds * 60; i++) t = moveTrain(t, sounding(i * dt), dt);
  return t;
};

it("부저가 울리기 전에는 기차가 오지 않는다", () => {
  expect(play(newTrain(), 10, () => false).x).toBe(TRAIN_FROM);
});

it("소리가 나면 들어와 승강장에 서고, 음 사이의 짧은 쉼에는 떠나지 않는다", () => {
  const t = play(newTrain(), 12, (s) => s % 0.5 < 0.4);
  expect(t.x).toBe(0);
});

it("짧은 소리에도 끝까지 들어오고, 조용해지면 떠나 다음 소리를 기다린다", () => {
  const arrived = play(newTrain(), 5, (s) => s < 0.5);
  expect(arrived.x).toBe(0);
  const left = play(arrived, TRAIN_WAIT + 2, () => false);
  expect(left.x).toBeLessThan(0);
  expect(play(left, 10, () => false)).toEqual({ x: TRAIN_FROM, quiet: expect.any(Number), called: false });
});

it("비행기는 초록에 달리고 노랑에 천천히, 빨강과 신호 없음에 선다", () => {
  const go = taxiSpeed({ red: 0, yellow: 0, green: 1 }), slow = taxiSpeed({ red: 0, yellow: 1, green: 0 });
  expect(go).toBeGreaterThan(slow);
  expect(slow).toBeGreaterThan(0);
  expect(taxiSpeed({ red: 1, yellow: 0, green: 0 })).toBe(0);
  expect(taxiSpeed({ red: 0, yellow: 0, green: 0 })).toBe(0);
});

it("자전거는 화면 안에서만 왕복하고, 끊김 없이 나아가는 쪽을 본다", () => {
  let before = ridePath(0);
  for (let d = 0.5; d < 1000; d += 0.5) {
    const now = ridePath(d);
    expect(now.x).toBeGreaterThanOrEqual(-76);
    expect(now.x).toBeLessThanOrEqual(136);
    const dx = now.x - before.x, dz = now.z - before.z;
    expect(Math.hypot(dx, dz)).toBeLessThan(0.51);
    // rotation.y 로 돌린 앞(+x)은 (cos, -sin) 이다
    expect((dx * Math.cos(now.turn) - dz * Math.sin(now.turn)) / Math.hypot(dx, dz)).toBeGreaterThan(0.99);
    before = now;
  }
});
