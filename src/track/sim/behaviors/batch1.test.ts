import { describe, expect, it } from "vitest";
import type { Device } from "../circuit";
import { defaultInputs, Simulator } from "../engine";
import { device, run, simFor } from "../testing";
import { behaviorFor } from "./index";

/** 3D 장면이 아직 없는 챕터: 장치를 직접 적어 만든다 */
const simOf = (id: string, devices: Device[]) => new Simulator(devices, behaviorFor(id), defaultInputs());

describe("2 · 4 · 5 · 6 · 7장 동작 (출력)", () => {
  it("2장: 26번 LED 가 3초 동안 밝아졌다가 3초 동안 어두워진다", () => {
    const sim = simFor("02-breathing-led");
    run(sim, 0.5);
    const a = sim.outputs.pins[26];
    run(sim, 2);
    const top = sim.outputs.pins[26];
    expect(top).toBeGreaterThan(a);
    expect(top).toBeGreaterThan(0.75);
    run(sim, 2.5);
    expect(sim.outputs.pins[26]).toBeLessThan(top);
    expect(sim.outputs.pins[26]).toBeLessThan(0.4);
  });

  it("4장: 처음엔 0.3초씩, 나중엔 0.1초씩 LED 하나만 켜져 흐른다", () => {
    const sim = simFor("04-flowing-light");
    const lit = () => [18, 5, 14, 17, 26].filter((p) => sim.outputs.pins[p] === 1);
    run(sim, 0.1);
    expect(lit()).toEqual([18]);
    run(sim, 0.3);
    expect(lit()).toEqual([5]);
    run(sim, 2.15); // 2.55초: 0.1초 흐름의 첫 칸
    expect(lit()).toEqual([18]);
    run(sim, 0.1);
    expect(lit()).toEqual([5]);
  });

  it("5장: 빨강 → 주황 → 노랑 … 0.5초마다 색이 바뀐다", () => {
    const sim = simOf("05-rgb-led", [{ kind: "rgb", part: 0, r: 27, g: 25, b: 26 }]);
    const rgb = () => [27, 25, 26].map((p) => Math.round((sim.outputs.pins[p] ?? 0) * 1023));
    run(sim, 0.2);
    expect(rgb()).toEqual([1000, 0, 0]); // 밝기 100% × 10
    run(sim, 0.5);
    expect(rgb()).toEqual([1000, 500, 0]);
    run(sim, 1.5);
    expect(rgb()).toEqual([0, 0, 1000]);
  });

  it("6장: a 로 10초씩 더하고 b 로 시작, 0 이 되면 부저가 세 번, 두 버튼을 함께 누르면 0:00", () => {
    const sim = simFor("06-seven-segment");
    expect(sim.devices.some((d) => d.kind === "tm1637")).toBe(true);
    const btn = (pin: number) => sim.devices.find((d) => d.kind === "button" && d.pin === pin)!.part;
    const press = (pin: number, sec = 0.1) => { sim.inputs.pressed[btn(pin)] = true; run(sim, sec); sim.inputs.pressed[btn(pin)] = false; };
    run(sim, 0.2);
    expect(sim.outputs.tm).toBe("00:00");
    press(14);
    run(sim, 0.4);
    press(14);
    run(sim, 0.4);
    expect(sim.outputs.tm).toBe("00:20");
    press(27);
    run(sim, 1.2);
    expect(sim.outputs.tm).toBe("00:19");
    run(sim, 18);
    expect(sim.outputs.tm).toBe("00:01");
    // 0 이 되는 순간부터 부저가 세 번 울리고 그친다
    for (let k = 0; k < 40 && sim.outputs.tm !== "00:00"; k++) run(sim, 0.05);
    expect(sim.outputs.tm).toBe("00:00");
    expect(sim.outputs.tone[25]).toBe(880);
    let beeps = 1, prev = 880;
    for (let k = 0; k < 60; k++) {
      run(sim, 0.05);
      const now = sim.outputs.tone[25] ?? 0;
      if (now === 880 && prev !== 880) beeps++;
      prev = now;
    }
    expect(beeps).toBe(3);
    expect(sim.outputs.tone[25]).toBe(0);
    // 다시 30초 → 시작 → 두 버튼을 함께 누르면 소리 없이 0:00
    for (let k = 0; k < 3; k++) { press(14); run(sim, 0.4); }
    expect(sim.outputs.tm).toBe("00:30");
    press(27);
    run(sim, 2.2);
    expect(sim.outputs.tm).toBe("00:28");
    sim.inputs.pressed[btn(14)] = true;
    sim.inputs.pressed[btn(27)] = true;
    run(sim, 1.1);
    sim.inputs.pressed[btn(14)] = false;
    sim.inputs.pressed[btn(27)] = false;
    expect(sim.outputs.tm).toBe("00:00");
    expect(sim.outputs.tone[25] ?? 0).toBe(0);
  });

  it("7장: 약하게 → 세게 → 멈춤 → 거꾸로 → 멈춤", () => {
    const sim = simFor("07-fan", "devkit");
    const fan = device(sim, "fan");
    const speed = () => (sim.outputs.pins[fan.inP!] ?? 0) - (sim.outputs.pins[fan.inM!] ?? 0);
    run(sim, 1);
    expect(speed()).toBeCloseTo(500 / 1023);
    run(sim, 3);
    expect(speed()).toBe(1);
    run(sim, 2.5);
    expect(speed()).toBe(0);
    run(sim, 1);
    expect(speed()).toBe(-1);
    run(sim, 3);
    expect(speed()).toBe(0);
  });
});

describe("11 · 12 · 13 · 14 · 15 · 16장 동작 (입력 → 출력)", () => {
  it("11장: 시작 터치 값을 찍고, 호일을 만지면 26번 LED 가 켜진다", () => {
    const sim = simOf("11-button-touch", [
      { kind: "button", part: 0, pin: 14, activeLow: true },
      { kind: "touch", part: 1, pin: 4 },
      { kind: "led", part: 2, pin: 26, color: "#e03131" },
    ]);
    run(sim, 0.5);
    expect(Number(sim.outputs.serial[0])).toBeGreaterThan(500);
    expect(sim.outputs.pins[26]).toBe(0);
    sim.inputs.pressed[1] = true;
    run(sim, 0.3);
    expect(sim.outputs.pins[26]).toBe(1);
    sim.inputs.pressed[1] = false;
    run(sim, 0.3);
    expect(sim.outputs.pins[26]).toBe(0);
  });

  it("12장: 25번 부저가 도부터 0.3초씩 올라갔다 내려오고 조용해진다", () => {
    const sim = simFor("12-melody-buzzer");
    const buzzer = device(sim, "buzzer");
    run(sim, 0.1);
    expect(sim.outputs.tone[buzzer.pin]).toBe(262);
    run(sim, 2.2); // 2.3초: 여덟째 음 (높은 도)
    expect(sim.outputs.tone[buzzer.pin]).toBe(523);
    run(sim, 2.3); // 4.6초: 마지막 도
    expect(sim.outputs.tone[buzzer.pin]).toBe(262);
    run(sim, 0.5);
    expect(sim.outputs.tone[buzzer.pin]).toBe(0);
  });

  it("13장: 박수로 켜고 끄고, 켜 둔 동안 다이얼로 밝기를 바꾼다", () => {
    const sim = simFor("13-clap-dial");
    const knob = device(sim, "pot");
    const clap = () => { sim.inputs.sound = 0.9; run(sim, 0.1); sim.inputs.sound = 0; run(sim, 0.5); };
    sim.inputs.knob[knob.part] = 1;
    run(sim, 0.5);
    expect(sim.outputs.pins[26]).toBe(0);
    clap();
    expect(sim.outputs.pins[26]).toBeGreaterThan(0.95);
    expect(sim.outputs.serial.at(-1)).toBe("clap 1");
    sim.inputs.knob[knob.part] = 0.25;
    run(sim, 0.1);
    expect(sim.outputs.pins[26]).toBeGreaterThan(0.2);
    expect(sim.outputs.pins[26]).toBeLessThan(0.3);
    clap();
    expect(sim.outputs.pins[26]).toBe(0);
    expect(sim.outputs.serial.at(-1)).toBe("clap 2");
  });

  it("14장: 센서를 가려 어두워지면 LED 가 밝아진다", () => {
    const sim = simFor("14-light-sensor");
    const photo = device(sim, "photo");
    run(sim, 0.5);
    const day = sim.outputs.pins[26];
    expect(day).toBeLessThan(0.2);
    sim.inputs.covered[photo.part] = true;
    run(sim, 0.5);
    expect(sim.outputs.pins[26]).toBeGreaterThan(0.6);
    expect(Number(sim.outputs.serial.at(-1))).toBeGreaterThan(60);
  });

  it("15장: 덥고 축축해 불쾌지수가 75 이상이면 LED 가 켜진다", () => {
    const sim = simFor("15-temp-humidity");
    run(sim, 0.5);
    expect(sim.outputs.serial.at(-1)).toBe("69.997");
    expect(sim.outputs.pins[26]).toBe(0);
    sim.inputs.temp = 32;
    sim.inputs.humidity = 80;
    run(sim, 2);
    expect(sim.outputs.serial.at(-1)).toBe("86.124");
    expect(sim.outputs.pins[26]).toBe(1);
  });

  it("16장: 기울이면 LED 와 부저 경보, 3초 뒤부터 사람이 오면 복도 등이 켜지고 5초 뒤 꺼진다", () => {
    const sim = simFor("16-tilt-pir");
    const { part } = device(sim, "gyro");
    // 어느 쪽으로 기울든 45도를 넘으면 울린다
    sim.inputs.gyro[part] = { pitch: 0, roll: -70 };
    run(sim, 0.1);
    expect(sim.outputs.pins[26]).toBe(1);
    expect(sim.outputs.pins[25]).toBe(1);
    run(sim, 0.25);
    expect(sim.outputs.pins[25]).toBe(0);
    sim.inputs.gyro[part] = { pitch: 40, roll: 0 };
    run(sim, 0.2);
    expect(sim.outputs.pins[26]).toBe(0);
    expect(sim.outputs.pins[25]).toBe(0);
    expect(sim.outputs.serial.at(-1)).toBe("40");
    sim.inputs.motion = true;
    run(sim, 3);
    expect(sim.outputs.pins[26]).toBe(1);
    sim.inputs.motion = false;
    run(sim, 4);
    expect(sim.outputs.pins[26]).toBe(1);
    run(sim, 1.5);
    expect(sim.outputs.pins[26]).toBe(0);
  });
});
