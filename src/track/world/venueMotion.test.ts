import { STOP_X } from "./roadScale";
import { it, expect } from "vitest";
import { crossingStart, advanceCrossing, dispatch, rescueStart, emptyRegister, shiftExample } from "./venueMotion";

it("신호와 차단기를 모두 기다리고 보행 중 차량은 정지한다", () => {
  const c = crossingStart();
  for (let i = 0; i < 120; i++) advanceCrossing(c, false, 90, 0.05);
  expect(c.z).toBe(105);
  for (let i = 0; i < 200; i++) advanceCrossing(c, true, 0, 0.05);
  expect(c.car).toBe(STOP_X);
  expect(c.z).toBe(105);
  for (let i = 0; i < 20; i++) advanceCrossing(c, true, 90, 0.05);
  expect(c.z).toBeLessThan(105);
  for (let i = 0; i < 30; i++) advanceCrossing(c, false, 0, 0.05);
  expect(c.car).toBe(STOP_X);
  for (let i = 0; i < 40; i++) advanceCrossing(c, false, 0, 0.05);
  expect(c.z).toBe(-98);
  expect(c.car).toBeGreaterThan(STOP_X);
});

it("이미 진입한 차량과 겹치지 않고 신호 한 번에 한 번만 건넌다", () => {
  const c = { ...crossingStart(), car: -60 };
  for (let i = 0; i < 10; i++) advanceCrossing(c, true, 90, 0.1);
  expect(c.z).toBe(105);
  for (let i = 0; i < 150; i++) advanceCrossing(c, true, 90, 0.1);
  expect(c.z).toBe(-98);
});

it("사이렌의 짧은 무음은 출동을 초기화하지 않고 긴 무음에서 감속한다", () => {
  const r = rescueStart();
  for (let i = 0; i < 10; i++) dispatch(r, 960, 0.05);
  expect(r.x).toBe(0);
  for (let i = 0; i < 20; i++) dispatch(r, 770, 0.05);
  expect(r.x).toBeGreaterThan(0);
  dispatch(r, 0, 0.1);
  expect(r.called).toBe(true);
  for (let i = 0; i < 40; i++) dispatch(r, 0, 0.05);
  expect(r.speed).toBe(0);
  for (let i = 0; i < 100; i++) dispatch(r, 960, 0.05);
  expect(r.x).toBe(272);
  expect(r.speed).toBe(0);
});

it("8비트가 도착한 뒤에만 예시 출력이 동시에 바뀐다", () => {
  const r = emptyRegister();
  shiftExample(r, "11110000", 2);
  for (let i = 0; i < 7; i++) shiftExample(r, "00000000", 0.22);
  expect(r.latched).toBe("11110000");
  shiftExample(r, "11111111", 0.1);
  expect(r.latched).toBe("11110000");
  shiftExample(r, "11111111", 1.7);
  expect(r.latched).toBe("11111111");
});
