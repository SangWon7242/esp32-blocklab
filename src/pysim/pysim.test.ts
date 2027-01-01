import { afterEach, describe, expect, it } from "vitest";
import { buildCode, HOLD, intervalOf } from "@/track/projects/code";
import { INPUTS, OUTPUTS, type InputModule } from "@/track/projects/modules";
import { parseProjectId, type Recipe } from "@/track/projects/recipe";
import { projectBehavior, projectDevices } from "@/track/projects/sim";
import type { Device } from "@/track/sim/circuit";
import { CARDS, defaultInputs, Simulator, type Inputs, type Outputs } from "@/track/sim/engine";
import { run } from "@/track/sim/testing";
import { pyBehavior, type PyBehavior, type PyOptions } from "./behavior";
import { RUNAWAY_TEXT } from "./errors";
import { runPy, spawnNodeWorker } from "./testing";
// @ts-expect-error 선언 파일이 없는 빌드 스크립트
import { staleAssets } from "../../scripts/pysim-assets.mjs";

/*
 * 화면 속 보드가 진짜 코드를 돌린다: 브라우저가 받는 것과 같은 워커 파일을 Node 의 worker_threads 로 돌려 본다.
 * 자율 프로젝트의 만든 코드(code.ts)를 그대로 돌리면 손으로 옮겨 적은 동작(sim.ts)과 같게 움직여야 한다.
 */

const open: PyBehavior[] = [];
afterEach(() => { for (const py of open.splice(0)) py.dispose(); });

function pySim(code: string, devices: Device[] = [], opts: PyOptions = {}) {
  const py = pyBehavior(code, { spawn: spawnNodeWorker, devices, ...opts });
  open.push(py);
  return { py, sim: new Simulator(devices, py, defaultInputs()) };
}

/** 그 입력 부품의 조건을 맞게(hit) 또는 안 맞게 만든다. part 는 부품 번호 */
const SET: Record<string, (i: Inputs, part: number, hit: boolean) => void> = {
  ultrasonic: (i, p, hit) => { i.distance[p] = hit ? 8 : 40; },
  light: (i, p, hit) => { i.covered[p] = hit; },
  soil: (i, _, hit) => { i.soil = hit ? 0.1 : 0.8; },
  water: (i, _, hit) => { i.water = hit ? 0.05 : 0.8; },
  dht: (i, _, hit) => { i.temp = hit ? 30 : 24; },
  pir: (i, _, hit) => { i.motion = hit; },
  sound: (i, _, hit) => { i.sound = hit ? 0.9 : 0; },
  flame: (i, _, hit) => { i.flame = hit; },
  tilt: (i, p, hit) => { i.tilted[p] = hit; },
  obstacle: (i, p, hit) => { i.obstacle[p] = hit; },
  button: (i, p, hit) => { i.pressed[p] = hit; },
  touch: (i, p, hit) => { i.pressed[p] = hit; },
  knob: (i, p, hit) => { i.knob[p] = hit ? 0.9 : 0.1; },
  rfid: (i, _, hit) => { i.card = hit ? CARDS.known : null; },
};

const setInputs = (r: Recipe, inputs: Inputs, hits: boolean[]) => r.inputs.forEach((m: InputModule, k) => SET[m.id](inputs, k, hits[k]));

/** 모형에 보이는 것만: 0 인 핀은 없는 것과 같다 · PWM 은 0.05 안쪽이면 같다 */
function seen(o: Outputs) {
  const tidy = (rec: Record<number, number>) => Object.fromEntries(Object.entries(rec).filter(([, v]) => v > 0.02).map(([k, v]) => [k, Math.round(v * 20) / 20]));
  return { pins: tidy(o.pins), servo: tidy(o.servo), tone: tidy(o.tone), oled: o.oled };
}

/** 같은 조작을 두 시뮬레이터(손으로 옮긴 동작 · 진짜 코드)에 똑같이 한다 */
function pair(id: string) {
  const r = parseProjectId(id);
  if (!r) throw new Error(`없는 조합: ${id}`);
  const devices = projectDevices(r);
  const hand = new Simulator(devices, projectBehavior(r), defaultInputs());
  const { py, sim: real } = pySim(buildCode(r).code, devices);
  const wake = Math.max(0, ...r.inputs.map((i) => i.wake ?? 0));
  return {
    r, hand, real, py, wake,
    set(hits: boolean[]) { setInputs(r, hand.inputs, hits); setInputs(r, real.inputs, hits); },
    async run(sec: number) { run(hand, sec); await runPy(real, py, sec); },
  };
}

/** 대표 조합: 입력 부품 · 출력 부품이 저마다 한 번 이상, 「그리고」 · 「또는」 도 */
const LEVEL = ["mix-ultrasonic-led-servo", "mix-light-rgb", "mix-soil-relay", "mix-water-buzzer", "mix-dht-fan", "mix-flame-buzzer", "mix-tilt-led", "mix-obstacle-servo", "mix-button-led", "mix-touch-rgb", "mix-knob-fan", "mix-button-oled", "mix-ultrasonic-light-or", "mix-button-knob-buzzer-and"];
const PULSE = ["mix-pir-oled", "mix-sound-led", "mix-rfid-servo-oled", "mix-light-pir-led-and", "mix-button-rfid-fan-or"];

describe("만든 코드를 그대로 돌리면 손으로 옮긴 동작과 같다", () => {
  it("대표 조합이 모든 입력 · 출력 부품을 한 번 이상 쓴다", () => {
    const used = new Set([...LEVEL, ...PULSE].flatMap((id) => { const r = parseProjectId(id)!; return [...r.inputs, ...r.outputs].map((m) => m.id); }));
    for (const m of [...INPUTS, ...OUTPUTS]) expect(used, m.id).toContain(m.id);
    expect(used).toContain("boardled");
  });

  it.each(LEVEL)("%s — 조건이 맞는 동안 켜고, 아니면 끈다", async (id) => {
    const p = pair(id);
    const n = p.r.inputs.length;
    const settle = intervalOf(p.r) * 2 + 0.3;
    // 조건이 안 맞음 → 모두 맞음 → (입력이 둘이면) 첫째만 · 둘째만 → 다시 안 맞음
    const states = [Array(n).fill(false), Array(n).fill(true), ...(n === 2 ? [[true, false], [false, true]] : []), Array(n).fill(false)] as boolean[][];
    p.set(states[0]);
    await p.run(p.wake + settle);
    const looks: string[] = [];
    for (const hits of states) {
      p.set(hits);
      await p.run(settle);
      expect(seen(p.real.outputs), `${id} ${hits}`).toEqual(seen(p.hand.outputs));
      looks.push(JSON.stringify(seen(p.real.outputs)));
    }
    expect(p.py.state()).toBe("running");
    // 켜진 모습과 꺼진 모습이 정말 다르다 (둘 다 가만히 있어서 같은 것이 아니다)
    expect(looks[1]).not.toBe(looks[0]);
    expect(looks.at(-1)).toBe(looks[0]);
    // 창에 찍는 값도 같은 꼴 (숫자 한 줄씩)
    if (p.hand.outputs.serial.length) expect(p.real.outputs.serial.at(-1)).toMatch(/^\d+( \d+)?$/);
  }, 30000);

  it.each(PULSE)("%s — 한 번 알아채면 켰다가 잠깐 뒤에 끈다", async (id) => {
    const p = pair(id);
    const n = p.r.inputs.length;
    const all = Array(n).fill(true), none = Array(n).fill(false);
    // 「그리고」 는 둘 다 맞아야 · 「또는」 은 하나(잠깐뿐인 쪽)만 맞아도
    const hit = p.r.op === "or" ? p.r.inputs.map((i) => i.style === "pulse") : all;
    p.set(none);
    await p.run(p.wake + 1);
    expect(seen(p.real.outputs), `${id} 처음`).toEqual(seen(p.hand.outputs));
    const rest = JSON.stringify(seen(p.real.outputs));
    p.set(hit);
    await p.run(0.5);
    p.set(none);
    await p.run(0.5);
    expect(seen(p.real.outputs), `${id} 켜짐`).toEqual(seen(p.hand.outputs));
    expect(JSON.stringify(seen(p.real.outputs))).not.toBe(rest);
    await p.run(HOLD);
    expect(seen(p.real.outputs), `${id} 다시 꺼짐`).toEqual(seen(p.hand.outputs));
    expect(JSON.stringify(seen(p.real.outputs))).toBe(rest);
    if (p.r.op === "and") {
      // 하나만 맞으면 켜지지 않는다
      p.set(p.r.inputs.map((i) => i.style === "pulse"));
      await p.run(1);
      expect(JSON.stringify(seen(p.real.outputs))).toBe(rest);
    }
  }, 60000);
});

describe("학생이 고친 코드대로 움직인다", () => {
  const r = parseProjectId("mix-button-led")!;
  const devices = projectDevices(r);
  const pin = r.pins.get("led")!.pin;

  it("조건을 거꾸로 고치면 거꾸로 움직인다 (완성 예시와 다르게)", async () => {
    const flipped = buildCode(r, { flip: true }).code;
    expect(flipped).toContain("button.value() == 1");
    const { py, sim } = pySim(flipped, devices);
    const hand = new Simulator(devices, projectBehavior(r), defaultInputs());
    await runPy(sim, py, 0.6); run(hand, 0.6);
    expect(sim.outputs.pins[pin]).toBe(1);
    expect(hand.outputs.pins[pin] ?? 0).toBe(0);
    sim.inputs.pressed[0] = hand.inputs.pressed[0] = true;
    await runPy(sim, py, 0.6); run(hand, 0.6);
    expect(sim.outputs.pins[pin]).toBe(0);
    expect(hand.outputs.pins[pin]).toBe(1);
  });

  it("기준 숫자를 고치면 그 숫자대로", async () => {
    const sonar = parseProjectId("mix-ultrasonic-led")!;
    const code = buildCode(sonar).code.replace("d < 15", "d < 60");
    const { py, sim } = pySim(code, projectDevices(sonar));
    sim.inputs.distance[0] = 40;
    await runPy(sim, py, 3.5);
    expect(sim.outputs.pins[sonar.pins.get("led")!.pin]).toBe(1);
  });

  it("깜빡임을 넣으면 깜빡인다 — 반복 안의 time.sleep 이 화면 속 시간으로 흐른다", async () => {
    const code = `from machine import Pin\nimport time\n\nled = Pin(${pin}, Pin.OUT)\nwhile True:\n    led.value(1)\n    time.sleep(0.5)\n    led.value(0)\n    time.sleep(0.5)\n`;
    const { py, sim } = pySim(code, devices);
    const at: number[] = [];
    for (let k = 0; k < 10; k++) { await runPy(sim, py, 0.25); at.push(sim.outputs.pins[pin] ?? 0); }
    // 0.25초마다 본 모습: 켜짐 둘 · 꺼짐 둘이 번갈아
    expect(at.join("")).toMatch(/^(1100)+1?1?$/);
  });

  it("함수 안에서 기다리는 코드도 화면이 멈추지 않는다 (버튼을 누를 때까지 기다리기)", async () => {
    const code = `from machine import Pin\nimport time\n\nbutton = Pin(${r.pins.get("button")!.pin}, Pin.IN, Pin.PULL_UP)\nled = Pin(${pin}, Pin.OUT)\n\ndef wait_press():\n    while button.value() == 1:\n        pass\n\ndef blink(n):\n    for i in range(n):\n        led.on()\n        time.sleep(0.2)\n        led.off()\n        time.sleep(0.2)\n\nwait_press()\nprint("pressed")\nblink(2)\nprint("done")\n`;
    const { py, sim } = pySim(code, devices);
    await runPy(sim, py, 1);
    expect(py.state()).toBe("running");
    expect(sim.outputs.serial).toEqual([]);
    sim.inputs.pressed[0] = true;
    await runPy(sim, py, 0.1);
    expect(sim.outputs.serial).toEqual(["pressed"]);
    expect(sim.outputs.pins[pin]).toBe(1);
    await runPy(sim, py, 0.2);
    expect(sim.outputs.pins[pin]).toBe(0);
    await runPy(sim, py, 0.7);
    expect(sim.outputs.serial).toEqual(["pressed", "done"]);
    expect(py.state()).toBe("done");
  });

  it("값으로 넘긴 함수(바꿔 쓰지 못한 함수) 안의 sleep 도 제때 보인다", async () => {
    const code = `from machine import Pin\nimport time\n\nled = Pin(${pin}, Pin.OUT)\n\ndef blink():\n    led.on()\n    time.sleep(0.5)\n    led.off()\n    time.sleep(0.5)\n\njobs = [blink]\nwhile True:\n    jobs[0]()\n`;
    const { py, sim } = pySim(code, devices);
    const at: number[] = [];
    for (let k = 0; k < 8; k++) { await runPy(sim, py, 0.25); at.push(sim.outputs.pins[pin] ?? 0); }
    expect(at.join("")).toMatch(/^(1100)+$/);
  });

  it("time.ticks_ms 는 화면 속 시간을 따른다", async () => {
    const code = "import time\nstart = time.ticks_ms()\ntime.sleep(1.5)\nprint(time.ticks_diff(time.ticks_ms(), start))\n";
    const { py, sim } = pySim(code);
    await runPy(sim, py, 2);
    expect(py.state()).toBe("done");
    expect(Number(sim.outputs.serial[0])).toBeGreaterThanOrEqual(1500);
    expect(Number(sim.outputs.serial[0])).toBeLessThan(1510);
  });

  it("코드의 핀 번호가 배선과 다르면 실물처럼 움직이지 않는다", async () => {
    const sonar = parseProjectId("mix-ultrasonic-led")!;
    const wrong = buildCode(sonar, { wrongPin: { module: "ultrasonic", role: "trig", pin: 5 } }).code;
    const { py, sim } = pySim(wrong, projectDevices(sonar));
    sim.inputs.distance[0] = 8;
    await runPy(sim, py, 3.5);
    // 메아리를 못 들어 999 (아주 멀다)
    expect(sim.outputs.serial.at(-1)).toBe("999");
    expect(sim.outputs.pins[sonar.pins.get("led")!.pin] ?? 0).toBe(0);
  });

  it("실행할 때마다 처음부터: 지난 실행의 변수가 남지 않는다", async () => {
    const code = "count = 0\ncount += 1\nprint(count)\n";
    const { py, sim } = pySim(code);
    await runPy(sim, py, 0.3);
    sim.reset();
    await runPy(sim, py, 0.3);
    expect(sim.outputs.serial).toEqual(["1"]);
  });
});

describe("오류", () => {
  it("문법 오류: 원래 코드의 줄 번호와 쉬운 풀이를 창에 찍고 멈춘다", async () => {
    const code = "from machine import Pin\nled = Pin(26, Pin.OUT)\nwhile True\n    led.value(1)\n";
    const { py, sim } = pySim(code);
    await runPy(sim, py, 0.5);
    expect(py.state()).toBe("error");
    expect(py.error()).toMatchObject({ kind: "python", name: "SyntaxError", line: 3, message: "SyntaxError: invalid syntax" });
    expect(sim.outputs.serial[0]).toBe("3번 줄에서 멈췄어요.");
    expect(sim.outputs.serial.join("\n")).toContain("문법 오류예요");
    // 멈춘 뒤에도 화면은 그대로 돈다
    await runPy(sim, py, 0.5);
    expect(py.state()).toBe("error");
  });

  it("이름 오류: 그 앞에서 한 일은 남고, 줄 번호는 원래 코드의 것", async () => {
    const code = "from machine import Pin\nimport time\n\nled = Pin(26, Pin.OUT)\n\ndef on():\n    led.value(1)\n    ledd.value(0)\n\nprint(\"start\")\non()\n";
    const { py, sim } = pySim(code);
    await runPy(sim, py, 0.5);
    expect(py.error()).toMatchObject({ name: "NameError", line: 8 });
    expect(sim.outputs.serial[0]).toBe("start");
    expect(sim.outputs.serial).toContain("8번 줄에서 멈췄어요.");
    expect(sim.outputs.serial.join("\n")).toContain("ledd 라는 이름은 만든 적이 없어요");
    expect(sim.outputs.pins[26]).toBe(1);
  });

  it("모르는 모듈을 가져오면 ImportError 로 알린다 (멈춰 서지 않는다)", async () => {
    const { py, sim } = pySim("import time\nimport network\nprint(1)\n");
    await runPy(sim, py, 0.5);
    expect(py.error()).toMatchObject({ name: "ImportError", line: 2, message: "ImportError: no module named 'network'" });
    expect(sim.outputs.serial.join("\n")).toContain("「network」 는 화면 속 보드가 아직 몰라요");
    const { py: py2, sim: sim2 } = pySim("from machine import Pin, DAC\n");
    await runPy(sim2, py2, 0.5);
    expect(py2.error()).toMatchObject({ name: "ImportError", line: 1 });
    expect(sim2.outputs.serial.join("\n")).toContain("「DAC」 는 화면 속 보드가 아직 몰라요");
  });

  it("쉬지 않고 도는 코드는 끄고 알린다", async () => {
    // 값으로 넘긴 함수 안의 끝없는 반복: 쉬어 갈 자리가 없다
    const code = "def spin():\n    while True:\n        pass\n\njobs = [spin]\njobs[0]()\n";
    const { py, sim } = pySim(code, [], { watchdogMs: 400 });
    await runPy(sim, py, 0.2);
    expect(py.state()).toBe("error");
    expect(py.error()).toMatchObject({ kind: "runaway" });
    sim.step(1 / 60);
    expect(sim.outputs.serial).toEqual([RUNAWAY_TEXT]);
  });

  it("sleep 이 없는 반복은 끄지 않는다 — 줄마다 쉬어 가며 돈다", async () => {
    const code = "from machine import Pin\nbutton = Pin(14, Pin.IN, Pin.PULL_UP)\nled = Pin(26, Pin.OUT)\nwhile True:\n    led.value(not button.value())\n";
    const r = parseProjectId("mix-button-led")!;
    const { py, sim } = pySim(code, projectDevices(r), { watchdogMs: 400 });
    await runPy(sim, py, 0.5);
    expect(py.state()).toBe("running");
    expect(sim.outputs.pins[26] ?? 0).toBe(0);
    sim.inputs.pressed[0] = true;
    await runPy(sim, py, 0.1);
    expect(sim.outputs.pins[26]).toBe(1);
  });

  it("인터프리터를 쓸 수 없으면 fallback 동작으로 움직인다", () => {
    const r = parseProjectId("mix-button-led")!;
    const devices = projectDevices(r);
    const py = pyBehavior("print(1)", { spawn: () => null, fallback: projectBehavior(r) });
    const sim = new Simulator(devices, py, defaultInputs());
    sim.inputs.pressed[0] = true;
    run(sim, 0.5);
    expect(py.state()).toBe("fallback");
    expect(sim.outputs.pins[r.pins.get("led")!.pin]).toBe(1);
  });
});

describe("정적 파일", () => {
  it("public/blocklab/micropython/ 이 src/pysim 과 설치된 인터프리터에 맞는 최신이다 (아니면 node scripts/pysim-assets.mjs)", () => {
    expect(staleAssets()).toEqual([]);
  });
});

describe("자이로 센서 모듈", () => {
  const SETUP = "from machine import Pin, SoftI2C\nimport mpu6050\nimport time\ni2c = SoftI2C(scl=Pin(22), sda=Pin(21))\ngyro = mpu6050.MPU6050(i2c)\n";

  it("기울기를 바꾸면 어느 쪽이든 커지는 각도와 앞뒤 · 옆 값을 준다", async () => {
    const { py, sim } = pySim(`${SETUP}while True:\n    print(gyro.tilt(), gyro.pitch(), gyro.roll())\n    time.sleep(0.1)\n`, [{ kind: "gyro", part: 1 }]);
    await runPy(sim, py, 0.3);
    expect(sim.outputs.serial.at(-1)).toBe("0 0 0");
    sim.inputs.gyro[1] = { pitch: -50, roll: 0 };
    await runPy(sim, py, 0.3);
    expect(sim.outputs.serial.at(-1)).toBe("50 -50 0");
    sim.inputs.gyro[1] = { pitch: 0, roll: 70 };
    await runPy(sim, py, 0.3);
    expect(sim.outputs.serial.at(-1)).toBe("70 0 70");
  });

  it("도는 동안만 빠르기가 크고, 기운 채 멈추면 0 이다", async () => {
    const { py, sim } = pySim(`${SETUP}while True:\n    print(gyro.spin())\n    time.sleep(0.05)\n`, [{ kind: "gyro", part: 1 }]);
    for (let i = 0; i < 12; i++) { sim.inputs.gyro[1] = { pitch: i * 5, roll: 0 }; await runPy(sim, py, 0.05); }
    expect(Number(sim.outputs.serial.at(-1))).toBeGreaterThan(50);
    await runPy(sim, py, 0.5);
    expect(sim.outputs.serial.at(-1)).toBe("0");
  });

  it("센서가 배선에 없으면 실물처럼 OSError 로 멈춘다", async () => {
    const { py, sim } = pySim(`${SETUP}print(gyro.tilt())\n`);
    await runPy(sim, py, 0.3);
    expect(sim.outputs.serial.join("\n")).not.toMatch(/^\d+$/m);
    expect(py.error()?.message).toContain("OSError");
  });
});

it("OLED 게임 사각형을 낙하물, 대원, 점프와 벽돌 칸으로 읽는다", async () => {
  const { sim, py } = pySim(`import ssd1306, time
oled = ssd1306.SSD1306_I2C(128, 64, None)
oled.fill_rect(25, 12, 25, 12, 1)
oled.fill_rect(50, 48, 25, 12, 1)
oled.show()
time.sleep(1)
oled.fill(0)
oled.fill_rect(80, 48, 8, 8, 1)
oled.fill_rect(8, 24, 8, 12, 1)
oled.text('SCORE 3', 0, 0)
oled.show()
time.sleep(2)`);
  await runPy(sim, py, 0.5);
  expect(sim.outputs.oled?.[1]).toBe(". # . . .");
  expect(sim.outputs.oled?.[4]).toBe(". . @ . .");
  await runPy(sim, py, 1);
  expect(sim.outputs.oled).toEqual(["SCORE 3", "", " @", "", "__________#_____"]);
});
