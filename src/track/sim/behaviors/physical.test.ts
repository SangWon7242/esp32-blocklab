import { describe, expect, it } from "vitest";
import { run, simFor } from "../testing";

const duty = (v: number) => Math.floor((v * 1023) / 255) / 1023;

describe("51장 동작 (피지컬 AI P1)", () => {
  it("AI 가 본 카드가 바뀔 때마다 on_card 처럼 RGB 색을 바꾸고, 카드가 없으면 끈다. 모르는 카드(보라)는 그대로", () => {
    for (const board of ["plus", "devkit", "expansion"] as const) {
      const sim = simFor("51-color-card-light", board);
      run(sim, 0.2);
      expect(sim.outputs.serial).toContain("AI 눈을 기다려요");
      const rgb = () => [sim.outputs.pins[27], sim.outputs.pins[25], sim.outputs.pins[26]];
      expect(rgb()).toEqual([0, 0, 0]);
      sim.inputs.aiCard = "red";
      run(sim, 0.2);
      expect(rgb()).toEqual([1, 0, 0]);
      expect(sim.outputs.serial.at(-1)).toBe("AI 가 본 카드: red");
      sim.inputs.aiCard = "yellow";
      run(sim, 0.2);
      expect(rgb()).toEqual([1, duty(200), 0]);
      sim.inputs.aiCard = "purple";
      run(sim, 0.2);
      expect(rgb()).toEqual([1, duty(200), 0]);
      sim.inputs.aiCard = "none";
      run(sim, 0.2);
      expect(rgb()).toEqual([0, 0, 0]);
    }
  });
});
