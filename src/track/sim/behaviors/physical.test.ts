import { describe, expect, it } from "vitest";
import { run, simFor } from "../testing";

/** set_color 의 밝기(0~100%) → PWM 비율 (세기 = 값 × 10, lib-v1.17.0) */
const pct = (v: number) => (v * 10) / 1023;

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
      expect(rgb()).toEqual([pct(100), 0, 0]);
      expect(sim.outputs.serial.at(-1)).toBe("AI 가 본 카드: red");
      sim.inputs.aiCard = "yellow";
      run(sim, 0.2);
      expect(rgb()).toEqual([pct(100), pct(78), 0]);
      sim.inputs.aiCard = "purple";
      run(sim, 0.2);
      expect(rgb()).toEqual([pct(100), pct(78), 0]);
      sim.inputs.aiCard = "none";
      run(sim, 0.2);
      expect(rgb()).toEqual([0, 0, 0]);
    }
  });
});

describe("52장 동작 (피지컬 AI P2 팔 신호등)", () => {
  it("두 손 > 머리면 노랑, 오른손만이면 빨강, 왼손만이면 초록, 내리면 모두 끈다", () => {
    for (const board of ["plus", "devkit", "expansion"] as const) {
      const sim = simFor("52-arm-signal", board);
      run(sim, 0.2);
      const lit = () => [sim.outputs.pins[13], sim.outputs.pins[14], sim.outputs.pins[16]];
      expect(lit()).toEqual([0, 0, 0]);
      sim.inputs.body = { head: 70, left: 30, right: 90 };
      run(sim, 0.2);
      expect(lit()).toEqual([1, 0, 0]);
      sim.inputs.body = { head: 70, left: 90, right: 30 };
      run(sim, 0.2);
      expect(lit()).toEqual([0, 0, 1]);
      sim.inputs.body = { head: 70, left: 90, right: 90 };
      run(sim, 0.2);
      expect(lit()).toEqual([0, 1, 0]);
      sim.inputs.body = { head: 70, left: 30, right: 30 };
      run(sim, 0.2);
      expect(lit()).toEqual([0, 0, 0]);
    }
  });
});

describe("53장 동작 (피지컬 AI P3 허공 악기)", () => {
  it("손 높이 20 아래면 조용, 아니면 10씩 도레미 칸, 100 이어도 높은 도에서 멈춘다", () => {
    for (const board of ["plus", "devkit", "expansion"] as const) {
      const sim = simFor("53-air-instrument", board);
      run(sim, 0.2);
      const hand = (h: number) => { sim.inputs.body = { head: 70, left: 10, right: h }; run(sim, 0.2); return sim.outputs.tone[25]; };
      expect(hand(10)).toBe(0);
      expect(hand(25)).toBe(262);
      expect(hand(45)).toBe(330);
      expect(sim.outputs.serial.at(-1)).toBe("미");
      expect(hand(100)).toBe(523);
    }
  });
});

describe("54장 동작 (피지컬 AI P4 손 들기 투표)", () => {
  it("손을 막 든 순간에만 센다: 들고 흔들어도 한 표, 내렸다 다시 들면 한 표 더. 오른손 찬성 · 왼손 반대", () => {
    for (const board of ["plus", "devkit", "expansion"] as const) {
      const sim = simFor("54-hand-vote", board);
      run(sim, 0.2);
      expect(sim.outputs.tm).toBe("00:00");
      const body = (left: number, right: number) => { sim.inputs.body = { head: 70, left, right }; run(sim, 0.1); };
      body(30, 90);
      body(30, 93);
      body(30, 88);
      expect(sim.outputs.tm).toBe("01:00");
      body(30, 30);
      body(30, 90);
      expect(sim.outputs.tm).toBe("02:00");
      body(90, 30);
      body(95, 30);
      expect(sim.outputs.tm).toBe("02:01");
    }
  });
});

describe("55장 동작 (피지컬 AI P5 따라 하는 로봇 팔)", () => {
  it("각도 = (높이 − 20) × 3 을 0~180 으로 막고, 15도 이상 바뀔 때만 서보를 돌린다", () => {
    for (const board of ["plus", "devkit", "expansion"] as const) {
      const sim = simFor("55-mirror-arm", board);
      run(sim, 0.2);
      const hand = (h: number) => { sim.inputs.body = { head: 70, left: 10, right: h }; run(sim, 0.1); return sim.outputs.servo[4]; };
      expect(hand(10)).toBe(0);
      expect(hand(50)).toBe(90);
      expect(hand(53)).toBe(90); // 99 − 90 = 9 < 15: 그대로
      expect(hand(56)).toBe(108);
      expect(hand(95)).toBe(180);
    }
  });
});

describe("56장 동작 (피지컬 AI P6 쓰레기 분류기)", () => {
  it("캔 0도 빨강, 종이 90도 파랑, 플라스틱 180도 초록, 물건이 없으면 90도로 돌아가 등을 끈다", () => {
    for (const board of ["plus", "devkit", "expansion"] as const) {
      const sim = simFor("56-sorting-gate", board);
      run(sim, 0.2);
      const rgb = () => [sim.outputs.pins[27], sim.outputs.pins[25], sim.outputs.pins[26]];
      const show = (card: string) => { sim.inputs.aiCard = card; run(sim, 0.2); return sim.outputs.servo[4]; };
      expect(sim.outputs.servo[4]).toBe(90);
      expect(rgb()).toEqual([0, 0, 0]);
      expect(show("can")).toBe(0);
      expect(rgb()).toEqual([pct(100), 0, 0]);
      expect(sim.outputs.serial.at(-1)).toBe("AI 가 본 물건: can");
      expect(show("plastic")).toBe(180);
      expect(rgb()).toEqual([0, pct(100), 0]);
      expect(show("paper")).toBe(90);
      expect(rgb()).toEqual([0, 0, pct(100)]);
      expect(show("none")).toBe(90);
      expect(rgb()).toEqual([0, 0, 0]);
    }
  });
});

describe("57장 동작 (피지컬 AI P7 쾌적한 교실 AI)", () => {
  it("1.5초마다 숫자 줄을 찍고, 가르친 AI 가 정한 이름대로 팬 · RGB 를 바꾼다", () => {
    for (const board of ["plus", "devkit", "expansion"] as const) {
      const sim = simFor("57-comfort-ai", board);
      run(sim, 0.2);
      expect(sim.outputs.serial).toContain("AI 를 기다려요");
      expect(sim.outputs.serial.some((l) => /^data \[24, 45, \d+\]$/.test(l))).toBe(true);
      const rgb = () => [sim.outputs.pins[27], sim.outputs.pins[25], sim.outputs.pins[26]];
      const fan = () => sim.outputs.pins[32] ?? 0;
      expect(rgb()).toEqual([0, pct(100), 0]);
      expect(fan()).toBe(0);
      sim.inputs.temp = 32;
      sim.inputs.humidity = 72;
      run(sim, 2);
      expect(sim.outputs.serial).toContain("AI 가 정한 이름: 덥다");
      expect(rgb()).toEqual([pct(100), 0, 0]);
      expect(fan()).toBeCloseTo(800 / 1023);
      sim.inputs.light = 0.02;
      run(sim, 2);
      expect(sim.outputs.serial).toContain("AI 가 정한 이름: 덥고 어둡다");
      expect(rgb()).toEqual([pct(100), pct(100), pct(100)]);
      sim.inputs.temp = 24;
      sim.inputs.humidity = 45;
      run(sim, 2);
      expect(sim.outputs.serial.filter((l) => l.startsWith("AI 가")).at(-1)).toBe("AI 가 정한 이름: 어둡다");
      expect(fan()).toBe(0);
    }
  });
});

describe("58장 동작 (피지컬 AI P8 박수 점수판)", () => {
  it("박수마다 막대가 한 칸씩(8 넘으면 0), 휘파람이면 0, 조용은 그대로. 부저는 0.2초만", () => {
    for (const board of ["plus", "devkit", "expansion"] as const) {
      const sim = simFor("58-clap-whistle", board);
      run(sim, 0.2);
      const lit = () => [100, 101, 102, 103, 104, 105, 106, 107].filter((p) => (sim.outputs.pins[p] ?? 0) > 0.5).length;
      const clap = () => { sim.inputs.aiLabel = "박수"; run(sim, 0.1); const hz = sim.outputs.tone[25]; sim.inputs.aiLabel = "조용"; run(sim, 0.4); return hz; };
      expect(lit()).toBe(0);
      expect(clap()).toBe(262);
      expect(sim.outputs.tone[25]).toBe(0);
      expect(lit()).toBe(1);
      clap();
      clap();
      expect(lit()).toBe(3);
      sim.inputs.aiLabel = "휘파람";
      run(sim, 0.1);
      expect(sim.outputs.tone[25]).toBe(1047);
      expect(lit()).toBe(0);
      sim.inputs.aiLabel = "조용";
      run(sim, 0.3);
      for (let i = 0; i < 9; i++) clap();
      expect(lit()).toBe(0);
      expect(sim.outputs.serial).toContain("AI 가 들은 소리: 박수");
    }
  });
});
