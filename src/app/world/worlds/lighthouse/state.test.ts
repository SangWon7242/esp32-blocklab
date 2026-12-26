import { describe, expect, it } from "vitest";
import { MissionEngine } from "@/track/world/mission";
import { missions } from "./missions";
import { ON_ABOVE, newSignal, newWorld, readSignal, restartSignal, sailShip } from "./state";

const DT = 0.05;
/** 밝기를 sec 초 동안 읽는다 */
function feed(k: ReturnType<typeof newSignal>, level: number, sec: number) {
  for (let t = 0; t < sec - 1e-9; t += DT) readSignal(k, level, DT);
}

describe("등대 신호 (켜짐 · 꺼짐 하나)", () => {
  it("흐린 불빛(30%)도 켜진 것이고, 기준 사이 값에서는 바뀌지 않는다", () => {
    const k = newSignal();
    readSignal(k, 0.3, DT);
    expect(k.on).toBe(true);
    expect(k.blinks).toBe(1);
    readSignal(k, 0.09, DT);
    expect(k.on).toBe(true);
    readSignal(k, 0.02, DT);
    expect(k.on).toBe(false);
    readSignal(k, 0.09, DT);
    expect(k.on).toBe(false);
    expect(ON_ABOVE).toBeLessThan(0.3);
  });

  it("켜짐 2초 · 꺼짐 1초를 잰다", () => {
    const k = newSignal();
    feed(k, 1, 2); feed(k, 0, 1); feed(k, 1, 0.1);
    expect(k.blinks).toBe(2);
    expect(k.onSec).toBeCloseTo(2, 1);
    expect(k.offSec).toBeCloseTo(1, 1);
  });

  it("다시 도전(돌던 프로그램 그대로): 이미 켜진 불은 세지 않고 재던 박자는 잇는다", () => {
    const k = newSignal();
    feed(k, 1, 1.2);
    restartSignal(k, false);
    expect(k.blinks).toBe(0);
    expect(k.on).toBe(true);
    feed(k, 1, 0.8);
    expect(k.blinks).toBe(0);
    feed(k, 0, 1); feed(k, 1, 0.1);
    expect(k.blinks).toBe(1);
    expect(k.onSec).toBeCloseTo(2, 1);
  });

  it("실행을 새로 시작하면 모두 처음으로", () => {
    const k = newSignal();
    feed(k, 1, 2); feed(k, 0, 1); feed(k, 1, 1);
    restartSignal(k, true);
    expect(k).toEqual(newSignal());
  });
});

describe("배", () => {
  it("멈춰 있는 동안에는 불빛을 못 본 시간이 흐르지 않는다", () => {
    const w = newWorld();
    sailShip(w, true, true, 1, DT, DT);
    // 달리던 배도 멈춘 동안에는 제자리다 (자리 · 빠르기 · 상태 그대로)
    for (let i = 0; i < 30; i++) sailShip(w, true, true, 1, DT, DT);
    const { u, speed, mode } = w.ship;
    expect(speed).toBeGreaterThan(0);
    for (let i = 0; i < 100; i++) sailShip(w, false, false, 0, DT, DT);
    expect(w.ship.dark).toBe(0);
    expect([w.ship.u, w.ship.speed, w.ship.mode]).toEqual([u, speed, mode]);
    sailShip(w, true, false, 0, DT, DT);
    expect(w.ship.dark).toBeCloseTo(DT);
  });

  it("흐린 불빛을 켜진 것으로 본 그 사실로 배가 들어온다", () => {
    const w = newWorld(), k = newSignal();
    for (let i = 0; i < 40; i++) { readSignal(k, 0.3, DT); sailShip(w, true, k.on, 0.3, DT, DT); }
    expect(w.ship.mode).toBe("sail");
  });
});

/** 장면이 하듯 신호를 읽어 사실로 알리고 미션을 한 화면 판정한다 */
function play(engine: MissionEngine, k: ReturnType<typeof newSignal>, facts: Record<string, number | boolean | string>, level: number, sec: number) {
  for (let t = 0; t < sec - 1e-9; t += DT) {
    readSignal(k, level, DT);
    Object.assign(facts, { lamp: level, lit: k.on, blinks: k.blinks, onSec: k.onSec, offSec: k.offSec, phaseSec: k.clock - k.since });
    engine.tick({ dt: DT, facts, inputs: null, outputs: null, running: true });
  }
}

describe("등대 미션", () => {
  it("불 켜기: 밝기 30% 도 켜진 것으로 본다 (배 · 횟수와 같은 기준)", () => {
    const e = new MissionEngine(missions), k = newSignal(), facts = {};
    play(e, k, facts, 0.3, 1.5);
    expect(e.state.status).toBe("done");
    expect(e.state.index).toBe(0);
  });

  it("깜빡임: 미션을 시작할 때 이미 켜져 있던 불은 한 번으로 세지 않는다", () => {
    const e = new MissionEngine(missions), k = newSignal(), facts = {};
    play(e, k, facts, 1, 1.5);
    e.next();
    expect(e.current?.id).toBe("blink");
    // 켜진 채로 시작: 아직 0번
    play(e, k, facts, 1, 1);
    expect(e.state.progress).toBe(0);
    // 꺼졌다 켜지기를 두 번: 아직 성공이 아니다 (예전에는 여기서 세 번으로 셌다)
    play(e, k, facts, 0, 0.5); play(e, k, facts, 1, 0.5);
    play(e, k, facts, 0, 0.5); play(e, k, facts, 1, 0.5);
    expect(e.state.status).toBe("active");
    expect(e.state.now).toBe("2번 깜빡였어요");
    play(e, k, facts, 0, 0.5); play(e, k, facts, 1, 0.5);
    expect(e.state.status).toBe("done");
  });

  it("깜빡임: 다시 도전을 켜진 채로 눌러도 0번에서 시작한다", () => {
    const e = new MissionEngine(missions), k = newSignal(), facts = {};
    e.select(1);
    play(e, k, facts, 0, 0.5); play(e, k, facts, 1, 0.5);
    expect(e.state.now).toBe("1번 깜빡였어요");
    e.retry();
    restartSignal(k, false);
    play(e, k, facts, 1, 1);
    expect(e.state.now).toBe("아직 한 번도 깜빡이지 않았어요");
  });

  it("약속한 신호: 2초 켜고 1초 끄기를 세 번 이으면 성공, 밝기 30% 신호도 같다", () => {
    for (const level of [1, 0.3]) {
      const e = new MissionEngine(missions), k = newSignal(), facts = {};
      e.select(2);
      for (let n = 0; n < 3; n++) { play(e, k, facts, level, 2); play(e, k, facts, 0, 1); }
      expect(e.state.status).toBe("active");
      play(e, k, facts, level, 0.2);
      expect(e.state.status).toBe("done");
    }
  });
});
