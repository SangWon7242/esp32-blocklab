import { describe, expect, it } from "vitest";
import { parseProjectId } from "@/track/projects/recipe";
import { projectBehavior, projectDevices } from "@/track/projects/sim";
import { defaultInputs, Simulator } from "@/track/sim/engine";
import { device, simFor } from "@/track/sim/testing";
import { MissionEngine, type Facts } from "@/track/world/mission";
import { newBodies, resetBodies, stepCrowd, type Body } from "./crowd";
import { newState, type FireState } from "./layout";
import {
  AUTO_FIRST, AUTO_NEXT, AUTO_STUCK, AUTO_TOUCH, coolDown, ignite, newAuto, newHeat, noticeAlert, noticeWords, putOut, resetAuto, resetIncident,
  stepAlarm, stepAuto, stepCrew, stepFire, stepScene, tellFacts, touchAuto, warm, type Auto,
} from "./logic";
import { missions } from "./missions";

/*
 * 화재 경보 월드의 셈 (화면 없이): 장면이 한 화면마다 하는 차례 그대로 돌린다.
 *   (저절로 나는 불) → 불 → 알림 → 연기 · 소방차 → 소방관 → 사람들 → 사실 알리기 → 미션 판정
 */

const DT = 0.05;

/**
 * auto — 저절로 나는 불을 켠다 (가상 모드의 장면처럼). 끄면 불은 시험이 직접 붙인다
 * code — 출력에서 읽은 알림을 흉내 내는 「코드」: 지난 화면의 상태를 보고 알림을 정한다 (없으면 w.alarm 을 그대로 쓴다)
 * crew — false 면 소방관이 내리지 않는다 (사람 세기만 따로 볼 때: 불이 시험이 끌 때까지 탄다)
 */
function world(missionId?: string, opt: { auto?: boolean; code?: (st: FireState, t: number) => boolean; crew?: boolean } = {}) {
  const st = newState(), bodies = newBodies(), facts: Facts = {};
  const auto: Auto | null = opt.auto ? newAuto() : null;
  let clock = 0;
  const engine = new MissionEngine(missions);
  if (missionId) engine.select(missions.findIndex((m) => m.id === missionId));
  st.live = true;
  const w = {
    st, bodies, facts, engine, auto,
    alarm: false,
    /** 한 화면에 가장 크게 움직인 거리 (이어져야 하는 값) */
    jump: { engine: 0, crew: 0, fire: 0, smoke: 0 },
    /** sec 초 동안 돌린다. alarm 은 출력에서 읽은 알림 (장면의 readOutputs 자리) */
    run(sec: number, o: { live?: boolean; sees?: boolean | null } = {}) {
      const live = o.live ?? true;
      for (let t = 0; t < sec - 1e-9; t += DT) {
        st.live = live;
        const real = o.sees !== undefined && o.sees !== null;
        const was = { x: st.engineX, away: st.engine === "away", cx: st.crew.x, cz: st.crew.z, ride: st.crew.mode === "ride", fire: st.fire, smoke: st.smoke };
        if (opt.code) w.alarm = live ? opt.code(st, clock) : w.alarm;
        if (live) {
          clock += DT;
          if (auto && !real && stepAuto(auto, st, DT)) ignite(st);
          stepFire(st, DT, o.sees ?? null); stepAlarm(st, w.alarm, DT); stepScene(st, DT);
          if (opt.crew !== false) stepCrew(st, DT, real);
        }
        stepCrowd(bodies, st, DT, false);
        if (!was.away && st.engine !== "away") w.jump.engine = Math.max(w.jump.engine, Math.abs(st.engineX - was.x));
        if (!was.ride && st.crew.mode !== "ride") w.jump.crew = Math.max(w.jump.crew, Math.hypot(st.crew.x - was.cx, st.crew.z - was.cz));
        w.jump.fire = Math.max(w.jump.fire, Math.abs(st.fire - was.fire));
        w.jump.smoke = Math.max(w.jump.smoke, Math.abs(st.smoke - was.smoke));
        facts.selfFire = Boolean(auto) && !real;
        tellFacts(st, facts);
        engine.tick({ dt: DT, facts, inputs: null, outputs: null, running: live });
      }
    },
    /** 새 판 (실행 · 다시 도전) */
    again() { resetIncident(st); if (auto) resetAuto(auto); resetBodies(bodies); engine.retry(); },
    /** time 초 안에 cond 가 참이 되는 때 (초). 안 되면 -1 */
    until(time: number, cond: () => boolean, o: { live?: boolean; sees?: boolean | null } = {}) {
      for (let t = 0; t < time; t += DT) { if (cond()) return t; w.run(DT, o); }
      return cond() ? time : -1;
    },
  };
  return w;
}

const waiting = (bodies: Body[]) => bodies.filter((b) => b.mode === "wait").length;

describe("안내판(OLED)의 알림 말", () => {
  it("프로젝트가 정한 말을 쓴다: 입력이 둘이면 첫 입력 부품의 말", () => {
    expect(noticeWords("mix-flame-oled")).toEqual(["FIRE", "SAFE"]);
    expect(noticeWords("mix-ultrasonic-flame-oled-or")).toEqual(["NEAR", "FAR"]);
    expect(noticeWords("mix-dht-flame-oled-and")).toEqual(["HOT", "COOL"]);
    expect(noticeWords(null)).toEqual(["FIRE", "SAFE"]);
  });

  it("알림 말이 낱말로 보일 때만 알림이다 — 평소 말 · 빈 화면 · 그 밖의 글자는 아니다", () => {
    expect(noticeAlert("NEAR", "NEAR")).toBe(true);
    expect(noticeAlert("FAR", "NEAR")).toBe(false);
    expect(noticeAlert("SAFE", "FIRE")).toBe(false);
    expect(noticeAlert("", "FIRE")).toBe(false);
    expect(noticeAlert("1234", "FIRE")).toBe(false);
    expect(noticeAlert("fire!\n1234", "FIRE")).toBe(true);
    expect(noticeAlert("FIREPLACE", "FIRE")).toBe(false);
    expect(noticeAlert("FIRE", "")).toBe(false);
  });

  it("초음파 + 불꽃 + OLED 완성 예시: 불이 없으면 알림이 아니고, 불꽃이 보이면 알림이다", () => {
    const id = "mix-ultrasonic-flame-oled-or", r = parseProjectId(id)!;
    const sim = new Simulator(projectDevices(r), projectBehavior(r), defaultInputs());
    const word = noticeWords(id)[0];
    const text = () => (sim.outputs.oled ?? []).join("\n").trim();
    for (let k = 0; k < 80; k++) sim.step(DT);
    expect(text()).toBe("FAR");
    expect(noticeAlert(text(), word)).toBe(false);
    sim.inputs.flame = true;
    for (let k = 0; k < 40; k++) sim.step(DT);
    expect(text()).toBe("NEAR");
    expect(noticeAlert(text(), word)).toBe(true);
    sim.inputs.flame = false;
    for (let k = 0; k < 40; k++) sim.step(DT);
    expect(noticeAlert(text(), word)).toBe(false);
  });
});

describe("불 한 건의 진행", () => {
  it("멈춘 동안에는 불이 번지지 않고, 대피도 소방차도 나아가지 않는다", () => {
    const w = world();
    ignite(w.st);
    w.run(2);
    const fire = w.st.fire, age = w.st.age;
    expect(fire).toBeGreaterThan(0.02);
    w.run(60, { live: false });
    expect(w.st.fire).toBe(fire);
    expect(w.st.age).toBe(age);
    expect(w.st.tooLate).toBe(false);
    expect(w.st.engine).toBe("away");
    expect(w.bodies.every((b) => b.mode === "idle")).toBe(true);
  });

  it("실제 보드: 값이 끊긴 동안에는 마지막 불꽃 값으로 불을 키우지 않는다", () => {
    const w = world();
    w.run(1, { sees: true });
    const fire = w.st.fire;
    expect(w.st.burning).toBe(true);
    w.run(30, { live: false, sees: true });
    expect(w.st.fire).toBe(fire);
    w.run(1, { sees: false });
    expect(w.st.burning).toBe(false);
  });

  it("가던 사람은 멈춘 동안 그 자리에 서고, 다시 돌면 이어 간다", () => {
    const w = world();
    ignite(w.st);
    w.alarm = true;
    w.run(3);
    const out = w.bodies.filter((b) => b.mode === "out");
    expect(out.length).toBeGreaterThan(0);
    const at = out.map((b) => [b.x, b.z]);
    w.run(10, { live: false });
    expect(out.map((b) => [b.x, b.z])).toEqual(at);
    expect(w.st.evacuated).toBe(0);
    w.run(8);
    expect(w.st.evacuated).toBe(w.st.people);
  });

  it("새 판이면 불 · 시간 · 횟수 · 사람 · 소방차가 처음으로 돌아간다", () => {
    const w = world();
    ignite(w.st);
    w.alarm = true;
    w.run(12);
    expect(w.st.engine).not.toBe("away");
    expect(w.st.gathered).toBeGreaterThan(0);
    w.alarm = false;
    w.again();
    w.run(DT);
    expect(w.st).toMatchObject({ fire: 0, burning: false, age: 0, ignitions: 0, out: 0, alarmT: 0, falseT: 0, alarmDelay: -1, tooLate: false, engine: "away", evacuated: 0, gathered: 0, smoke: 0 });
    expect(w.bodies.every((b) => b.mode === "idle" && b.incident === 0)).toBe(true);
  });

  it("알림이 켜지기까지의 시간은 반올림하지 않는다", () => {
    const w = world();
    ignite(w.st);
    w.run(1.25);
    w.alarm = true;
    w.run(DT);
    expect(w.st.alarmDelay).toBeCloseTo(1.3, 6);
    expect(w.facts.alarmDelay).toBe(w.st.alarmDelay);
    expect(w.facts.fireAge).toBe(w.st.age);
  });

  it("소화기는 타는 불에만, 한 번만 듣는다", () => {
    const st = newState();
    expect(putOut(st)).toBe(false);
    ignite(st);
    expect(putOut(st)).toBe(true);
    expect(putOut(st)).toBe(false);
    expect(st.puff).toBe(1);
  });
});

describe("대피한 사람은 화재 한 건마다 센다", () => {
  it("지난 불로 나와 있던 사람은 새 불의 대피로 세지 않는다 — 새 불의 알림을 들어야 센다", () => {
    const w = world(undefined, { crew: false });
    ignite(w.st);
    w.alarm = true;
    w.run(12);
    expect(w.st.evacuated).toBe(w.st.people);
    // 불을 끄고 알림도 꺼졌다. 사람들이 돌아가기 전에 다시 불이 난다 (알림은 아직 없다)
    putOut(w.st);
    w.run(1);
    w.alarm = false;
    w.run(1.5);
    expect(w.st.burning).toBe(false);
    expect(waiting(w.bodies)).toBeGreaterThanOrEqual(w.st.people);
    ignite(w.st);
    w.run(2);
    expect(w.st.gathered).toBe(w.st.people);
    expect(w.st.evacuated).toBe(0);
    // 새 불을 알리는 알림이 켜지면, 나와 있던 사람도 그 불로 대피해 있는 것이다
    w.alarm = true;
    w.run(2);
    expect(w.st.evacuated).toBe(w.st.people);
  });

  it("불이 붙기 전부터 켜져 있던 알림으로 나온 사람은 세지 않는다", () => {
    const w = world(undefined, { crew: false });
    w.alarm = true;
    w.run(12);
    expect(w.st.gathered).toBe(w.st.people);
    ignite(w.st);
    w.run(5);
    expect(w.st.stale).toBe(true);
    expect(w.st.evacuated).toBe(0);
    expect(w.facts.staleAlarm).toBe(true);
  });

  it("미션 「모두 대피시키기」: 먼저 나와 있던 사람으로는 성공하지 않는다", () => {
    const w = world("everyone-out");
    // 거짓 경보로 모두 나와 있다 → 알림이 꺼지고, 돌아가기 전에 불이 난다
    w.alarm = true;
    w.run(12);
    w.alarm = false;
    w.run(1);
    expect(w.st.gathered).toBe(w.st.people);
    ignite(w.st);
    w.run(2);
    expect(w.engine.state.status).toBe("active");
    expect(w.engine.state.progress).toBe(0);
    // 알림 없이 불이 다 번진다 → 실패
    w.run(25);
    expect(w.engine.state.status).toBe("failed");
  });

  it("미션 「모두 대피시키기」: 알림이 켜진 채 붙인 불은 실패로 알려 준다", () => {
    const w = world("everyone-out");
    w.alarm = true;
    w.run(12);
    ignite(w.st);
    w.run(4);
    expect(w.engine.state.status).toBe("failed");
    expect(w.engine.state.failed).toContain("불이 붙기 전부터");
  });

  it("미션 「모두 대피시키기」: 불을 알아채 알리면 성공한다", () => {
    const w = world("everyone-out");
    w.run(1);
    ignite(w.st);
    w.run(0.5);
    w.alarm = true;
    w.run(12);
    expect(w.engine.state.status).toBe("done");
  });
});

describe("미션 「불이 꺼지면 경보도 끄기」", () => {
  const lit = () => {
    const w = world("all-clear");
    w.run(0.5);
    ignite(w.st);
    w.run(0.5);
    w.alarm = true;
    w.run(1);
    putOut(w.st);
    w.run(1.5);
    expect(w.st.burning).toBe(false);
    return w;
  };

  it("불이 꺼지고 알림도 꺼지면 성공", () => {
    const w = lit();
    expect(w.engine.state.status).toBe("active");
    w.alarm = false;
    w.run(0.2);
    expect(w.engine.state.status).toBe("done");
  });

  it("알림이 꺼지기 전에 불을 다시 붙이면, 그 불이 타는 동안 알림이 꺼져도 성공하지 않는다", () => {
    const w = lit();
    ignite(w.st);
    w.run(0.2);
    w.alarm = false;
    w.run(1);
    expect(w.st.burning).toBe(true);
    expect(w.engine.state.status).not.toBe("done");
  });

  it("거짓 경보로 실패한 뒤 다시 도전하면 지난 시간으로 곧바로 실패하지 않는다", () => {
    const w = world("all-clear");
    w.alarm = true;
    w.run(4);
    expect(w.engine.state.status).toBe("failed");
    w.alarm = false;
    w.again();
    w.run(1);
    expect(w.st.falseT).toBe(0);
    expect(w.engine.state.status).not.toBe("failed");
  });
});

describe("미션 「불이 나면 바로 알리기」", () => {
  const after = (sec: number) => {
    const w = world("alert-fast");
    w.run(0.5);
    ignite(w.st);
    w.run(sec);
    w.alarm = true;
    w.run(0.2);
    return w.engine.state;
  };

  it("3초 기준은 반올림하지 않은 값으로 따진다", () => {
    expect(after(2.5).status).toBe("done");
    // 3.05초: 소수 첫째 자리로 반올림하면 3.0 · 3.1 사이 — 기준을 넘겼으니 실패다
    const late = after(3);
    expect(late.status).toBe("failed");
  });

  it("안내판만 있는 프로젝트면 어떤 글자가 떠야 하는지 알려 준다", () => {
    const w = world("alert-fast");
    w.run(0.5);
    ignite(w.st);
    w.facts.noticeWord = "NEAR";
    w.run(3.5);
    expect(w.engine.state.failed).toContain("NEAR");
  });
});

describe("불이 데우는 공기", () => {
  it("불이 타면 오르고, 꺼지면 처음 온도로 돌아온다", () => {
    const h = newHeat(), i = { temp: 24 };
    for (let k = 0; k < 200; k++) warm(h, i, 20, DT, true);
    expect(i.temp).toBeCloseTo(44, 1);
    for (let k = 0; k < 400; k++) warm(h, i, 0, DT, true);
    expect(i.temp).toBe(24);
  });

  it("다른 곳이 온도를 바꾸면 그 값이 새 바탕 온도다 — 지난 열을 빼지 않는다", () => {
    const h = newHeat(), i = { temp: 24 };
    for (let k = 0; k < 200; k++) warm(h, i, 20, DT, true);
    i.temp = 30;
    warm(h, i, 0, DT, true);
    expect(i.temp).toBe(30);
    for (let k = 0; k < 400; k++) warm(h, i, 0, DT, true);
    expect(i.temp).toBe(30);
  });

  it("모드를 바꿔 새 입력이 와도 지난 열이 섞이지 않는다", () => {
    const h = newHeat(), a = { temp: 24 };
    for (let k = 0; k < 200; k++) warm(h, a, 20, DT, true);
    const b = { temp: 26 };
    for (let k = 0; k < 400; k++) warm(h, b, 0, DT, true);
    expect(b.temp).toBe(26);
  });

  it("멈춘 동안에는 그대로, 새 판이면 바탕 온도로", () => {
    const h = newHeat(), i = { temp: 24 };
    for (let k = 0; k < 40; k++) warm(h, i, 20, DT, true);
    const at = i.temp;
    for (let k = 0; k < 40; k++) warm(h, i, 20, DT, false);
    expect(i.temp).toBe(at);
    coolDown(h);
    warm(h, i, 0, DT, false);
    expect(i.temp).toBe(24);
  });
});

describe("사람들", () => {
  it("멈춘 동안에는 알림이 켜져 있어도 대피를 시작하지 않는다", () => {
    const st: FireState = newState(), bodies = newBodies();
    st.alarm = true; st.alarmT = 10; st.live = false;
    for (let k = 0; k < 100; k++) stepCrowd(bodies, st, DT, false);
    expect(bodies.every((b) => b.mode === "idle")).toBe(true);
    st.live = true;
    stepCrowd(bodies, st, DT, false);
    expect(bodies.filter((b) => b.mode === "out").length).toBe(st.people);
  });
});

/** 제대로 된 코드: 불꽃이 보이면 알리고, 안 보이면 끈다 (0.2초마다 읽는다고 치고 한 화면 늦게) */
const goodCode = (st: FireState) => st.burning;

describe("저절로 나는 불", () => {
  it("실행하고 3~4초 안에 첫 불이 작게 나서 커진다", () => {
    const w = world(undefined, { auto: true, code: goodCode });
    w.run(AUTO_FIRST - 0.2);
    expect(w.st.ignitions).toBe(0);
    w.run(0.4);
    expect(w.st.ignitions).toBe(1);
    expect(w.st.fire).toBeLessThan(0.05);
    const small = w.st.fire;
    w.run(2);
    expect(w.st.fire).toBeGreaterThan(small);
  });

  it("코드가 알리면: 알림 → 대피 → 소방차 → 소방관이 끈다 → 모두 돌아온 뒤 다음 불", () => {
    const w = world(undefined, { auto: true, code: goodCode });
    w.run(AUTO_FIRST + 0.5);
    expect(w.st.alarmDelay).toBeGreaterThanOrEqual(0);
    expect(w.st.alarmDelay).toBeLessThan(0.2);
    // 모두 모이는 곳에 닿고, 소방차가 와서, 소방관이 내려 불을 끈다
    expect(w.until(14, () => w.st.evacuated === w.st.people && w.st.people > 0)).toBeGreaterThan(0);
    expect(w.until(14, () => w.st.engine === "here")).toBeGreaterThanOrEqual(0);
    expect(w.until(3, () => w.st.crew.mode === "go")).toBeGreaterThanOrEqual(0);
    expect(w.until(12, () => !w.st.burning)).toBeGreaterThan(0);
    expect(w.st.fire).toBe(0);
    expect(w.st.tooLate).toBe(false);
    expect(w.st.out).toBe(1);
    // 불이 꺼져도 사람 · 소방차가 제자리로 가기 전에는 다음 불이 나지 않는다
    const calm = w.until(30, () => w.st.astir === 0 && w.st.engine === "away" && w.st.crew.mode === "ride");
    expect(calm).toBeGreaterThan(3);
    expect(w.st.ignitions).toBe(1);
    // 평온해지고 AUTO_NEXT 초 뒤에 다음 불
    w.run(AUTO_NEXT - 0.3);
    expect(w.st.ignitions).toBe(1);
    w.run(0.6);
    expect(w.st.ignitions).toBe(2);
    // 저절로 난 불 때문에 거짓 경보가 세지지 않는다 (불이 꺼지자 코드가 알림을 껐다)
    expect(w.st.falseT).toBe(0);
  });

  it("거짓 경보 시간은 한 바퀴 내내 0.2초를 넘지 않는다 (알림은 코드가 끈 그대로)", () => {
    const w = world(undefined, { auto: true, code: goodCode });
    let worst = 0;
    for (let k = 0; k < 60 / DT; k++) { w.run(DT); worst = Math.max(worst, w.st.falseT); }
    expect(w.st.ignitions).toBeGreaterThanOrEqual(2);
    expect(worst).toBeLessThan(0.2);
  });

  it("코드가 알리지 못하면 꾸미지 않는다: 불이 다 번지고 늦게야 나오고, 그제야 소방차가 온다", () => {
    const w = world("everyone-out", { auto: true, code: () => false });
    w.run(AUTO_FIRST + 10);
    expect(w.st.alarm).toBe(false);
    expect(w.st.gathered).toBe(0);
    expect(w.st.engine).toBe("away");
    expect(w.until(15, () => w.st.tooLate)).toBeGreaterThan(0);
    expect(w.st.fire).toBe(1);
    expect(w.engine.state.status).toBe("failed");
    expect(w.engine.state.failed).toContain("알림이 없었어요");
    // 그래도 불은 꺼진다 (다음 불로 다시 볼 수 있게)
    expect(w.until(25, () => !w.st.burning)).toBeGreaterThan(0);
    expect(w.st.alarmDelay).toBe(-1);
  });

  it("알림이 삑삑 끊겨 울려도 (0.5초씩 2초마다) 쌓이면 사람들이 알아채고 소방차도 온다", () => {
    const w = world(undefined, { auto: true, code: (st, t) => st.burning && t % 2 < 0.5 });
    expect(w.until(AUTO_FIRST + 20, () => w.st.people > 0 && w.st.evacuated === w.st.people)).toBeGreaterThan(AUTO_FIRST);
    expect(w.st.tooLate).toBe(false);
    expect(w.st.fire).toBeLessThan(1);
    expect(w.st.engine).not.toBe("away");
    expect(w.until(20, () => !w.st.burning)).toBeGreaterThanOrEqual(0);
  });

  it("잠깐 켜졌다 꺼진 알림(0.3초)으로는 아무도 나오지 않는다", () => {
    const w = world(undefined, { auto: true, code: (st) => st.burning && st.age < 0.3 });
    w.run(AUTO_FIRST + 12);
    expect(w.st.heard).toBe(true);
    expect(w.st.gathered).toBe(0);
    expect(w.st.astir).toBe(0);
    // 아무도 알아채지 못했으니 신고도 없다. 불이 다 번져 연기가 보여야 늦게 나오고 소방차가 온다
    expect(w.st.engine).toBe("away");
    expect(w.until(12, () => w.st.engine === "coming")).toBeGreaterThan(0);
    expect(w.st.fire).toBe(1);
    expect(w.st.tooLate).toBe(true);
  });

  it("불이 붙자 꺼지는 알림(거꾸로 된 코드)도 알림이 없던 것이다: 불이 다 번진 뒤에야 늦게 나온다", () => {
    const w = world("everyone-out", { code: (st) => !st.burning, crew: false });
    w.run(0.3);
    expect(w.st.alarm).toBe(true);
    ignite(w.st);
    w.run(19);
    expect(w.st.tooLate).toBe(false);
    expect(w.st.gathered).toBe(0);
    w.run(2);
    expect(w.st.tooLate).toBe(true);
    expect(w.st.alarmDelay).toBe(-1);
    expect(w.st.engine).not.toBe("away");
    expect(w.engine.state.status).toBe("failed");
  });

  it("학생이 만지면 한동안 쉰다", () => {
    const w = world(undefined, { auto: true, code: goodCode });
    w.run(1);
    touchAuto(w.auto!);
    w.run(AUTO_TOUCH - 0.3);
    expect(w.st.ignitions).toBe(0);
    w.run(0.6);
    expect(w.st.ignitions).toBe(1);
  });

  it("학생이 붙이고 끈 불 뒤에도, 모두 제자리로 온 뒤 한참 있다가 저절로 난다", () => {
    const w = world(undefined, { auto: true, code: goodCode });
    w.run(1);
    touchAuto(w.auto!); expect(ignite(w.st)).toBe(true);
    w.run(3);
    touchAuto(w.auto!); expect(putOut(w.st)).toBe(true);
    expect(w.until(4, () => !w.st.burning)).toBeGreaterThan(0);
    const calm = w.until(30, () => w.st.astir === 0 && w.st.engine === "away");
    expect(calm).toBeGreaterThanOrEqual(0);
    w.run(AUTO_NEXT - 0.3);
    expect(w.st.ignitions).toBe(1);
    w.run(AUTO_TOUCH);
    expect(w.st.ignitions).toBe(2);
  });

  it("멈춘 동안에는 차례도 선다. 다시 돌면 이어서 센다", () => {
    const w = world(undefined, { auto: true, code: goodCode });
    w.run(2);
    w.run(20, { live: false });
    expect(w.st.ignitions).toBe(0);
    expect(w.auto!.wait).toBeCloseTo(AUTO_FIRST - 2, 5);
    w.run(AUTO_FIRST - 2 + 0.1);
    expect(w.st.ignitions).toBe(1);
    // 타는 중에 멈추면 불도 소방관도 그 자리
    w.until(30, () => w.st.crew.mode === "go");
    w.run(0.5);
    const at = { fire: w.st.fire, x: w.st.crew.x, z: w.st.crew.z, ex: w.st.engineX };
    w.run(10, { live: false });
    expect({ fire: w.st.fire, x: w.st.crew.x, z: w.st.crew.z, ex: w.st.engineX }).toEqual(at);
  });

  it("새 판이면 처음부터: 다시 3~4초 뒤에 첫 불", () => {
    const w = world(undefined, { auto: true, code: goodCode });
    w.run(AUTO_FIRST + 14);
    expect(w.st.ignitions).toBe(1);
    w.again();
    expect(w.st.ignitions).toBe(0);
    expect(w.st.crew.mode).toBe("ride");
    expect(w.st.engine).toBe("away");
    w.run(AUTO_FIRST - 0.2);
    expect(w.st.ignitions).toBe(0);
    w.run(0.4);
    expect(w.st.ignitions).toBe(1);
  });

  it("실제 보드에서는 저절로 나지 않는다 — 실물 센서가 본 것만 불이고, 화면 속 소방관이 끄지도 않는다", () => {
    const w = world(undefined, { auto: true, code: goodCode });
    w.run(30, { sees: false });
    expect(w.st.ignitions).toBe(0);
    expect(w.facts.selfFire).toBe(false);
    // 실물 불꽃을 계속 비추면 소방차는 와도 소방관은 내리지 않는다 (불은 실물이 꺼져야 꺼진다)
    w.run(30, { sees: true });
    expect(w.st.ignitions).toBe(1);
    expect(w.st.engine).toBe("here");
    expect(w.st.crew.mode).toBe("ride");
    expect(w.st.burning).toBe(true);
  });

  it("알림이 꺼지지 않는 코드라 사람들이 돌아오지 않아도, 한참 뒤에는 다음 불이 난다", () => {
    const w = world(undefined, { auto: true, code: (st) => st.ignitions > 0 });
    expect(w.until(40, () => w.st.ignitions === 1 && !w.st.burning)).toBeGreaterThan(0);
    w.run(AUTO_STUCK - 1);
    expect(w.st.ignitions).toBe(1);
    w.run(AUTO_NEXT + 2);
    expect(w.st.ignitions).toBe(2);
    // 그 불은 「켜져 있던 알림」 이라 알아챈 것으로 세지 않는다 (판정은 그대로다)
    expect(w.st.stale).toBe(true);
    expect(w.st.alarmDelay).toBe(-1);
  });

  it("소방차 · 소방관 · 불 · 연기는 한 화면에 조금씩만 움직인다 (건너뛰지 않는다)", () => {
    const w = world(undefined, { auto: true, code: goodCode });
    w.run(70);
    expect(w.st.ignitions).toBeGreaterThanOrEqual(2);
    expect(w.jump.engine).toBeLessThanOrEqual(950 * DT + 1e-6);
    expect(w.jump.crew).toBeLessThanOrEqual(185 * DT + 1e-6);
    expect(w.jump.fire).toBeLessThanOrEqual(DT / 1.3 + 1e-6);
    expect(w.jump.smoke).toBeLessThan(0.06);
  });

  it("경보기를 다른 건물로 옮긴 뒤 불이 나면, 서 있던 소방차는 떠났다가 그 건물 앞으로 다시 온다", () => {
    const w = world(undefined, { code: goodCode });
    ignite(w.st);
    expect(w.until(30, () => w.st.out === 1 && w.st.crew.mode === "ride")).toBeGreaterThan(0);
    expect(w.st.engine).toBe("here");
    const houseStop = w.st.engineX;
    w.st.site = "school";
    ignite(w.st);
    w.run(0.2);
    // 집 앞에 선 차에서 내려 학교로 걸어가지 않는다
    expect(w.st.crew.mode).toBe("ride");
    expect(w.st.engine).toBe("leaving");
    expect(w.until(30, () => w.st.engine === "here")).toBeGreaterThan(0);
    expect(w.st.engineX).not.toBe(houseStop);
    expect(w.until(3, () => w.st.crew.mode === "go")).toBeGreaterThanOrEqual(0);
    expect(w.st.crew.site).toBe("school");
    expect(w.until(15, () => w.st.out === 2)).toBeGreaterThan(0);
  });

  it("미션은 저절로 난 불도 불 한 건으로 본다: 기다리기만 해도 「바로 알리기」 · 「경보도 끄기」 가 된다", () => {
    const fast = world("alert-fast", { auto: true, code: goodCode });
    fast.run(1);
    expect(fast.engine.state.now).toContain("곧 불이 나요");
    fast.run(AUTO_FIRST);
    expect(fast.engine.state.status).toBe("done");

    const clear = world("all-clear", { auto: true, code: goodCode });
    expect(clear.until(40, () => clear.engine.state.status === "done")).toBeGreaterThan(AUTO_FIRST);
    expect(clear.st.out).toBe(1);
  });

  it("불이 나자 한 번 삑 하고 마는 코드로는 「경보도 끄기」 가 되지 않는다 (소방관이 불을 꺼 줘도)", () => {
    // 불이 붙고 1초 동안만 알리고 그 뒤로는 조용한 코드
    let lit = -1;
    const pulse = (st: FireState, t: number) => { if (!st.burning) { lit = -1; return false; } if (lit < 0) lit = t; return t - lit < 1; };
    const w = world("all-clear", { auto: true, code: pulse });
    expect(w.until(90, () => w.engine.state.status === "failed" || w.engine.state.status === "done")).toBeGreaterThan(0);
    expect(w.engine.state.status).not.toBe("done");
    expect(w.engine.state.failed).toContain("알림이 먼저 꺼져");
  });

  it("미션을 고를 때 이미 타고 있던 불은 보지 않고, 다음 불부터 본다", () => {
    const w = world(undefined, { auto: true, code: goodCode });
    w.run(AUTO_FIRST + 2);
    w.engine.select(missions.findIndex((m) => m.id === "alert-fast"));
    w.run(1);
    expect(w.engine.state.status).not.toBe("done");
    expect(w.engine.state.now).toContain("다음 불부터");
    expect(w.until(60, () => w.engine.state.status === "done")).toBeGreaterThan(0);
    expect(w.st.ignitions).toBe(2);
  });
});

describe("38장 재난 알리미 (불꽃 + 온도 27도 조건 · 2초마다 0.5초씩 삑)", () => {
  /** 장면이 하는 대로: 불을 가상 센서에 알리고(불꽃 · 데워진 공기), 부저 출력만 읽어 알림으로 삼는다 */
  function play(missionId: string, sec: number) {
    const sim = simFor("38-disaster-alarm");
    const pin = (device(sim, "buzzer") as { pin: number }).pin;
    const st = newState(), bodies = newBodies(), auto = newAuto(), heat = newHeat(), facts: Facts = {};
    const engine = new MissionEngine(missions);
    engine.select(missions.findIndex((m) => m.id === missionId));
    st.live = true;
    let worstFalse = 0;
    for (let t = 0; t < sec; t += DT) {
      const alarm = (sim.outputs.tone[pin] ?? 0) > 0 || (sim.outputs.pins[pin] ?? 0) > 0.5;
      if (stepAuto(auto, st, DT)) ignite(st);
      stepFire(st, DT, null); stepAlarm(st, alarm, DT); stepScene(st, DT); stepCrew(st, DT, false);
      sim.inputs.flame = st.burning;
      warm(heat, sim.inputs, st.burning ? 8 + st.fire * 18 : 0, DT, true);
      sim.step(DT);
      stepCrowd(bodies, st, DT, false);
      facts.selfFire = true;
      tellFacts(st, facts);
      engine.tick({ dt: DT, facts, inputs: null, outputs: null, running: true });
      worstFalse = Math.max(worstFalse, st.falseT);
      if (engine.state.status === "done" || engine.state.status === "failed") break;
    }
    return { st, status: engine.state.status, worstFalse };
  }

  it("완성 예시로 세 미션이 모두 된다 — 끊겨 울리는 부저로도 사람들이 알아채고, 거짓 경보로 세지 않는다", () => {
    const fast = play("alert-fast", 30);
    expect(fast.status).toBe("done");
    expect(fast.st.alarmDelay).toBeLessThan(3);
    const out = play("everyone-out", 40);
    expect(out.status).toBe("done");
    expect(out.st.tooLate).toBe(false);
    const clear = play("all-clear", 40);
    expect(clear.status).toBe("done");
    expect(clear.worstFalse).toBeLessThan(1);
  });
});
