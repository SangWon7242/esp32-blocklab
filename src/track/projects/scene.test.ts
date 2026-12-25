import { describe, expect, it } from "vitest";
import { readDevices, type Device } from "@/track/sim/circuit";
import { allRecipes } from "./recipe";
import { projectScene } from "./scene";
import { projectDevices } from "./sim";

/** 부품 번호를 뺀 장치 (종류와 핀만) */
const bare = (d: Device) => {
  const { part: _part, ...rest } = d as Device & { color?: string };
  delete (rest as { color?: string }).color;
  return JSON.stringify(Object.fromEntries(Object.entries(rest).sort(([a], [b]) => a.localeCompare(b))));
};

describe("자율 프로젝트 3D 장면", () => {
  const recipes = allRecipes();

  it("모든 조합이 장면으로 만들어지고, 선을 따라 읽은 장치가 코드의 핀과 같다", () => {
    for (const r of recipes) {
      const scene = projectScene(r);
      const want = projectDevices(r).filter((d) => !(d.kind === "led" && d.pin === 2)).map(bare).sort();
      const got = readDevices(scene).map(bare).sort();
      expect(got, r.id).toEqual(want);
    }
  });

  it("확장 보드와 그 위의 DevKit 이 있고, 고른 부품마다 3D 부품 번호가 있다", () => {
    for (const r of recipes) {
      const scene = projectScene(r);
      expect(scene.boards.map((b) => b.kind), r.id).toEqual(["expansion", "devkit"]);
      for (const m of [...r.inputs, ...r.outputs]) {
        if (m.id === "boardled") continue;
        expect(scene.index[m.id], `${r.id} ${m.id}`).toBeTypeOf("number");
        expect(scene.parts[scene.index[m.id]], `${r.id} ${m.id}`).toBeDefined();
      }
    }
  });

  it("서보 · 릴레이가 있으면 점퍼가 5V, 아니면 3.3V", () => {
    for (const r of recipes) {
      const five = [...r.inputs, ...r.outputs].some((m) => m.id === "servo" || m.id === "relay");
      expect(projectScene(r).jumper, r.id).toBe(five ? "5V" : "3V3");
    }
  });

  it("선의 양 끝이 겹치지 않는다 (한 핀 · 한 구멍에 선 하나)", () => {
    for (const r of recipes) {
      const ends = projectScene(r).wires.flatMap((w) => [w.from, w.to]).map((p) => `${p.x},${p.y}`);
      expect(new Set(ends).size, r.id).toBe(ends.length);
    }
  });

  it("같은 조합은 같은 장면 객체를 돌려준다", () => {
    expect(projectScene(recipes[0])).toBe(projectScene(recipes[0]));
  });
});
