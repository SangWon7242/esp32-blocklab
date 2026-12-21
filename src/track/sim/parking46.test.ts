import { describe, expect, it } from "vitest";
import type { Simulator } from "./engine";
import { fileOf, gradeMission, missionAnswers } from "./kitMission.testutil";
import { device, run, simFor } from "./testing";

/** 46장 주차장 빈자리 안내 동작 (behaviors/ch46.ts) — behaviors 폴더 안에는 ch*.test.ts 를 두지 않는다 */

function park(sim: Simulator, spot1: boolean, spot2: boolean) {
  sim.inputs.distance[device(sim, "ultrasonic").part] = spot1 ? 5 : 30;
  sim.inputs.obstacle[device(sim, "obstacle").part] = spot2;
  run(sim, 0.6);
}
const green = (sim: Simulator) => (sim.outputs.pins[25] ?? 0) > 0.5 && (sim.outputs.pins[27] ?? 0) < 0.1;
const red = (sim: Simulator) => (sim.outputs.pins[27] ?? 0) > 0.5 && (sim.outputs.pins[25] ?? 0) < 0.1;

describe("46장 주차장 빈자리 안내", () => {
  for (const board of ["plus", "devkit", "expansion"] as const) {
    it(`${board}: 초음파(13) · 장애물 감지 센서(17) · 숫자 화면 · RGB 가 장면에 있고 빈자리 수대로 바뀐다`, () => {
      const sim = simFor("46-parking-spots", board);
      expect(device(sim, "ultrasonic").trig).toBe(13);
      expect(device(sim, "obstacle").pin).toBe(17);
      run(sim, 2);
      park(sim, false, false);
      expect(sim.outputs.tm).toBe("   2");
      expect(green(sim)).toBe(true);
      park(sim, true, false);
      expect(sim.outputs.tm).toBe("   1");
      expect(green(sim)).toBe(true);
      park(sim, false, true);
      expect(sim.outputs.tm).toBe("   1");
      expect(green(sim)).toBe(true);
      park(sim, true, true);
      expect(sim.outputs.tm).toBe("   0");
      expect(red(sim)).toBe(true);
      expect(sim.outputs.serial.at(-1)).toContain("FREE 0");
    });
  }
});

describe("46장 미션 채점 (교차 검토 1)", () => {
  const ch = "46-parking-spots";
  it("미션 1: 정답 둘은 통과, 시작 코드의 print 를 남기고 그 아래에 빼기를 넣어도 통과", () => {
    for (const code of missionAnswers(ch, "mission")) expect(gradeMission(ch, "mission", code)).toEqual({ pass: true, failures: [] });
    const start = fileOf(ch, "step1_two_spots.py");
    const kept = start
      .replace("    d = get_distance()  # 1번 칸 벽에서 차까지 거리\n", "    d = get_distance()  # 1번 칸 벽에서 차까지 거리\n    free = 2\n")
      .replace('        print("1: CAR")\n', '        print("1: CAR")\n        free = free - 1\n')
      .replace('        print("2: CAR")\n', '        print("2: CAR")\n        free = free - 1\n')
      .replace("    time.sleep_ms(500)", '    print("FREE", free)\n    time.sleep_ms(500)');
    expect(kept).not.toBe(start);
    expect(gradeMission(ch, "mission", kept)).toEqual({ pass: true, failures: [] });
  });
  it("미션 2: 정답 둘은 통과, 색을 두 칸 세기 전에 고르면 떨어진다", () => {
    for (const code of missionAnswers(ch, "mission2")) expect(gradeMission(ch, "mission2", code)).toEqual({ pass: true, failures: [] });
    const answer = fileOf(ch, "mission2_sign.py").replace(/ {2}#.*$/gm, "");
    const color = "    if free > 0:\n        set_color(0, 100, 0)\n    else:\n        set_color(100, 0, 0)\n";
    expect(answer).toContain(color);
    const early = answer.replace(color, "").replace("    free = 2", "    free = 2\n" + color.trimEnd());
    expect(gradeMission(ch, "mission2", early).pass).toBe(false);
  });
});
