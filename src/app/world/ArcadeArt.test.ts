import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { run, simFor } from "@/track/sim/testing";
import { pads } from "@/track/world/fieldInputs";
import { ArcadeArt } from "./ArcadeArt";

function paint(id: string, lines: string[], raw = false, beat = -1) {
  return renderToStaticMarkup(createElement("svg", null, createElement(ArcadeArt, { id, lines, raw, beat })));
}
it.each([
  "30-button-menu",
  "35-random-hammer",
  "36-memory-game",
  "41-bomb-game",
  "42-runner-game",
  "43-chick",
  "48-rhythm-game",
])("%s의 실제 예시 출력으로 게임과 OLED 화면을 그린다", (id) => {
  const sim = simFor(id);
  expect(sim.devices.some((d) => d.kind === "oled")).toBe(true);
  run(sim, id.startsWith("35") ? 2.2 : 0.12);
  const rows = sim.outputs.oled!;
  expect(rows).toBeTruthy();
  const raw = paint(id.slice(0, 2), rows, true);
  const game = paint(id.slice(0, 2), rows);
  expect(game).not.toEqual(raw);
  expect(game).not.toContain("NaN");
});
it("게임과 무관한 학생 OLED 글은 그대로 표시한다", () => {
  for (const id of ["41", "42", "36", "48", "43", "35", "30", "21"]) {
    const rows = ["MY PROJECT", "SENSOR: 17"];
    expect(paint(id, rows)).toEqual(paint(id, rows, true));
  }
});
it("실제 예시 점프가 지상 캐릭터의 좌표를 바꾼다", () => {
  const sim = simFor("42-runner-game");
  const jump = pads["42-runner-game"]["출발 / 점프"];
  run(sim, 0.2);
  jump(sim);
  run(sim, 0.35);
  expect(paint("42", sim.outputs.oled!)).toContain("415px");
  jump(sim);
  run(sim, 0.16);
  expect(sim.outputs.oled?.slice(2, 4).join("")).toContain("@");
  expect(paint("42", sim.outputs.oled!)).not.toContain("415px");
});
it("74HC595의 마지막 칸에서만 노트가 판정선에 들어온다", () => {
  const rows = ["PRESS 3", "SCORE 2"];
  expect(paint("48", rows, false, 7)).toContain('y="22"');
  expect(paint("48", rows, false, 0)).toContain('y="386"');
  expect(paint("48", rows, false, -1)).not.toContain('y="386"');
});
