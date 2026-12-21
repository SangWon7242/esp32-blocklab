import { describe, expect, it } from "vitest";
import { fileOf, gradeMission, missionAnswers } from "../kitMission.testutil";
import { device, run, simFor } from "../testing";

/** 28장(S25 두 가지 부저) 동작 — 실제 배선 장면(세 보드)으로 */
describe("28장 두 가지 부저", () => {
  for (const board of ["plus", "devkit", "expansion"] as const) {
    it(`${board}: 버튼을 누르는 동안 32번 수동 부저가 960 · 770 Hz 를 번갈아, 떼면 조용`, () => {
      const sim = simFor("28-two-buzzers", board);
      const btn = device(sim, "button");
      const buzzers = sim.devices.filter((d) => d.kind === "buzzer");
      expect(buzzers.map((d) => (d.kind === "buzzer" ? `${d.pin}:${d.active}` : "")).sort()).toEqual(["25:true", "32:false"]);
      run(sim, 0.5);
      expect(sim.outputs.tone[32] ?? 0).toBe(0);
      sim.inputs.pressed[btn.part] = true;
      const heard = new Set<number>();
      for (let t = 0; t < 1.5; t += 1 / 60) {
        run(sim, 1 / 60);
        heard.add(sim.outputs.tone[32] ?? 0);
      }
      expect(heard.has(960) && heard.has(770)).toBe(true);
      expect(sim.outputs.pins[25] ?? 0).toBe(0);
      sim.inputs.pressed[btn.part] = false;
      run(sim, 1);
      expect(sim.outputs.tone[32] ?? 0).toBe(0);
    });
  }
});

describe("28장 추가 미션 채점 (교차 검토 1)", () => {
  const toggle = "        if siren_on == 0:\n            siren_on = 1\n            buzzer.value(1)  # 켜졌다는 표시로 짧게 삑\n            time.sleep(0.05)\n            buzzer.value(0)\n        else:\n            siren_on = 0\n";
  it("정답은 통과", () => {
    for (const code of missionAnswers("28-two-buzzers", "extra")) expect(gradeMission("28-two-buzzers", "extra", code).pass).toBe(true);
  });
  it("상태 바꾸기를 1 - siren_on 이나 not siren_on 으로 써도 통과", () => {
    const answer = fileOf("28-two-buzzers", "extra_toggle.py");
    expect(answer).toContain(toggle);
    const minus = answer.replace(toggle, "        siren_on = 1 - siren_on\n");
    expect(gradeMission("28-two-buzzers", "extra", minus)).toEqual({ pass: true, failures: [] });
    const not = answer.replace(toggle, "        siren_on = not siren_on\n").replace("siren_on = 0  #", "siren_on = False  #").replace("if siren_on == 1:", "if siren_on:");
    expect(gradeMission("28-two-buzzers", "extra", not)).toEqual({ pass: true, failures: [] });
  });
  it("상태를 바꾸지 않으면 떨어진다", () => {
    const answer = fileOf("28-two-buzzers", "extra_toggle.py");
    expect(gradeMission("28-two-buzzers", "extra", answer.replace(toggle, "        print(siren_on)\n")).pass).toBe(false);
  });
});
