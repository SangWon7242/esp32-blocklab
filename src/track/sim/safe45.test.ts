import { describe, expect, it } from "vitest";
import { CARDS, type Simulator } from "./engine";
import { fileOf, gradeMission, gradeSymptom, missionAnswers, symptomCodes } from "./kitMission.testutil";
import { run, simFor } from "./testing";

/** 45장 비밀 금고 동작 (behaviors/ch45.ts) — behaviors 폴더 안에는 ch*.test.ts 를 두지 않는다 */

/** 핀 번호로 버튼 장치를 찾는다 */
function buttonAt(sim: Simulator, pin: number) {
  const d = sim.devices.find((x) => x.kind === "button" && x.pin === pin);
  if (!d) throw new Error(`버튼이 없어요: ${pin}`);
  return d.part;
}
function tap(sim: Simulator, pin: number) {
  const part = buttonAt(sim, pin);
  sim.inputs.pressed[part] = true;
  run(sim, 0.3); // 꾹 눌러도 한 번만 세어져야 한다
  sim.inputs.pressed[part] = false;
  run(sim, 0.15);
}
function tag(sim: Simulator, card: string) {
  sim.inputs.card = card;
  run(sim, 0.2);
  sim.inputs.card = null;
  run(sim, 0.1);
}
const code = (sim: Simulator, pins: number[]) => pins.forEach((p) => tap(sim, p));

describe("45장 비밀 금고", () => {
  for (const board of ["plus", "devkit", "expansion"] as const) {
    it(`${board}: 배선 장면에 버튼 셋(14 · 27 · 26)이 있다`, () => {
      const sim = simFor("45-secret-safe", board);
      for (const pin of [14, 27, 26]) expect(() => buttonAt(sim, pin)).not.toThrow();
    });
  }

  it("카드만으로는 안 열리고, 카드 다음에 1 · 3 · 2 를 누르면 90도로 열렸다 3초 뒤 잠긴다", () => {
    const sim = simFor("45-secret-safe");
    run(sim, 0.5);
    expect(sim.outputs.oled).toEqual(["TAG CARD", ""]);
    expect(sim.outputs.servo[4]).toBe(0);
    code(sim, [14, 26, 27]); // 카드 없이 누르면 아무 일도 없다
    expect(sim.outputs.oled).toEqual(["TAG CARD", ""]);
    tag(sim, CARDS.known);
    expect(sim.outputs.oled).toEqual(["CODE", ""]);
    expect(sim.outputs.servo[4]).toBe(0);
    tap(sim, 14);
    expect(sim.outputs.oled).toEqual(["CODE", "*"]);
    tap(sim, 26);
    tap(sim, 27);
    expect(sim.outputs.oled).toEqual(["OPEN", ""]);
    expect(sim.outputs.servo[4]).toBe(90);
    run(sim, 3.2);
    expect(sim.outputs.servo[4]).toBe(0);
    expect(sim.outputs.oled).toEqual(["TAG CARD", ""]);
  });

  it("모르는 카드는 WHO?, 세 번 틀리면 10초 LOCKED 와 880Hz 경고음 뒤 카드부터 다시", () => {
    const sim = simFor("45-secret-safe");
    run(sim, 0.5);
    tag(sim, CARDS.unknown);
    expect(sim.outputs.oled).toEqual(["WHO?", ""]);
    run(sim, 1.2);
    tag(sim, CARDS.known);
    code(sim, [27, 27, 27]);
    expect(sim.outputs.oled).toEqual(["WRONG", "1 / 3"]);
    run(sim, 1.1);
    code(sim, [27, 27, 27]);
    run(sim, 1.1);
    code(sim, [27, 27, 27]);
    run(sim, 1.1);
    expect(sim.outputs.oled).toEqual(["LOCKED", "10 sec"]);
    expect(sim.outputs.tone[25]).toBe(880);
    expect(sim.outputs.servo[4]).toBe(0);
    run(sim, 10);
    expect(sim.outputs.oled).toEqual(["TAG CARD", ""]);
    expect(sim.outputs.tone[25]).toBe(0);
  });
});

describe("45장 미션 · 디버깅 채점 (교차 검토 1)", () => {
  const ch = "45-secret-safe";
  it("미션 1: 정답은 통과, 처음에 부저를 꺼 두지 않으면 떨어진다", () => {
    for (const code of missionAnswers(ch, "mission")) expect(gradeMission(ch, "mission", code).pass).toBe(true);
    const answer = fileOf(ch, "mission_warn_beep.py");
    const noOff = answer.replace("beeper.freq(440)\nbeeper.duty(0)\n", "beeper.freq(440)\n");
    expect(noOff).not.toBe(answer);
    expect(gradeMission(ch, "mission", noOff).pass).toBe(false);
  });
  it("미션 2: 정답 둘은 통과", () => {
    for (const code of missionAnswers(ch, "mission2")) expect(gradeMission(ch, "mission2", code)).toEqual({ pass: true, failures: [] });
  });
  it("미션 2: 잠금 뒤 step = 1 을 지우거나, LOCKED · 남은 초를 빼면 떨어진다", () => {
    const answer = fileOf(ch, "mission_two_step.py");
    const noStep = answer.replace("                    wrong = 0\n                    step = 1\n", "                    wrong = 0\n");
    expect(noStep).not.toBe(answer);
    expect(gradeMission(ch, "mission2", noStep).pass).toBe(false);
    const noLocked = answer.replace('show("LOCKED", str(10 - i) + " sec")', 'show("WAIT", "")');
    expect(noLocked).not.toBe(answer);
    expect(gradeMission(ch, "mission2", noLocked).pass).toBe(false);
    const noLeft = answer.replace('show("LOCKED", str(10 - i) + " sec")', 'show("LOCKED", "")');
    expect(gradeMission(ch, "mission2", noLeft).pass).toBe(false);
  });
  it("디버깅 1: 강사 정답은 통과, 1번 버튼만 기다리면 떨어진다", () => {
    const { broken, answer } = symptomCodes(ch, "debug", 0);
    expect(gradeSymptom(ch, "debug", 0, answer).pass).toBe(true);
    const oneOnly = broken.replace('        show("CODE", "*" * len(entered))\n', '        show("CODE", "*" * len(entered))\n        while button1.value() == 0:\n            time.sleep(0.01)\n');
    expect(oneOnly).not.toBe(broken);
    expect(gradeSymptom(ch, "debug", 0, oneOnly).pass).toBe(false);
    const read = broken.replace('        show("CODE", "*" * len(entered))\n', '        show("CODE", "*" * len(entered))\n        while button1.value() == 0 or button2.value() == 0 or button3.value() == 0:\n            time.sleep(0.01)\n');
    expect(gradeSymptom(ch, "debug", 0, read).pass).toBe(true);
  });
});
