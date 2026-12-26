import { describe, expect, it } from "vitest";
import { board } from "@/device/worldLinkTesting";
import { parseWorldLine, WORLD_LINK_STALE_MS } from "@/device/worldLink";
import { parseProjectId } from "../projects/recipe";
import { projectBehavior, projectDevices } from "../projects/sim";
import type { Device } from "../sim/circuit";
import { defaultInputs, Simulator } from "../sim/engine";
import { DeviceStateStore } from "./deviceState";
import { echoCm, servoAngleOf, servoSignalAngle } from "./events";
import { countRises, holdFor, MissionEngine, missionsFor, num, type Mission } from "./mission";
import { luxOf, RealDeviceAdapter } from "./realAdapter";
import { worldFor } from "./registry";
import { VirtualDeviceAdapter } from "./virtualAdapter";

const DOOR: Device[] = [{ kind: "ultrasonic", part: 0, trig: 13, echo: 12 }, { kind: "servo", part: 1, pin: 4 }, { kind: "oled", part: 2 }];
const line = (session: string, seq: number, items: string) => parseWorldLine(`1|${session}|${seq}|${seq * 100}|${items}`)!;

function real(devices: Device[]) {
  const store = new DeviceStateStore();
  const adapter = new RealDeviceAdapter(devices, store);
  const sim = new Simulator(devices, adapter.behavior, defaultInputs());
  return { store, adapter, sim };
}

describe("값 바꾸기", () => {
  it("서보 듀티를 수업 코드의 식대로 각도로 읽는다", () => {
    expect(servoAngleOf(1638)).toBe(0);
    expect(servoAngleOf(1638 + 90 * 36)).toBe(90);
    expect(servoAngleOf(1638 + 180 * 36)).toBe(180);
    expect(servoAngleOf(0)).toBe(0);
    expect(servoAngleOf(65535)).toBe(180);
    // 신호로 읽기: 같은 듀티라도 주기가 다르면 펄스 폭이 다르다. 서보가 알아듣지 못하는 신호는 각도가 아니다
    expect(servoSignalAngle(50, 1638 + 90 * 36)).toBe(90);
    // 60Hz 에서 같은 펄스 폭(1.49ms)을 내려면 듀티가 60/50 배다
    expect(servoSignalAngle(60, Math.round(((1638 + 90 * 36) * 60) / 50))).toBe(90);
    expect(servoSignalAngle(60, 1638 + 90 * 36)).toBe(67);
    expect(servoSignalAngle(50, 0)).toBeNull();
    expect(servoSignalAngle(1000, 32768)).toBeNull();
    expect(servoSignalAngle(50, 30000)).toBeNull();
  });
  it("메아리 시간을 거리로 읽는다 (못 들으면 999)", () => {
    expect(echoCm(870)).toBe(15);
    expect(echoCm(-1)).toBe(999);
  });
  it("빛 센서 값 → 밝기는 시뮬레이션 식의 거꾸로다", () => {
    for (const lux of [0.05, 0.3, 0.75, 1]) {
      const adc = 4095 - 4095 * (lux / (lux + 0.25)) * 1.25;
      expect(luxOf(adc, false)).toBeCloseTo(lux, 2);
    }
  });
});

describe("실제 보드 어댑터", () => {
  it("받은 출력은 거울을 거쳐 시뮬레이션 출력이 되고, 잰 값은 바깥 세상에 놓인다", () => {
    const { adapter, sim, store } = real(DOOR);
    adapter.begin("ab12cd");
    const events = adapter.accept(line("ab12cd", 1, "u12=1740;p4=50,8118;t=DOOR%20OPEN%0A30%20cm;o13=1"), 1000, sim.inputs);
    sim.step(0.016);
    expect(sim.inputs.distance[0]).toBe(30);
    expect(sim.outputs.servo[4]).toBe(180);
    expect(sim.outputs.oled).toEqual(["DOOR OPEN", "30 cm"]);
    // 서보 각도는 명령, 거리는 잰 값이라고 적혀 있다. Trig 의 짧은 신호는 이벤트로 내지 않는다
    expect(events.map((e) => [e.kind, e.nature, e.source])).toEqual([
      ["ultrasonic_distance", "measured", "real"], ["servo_angle", "commanded", "real"], ["display_text", "commanded", "real"],
    ]);
    expect(store.get("servo:4", "servo_angle")?.value).toBe(180);
  });

  it("다른 실행의 줄 · 이미 받은 차례의 줄 · 끝난 뒤의 줄은 버린다", () => {
    const { adapter, sim } = real(DOOR);
    adapter.begin("ab12cd");
    expect(adapter.accept(line("zz99zz", 1, "p4=50,8118"), 0, sim.inputs)).toEqual([]);
    adapter.accept(line("ab12cd", 5, "p4=50,1638"), 0, sim.inputs);
    expect(adapter.accept(line("ab12cd", 4, "p4=50,8118"), 0, sim.inputs)).toEqual([]);
    adapter.end();
    expect(adapter.accept(line("ab12cd", 6, "p4=50,8118"), 0, sim.inputs)).toEqual([]);
    sim.step(0.016);
    expect(sim.outputs.servo[4]).toBe(0);
  });

  it("빠진 줄을 센다", () => {
    const { adapter, sim } = real(DOOR);
    adapter.begin("ab12cd");
    adapter.accept(line("ab12cd", 1, ""), 0, sim.inputs);
    adapter.accept(line("ab12cd", 4, ""), 0, sim.inputs);
    expect(adapter.gaps).toBe(2);
    expect(adapter.lines).toBe(2);
  });

  it("새 실행의 첫 줄이 1 번이 아니면 앞의 줄이 빠진 것이다. 도중부터 듣는 실행은 세지 않는다", () => {
    const { adapter, sim } = real(DOOR);
    adapter.begin("ab12cd");
    adapter.accept(line("ab12cd", 5, ""), 0, sim.inputs);
    expect(adapter.gaps).toBe(4);
    adapter.begin("ef34gh", true);
    adapter.accept(line("ef34gh", 40, ""), 0, sim.inputs);
    adapter.accept(line("ef34gh", 42, ""), 0, sim.inputs);
    expect(adapter.gaps).toBe(1);
  });

  it("받은 줄인지 알려 준다 (다른 실행 · 지난 차례의 줄은 받지 않은 것이다)", () => {
    const { adapter, sim, store } = real(DOOR);
    adapter.begin("ab12cd");
    adapter.accept(line("zz99zz", 1, "p4=50,8118"), 500, sim.inputs);
    expect(adapter.took).toBe(false);
    // 받지 않은 줄은 「살아 있다」 는 표시도 아니다
    expect(store.stale(600, WORLD_LINK_STALE_MS)).toBe(true);
    adapter.accept(line("ab12cd", 1, ""), 700, sim.inputs);
    expect(adapter.took).toBe(true);
    adapter.accept(line("ab12cd", 1, ""), 800, sim.inputs);
    expect(adapter.took).toBe(false);
  });

  it("서보 신호를 끄면 지난 각도 명령을 다시 적용하지 않는다", () => {
    const devices: Device[] = [{ kind: "servo", part: 0, pin: 4 }, { kind: "led", part: 1, pin: 26, color: "#f00" }];
    const { adapter, sim } = real(devices);
    adapter.begin("ab12cd");
    adapter.accept(line("ab12cd", 1, "p4=50,8118"), 0, sim.inputs);
    sim.step(0.016);
    expect(sim.outputs.servo[4]).toBe(180);
    adapter.accept(line("ab12cd", 2, "p4=x"), 0, sim.inputs);
    // 명령이 사라진 핀을 알려 준다: 받는 쪽(bridge)이 시뮬레이션의 출력에서도 지운다 (지난 각도로 미션을 판정하지 않게)
    expect(adapter.dropped).toEqual([4]);
    sim.reset();
    // 다른 핀이 바뀌어 거울이 다시 적용돼도, 꺼진 서보의 180도는 돌아오지 않는다
    adapter.accept(line("ab12cd", 3, "o26=1"), 0, sim.inputs);
    sim.step(0.016);
    expect(sim.outputs.pins[26]).toBe(1);
    expect(sim.outputs.servo[4]).toBeUndefined();
  });

  it("서보 핀이라도 50Hz 언저리가 아니면 각도로 읽지 않는다 (받은 그대로 보여 준다)", () => {
    const { adapter, sim, store } = real(DOOR);
    adapter.begin("ab12cd");
    const events = adapter.accept(line("ab12cd", 1, "p4=1000,32768"), 0, sim.inputs);
    expect(events.map((e) => [e.kind, e.value])).toEqual([["pwm_output", 50]]);
    sim.step(0.016);
    expect(sim.outputs.servo[4]).toBeUndefined();
    expect(store.get("servo:4", "servo_angle")).toBeUndefined();
    // 50Hz 로 돌아오면 각도로 읽고, 표에는 한 줄만 남는다
    adapter.accept(line("ab12cd", 2, "p4=50,4878"), 0, sim.inputs);
    expect(store.list().map((e) => [e.latest.kind, e.latest.value])).toEqual([["servo_angle", 90]]);
    // 다시 서보가 알아듣지 못하는 신호가 되면 지난 각도 명령을 지운다 (다른 값이 와서 거울을 다시 적용해도 돌아오지 않는다)
    sim.step(0.016);
    expect(sim.outputs.servo[4]).toBe(90);
    adapter.accept(line("ab12cd", 3, "p4=1000,30000"), 0, sim.inputs);
    sim.reset();
    sim.step(0.016);
    expect(sim.outputs.servo[4]).toBeUndefined();
  });

  it("PWM 으로 울리던 부저 · 서보를 그냥 출력 핀으로 바꾸면 지난 소리 · 각도 명령이 남지 않는다", () => {
    const devices: Device[] = [{ kind: "buzzer", part: 0, pin: 5, active: false }, { kind: "servo", part: 1, pin: 4 }];
    const { adapter, sim } = real(devices);
    adapter.begin("ab12cd");
    adapter.accept(line("ab12cd", 1, "p5=440,32768;p4=50,4878"), 0, sim.inputs);
    sim.step(0.016);
    expect([sim.outputs.tone[5], sim.outputs.servo[4]]).toEqual([440, 90]);
    adapter.accept(line("ab12cd", 2, "o5=0;o4=0"), 0, sim.inputs);
    expect(adapter.dropped).toEqual([4]);
    sim.step(0.016);
    expect(sim.outputs.tone[5] ?? 0).toBe(0);
  });

  it("줄마다 값이 들었는지 · 앞에서 차례가 건너뛰었는지 알려 준다. 모드를 떠나면 잰 기록을 버린다", () => {
    const devices: Device[] = [{ kind: "pot", part: 2, pin: 34 }];
    const { adapter, sim } = real(devices);
    adapter.begin("ab12cd");
    adapter.accept(line("ab12cd", 1, "a34=2048"), 0, sim.inputs);
    expect([adapter.fresh, adapter.skipped]).toEqual([true, false]);
    // 살아 있다는 빈 줄 (차례는 이어진다)
    adapter.accept(line("ab12cd", 2, ""), 0, sim.inputs);
    expect([adapter.fresh, adapter.skipped]).toEqual([false, false]);
    // 사이의 줄을 놓쳤다
    adapter.accept(line("ab12cd", 6, ""), 0, sim.inputs);
    expect([adapter.fresh, adapter.skipped]).toEqual([false, true]);
    expect(adapter.measured.size).toBe(1);
    adapter.forget();
    expect([adapter.measured.size, adapter.values]).toEqual([0, 0]);
  });

  it("그 센서의 값을 실제로 받았을 때만 잰 것으로 친다", () => {
    const devices: Device[] = [{ kind: "pot", part: 2, pin: 34 }, { kind: "button", part: 3, pin: 14, activeLow: true }];
    const { adapter, sim } = real(devices);
    adapter.begin("ab12cd");
    // 가변저항 핀에 0 · 1 만 왔다: 돌린 정도를 잰 것이 아니다
    adapter.accept(line("ab12cd", 1, "i34=1;i14=0"), 0, sim.inputs);
    expect([...adapter.measured]).toEqual(["button-3"]);
    adapter.accept(line("ab12cd", 2, "a34=2048"), 0, sim.inputs);
    expect(adapter.measured.has("pot-2")).toBe(true);
  });

  it("값이 든 줄이 와야 값을 받은 것이다. 잰 적 없는 센서는 잰 것으로 치지 않는다", () => {
    const { adapter, sim } = real(DOOR);
    adapter.begin("ab12cd");
    adapter.accept(line("ab12cd", 1, ""), 0, sim.inputs);
    expect([adapter.took, adapter.values]).toEqual([true, 0]);
    const sensor = DOOR.find((d) => d.kind === "ultrasonic")!;
    // Trig · Echo 핀의 0 · 1 은 거리가 아니다
    adapter.accept(line("ab12cd", 2, `i${sensor.kind === "ultrasonic" ? sensor.echo : 0}=0`), 0, sim.inputs);
    expect(adapter.measured.has(`ultrasonic-${sensor.part}`)).toBe(false);
    adapter.accept(line("ab12cd", 3, `u${sensor.kind === "ultrasonic" ? sensor.echo : 0}=870`), 0, sim.inputs);
    expect(adapter.measured.has(`ultrasonic-${sensor.part}`)).toBe(true);
    expect(adapter.values).toBe(2);
    adapter.begin("ef34gh");
    expect([adapter.values, adapter.measured.size]).toEqual([0, 0]);
  });

  it("새 실행은 지난 값을 모두 버린다", () => {
    const { adapter, sim, store } = real(DOOR);
    adapter.begin("ab12cd");
    adapter.accept(line("ab12cd", 1, "p4=50,8118"), 0, sim.inputs);
    adapter.begin("ef34gh");
    sim.reset();
    sim.step(0.016);
    expect(sim.outputs.servo[4]).toBeUndefined();
    expect(store.list()).toEqual([]);
  });

  it("입력 장치마다 잰 값을 제자리에 놓는다", () => {
    const devices: Device[] = [
      { kind: "button", part: 0, pin: 14, activeLow: true }, { kind: "pot", part: 1, pin: 35 }, { kind: "photo", part: 2, pin: 34, brighterIsHigher: false },
      { kind: "dht", part: 3, pin: 27 }, { kind: "obstacle", part: 4, pin: 17 }, { kind: "pir", part: 5, pin: 23 }, { kind: "flame", part: 6, pin: 32 },
      { kind: "led", part: 7, pin: 26, color: "#f00" }, { kind: "buzzer", part: 8, pin: 25, active: false }, { kind: "touch", part: 9, pin: 4 },
    ];
    const { adapter, sim } = real(devices);
    adapter.begin("ab12cd");
    adapter.accept(line("ab12cd", 1, "i14=0;a35=2048;a34=500;h27=26,55;i17=0;i23=1;a32=3000;p26=1000,32768;p25=440,32768;c4=100"), 0, sim.inputs);
    sim.step(0.016);
    const i = sim.inputs;
    expect(i.pressed[0]).toBe(true);
    expect(i.knob[1]).toBeCloseTo(0.5, 2);
    expect(i.light).toBeGreaterThan(0.5);
    expect([i.temp, i.humidity]).toEqual([26, 55]);
    expect(i.obstacle[4]).toBe(true);
    expect(i.motion).toBe(true);
    expect(i.flame).toBe(true);
    expect(i.pressed[9]).toBe(true);
    expect(sim.outputs.pins[26]).toBeCloseTo(0.5, 2);
    expect(sim.outputs.tone[25]).toBe(440);
    adapter.accept(line("ab12cd", 2, "p25=x;i14=1"), 0, sim.inputs);
    sim.step(0.016);
    expect(sim.outputs.tone[25]).toBe(0);
    expect(i.pressed[0]).toBe(false);
  });
});

describe("보드 코드부터 월드의 문까지 (MicroPython)", () => {
  const CODE = [
    "from machine import Pin, PWM, time_pulse_us",
    "trig = Pin(13, Pin.OUT)",
    "echo = Pin(12, Pin.IN)",
    "servo = PWM(Pin(4))",
    "servo.freq(50)",
    "servo.duty_u16(1638)",
    "LIMIT = 15",
    "def loop_once():",
    "    t = time_pulse_us(echo, 1, 30000)",
    "    cm = 999 if t < 0 else t // 58",
    "    servo.duty_u16(1638 + 180 * 36 if cm < LIMIT else 1638)",
  ].join("\n");

  it("학생이 기준 거리를 바꾸면 문이 열리는 거리가 달라진다", async () => {
    const b = await board(CODE);
    const { adapter, sim } = real(DOOR);
    adapter.begin(b.session);
    const feed = (code: string) => { for (const l of b.py(code).lines) adapter.accept(l, 0, sim.inputs); sim.step(0.016); };
    b.py(CODE);
    // 30cm 앞: 기준이 15 면 닫혀 있다
    feed("_real_machine.__class__.echo_us = 30 * 58\nloop_once()\n_bw_tick(None)");
    expect(sim.inputs.distance[0]).toBe(30);
    expect(sim.outputs.servo[4]).toBe(0);
    // 학생이 기준을 50 으로 고쳤다: 같은 30cm 에서 열린다
    feed("LIMIT = 50\nloop_once()\n_bw_tick(None)");
    expect(sim.outputs.servo[4]).toBe(180);
    // 학생이 조건을 거꾸로 썼다(멀면 연다): 틀린 대로 보인다
    feed("def loop_once():\n    t = time_pulse_us(echo, 1, 30000)\n    servo.duty_u16(1638 + 180 * 36 if t // 58 > LIMIT else 1638)\nloop_once()\n_bw_tick(None)");
    expect(sim.outputs.servo[4]).toBe(0);
    feed("_real_machine.__class__.echo_us = 200 * 58\nloop_once()\n_bw_tick(None)");
    expect(sim.inputs.distance[0]).toBe(200);
    expect(sim.outputs.servo[4]).toBe(180);
  });
});

describe("가상 어댑터", () => {
  it("화면 속 보드의 상태를 같은 모양의 이벤트로 낸다 (바뀐 것만)", () => {
    const recipe = parseProjectId("mix-ultrasonic-servo")!;
    const devices = projectDevices(recipe);
    const sim = new Simulator(devices, projectBehavior(recipe), defaultInputs());
    const store = new DeviceStateStore();
    const v = new VirtualDeviceAdapter(devices, store);
    v.begin("virtual1");
    sim.inputs.distance[0] = 100;
    let events = [] as ReturnType<typeof v.observe>;
    for (let k = 0; k < 120; k++) { sim.step(1 / 60); events = events.concat(v.observe(sim, 1 / 60, k * 16)); }
    expect(events.every((e) => e.source === "virtual")).toBe(true);
    expect(store.get("ultrasonic:12", "ultrasonic_distance")).toMatchObject({ value: 100, nature: "measured" });
    const far = store.get("servo:4", "servo_angle")!.value;
    const before = events.length;
    sim.inputs.distance[0] = 5;
    for (let k = 0; k < 120; k++) { sim.step(1 / 60); events = events.concat(v.observe(sim, 1 / 60, 2000 + k * 16)); }
    expect(store.get("servo:4", "servo_angle")).toMatchObject({ nature: "commanded" });
    expect(store.get("servo:4", "servo_angle")!.value).not.toBe(far);
    // 거리 · 서보만 바뀌었다 (같은 값을 되풀이해 내지 않는다)
    expect(events.length - before).toBeLessThan(6);
  });
});

describe("상태 저장소", () => {
  it("값을 받지 못한 지 오래면 끊긴 것이다 — 그 값을 지금 값으로 보이지 않는다", () => {
    const { adapter, sim, store } = real(DOOR);
    expect(store.stale(0, WORLD_LINK_STALE_MS)).toBe(true);
    adapter.begin("ab12cd");
    adapter.accept(line("ab12cd", 1, "p4=50,8118"), 1000, sim.inputs);
    expect(store.stale(1500, WORLD_LINK_STALE_MS)).toBe(false);
    expect(store.stale(1000 + WORLD_LINK_STALE_MS + 1, WORLD_LINK_STALE_MS)).toBe(true);
    // 빈 줄(살아 있다는 표시)만 와도 이어진 것이다
    adapter.accept(line("ab12cd", 2, ""), 3000, sim.inputs);
    expect(store.stale(3100, WORLD_LINK_STALE_MS)).toBe(false);
  });
  it("한 핀의 출력 종류가 바뀌면 지난 종류의 줄은 지우고, 되돌아온 값도 기록한다", () => {
    const devices: Device[] = [{ kind: "led", part: 0, pin: 26, color: "#f00" }];
    const { adapter, sim, store } = real(devices);
    adapter.begin("ab12cd");
    adapter.accept(line("ab12cd", 1, "o26=1"), 1, sim.inputs);
    adapter.accept(line("ab12cd", 2, "p26=1000,32768"), 2, sim.inputs);
    expect(store.list().map((e) => e.latest.kind)).toEqual(["pwm_output"]);
    adapter.accept(line("ab12cd", 3, "o26=1"), 3, sim.inputs);
    expect(store.list().map((e) => [e.latest.kind, e.latest.value])).toEqual([["digital_output", 1]]);
    expect(store.recent().map((e) => e.kind)).toEqual(["digital_output", "pwm_output", "digital_output"]);
  });
  it("같은 값이 되풀이해 와도 기록은 바뀐 때만 남는다", () => {
    const { adapter, sim, store } = real(DOOR);
    adapter.begin("ab12cd");
    for (let k = 1; k <= 5; k++) adapter.accept(line("ab12cd", k, "p4=50,8118"), k, sim.inputs);
    adapter.accept(line("ab12cd", 6, "p4=50,1638"), 6, sim.inputs);
    expect(store.recent().map((e) => e.value)).toEqual([180, 0]);
  });
});

describe("미션 고르기", () => {
  it("꼭 있어야 하는 장치가 배선에 없는 미션은 목록에서 뺀다", () => {
    const m = (id: string, needs?: string[]): Mission => ({ id, title: "", goal: "", success: "", hints: [], explain: "", ...(needs ? { needs } : {}), check: () => ({ progress: 0 }) });
    const all = [m("a"), m("b", ["button", "pot"]), m("c", ["servo"])];
    expect(missionsFor(all, ["photo", "servo"]).map((x) => x.id)).toEqual(["a", "c"]);
    expect(missionsFor(all, ["photo", "servo", "button", "pot"]).map((x) => x.id)).toEqual(["a", "b", "c"]);
  });
});

describe("미션 엔진", () => {
  const missions: Mission[] = [
    {
      id: "hold", title: "", goal: "", success: "", hints: ["하나", "둘"], explain: "",
      check: (o, memo) => { const p = holdFor("h", memo, num(o.facts, "x") > 1, o.dt, 1); return { progress: p, done: p >= 1 }; },
    },
    {
      id: "count", title: "", goal: "", success: "", hints: [], explain: "",
      check: (o, memo) => {
        const n = countRises("r", memo, o.facts.on === true);
        return { progress: n / 3, done: n >= 3, ...(o.facts.bad === true ? { failed: "부딪혔어요" } : {}) };
      },
    },
  ];
  const tick = (e: MissionEngine, facts: Record<string, number | boolean>, running = true) => e.tick({ dt: 0.5, facts, inputs: null, outputs: null, running });

  it("조건이 이어져야 성공이고, 끊기면 처음부터다", () => {
    const e = new MissionEngine(missions);
    tick(e, { x: 2 });
    tick(e, { x: 0 });
    expect(e.state.progress).toBe(0);
    tick(e, { x: 2 });
    tick(e, { x: 2 });
    expect(e.state.status).toBe("done");
    expect(e.state.cleared).toEqual(["hold"]);
  });

  it("멈춰 있는 동안은 판정하지 않는다", () => {
    const e = new MissionEngine(missions);
    tick(e, { x: 2 }, false);
    tick(e, { x: 2 }, false);
    expect(e.state.status).toBe("idle");
  });

  it("실패하면 이유를 남기고, 다시 도전하면 처음부터 센다. 힌트는 하나씩 연다", () => {
    const e = new MissionEngine(missions);
    e.select(1);
    tick(e, { on: true });
    tick(e, { on: false });
    tick(e, { on: true, bad: true });
    expect(e.state).toMatchObject({ status: "failed", failed: "부딪혔어요" });
    e.retry();
    expect(e.state).toMatchObject({ status: "idle", progress: 0, attempts: 1 });
    // 새로 시작한 뒤 첫 두 화면은 판정하지 않는다 (장면이 지난 판의 기록을 0 으로 돌릴 틈)
    tick(e, { on: true, bad: true }); tick(e, { on: true, bad: true });
    expect(e.state.status).toBe("idle");
    for (const on of [false, true, false, true, false, true]) tick(e, { on });
    expect(e.state.status).toBe("done");
    const h = new MissionEngine(missions);
    h.hint(); h.hint(); h.hint();
    expect(h.state.hints).toBe(2);
  });

  it("다음 미션은 지금 미션을 끝냈을 때만, 한 번에 한 칸만 간다 (단추를 두 번 눌러도)", () => {
    const e = new MissionEngine([...missions, { ...missions[0], id: "third" }]);
    e.next();
    expect(e.state.index).toBe(0);
    tick(e, { x: 2 }); tick(e, { x: 2 });
    expect(e.state.status).toBe("done");
    e.next(); e.next();
    expect(e.state.index).toBe(1);
  });

  it("실행을 다시 시작해도 성공은 남고, 모드를 바꾸면 처음부터 판정한다 (끝낸 기록은 남는다)", () => {
    const e = new MissionEngine(missions);
    e.hint();
    tick(e, { x: 2 }); tick(e, { x: 2 });
    e.restart();
    expect(e.state.status).toBe("done");
    e.restart(true);
    expect(e.state).toMatchObject({ status: "idle", progress: 0, hints: 1, cleared: ["hold"] });
    // 다시 판정해도 조건이 이어져야 성공이다 (첫 두 화면은 건너뛴다)
    tick(e, { x: 2 }); tick(e, { x: 2 });
    expect(e.state.status).toBe("idle");
    tick(e, { x: 2 });
    expect(e.state.status).toBe("active");
  });

  it("횟수 세기: 처음부터 참인 것은 「바뀐 것」 으로 세지 않는다", () => {
    const memo: Record<string, unknown> = {};
    expect(countRises("k", memo, true)).toBe(0);
    expect(countRises("k", memo, false)).toBe(0);
    expect(countRises("k", memo, true)).toBe(1);
    expect(countRises("k", memo, true)).toBe(1);
  });
});

describe("등록부", () => {
  it("챕터 · 자율 프로젝트를 월드에 잇는다", () => {
    expect(worldFor("01-led")).toBe("lighthouse");
    expect(worldFor("10-auto-door")).toBe("store-door");
    expect(worldFor("49-auto-blind")).toBe("classroom-blind");
    expect(worldFor("mix-ultrasonic-servo")).toBe("parking-gate");
    expect(worldFor("mix-flame-buzzer-servo")).toBe("fire-alarm");
    expect(worldFor("mix-button-led")).toBeNull();
    expect(worldFor("02-breathing-led")).toBe("02-breathing-led");
    expect(worldFor("mix-nope")).toBeNull();
  });

  it("이야기가 맞는 조합에만 잇는다 (관련 없는 장면은 붙이지 않는다)", () => {
    // 밝기에 따라 가리개를 움직인다 → 블라인드 (차단기가 아니다)
    expect(worldFor("mix-light-servo")).toBe("classroom-blind");
    // 차를 알아채거나 사람이 눌러 막대를 올린다 → 주차 차단기
    for (const id of ["mix-obstacle-servo", "mix-button-servo", "mix-rfid-servo", "mix-touch-servo", "mix-ultrasonic-led-servo"]) expect(worldFor(id), id).toBe("parking-gate");
    // 흙 · 물 · 온습도 · 소리 · 기울기 · 손잡이로 서보를 움직이는 것은 차단기 이야기가 아니다
    for (const id of ["mix-soil-servo", "mix-water-servo", "mix-dht-servo", "mix-sound-servo", "mix-tilt-servo", "mix-knob-servo", "mix-pir-servo"]) expect(worldFor(id), id).toBeNull();
    // 불꽃 센서는 무엇을 울리든 불을 알리는 이야기다
    for (const id of ["mix-flame-led", "mix-flame-relay", "mix-dht-flame-buzzer-and"]) expect(worldFor(id), id).toBe("fire-alarm");
    // 서보가 없는 초음파 조합은 문 · 차단기가 아니다
    expect(worldFor("mix-ultrasonic-buzzer")).toBeNull();
  });
});
