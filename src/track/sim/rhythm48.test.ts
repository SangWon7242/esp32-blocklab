import { describe, expect, it } from "vitest";
import type { Simulator } from "./engine";
import { run, simFor } from "./testing";
import { fileOf, gradeMission, gradeSymptom, missionAnswers, symptomCodes } from "./kitMission.testutil";

/** 48장 리듬 게임 동작 (behaviors/ch48.ts) — behaviors 폴더 안에는 ch*.test.ts 를 두지 않는다 */

const SR = 100; // 첫 74HC595 의 Q0 가짜 핀 (Q0 ~ Q7 = 100 ~ 107)

function buttonAt(sim: Simulator, pin: number) {
  const d = sim.devices.find((x) => x.kind === "button" && x.pin === pin);
  if (!d) throw new Error(`버튼이 없어요: ${pin}`);
  return d.part;
}
/** 지금 켜진 LED 칸 번호 (없으면 -1) */
function lit(sim: Simulator) {
  for (let k = 0; k < 8; k++) if ((sim.outputs.pins[SR + k] ?? 0) >= 0.5) return k;
  return -1;
}
/** 음표 하나: 바닥 칸(0)이 켜진 뒤 pin 을 누르면 맞힘 (pin 이 없으면 누르지 않음), early 면 4번 칸에서 누른다 */
function playNote(sim: Simulator, pin: number | null, { early = false } = {}) {
  const want = early ? 4 : 0;
  let guard = 0;
  while (lit(sim) !== want && guard++ < 400) run(sim, 0.01);
  if (pin !== null) {
    const part = buttonAt(sim, pin);
    sim.inputs.pressed[part] = true;
    run(sim, early ? 1.0 : 0.1);
    sim.inputs.pressed[part] = false;
  }
  // 판정 · 소리 · 쉬기를 지나 다음 음표 화면까지
  run(sim, 0.7);
}

describe("48장 리듬 게임", () => {
  for (const board of ["plus", "devkit", "expansion"] as const) {
    it(`${board}: 배선 장면에 버튼 넷(13 · 14 · 27 · 26)과 74HC595 가 있다`, () => {
      const sim = simFor("48-rhythm-game", board);
      for (const pin of [13, 14, 27, 26]) expect(() => buttonAt(sim, pin)).not.toThrow();
      expect(sim.devices.some((d) => d.kind === "shift595")).toBe(true);
    });
  }

  it("불빛 음표가 7번 칸에서 0번 칸으로 떨어진다", () => {
    const sim = simFor("48-rhythm-game");
    run(sim, 0.05);
    expect(sim.outputs.oled).toEqual(["PRESS 3", "SCORE 0", "COMBO 0", "BEST 0"]);
    expect(lit(sim)).toBe(7);
    run(sim, 0.6);
    expect(lit(sim)).toBe(4);
    run(sim, 0.8);
    expect(lit(sim)).toBe(0);
  });

  it("바닥에서 맞는 버튼이면 점수 · 콤보가 오르고 그 음이 울리며, 놓치면 콤보만 0", () => {
    const sim = simFor("48-rhythm-game");
    run(sim, 0.05);
    // 첫 음표 3(미)
    let guard = 0;
    while (lit(sim) !== 0 && guard++ < 400) run(sim, 0.01);
    const part = buttonAt(sim, 27);
    sim.inputs.pressed[part] = true;
    run(sim, 0.25);
    expect(sim.outputs.tone[25]).toBe(330);
    sim.inputs.pressed[part] = false;
    run(sim, 0.5);
    expect(sim.outputs.oled).toEqual(["PRESS 2", "SCORE 1", "COMBO 1", "BEST 1"]);
    playNote(sim, 14); // 2(레) 맞힘
    expect(sim.outputs.oled).toEqual(["PRESS 1", "SCORE 2", "COMBO 2", "BEST 2"]);
    playNote(sim, 26); // 1 차례인데 4번 버튼 → 놓침
    expect(sim.outputs.oled).toEqual(["PRESS 2", "SCORE 2", "COMBO 0", "BEST 2"]);
    playNote(sim, 14, { early: true }); // 일찍 눌러 버티면 놓침
    expect(sim.outputs.oled).toEqual(["PRESS 3", "SCORE 2", "COMBO 0", "BEST 2"]);
    playNote(sim, null); // 안 누르면 놓침
    expect(sim.outputs.oled?.[2]).toBe("COMBO 0");
  });
});

/** 교차 검토 3 에서 찾은 오답이 떨어지는지 */
describe("48장 리듬 게임 채점 규칙", () => {
  const ch = "48-rhythm-game";
  const swap = (code: string, from: string, to: string) => {
    expect(code).toContain(from);
    return code.replace(from, to);
  };

  it("미션 1: 정답 둘은 통과, 시작 코드는 떨어진다", () => {
    for (const code of missionAnswers(ch, "mission")) expect(gradeMission(ch, "mission", code)).toEqual({ pass: true, failures: [] });
    expect(gradeMission(ch, "mission", fileOf(ch, "step1_falling_note.py")).pass).toBe(false);
  });
  it("미션 1: 콤보 · 점수를 음표마다 0 으로 만들거나 점수를 찍지 않으면 떨어진다", () => {
    const [ans] = missionAnswers(ch, "mission");
    const pos = "    for pos in range(7, -1, -1):";
    // for pos 반복 안에서 콤보를 0 으로 (콤보가 늘 1)
    const comboInPos = swap(ans, "        show_bits(2 ** pos)\n", "        combo = 0\n        show_bits(2 ** pos)\n");
    expect(gradeMission(ch, "mission", comboInPos).pass).toBe(false);
    // for pos 반복 안에서 점수를 0 으로
    const scoreInPos = swap(ans, "        show_bits(2 ** pos)\n", "        score = 0\n        show_bits(2 ** pos)\n");
    expect(gradeMission(ch, "mission", scoreInPos).pass).toBe(false);
    // while 바로 안에서 점수를 0 으로
    const scoreInLoop = swap(ans, pos, "    score = 0\n" + pos);
    expect(gradeMission(ch, "mission", scoreInLoop).pass).toBe(false);
    // 콤보만 찍고 점수는 안 찍기
    const noScorePrint = swap(ans, 'print("SCORE " + str(score) + " COMBO " + str(combo))', 'print("COMBO " + str(combo))');
    expect(gradeMission(ch, "mission", noScorePrint).pass).toBe(false);
  });

  it("미션 2: 정답 둘과 note == key 꼴은 통과", () => {
    const answers = missionAnswers(ch, "mission2");
    for (const code of answers) expect(gradeMission(ch, "mission2", code)).toEqual({ pass: true, failures: [] });
    const flipped = swap(answers[0], "if pressed_at == 0 and key == note:", "if note == key and pressed_at == 0:");
    expect(gradeMission(ch, "mission2", flipped)).toEqual({ pass: true, failures: [] });
    expect(gradeMission(ch, "mission2", fileOf(ch, "step2_four_pads.py")).pass).toBe(false);
  });
  it("미션 2: 반복 안에서 콤보 · 점수를 0 으로, or 로 묻기, OLED 글을 show 뒤에 쓰면 떨어진다", () => {
    const [ans, func] = missionAnswers(ch, "mission2");
    const comboInPos = swap(ans, "            show_bits(2 ** pos)\n", "            combo = 0\n            show_bits(2 ** pos)\n");
    expect(gradeMission(ch, "mission2", comboInPos).pass).toBe(false);
    const scoreInNote = swap(ans, "        oled.fill(0)\n", "        score = 0\n        oled.fill(0)\n");
    expect(gradeMission(ch, "mission2", scoreInNote).pass).toBe(false);
    const orHit = swap(ans, "if pressed_at == 0 and key == note:", "if pressed_at == 0 or key == note:");
    expect(gradeMission(ch, "mission2", orHit).pass).toBe(false);
    const score = '        oled.text("SCORE " + str(score), 0, 24)\n';
    const combo = '        oled.text("COMBO " + str(combo), 0, 40)\n';
    // 점수 · 콤보 줄을 oled.show() 뒤로 (다음 fill(0) 이 지운다)
    const afterShow = swap(swap(ans, score + combo + "        oled.show()\n", "        oled.show()\n"), "        pressed_at = -1\n", score + combo + "        pressed_at = -1\n");
    expect(gradeMission(ch, "mission2", afterShow).pass).toBe(false);
    const comboAfterShow = swap(swap(ans, combo + "        oled.show()\n", "        oled.show()\n"), "        pressed_at = -1\n", combo + "        pressed_at = -1\n");
    expect(gradeMission(ch, "mission2", comboAfterShow).pass).toBe(false);
    // 함수 버전도 show 뒤로 옮기면 떨어진다
    const funcAfter = swap(func, '    oled.text("COMBO " + str(combo), 0, 40)\n    oled.show()\n', '    oled.show()\n    oled.text("COMBO " + str(combo), 0, 40)\n');
    expect(gradeMission(ch, "mission2", funcAfter).pass).toBe(false);
  });

  it("디버깅: 고장 코드는 떨어지고 강사 정답은 통과", () => {
    for (const k of [0, 1, 2]) {
      const { broken, answer } = symptomCodes(ch, "debug", k);
      expect(gradeSymptom(ch, "debug", k, broken).pass).toBe(false);
      expect(gradeSymptom(ch, "debug", k, answer)).toEqual({ pass: true, failures: [] });
    }
  });
  it("디버깅 2: 콤보 0 을 for pos 안으로 옮겨도 떨어진다", () => {
    const { answer } = symptomCodes(ch, "debug", 1);
    const moved = swap(answer, "        show_bits(2 ** pos)\n", "        combo = 0\n        show_bits(2 ** pos)\n");
    expect(gradeSymptom(ch, "debug", 1, moved).pass).toBe(false);
  });
});
