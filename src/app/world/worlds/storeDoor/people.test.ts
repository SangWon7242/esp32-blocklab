import { describe, expect, it } from "vitest";
import type { Observation } from "@/track/world/mission";
import { grown, missions } from "./missions";
import { FIRST_GAP, HOME_Z, PATIENCE, REST, beginRun, crossed, makeWorld, step, touch, type DoorWorld, type Mover } from "./people";
import { MAX_CM, Z_MIN } from "./sense";

/** 씨앗이 같은 고른 수 (장면의 seeded 와 같은 꼴이면 된다) */
function rnd(seed = 7) {
  let a = seed;
  return () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; };
}

const DT = 1 / 60;
type Code = (cm: number, t: number) => number;
/** 수업의 완성 예시처럼: 0.3초마다 재서 기준보다 가까우면 3초 열고 닫은 뒤 1초 쉰다 */
function lesson(limit = 15, openSec = 3): Code {
  let wake = 0, deg = 0, closeAt = -1;
  return (cm, t) => {
    if (closeAt >= 0 && t >= closeAt) { deg = 0; closeAt = -1; wake = t + 1.3; }
    if (closeAt < 0 && t >= wake) { if (Math.floor(cm) < limit) { deg = 180; closeAt = t + openSec; } else wake = t + 0.3; }
    return deg;
  };
}
/** 가상 센서로 sec 초 돌린다: 코드는 장면이 만든 거리(w.sees)를 읽고 서보 각도를 낸다 */
function play(w: DoorWorld, sec: number, code: Code, t0 = 0): number {
  let t = t0;
  for (; t < t0 + sec; t += DT) step(w, DT, true, false, code(w.sees, t), MAX_CM);
  return t;
}
/** 실제 보드로 sec 초 돌린다: 코드도 장면도 실물이 잰 거리(cm)를 읽는다 */
function playReal(w: DoorWorld, sec: number, cm: number, code: Code, t0: number): number {
  let t = t0;
  for (; t < t0 + sec; t += DT) step(w, DT, true, true, code(cm, t), cm);
  return t;
}
const shut: Code = () => 0, wide: Code = () => 180;

describe("자동문의 사람들", () => {
  it("기다리다 포기한 손님이 끝까지 사라지고 다음 손님이 온다", () => {
    const w = makeWorld(rnd());
    let t = 0;
    while (w.n.gaveUp === 0 && t < 40) t = play(w, 0.5, shut, t);
    const first = w.cust.find((c) => c.st === "leave")!;
    expect(first).toBeDefined();
    // 왔던 길로 돌아가 보도 끝에서 다 사라진다 (크기가 0.5 에서 멈추지 않는다)
    for (let k = 0; k < 40 && first.st !== "off"; k++) t = play(w, 0.5, shut, t);
    expect([first.st, first.k]).toEqual(["off", 0]);
    play(w, 40, shut, t);
    expect(w.n.gaveUp).toBeGreaterThanOrEqual(2);
  });

  it("완성 예시처럼 여닫으면 손님 셋이 들어가고 행인에게는 열리지 않는다", () => {
    const w = makeWorld(rnd());
    w.want = Z_MIN;
    play(w, 150, lesson());
    expect(w.n.visitorIn).toBe(1);
    expect(w.n.customerIn).toBeGreaterThanOrEqual(3);
    expect(w.n.entered).toBe(w.n.visitorIn + w.n.customerIn);
    expect(w.n.passed).toBeGreaterThanOrEqual(3);
    expect([w.n.bumped, w.n.gaveUp, w.n.falseOpen, w.n.heldOpen]).toEqual([0, 0, 0, 0]);
  });

  it("문을 계속 열어 두면 행인이 지나간 것으로 세지 않고, 열려 있었다고 적는다", () => {
    const w = makeWorld(rnd());
    w.want = Z_MIN;
    play(w, 150, wide);
    expect(w.n.customerIn).toBeGreaterThanOrEqual(3);
    expect(w.n.passed).toBe(0);
    expect(w.n.falseOpen).toBe(0);
    expect(w.n.heldOpen).toBeGreaterThan(0);
  });

  it("기준이 너무 멀면 행인을 보고 새로 열린 것으로 적는다", () => {
    const w = makeWorld(rnd());
    w.want = Z_MIN;
    play(w, 150, lesson(200));
    expect(w.n.falseOpen).toBeGreaterThan(0);
  });

  it("문을 너무 빨리 닫으면 부딪힌다", () => {
    const w = makeWorld(rnd());
    w.want = Z_MIN;
    play(w, 20, lesson(15, 0.9));
    expect(w.n.bumped).toBeGreaterThan(0);
    // 들어서기도 전에 닫히면 (0.6초) 부딪히지 않고 물러나 다시 기다린다
    const back = makeWorld(rnd());
    back.want = Z_MIN;
    play(back, 20, lesson(15, 0.6));
    expect([back.n.bumped, back.n.entered]).toEqual([0, 0]);
  });

  it("멈춘 동안에는 손님도 문 앞의 행인도 나아가지 않는다", () => {
    const w = makeWorld(rnd());
    w.want = Z_MIN;
    play(w, 40, lesson());
    // 걷는 빠르기(v)는 멈추면 0 이 된다 — 그것만 빼고 견준다
    const snap = () => JSON.stringify([w.n, w.cust, w.pass.filter((p) => p.near), w.gap]).replace(/"v":[\d.]+/g, '"v":0');
    const before = snap();
    expect(w.cust.some((c) => c.st !== "off") || w.pass.some((p) => p.near)).toBe(true);
    for (let t = 0; t < 30; t += DT) step(w, DT, false, false, 0, MAX_CM);
    expect(snap()).toBe(before);
  });

  it("새 판이면 기록 · 손님 · 문 앞의 행인을 처음으로 돌리고, 서 있던 방문객의 자리는 둔다", () => {
    const w = makeWorld(rnd());
    w.want = Z_MIN;
    const t = play(w, 60, lesson());
    expect(w.n.entered).toBeGreaterThan(0);
    w.want = 120;
    play(w, 3, shut, t);
    beginRun(w);
    expect(Object.values(w.n).every((v) => v === 0)).toBe(true);
    expect(w.cust.every((c) => c.st === "off" && c.waited === 0)).toBe(true);
    expect(w.pass.some((p) => p.near)).toBe(false);
    expect([w.gap, w.rest, w.cmd, w.grace]).toEqual([FIRST_GAP, 0, false, 0]);
    if (w.vis.st === "idle") expect(w.vis.z).toBeCloseTo(120, 0);
    // 들어가던 방문객은 처음 자리로
    w.vis.st = "enter";
    beginRun(w);
    expect([w.vis.st, w.vis.z, w.want]).toEqual(["idle", HOME_Z, HOME_Z]);
  });

  it("센서 앞을 가로지른 순간: 딱 0 에 선 화면도 한 번만 센다", () => {
    expect([crossed(-3, 0), crossed(0, 4), crossed(-3, 4), crossed(5, 0), crossed(0, -2), crossed(2, 3)]).toEqual([true, false, true, false, true, false]);
  });
});

describe("저절로 오는 손님", () => {
  /** 보이는 사람(크기 k 가 0 보다 큰)이 한 화면에 움직인 가장 큰 거리 */
  function biggestStep(w: DoorWorld, sec: number, code: Code): number {
    const all: Mover[] = [...w.guests, ...w.pass], was = all.map((m) => ({ x: m.x, z: m.z, k: m.k }));
    let big = 0;
    for (let t = 0; t < sec; t += DT) {
      step(w, DT, true, false, code(w.sees, t), MAX_CM);
      all.forEach((m, i) => {
        if (m.k > 0.05 && was[i].k > 0.05) big = Math.max(big, Math.hypot(m.x - was[i].x, m.z - was[i].z));
        was[i].x = m.x; was[i].z = m.z; was[i].k = m.k;
      });
    }
    return big;
  }

  it("만지지 않아도 3초 안에 첫 손님이 걷기 시작하고, 한 명씩 차례로 들어간다", () => {
    const w = makeWorld(rnd()), code = lesson();
    beginRun(w);
    let t = play(w, 3, code);
    expect(w.cust.filter((c) => c.st === "come" && c.v > 0).length).toBe(1);
    expect(w.n.entered).toBe(0);
    let both = false;
    for (; t < 40; t = play(w, 0.25, code, t)) both ||= w.cust.filter((c) => c.st === "come" || c.st === "lane" || c.st === "enter" || c.st === "leave").length > 1;
    // 문 밖에는 한 번에 한 명만 있다 (앞 손님이 들어가고 조금 뒤 다음 손님이 온다)
    expect(both).toBe(false);
    expect(w.n.customerIn).toBeGreaterThanOrEqual(3);
    expect([w.n.visitorIn, w.n.bumped, w.n.gaveUp, w.n.falseOpen, w.n.heldOpen]).toEqual([0, 0, 0, 0, 0]);
    // 방문객은 만지기 전까지 제자리에 서 있다
    expect([w.vis.st, w.vis.z]).toEqual(["idle", HOME_Z]);
    expect(w.want).toBe(HOME_Z);
  });

  it("문이 열리지 않으면 스스로 온 손님도 기다리다 돌아간다 (문과 센서 값은 꾸미지 않는다)", () => {
    const w = makeWorld(rnd());
    play(w, 25, shut);
    expect([w.n.gaveUp, w.n.entered, w.open]).toEqual([1, 0, 0]);
  });

  it("학생이 방문객을 만지면 새 손님은 쉬었다가 오고, 걸어오던 손님은 그대로 온다", () => {
    const idle = makeWorld(rnd());
    touch(idle);
    play(idle, REST - 0.5, shut);
    expect(idle.cust.every((c) => c.st === "off")).toBe(true);
    play(idle, FIRST_GAP + 1, shut, REST - 0.5);
    expect(idle.cust.some((c) => c.st === "come")).toBe(true);

    const w = makeWorld(rnd()), code = lesson();
    let t = play(w, 3, code);
    const walker = w.cust.find((c) => c.st === "come")!, x = walker.x;
    touch(w);
    t = play(w, 1, code, t);
    expect(walker.x).toBeGreaterThan(x + 50);
    // 그 손님이 들어간 뒤, 쉬는 동안에는 다음 손님이 오지 않는다
    while (w.n.customerIn === 0 && t < 20) { touch(w); t = play(w, 0.25, code, t); }
    expect(w.n.customerIn).toBe(1);
    touch(w);
    t = play(w, REST - 0.5, code, t);
    expect(w.cust.some((c) => c.st === "come" || c.st === "lane")).toBe(false);
    play(w, 4, code, t);
    expect(w.cust.some((c) => c.st === "come")).toBe(true);
  });

  it("길에 서 있기만 하는 방문객은 비켜 지나가 들어가고, 문 앞에 선 방문객 뒤에는 줄을 선다", () => {
    for (const z of [96, 100, 123, 150, 187, 222, 240, 262]) {
      const w = makeWorld(rnd()), code = lesson(), c = w.cust;
      w.want = z;
      let near = Infinity;
      for (let t = 0; t < 25; t += DT) {
        step(w, DT, true, false, code(w.sees, t), MAX_CM);
        for (const g of c) if (g.st !== "off" && g.z > -24) near = Math.min(near, Math.hypot(g.x - w.vis.x, g.z - w.vis.z));
      }
      // 몸이 겹치지 않고 (어깨가 스칠 만큼은 떨어져), 방문객은 놓은 자리에 그대로 있다
      expect(near).toBeGreaterThan(40);
      expect(w.vis.z).toBeCloseTo(z, 0);
      expect([w.n.customerIn > 0, w.n.visitorIn, w.n.gaveUp]).toEqual([true, 0, 0]);
    }
    // 센서 가까이(문 앞)에 섰는데 문이 열리지 않는 방문객: 손님은 뒤에 줄을 서서 기다린다 (그동안은 참을성을 세지 않는다)
    const w = makeWorld(rnd());
    w.want = 80;
    play(w, 40, lesson());
    const waiter = w.cust.find((g) => g.st === "lane")!;
    expect(Math.abs(waiter.z - (w.vis.z + 58))).toBeLessThan(1);
    expect([w.n.entered, w.n.gaveUp, w.open]).toEqual([0, 0, 0]);
  });

  it("문은 한 화면에 조금씩만 움직인다 (열릴 때도 닫힐 때도)", () => {
    const w = makeWorld(rnd());
    let big = 0, was = w.open, full = -1;
    for (let t = 0; t < 4; t += DT) {
      step(w, DT, true, false, t < 2 ? 180 : 0, MAX_CM);
      big = Math.max(big, Math.abs(w.open - was)); was = w.open;
      if (full < 0 && w.open > 0.99) full = t;
    }
    expect(big).toBeLessThan(0.045);
    // 그래도 1.2초 안에 다 열리고, 2초 뒤에는 다 닫힌다
    expect(full).toBeLessThan(1.2);
    expect(w.open).toBeLessThan(0.01);
  });

  it("멈추면 얼고, 다시 돌면 그 자리에서 이어 간다", () => {
    const w = makeWorld(rnd()), code = lesson();
    let t = play(w, 4, code);
    const c = w.cust.find((g) => g.st === "come")!, x = c.x, gap = w.gap, rest = w.rest;
    for (let k = 0; k < 300; k++) step(w, DT, false, false, 0, MAX_CM);
    expect([c.x, c.st, c.v, w.gap, w.rest]).toEqual([x, "come", 0, gap, rest]);
    t = play(w, 0.5, code, t);
    expect(c.x).toBeGreaterThan(x + 40);
  });

  it("실제 보드에서는 스스로 오는 손님도 문 앞 행인도 없다", () => {
    const w = makeWorld(rnd());
    playReal(w, 40, MAX_CM, lesson(), 0);
    expect(w.cust.every((c) => c.st === "off")).toBe(true);
    expect(w.pass.some((p) => p.near)).toBe(false);
    expect([w.flowing, w.n.entered, w.n.passed]).toEqual([false, 0, 0]);
  });

  it("보이는 사람은 한 화면에 걷는 만큼만 움직인다 (갑자기 자리를 옮기지 않는다)", () => {
    const w = makeWorld(rnd());
    // 가장 빠른 걸음이 초당 140cm 쯤이다
    expect(biggestStep(w, 90, lesson())).toBeLessThan(140 * DT * 1.2);
    // 방문객이 들어간 뒤 새 방문객이 걸어 들어올 때도 (끌어다 놓는 순간의 걸음은 빼고 잰다)
    const v = makeWorld(rnd()), code = lesson();
    v.want = Z_MIN;
    let t = 0;
    while (v.n.visitorIn === 0 && t < 20) t = play(v, 0.25, code, t);
    expect(v.n.visitorIn).toBe(1);
    expect(biggestStep(v, 30, lesson())).toBeLessThan(140 * DT * 1.2);
    expect(v.vis.st).toBe("idle");
    expect(Math.hypot(v.vis.x + 52, v.vis.z - HOME_Z)).toBeLessThan(0.01);
  });
});

describe("실제 보드", () => {
  it("센서 앞에 다가올 때마다 손님 한 명이 들어간다 (물러났다가 다시 와야 다음 손님)", () => {
    const w = makeWorld(rnd()), code = lesson();
    let t = playReal(w, 3, MAX_CM, code, 0);
    for (let k = 0; k < 3; k++) { t = playReal(w, 2.5, 10, code, t); t = playReal(w, 2.5, MAX_CM, code, t); }
    expect([w.n.visitorIn, w.n.entered, w.n.bumped, w.n.gaveUp, w.n.falseOpen, w.n.heldOpen]).toEqual([3, 3, 0, 0, 0, 0]);
    // 가까이 머물기만 하면 같은 사람이다
    t = playReal(w, 12, 10, code, t);
    expect(w.n.entered).toBe(4);
  });

  it("멀찍이 들어왔다가 다시 비면 행인 한 명, 문 앞까지 다가왔으면 행인이 아니다", () => {
    const w = makeWorld(rnd()), code = lesson();
    let t = playReal(w, 3, MAX_CM, code, 0);
    t = playReal(w, 1, 150, code, t);
    t = playReal(w, 1, MAX_CM, code, t);
    expect(w.n.passed).toBe(1);
    t = playReal(w, 0.5, 150, code, t);
    t = playReal(w, 6, 10, code, t);
    t = playReal(w, 0.5, 150, code, t);
    playReal(w, 1, MAX_CM, code, t);
    expect([w.n.passed, w.n.entered, w.n.falseOpen, w.n.heldOpen]).toEqual([1, 1, 0, 0]);
  });

  it("멀찍이 지나가는데 문이 열리면 잘못 열린 것이다", () => {
    const far = makeWorld(rnd()), codeFar = lesson(200);
    let t = playReal(far, 3, MAX_CM, codeFar, 0);
    t = playReal(far, 2, 150, codeFar, t);
    playReal(far, 1, MAX_CM, codeFar, t);
    expect(far.n.falseOpen).toBe(1);
    expect(far.n.passed).toBe(0);

    const open = makeWorld(rnd());
    t = playReal(open, 3, MAX_CM, wide, 0);
    t = playReal(open, 1, 150, wide, t);
    playReal(open, 1, MAX_CM, wide, t);
    expect([open.n.heldOpen, open.n.passed]).toEqual([1, 0]);
  });

  it("문 바로 앞에 서 있는데 열리지 않으면 한 번 지친다", () => {
    const w = makeWorld(rnd());
    let t = playReal(w, 2, MAX_CM, shut, 0);
    t = playReal(w, PATIENCE - 1, 4, shut, t);
    expect(w.n.gaveUp).toBe(0);
    t = playReal(w, 12, 4, shut, t);
    expect(w.n.gaveUp).toBe(1);
    // 조금 떨어져 서 있는 것은 기다리는 것이 아니다
    t = playReal(w, 2, MAX_CM, shut, t);
    playReal(w, 12, 40, shut, t);
    expect(w.n.gaveUp).toBe(1);
  });

  it("값이 끊긴 동안에는 방문객이 움직이지 않고, 다시 올 때 「새로 열렸다」 로 세지 않는다", () => {
    const w = makeWorld(rnd());
    let t = playReal(w, 3, MAX_CM, wide, 0);
    t = playReal(w, 0.2, 150, wide, t);
    const held = w.n.heldOpen, want = w.want;
    for (let k = 0; k < 120; k++) step(w, DT, false, true, 0, 10);
    expect(w.want).toBe(want);
    playReal(w, 0.2, 150, wide, t);
    expect([w.n.falseOpen, w.n.heldOpen]).toEqual([0, held]);
  });
});

describe("자동문 미션", () => {
  const obs = (facts: Observation["facts"]): Observation => ({ t: 0, dt: DT, facts, inputs: null, outputs: null, running: true });

  it("시작한 뒤로 늘어난 만큼만 세고, 새 판이라 숫자가 줄면 거기서 다시 센다", () => {
    const memo: Record<string, unknown> = {};
    expect(grown(memo, { n: 2 }, "n")).toBe(0);
    expect(grown(memo, { n: 5 }, "n")).toBe(3);
    expect(grown(memo, { n: 0 }, "n")).toBe(0);
    expect(grown(memo, { n: 3 }, "n")).toBe(3);
  });

  it("실제 보드에서도 미션 2 · 3 을 끝낼 수 있다", () => {
    const base = { real: true, entered: 0, bumped: 0, gaveUp: 0, passed: 0, falseOpen: 0, heldOpen: 0, passing: false };
    const two = missions[1], three = missions[2];
    let memo: Record<string, unknown> = {};
    expect(two.check(obs(base), memo).now).toContain("실제 센서");
    // 세 명이 들어간 뒤 문이 닫혀야 끝난다
    expect(two.check(obs({ ...base, entered: 3, visitorCm: 10, doorOpen: 1 }), memo).done).toBeUndefined();
    expect(two.check(obs({ ...base, entered: 3, visitorCm: 300, doorOpen: 0 }), memo).done).toBe(true);
    memo = {};
    expect(three.check(obs(base), memo).now).toContain("실제 센서");
    expect(three.check(obs({ ...base, entered: 3, passed: 2 }), memo).done).toBeUndefined();
    expect(three.check(obs({ ...base, entered: 3, passed: 3 }), memo).done).toBe(true);
  });

  it("행인만 있는데 문이 열려 있었으면 미션 3 은 실패다", () => {
    const base = { real: false, entered: 0, bumped: 0, gaveUp: 0, passed: 0, falseOpen: 0, heldOpen: 0, passing: false };
    const memo: Record<string, unknown> = {};
    missions[2].check(obs(base), memo);
    expect(missions[2].check(obs({ ...base, entered: 3, passed: 3, heldOpen: 1 }), memo).failed).toContain("열려 있었어요");
  });

  it("스스로 온 손님이 들어가도, 끌어 온 방문객이 들어가도 미션 1 은 성공이다", () => {
    for (const drag of [false, true]) {
      const w = makeWorld(rnd()), memo: Record<string, unknown> = {}, code = lesson();
      if (drag) { w.want = Z_MIN; touch(w); }
      let done = false;
      for (let t = 0; t < 20 && !done; t += DT) {
        step(w, DT, true, false, code(w.sees, t), MAX_CM);
        const r = missions[0].check(obs({ real: false, entered: w.n.entered, bumped: w.n.bumped, visitorCm: w.cm, doorOpen: w.open }), memo);
        expect(r.failed).toBeUndefined();
        done = r.done === true;
      }
      expect(done).toBe(true);
      expect(drag ? w.n.visitorIn : w.n.customerIn).toBe(1);
    }
  });

  it("거리를 보지 않고 늘 열어 두는 문으로는 미션 1 · 2 를 끝낼 수 없다", () => {
    for (const m of [missions[0], missions[1]]) {
     for (const drag of [false, true]) {
      // drag: 실행하기 전에 방문객을 문 앞에 데려다 놓았다 (문이 열리는 순간 사람이 와 있다)
      const w = makeWorld(rnd()), memo: Record<string, unknown> = {};
      if (drag) { w.want = Z_MIN; touch(w); }
      let failed: string | undefined, done = false;
      for (let t = 0; t < 60 && !failed && !done; t += DT) {
        step(w, DT, true, false, 180, MAX_CM);
        const r = m.check(obs({ real: false, entered: w.n.entered, bumped: w.n.bumped, gaveUp: w.n.gaveUp, visitorCm: w.cm, doorOpen: w.open }), memo);
        failed = r.failed ?? undefined; done = r.done === true;
      }
      expect(done).toBe(false);
      expect(failed).toMatch(/열려 있/);
     }
    }
  });

  it("문 앞에 서 있는 사람에게 계속 열어 주는 것은 실패가 아니다 (거리가 가까우면 열고 멀면 닫는 코드)", () => {
    const memo: Record<string, unknown> = {};
    for (let t = 0; t < 30; t += DT) expect(missions[1].check(obs({ real: true, entered: 1, bumped: 0, gaveUp: 0, visitorCm: 12, doorOpen: 1 }), memo).failed).toBeUndefined();
  });

  it("수업 코드로는 손님 세 명이 이어서 들어가 미션 2 가 끝난다 (손님이 지나간 뒤 잠깐 열려 있는 것은 괜찮다)", () => {
    const w = makeWorld(rnd()), memo: Record<string, unknown> = {}, code = lesson();
    let done = false;
    for (let t = 0; t < 90 && !done; t += DT) {
      step(w, DT, true, false, code(w.sees, t), MAX_CM);
      const r = missions[1].check(obs({ real: false, entered: w.n.entered, bumped: w.n.bumped, gaveUp: w.n.gaveUp, visitorCm: w.cm, doorOpen: w.open }), memo);
      expect(r.failed).toBeUndefined();
      done = r.done === true;
    }
    expect(done).toBe(true);
  });

  it("화면 글에 방향 말이 없다", () => {
    expect(JSON.stringify(missions)).not.toMatch(/왼쪽|오른쪽/);
  });
});
