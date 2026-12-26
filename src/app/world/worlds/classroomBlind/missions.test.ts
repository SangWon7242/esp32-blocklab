import { describe, expect, it } from "vitest";
import { MissionEngine } from "@/track/world/mission";
import { missions } from "./missions";

const DT = 0.05;
type F = { sun: number; glare: number; through: number; servoSet: boolean; blindDeg: number; dial: number; buttonDown: boolean; hasPanel: boolean };
const base = (): F => ({ sun: 0.75, glare: 0, through: 0, servoSet: true, blindDeg: 0, dial: 0.15, buttonDown: false, hasPanel: true });

function play(e: MissionEngine, f: F, sec: number, each?: (f: F, t: number) => void) {
  for (let t = 0; t < sec - 1e-9; t += DT) {
    each?.(f, t);
    e.tick({ dt: DT, facts: f, inputs: null, outputs: null, running: true });
  }
}
/** 버튼을 짧게 누른다 */
function press(e: MissionEngine, f: F) {
  f.buttonDown = true; play(e, f, 0.3);
  f.buttonDown = false; play(e, f, 0.1);
}
/** 손잡이를 to 까지 천천히 돌린다. follow 면 서보가 손잡이를 따라간다 (수동 모드) */
function turn(e: MissionEngine, f: F, to: number, follow: boolean) {
  const from = f.dial;
  play(e, f, 1, (x, t) => { x.dial = from + (to - from) * Math.min(1, (t + DT) / 1); if (follow) x.blindDeg = Math.round(x.dial * 180); });
}

describe("교실 미션: 눈부심 막기", () => {
  it("서보에 명령을 한 번도 내리지 않은 코드는 닫힌 모습이어도 성공이 아니다", () => {
    const e = new MissionEngine(missions), f = { ...base(), sun: 1, glare: 0, servoSet: false };
    play(e, f, 4);
    expect(e.state.status).toBe("active");
    expect(e.state.progress).toBe(0);
    expect(e.state.now).toContain("서보에 각도를 내리지 않았어요");
    // 코드가 닫는 각도를 내리면 그때부터 센다
    f.servoSet = true;
    play(e, f, 2.2);
    expect(e.state.status).toBe("done");
  });

  it("흐린 날에는 밝게: 첫 단계(센 햇빛 막기)도 서보 명령이 있어야 넘어간다", () => {
    const e = new MissionEngine(missions), f = { ...base(), sun: 1, glare: 0, servoSet: false };
    e.select(1);
    play(e, f, 3);
    expect(e.state.progress).toBe(0);
    f.servoSet = true;
    play(e, f, 1.2);
    expect(e.state.progress).toBeCloseTo(0.5);
  });
});

describe("교실 미션: 손으로 반쯤", () => {
  /** 미션을 고르고 한 화면 넘게 지난 뒤부터 (버튼을 떼고 있는 모습을 먼저 본다) */
  const start = () => { const e = new MissionEngine(missions); e.select(2); play(e, base(), 0.2); return e; };

  it("버튼을 누르고 손잡이를 돌려 서보가 따라오면 성공", () => {
    const e = start(), f = base();
    play(e, f, 0.5);
    expect(e.state.now).toBe("먼저 조작판의 버튼을 눌러요");
    press(e, f);
    f.blindDeg = 27; // 수동 모드: 손잡이 15% 자리
    play(e, f, 0.3);
    expect(e.state.now).toBe("이제 손잡이를 돌려 봐요");
    turn(e, f, 0.5, true);
    play(e, f, 1.5);
    expect(e.state.status).toBe("active");
    play(e, f, 1);
    expect(e.state.status).toBe("done");
  });

  it("손잡이와 무관하게 서보가 90도가 된 것(자동 모드)은 성공이 아니다", () => {
    const e = start(), f = base();
    // 버튼을 누르기 전에 손잡이를 돌리고, 자동 밝기 갈래로 서보가 90도가 된다
    turn(e, f, 0.4, false);
    f.blindDeg = 90;
    play(e, f, 1);
    // 모드를 바꾸지 못하는 버튼을 누른다 — 서보는 90도 그대로
    press(e, f);
    play(e, f, 4);
    expect(e.state.status).toBe("active");
    // 손잡이를 가운데에 두어 각도가 우연히 맞아도, 서보가 손잡이를 따라 움직인 적이 없다
    turn(e, f, 0.5, false);
    play(e, f, 4);
    expect(e.state.status).toBe("active");
    turn(e, f, 0.56, false);
    turn(e, f, 0.44, false);
    play(e, f, 4);
    expect(e.state.status).toBe("active");
  });

  it("버튼을 다시 누르면(자동으로 돌아가면) 그 전에 본 증거를 버린다", () => {
    const e = start(), f = base();
    press(e, f);
    f.blindDeg = 27;
    turn(e, f, 0.5, true);
    play(e, f, 1);
    expect(e.state.progress).toBeGreaterThan(0.4);
    // 다시 눌러 자동으로: 서보는 자동 갈래의 90도에 머문다
    press(e, f);
    play(e, f, 4);
    expect(e.state.status).toBe("active");
    expect(e.state.progress).toBeCloseTo(0.2);
  });

  it("따라오다가 1초 넘게 어긋나면 처음부터 다시 본다", () => {
    const e = start(), f = base();
    press(e, f);
    f.blindDeg = 27;
    turn(e, f, 0.4, true);
    // 서보가 멈춘 채 손잡이만 가운데로 (코드가 더는 손잡이를 읽지 않는다) → 나중에 다른 까닭으로 90도
    turn(e, f, 0.5, false);
    play(e, f, 1.2);
    f.blindDeg = 90;
    play(e, f, 4);
    expect(e.state.status).toBe("active");
  });

  it("버튼 · 손잡이가 없는 프로젝트에서는 할 수 없다고 알린다", () => {
    const e = start(), f = { ...base(), hasPanel: false };
    play(e, f, 1);
    expect(e.state.now).toContain("할 수 없어요");
  });
});
