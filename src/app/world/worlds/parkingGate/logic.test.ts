import { describe, expect, it } from "vitest";
import { CLOSED_UP, FRONT_MAX, GATE_ZONE, IDLE_MAX, SENSE_LEAVE, STOP_FRONT, closeAfter, frontOfCm, senseEnter, senseFreed, type CloseMemo, type Sense } from "./logic";

describe("지나가면 다시 닫기: 차마다 닫힌 것을 본다", () => {
  const run = (steps: [got: number, up: number, near: boolean][], dt = 0.5) => {
    const memo: CloseMemo = {};
    for (const [got, up, near] of steps) closeAfter(memo, got, up, near, dt);
    return memo;
  };

  it("차가 지나간 뒤 팔이 다 내려와야 한 대로 센다", () => {
    expect(run([[0, 0, false], [0, 1, true], [1, 1, true], [1, 0.6, false]]).sure).toBe(0);
    expect(run([[0, 0, false], [0, 1, true], [1, 1, true], [1, 0.6, false], [1, 0.05, false]]).sure).toBe(1);
  });

  it("첫 차 뒤에 덜 닫은 채(20%) 다음 차를 들이면 첫 차는 세지 않는다", () => {
    const memo = run([
      [0, 0, false], [0, 1, true], [1, 1, true],
      [1, 0.2, false], [1, 0.2, true],          // 덜 닫고 기다린다 → 다음 차가 온다
      [1, 1, true], [2, 1, true],                // 둘째 차가 지나간다
      [2, 0.02, false],                          // 이번에는 끝까지 닫는다
    ]);
    expect(memo.sure).toBe(1);
    expect(memo.open).toBe(false);
  });

  it("두 대 모두 닫힌 것을 보면 두 대", () => {
    const memo = run([[0, 0, false], [1, 1, true], [1, 0, false], [1, 1, true], [2, 1, true], [2, CLOSED_UP - 0.01, false]]);
    expect(memo.sure).toBe(2);
  });

  it("차가 지나가지 않았으면 닫혀 있어도 세지 않는다", () => {
    expect(run([[0, 0, false], [0, 1, true], [0, 0, false]]).sure).toBe(0);
  });

  it("차가 없는데 다 닫히지 않은 시간은 쌓이고, 차가 있으면 멈추고, 다 닫히면 0 이 된다", () => {
    const memo: CloseMemo = {};
    for (let k = 0; k < 4; k++) closeAfter(memo, 0, 0.2, false, 1);
    expect(memo.idle).toBe(4);
    closeAfter(memo, 0, 0.2, true, 1);
    expect(memo.idle).toBe(4);
    for (let k = 0; k < 2; k++) closeAfter(memo, 0, 0.2, false, 1);
    expect(memo.idle).toBeGreaterThan(IDLE_MAX);
    closeAfter(memo, 0, 0.05, false, 1);
    expect(memo.idle).toBe(0);
  });
});

describe("실제 보드: 센서가 차 자리를 정한다", () => {
  const fresh = (): Sense => ({ enter: false, hold: false, from: 0 });

  it("잰 거리를 진입로 위의 자리로 옮긴다 (값이 없거나 멀면 진입로 끝)", () => {
    expect(frontOfCm(undefined)).toBe(FRONT_MAX);
    expect(frontOfCm(400)).toBe(FRONT_MAX);
    expect(frontOfCm(12)).toBeGreaterThan(STOP_FRONT - 5);
    expect(frontOfCm(12)).toBeLessThan(STOP_FRONT + 5);
    expect(frontOfCm(0)).toBeGreaterThanOrEqual(12);
  });

  it("팔이 올라가 있어도 차가 차단기 앞에 없으면 들어가지 않는다", () => {
    const sn = fresh();
    expect(senseEnter(sn, FRONT_MAX, true)).toBe(false);
    expect(senseEnter(sn, GATE_ZONE + 20, true)).toBe(false);
    expect(senseEnter(sn, STOP_FRONT, false)).toBe(false);
  });

  it("차단기 앞에 와 있고 팔이 올라가면 들어가기 시작하고, 센서가 놓쳐도 팔이 올라가 있는 동안 이어 간다", () => {
    const sn = fresh();
    expect(senseEnter(sn, STOP_FRONT, true)).toBe(true);
    expect(sn.from).toBe(STOP_FRONT);
    expect(senseEnter(sn, FRONT_MAX, true)).toBe(true);
    expect(senseEnter(sn, FRONT_MAX, false)).toBe(false);
    expect(senseEnter(sn, FRONT_MAX, true)).toBe(false);
  });

  it("들어간 차를 센서가 놓기 전에는 다음 차가 오지 않는다", () => {
    const sn: Sense = { enter: false, hold: true, from: STOP_FRONT };
    expect(senseFreed(sn, STOP_FRONT)).toBe(false);
    expect(senseFreed(sn, STOP_FRONT + SENSE_LEAVE - 1)).toBe(false);
    expect(senseFreed(sn, STOP_FRONT + SENSE_LEAVE)).toBe(true);
    // 한번 놓았으면 다시 가까이 와도 (새로 감지한 것이다) 막지 않는다
    expect(senseFreed(sn, STOP_FRONT)).toBe(true);
  });
});
