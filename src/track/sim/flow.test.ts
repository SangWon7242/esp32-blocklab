import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { Scene3D } from "../wiring3d";
import { readFlow, ROLE_ORDER } from "./flow";

const load = (ch: string, file: string): Scene3D => JSON.parse(readFileSync(`content/chapters/${ch}/images/${file}`, "utf8"));
const all = readdirSync("content/chapters").flatMap((ch) => {
  let files: string[] = [];
  try { files = readdirSync(`content/chapters/${ch}/images`).filter((f) => f.endsWith(".3d.json")); } catch { return []; }
  return files.map((f) => ({ ch, f }));
});

describe("신호 흐름: 선마다 무슨 전기가 어느 쪽으로", () => {
  it("모든 3D 장면의 모든 선에 흐름이 있다 (역할 · 방향 · 차례)", () => {
    const miss: string[] = [];
    for (const { ch, f } of all) {
      const scene = load(ch, f);
      const { wires } = readFlow(scene);
      scene.wires.forEach((_, i) => { if (!wires.some((w) => w.wire === i)) miss.push(`${ch}/${f}#${i}`); });
    }
    expect(miss).toEqual([]);
  });

  it("차례는 전원 → 입력 → 출력 → GND, 장면에 있는 것만 1부터", () => {
    for (const { ch, f } of all) {
      const { steps } = readFlow(load(ch, f));
      expect(steps.map((s) => s.step), `${ch}/${f}`).toEqual(steps.map((_, i) => i + 1));
      const order = steps.map((s) => ROLE_ORDER.indexOf(s.role));
      expect(order, `${ch}/${f}`).toEqual([...order].sort((a, b) => a - b));
    }
  });

  it("1장 LED: io26 → 저항 → LED (출력), LED 짧은 다리 → GND 로 돌아온다", () => {
    const scene = load("01-led", "wiring-led.3d.json");
    const { steps, wires } = readFlow(scene);
    expect(steps.map((s) => s.role)).toEqual(["out", "ground"]);
    expect(steps[0].lines).toEqual(["io26 → 저항 → LED 긴 다리"]);
    expect(steps[1].lines.join()).toMatch(/^LED 짧은 다리 → .*GND$/);
    // 출력 선은 보드 핀 쪽에서 출발한다
    const out = wires.find((w) => w.role === "out")!;
    const w = scene.wires[out.wire];
    const start = out.forward ? w.from : w.to;
    expect(scene.boards.flatMap((b) => b.pins).some((p) => Math.abs(p.x - start.x) < 1.5 && Math.abs(p.y - start.y) < 1.5)).toBe(true);
  });

  it("14장 조도 센서: 3V3 → VCC 전원, AO → io34 입력 (센서 쪽에서 보드로)", () => {
    const { steps } = readFlow(load("14-light-sensor", "wiring-breadboard.3d.json"));
    expect(steps.find((s) => s.role === "power")?.lines).toContain("3V3 → 조도 센서 모듈 VCC");
    expect(steps.find((s) => s.role === "in")?.lines).toContain("조도 센서 모듈 AO → io34");
  });

  it("17장 초음파: Trig 은 보드 → 센서, Echo 는 센서 → 저항 나눔 → io12", () => {
    const { steps } = readFlow(load("17-ultrasonic", "wiring-breadboard.3d.json"));
    expect(steps.find((s) => s.role === "out")?.lines).toContain("io13 → 초음파 센서 Trig");
    expect(steps.find((s) => s.role === "in")?.lines.join()).toMatch(/^초음파 센서 Echo → \d+번 줄 → 저항 → \d+번 줄 → io12$/);
  });

  it("20장 키패드: 줄(R)은 ESP32 가 보내고, 칸(C)은 ESP32 가 읽는다", () => {
    const { steps } = readFlow(load("20-keypad-ir", "wiring-breadboard.3d.json"));
    expect(steps.find((s) => s.role === "out")?.lines.join(" | ")).toMatch(/→ 4×4 키패드 R1/);
    expect(steps.find((s) => s.role === "in")?.lines.join(" | ")).toMatch(/4×4 키패드 C1 →/);
  });

  it("44장 스마트 화분: 릴레이 NO → 펌프 (보드에 닿지 않는 펌프 회로도)", () => {
    const { steps } = readFlow(load("44-smart-plant", "wiring-breadboard.3d.json"));
    expect(steps.find((s) => s.role === "power")?.lines.join(" | ")).toMatch(/릴레이 모듈 NO → 펌프/);
  });
});
