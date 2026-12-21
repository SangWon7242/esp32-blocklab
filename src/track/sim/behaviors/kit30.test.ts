import { afterEach, describe, expect, it, vi } from "vitest";
import type { Simulator } from "../engine";
import { fileOf, gradeMission, missionAnswers } from "../kitMission.testutil";
import { run, simFor } from "../testing";

/** 그 GPIO 에 이어진 버튼의 부품 번호 (배선 장면에서 읽은 것) */
function buttonOn(sim: Simulator, pin: number): number {
  const d = sim.devices.find((x) => x.kind === "button" && x.pin === pin);
  if (!d) throw new Error(`${pin}번 버튼이 없어요`);
  return d.part;
}

/** 버튼을 잠깐 눌렀다 뗀다 */
function tap(sim: Simulator, pin: number, hold = 0.15, after = 0.2) {
  const part = buttonOn(sim, pin);
  sim.inputs.pressed[part] = true;
  run(sim, hold);
  sim.inputs.pressed[part] = false;
  run(sim, after);
}

afterEach(() => vi.restoreAllMocks());

describe("30장(S27) 버튼 다섯 개 메뉴", () => {
  for (const board of ["plus", "devkit", "expansion"] as const) {
    it(`${board}: 배선 장면에 풀업 버튼 다섯 개(14 · 27 · 26 · 25 · 33)와 OLED`, () => {
      const sim = simFor("30-button-menu", board);
      const pins = sim.devices.filter((d) => d.kind === "button").map((d) => (d.kind === "button" ? d.pin : -1));
      expect(pins.sort((a, b) => a - b)).toEqual([14, 25, 26, 27, 33]);
      expect(sim.devices.some((d) => d.kind === "oled")).toBe(true);
    });
  }

  it("메뉴: 다음은 한 번 누름에 한 칸, 세 칸 뒤엔 처음으로", () => {
    const sim = simFor("30-button-menu");
    run(sim, 0.2);
    expect(sim.outputs.oled?.slice(1)).toEqual(["> COUNTER", "  STOPWATCH", "  DICE"]);
    tap(sim, 14, 0.6);
    expect(sim.outputs.oled?.[2]).toBe("> STOPWATCH");
    tap(sim, 14);
    tap(sim, 14);
    expect(sim.outputs.oled?.[1]).toBe("> COUNTER");
  });

  it("OK 로 카운터에 들어가 A 로 세고 B 로 0, 뒤로 나오면 메뉴", () => {
    const sim = simFor("30-button-menu");
    run(sim, 0.2);
    tap(sim, 27);
    expect(sim.outputs.oled?.[0]).toBe("COUNTER");
    tap(sim, 25, 0.5);
    tap(sim, 25);
    expect(sim.outputs.oled?.[2]).toBe("2");
    tap(sim, 33);
    expect(sim.outputs.oled?.[2]).toBe("0");
    tap(sim, 26);
    expect(sim.outputs.oled?.[1]).toBe("> COUNTER");
  });

  it("주사위는 A 로 굴리고, 초시계는 A 로 시작 · B 로 멈춤", () => {
    const sim = simFor("30-button-menu");
    vi.spyOn(Math, "random").mockReturnValue(0.999);
    run(sim, 0.2);
    tap(sim, 14);
    tap(sim, 14);
    tap(sim, 27);
    expect(sim.outputs.oled?.[0]).toBe("DICE");
    tap(sim, 25);
    expect(sim.outputs.oled?.[2]).toBe("6");
    tap(sim, 26);
    tap(sim, 14);
    tap(sim, 14);
    tap(sim, 27);
    expect(sim.outputs.oled?.[0]).toBe("STOPWATCH");
    tap(sim, 25, 0.12, 2.1);
    expect(sim.outputs.oled?.[2]).toBe("2 s");
    tap(sim, 33, 0.12, 1.5);
    expect(sim.outputs.oled?.[2]).toBe("2 s");
  });
});

describe("30장 미션 채점 (교차 검토 1)", () => {
  const ch = "30-button-menu";
  it("미션 1: 정답 · cursor -= 1 은 통과", () => {
    for (const code of missionAnswers(ch, "mission")) expect(gradeMission(ch, "mission", code).pass).toBe(true);
    const answer = fileOf(ch, "mission1_prev.py");
    expect(gradeMission(ch, "mission", answer.replace("cursor = cursor - 1", "cursor -= 1"))).toEqual({ pass: true, failures: [] });
  });
  it("미션 1: B 가 아닌 버튼으로 줄이거나, 손 뗄 때까지 기다리는 줄을 빼면 떨어진다", () => {
    const answer = fileOf(ch, "mission1_prev.py");
    const other = answer.replace("if btn_b.value() == 0:  # B: 한 칸 앞으로", "if btn_a.value() == 0:").replace("while btn_b.value() == 0:", "while btn_a.value() == 0:");
    expect(other).not.toBe(answer);
    expect(gradeMission(ch, "mission", other).pass).toBe(false);
    const noWait = answer.replace("            while btn_b.value() == 0:\n                time.sleep(0.01)\n", "");
    expect(noWait).not.toBe(answer);
    expect(gradeMission(ch, "mission", noWait).pass).toBe(false);
  });
  it("미션 2: 주사위는 A 버튼으로 굴려야 통과", () => {
    for (const code of missionAnswers(ch, "mission2")) expect(gradeMission(ch, "mission2", code).pass).toBe(true);
    const answer = fileOf(ch, "mission2_dice.py");
    const withB = answer.replace(/(if mode == "DICE":[^\n]*\n +if )btn_a/, "$1btn_b");
    expect(withB).not.toBe(answer);
    expect(gradeMission(ch, "mission2", withB).pass).toBe(false);
  });
});
