import { describe, expect, it } from "vitest";
import { projectTabs } from "./tabs";

const ids = (list: { id: string }[]) => list.map((r) => r.id);

describe("자율 프로젝트: 부품 수로 나눈 탭", () => {
  it("둘을 고르면 2개 탭에 그 프로젝트가 있고, 3개 탭은 비어 있다", () => {
    const t = projectTabs(["ultrasonic", "servo"]);
    expect(ids(t.two)).toEqual(["mix-ultrasonic-servo"]);
    expect(t.three).toEqual([]);
    expect(t.initial).toBe(2);
    expect(t.needsInput).toBe(false);
  });

  it("셋을 고르면 3개 탭에는 셋을 모두 쓰는 것, 2개 탭에는 둘만 쓰는 것이 들어간다", () => {
    const t = projectTabs(["servo", "ultrasonic", "led"]);
    expect(t.three.length).toBeGreaterThan(0);
    for (const r of t.three) expect(r.inputs.length + r.picked.length).toBe(3);
    expect(ids(t.two).sort()).toEqual(["mix-ultrasonic-led", "mix-ultrasonic-servo"]);
    expect(t.initial).toBe(3);
  });

  it("알아채는 부품 둘 + 움직이는 부품 하나: 3개 탭에 그리고 · 또는, 2개 탭에 나머지", () => {
    const t = projectTabs(["light", "pir", "led"]);
    expect(ids(t.three)).toEqual(["mix-light-pir-led-and", "mix-light-pir-led-or"]);
    for (const r of t.two) expect(r.inputs.length + r.picked.length).toBe(2);
    expect(t.two.length).toBeGreaterThan(0);
  });

  it("알아채는 부품만 셋이면 3개 탭이 비어 2개 탭부터 연다", () => {
    const t = projectTabs(["light", "soil", "water"]);
    expect(t.three).toEqual([]);
    expect(t.two.length).toBeGreaterThan(0);
    expect(t.initial).toBe(2);
  });

  it("움직이는 부품만 둘이면 알아채는 부품을 더한 프로젝트를 3개 탭에 보여 주고 그 탭부터 연다", () => {
    const t = projectTabs(["led", "buzzer"]);
    expect(t.two).toEqual([]);
    expect(t.three.length).toBeGreaterThan(0);
    expect(t.needsInput).toBe(true);
    expect(t.initial).toBe(3);
  });

  it("하나만 고르면 두 탭 모두 비어 있다", () => {
    const t = projectTabs(["led"]);
    expect(t.two).toEqual([]);
    expect(t.three).toEqual([]);
  });
});
