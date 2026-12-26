import type { WireItem, WireLine } from "@/device/worldLink";
import type { Device } from "../sim/circuit";
import { tiltAngle, type Behavior, type Inputs } from "../sim/engine";
import type { DeviceStateStore } from "./deviceState";
import { deviceId, echoCm, NATURE_OF, servoSignalAngle, UNIT_OF, WORLD_PROTOCOL, type WorldEvent, type WorldEventKind } from "./events";

/*
 * 실제 보드 어댑터: 보드가 보낸 줄(핀 · PWM · ADC 의 값)을 배선(어느 핀에 어느 부품)과 맞춰
 *   ① 이벤트로 바꿔 상태 저장소에 넣고 (디버깅 패널 · 기록)
 *   ② 출력은 「거울」 에 적고 (월드의 문 · 불빛이 그대로 따라 움직인다)
 *   ③ 잰 값은 바깥 세상(inputs)에 적는다 (월드의 사람 · 해가 실물 센서를 따라 놓인다)
 * 조건문이 없다 — 받은 값을 옮길 뿐이다. 학생 코드가 틀리면 틀린 대로 보인다.
 * 서보 각도는 PWM 듀티에서 셈한 「명령한 각도」 다. 서보 축이 실제로 몇 도인지는 보드도 모른다.
 */

/** 불꽃 센서 값이 이 이상이면 불꽃이 보이는 것으로 그린다 (센서의 평소 값은 수백, 불꽃 앞에서는 수천) */
export const FLAME_SEEN = 1500;
/** 터치 패드 값이 이 아래면 손을 댄 것으로 그린다 (평소 약 600, 손을 대면 약 100) */
export const TOUCH_SEEN = 300;

type Mirror = {
  pins: Record<number, number>;
  servo: Record<number, number>;
  tone: Record<number, number>;
  oled: string[] | null;
  version: number;
};

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

/** 빛 센서 값(0~4095) → 주변 밝기 0~1 (engine.ts 의 전압 나누기 식을 거꾸로) */
export function luxOf(adc: number, brighterIsHigher: boolean): number {
  const v = brighterIsHigher ? adc : 4095 - adc;
  const x = Math.min(0.999, Math.max(0, v / (4095 * 1.25)));
  return clamp01((0.25 * x) / (1 - x));
}

export class RealDeviceAdapter {
  private mirror: Mirror = { pins: {}, servo: {}, tone: {}, oled: null, version: 0 };
  private byPin = new Map<number, Device[]>();
  private lastSeq = 0;
  /** 도중부터 듣는 실행: 첫 줄의 차례 번호가 1 이 아니어도 빠진 줄로 세지 않는다 */
  private resumed = false;
  /** 방금 accept 한 줄을 받았는지 (다른 세션 · 지난 차례면 false) */
  took = false;
  /** 방금 받은 줄에 값이 들어 있었다 (살아 있다는 빈 줄이 아니다) */
  fresh = false;
  /** 방금 받은 줄 앞에서 차례가 건너뛰었다 (그 사이의 줄을 놓쳤다 — 지난 값이 지금 값인지 알 수 없다) */
  skipped = false;
  session: string | null = null;
  /** 빠진 줄 수 (차례 번호가 건너뛰었다) */
  gaps = 0;
  /** 받은 줄 수 */
  lines = 0;
  /** 이 실행에서 받은 값(항목) 수. 값 없이 살아 있다는 줄만 온 동안에는 0 이다 */
  values = 0;
  /** 이 실행에서 실물 값이 한 번이라도 온 입력 장치 (`종류-부품 번호`). 여기에 없는 센서의 값은 잰 값이 아니라 처음 값이다 */
  readonly measured = new Set<string>();
  /** 방금 받은 줄에서 명령이 사라진 서보 핀 (신호가 꺼졌다 · 서보 신호가 아니게 됐다 · 그냥 출력 핀이 됐다). 받는 쪽이 시뮬레이션의 출력에서도 지운다 */
  readonly dropped: number[] = [];

  readonly devices: Device[];
  readonly store: DeviceStateStore;

  constructor(devices: Device[], store: DeviceStateStore) {
    this.devices = devices;
    this.store = store;
    const add = (pin: number | undefined, d: Device) => {
      if (pin === undefined) return;
      const list = this.byPin.get(pin) ?? [];
      list.push(d);
      this.byPin.set(pin, list);
    };
    for (const d of devices) {
      if ("pin" in d) add(d.pin, d);
      if (d.kind === "rgb") { add(d.r, d); add(d.g, d); add(d.b, d); }
      if (d.kind === "ultrasonic") { add(d.trig, d); add(d.echo, d); }
      if (d.kind === "joystick") { add(d.x, d); add(d.y, d); add(d.b, d); }
      if (d.kind === "fan") { add(d.inP, d); add(d.inM, d); }
    }
  }

  /** 새 실행: 지난 실행의 값을 모두 버린다. resumed — 이미 돌던 실행을 도중부터 듣는다 */
  begin(session: string, resumed = false) {
    this.session = session;
    this.resumed = resumed;
    this.took = false;
    this.lastSeq = 0;
    this.gaps = 0;
    this.lines = 0;
    this.values = 0;
    this.measured.clear();
    this.dropped.length = 0;
    this.mirror = { pins: {}, servo: {}, tone: {}, oled: null, version: this.mirror.version + 1 };
    this.store.clear();
  }

  /** 실행이 끝났다: 그 뒤에 늦게 온 줄은 받지 않는다. 거울(마지막으로 본 출력)은 그대로 둔다 — 보드의 핀도 그대로다 */
  end() { this.session = null; }

  /** 모드를 떠났다 돌아왔다: 입력이 처음 값으로 새로 지어졌으므로 「잰 것」 의 기록도 버린다 (처음 값이 잰 값처럼 보이지 않게) */
  forget() {
    this.measured.clear();
    this.values = 0;
  }

  /** 줄 하나를 받는다. 다른 세션의 줄 · 이미 받은 차례의 줄은 버린다 */
  accept(line: WireLine, now: number, inputs: Inputs | null): WorldEvent[] {
    this.took = false;
    if (!this.session || line.session !== this.session || line.seq <= this.lastSeq) return [];
    this.took = true;
    // 새 실행의 차례는 1 부터다: 첫 줄이 5 번이면 앞의 넷이 빠진 것 (도중부터 듣기 시작한 실행은 세지 않는다)
    this.skipped = (this.lastSeq > 0 || !this.resumed) && line.seq - this.lastSeq > 1;
    this.fresh = line.items.length > 0;
    if (this.lastSeq || !this.resumed) this.gaps += line.seq - this.lastSeq - 1;
    this.lastSeq = line.seq;
    this.lines += 1;
    this.store.touch(now);
    const out: WorldEvent[] = [];
    const emit = (kind: WorldEventKind, module: string, pin: number | null, value: WorldEvent["value"], unit?: string, extra?: WorldEvent["extra"]) => {
      const e: WorldEvent = {
        v: WORLD_PROTOCOL, session: line.session, seq: line.seq, kind, device: deviceId(module, pin), module, pin, value,
        unit: unit ?? UNIT_OF[kind] ?? "", at: now, boardMs: line.boardMs, source: "real", nature: NATURE_OF[kind], ...(extra ? { extra } : {}),
      };
      this.store.push(e);
      out.push(e);
    };
    this.dropped.length = 0;
    for (const item of line.items) this.apply(item, inputs, emit);
    this.values += line.items.length;
    if (line.items.length) this.mirror.version += 1;
    return out;
  }

  private apply(item: WireItem, inputs: Inputs | null, emit: (kind: WorldEventKind, module: string, pin: number | null, value: WorldEvent["value"], unit?: string, extra?: WorldEvent["extra"]) => void) {
    const m = this.mirror;
    if (item.k === "t") { m.oled = item.text.split("\n"); emit("display_text", "oled", null, item.text); return; }
    if (item.k === "g") {
      const d = this.devices.find((x) => x.kind === "gyro");
      const t = { pitch: item.pitch, roll: item.roll };
      if (inputs && d) { inputs.gyro[d.part] = t; this.measured.add(`gyro-${d.part}`); }
      emit("tilt_angle", "gyro", null, tiltAngle(t), undefined, t);
      return;
    }
    const at = this.byPin.get(item.pin) ?? [];
    const first = at[0];
    // 실물 값을 제자리에 놓은 입력 장치를 적어 둔다 (센서 칸이 「잰 값」 과 「아직 재지 않은 처음 값」 을 가린다).
    // 그 장치의 값을 실제로 고친 갈래에서만 적는다 — 가변저항 핀에 0 · 1 만 왔다면 잰 것이 아니다
    const seen = (d: Device) => { this.measured.add(`${d.kind}-${"part" in d ? d.part : 0}`); };
    /** 이 핀의 서보 명령을 지운다 */
    const dropServo = (pin: number) => { if (pin in m.servo) { delete m.servo[pin]; this.dropped.push(pin); } };
    switch (item.k) {
      case "o": {
        // 초음파의 Trig 는 아주 짧게 켜졌다 꺼지는 신호라 보여 줄 값이 아니다
        if (first?.kind === "ultrasonic") return;
        m.pins[item.pin] = item.value;
        // PWM 을 끄고 그냥 출력 핀으로 다시 만든 핀: 지난 소리 · 서보 명령이 남지 않게 지운다
        if (item.pin in m.tone) m.tone[item.pin] = 0;
        dropServo(item.pin);
        emit("digital_output", first?.kind ?? "pin", item.pin, item.value);
        return;
      }
      case "i": {
        if (first?.kind === "ultrasonic") return;
        if (inputs) for (const d of at) {
          if (d.kind === "button") inputs.pressed[d.part] = d.activeLow ? item.value === 0 : item.value === 1;
          else if (d.kind === "tilt") inputs.tilted[d.part] = item.value !== (d.activeLow ? 0 : 1);
          else if (d.kind === "pir") inputs.motion = item.value === 1;
          else if (d.kind === "flame") inputs.flame = item.value === 0;
          else if (d.kind === "obstacle") inputs.obstacle[d.part] = item.value === 0;
          else if (d.kind === "sound") inputs.sound = item.value;
          else if (d.kind === "joystick" && d.b === item.pin) inputs.joy[d.part] = { ...(inputs.joy[d.part] ?? { x: 0, y: 0, pressed: false }), pressed: item.value === 0 };
          else continue;
          seen(d);
        }
        emit("digital_input", first?.kind ?? "pin", item.pin, item.value);
        return;
      }
      case "p": {
        if ("off" in item) {
          m.pins[item.pin] = 0;
          m.tone[item.pin] = 0;
          // 서보 신호가 꺼졌다: 각도 명령이 없어진 것이다 (장면의 서보는 쉬는 자리로 돌아가고, 미션은 지난 명령으로 판정하지 않는다)
          dropServo(item.pin);
          emit("pwm_output", first?.kind ?? "pin", item.pin, 0, "%", { state: "off" });
          return;
        }
        const angle = first?.kind === "servo" ? servoSignalAngle(item.freq, item.duty) : null;
        if (first?.kind === "servo" && angle === null) {
          // 서보가 알아듣는 신호가 아니다 (주기가 50Hz 근처가 아니거나 펄스 폭이 벗어났다): 각도로 읽지 않고 받은 그대로 보여 준다.
          // 지난 각도 명령도 지운다 — 장면의 서보는 쉬는 자리로 돌아간다 (실물도 제대로 돌지 않는다)
          dropServo(item.pin);
          emit("pwm_output", "servo", item.pin, Math.round((item.duty / 65535) * 100), "%", { duty: item.duty, freq: item.freq, state: "not-servo" });
        } else if (first?.kind === "servo" && angle !== null) {
          m.servo[item.pin] = angle;
          emit("servo_angle", "servo", item.pin, angle, undefined, { duty: item.duty, freq: item.freq });
        } else if (first?.kind === "buzzer") {
          const hz = item.duty > 0 ? item.freq : 0;
          m.tone[item.pin] = hz;
          // 켜고 끄기로 울리던 부저를 PWM 으로 바꿨다: 지난 핀 값(켜짐)이 남지 않게 내린다
          if (item.pin in m.pins) m.pins[item.pin] = 0;
          emit("buzzer", "buzzer", item.pin, hz, undefined, { duty: item.duty });
        } else {
          m.pins[item.pin] = item.duty / 65535;
          emit("pwm_output", first?.kind ?? "pin", item.pin, Math.round((item.duty / 65535) * 100), "%", { duty: item.duty, freq: item.freq });
        }
        return;
      }
      case "a": {
        if (inputs) for (const d of at) {
          if (d.kind === "pot") inputs.knob[d.part] = clamp01(item.value / 4095);
          else if (d.kind === "photo") { inputs.light = luxOf(item.value, d.brighterIsHigher); inputs.covered[d.part] = false; }
          else if (d.kind === "sound") inputs.sound = clamp01((item.value - 180) / 3600);
          else if (d.kind === "flame") inputs.flame = item.value >= FLAME_SEEN;
          else if (d.kind === "soil") inputs.soil = clamp01((item.value - 300) / 3300);
          else if (d.kind === "water") inputs.water = clamp01(item.value / 3600);
          else if (d.kind === "joystick") {
            const j = inputs.joy[d.part] ?? { x: 0, y: 0, pressed: false };
            const v = Math.max(-1, Math.min(1, (item.value - 2048) / 2047));
            const axis = d.x === item.pin ? "x" : "y";
            inputs.joy[d.part] = { ...j, [axis]: v };
            // 축마다 따로 적는다: 코드가 X 만 읽으면 Y 는 잰 적이 없는 처음 값이다 (주행 월드가 가린다)
            this.measured.add(`joystick-${d.part}:${axis}`);
          }
          else continue;
          seen(d);
        }
        emit("analog_input", first?.kind ?? "pin", item.pin, item.value);
        return;
      }
      case "c": {
        if (inputs) for (const d of at) if (d.kind === "touch") { inputs.pressed[d.part] = item.value < TOUCH_SEEN; seen(d); }
        emit("analog_input", "touch", item.pin, item.value);
        return;
      }
      case "u": {
        const cm = echoCm(item.us);
        if (inputs) for (const d of at) if (d.kind === "ultrasonic") { inputs.distance[d.part] = Math.min(cm, 400); seen(d); }
        emit("ultrasonic_distance", "ultrasonic", item.pin, cm, undefined, { us: item.us });
        return;
      }
      case "h": {
        if (inputs) { inputs.temp = item.temp; inputs.humidity = item.humidity; for (const d of at) if (d.kind === "dht") seen(d); }
        emit("temperature", "dht", item.pin, item.temp);
        emit("humidity", "dht", item.pin, item.humidity);
        return;
      }
      case "n":
        emit("rgb_color", "neopixel", item.pin, item.rgb);
        return;
    }
  }

  /**
   * 거울 동작: 받은 출력 값을 시뮬레이션의 출력에 그대로 옮긴다 (조건 없음).
   * 시뮬레이션을 새로 시작했거나(상태가 비었다) 새 값이 왔을 때만 쓴다.
   */
  readonly behavior: Behavior = (b) => {
    const m = this.mirror;
    if (b.state.mirrored === m.version) return;
    b.state.mirrored = m.version;
    for (const pin in m.pins) { const v = m.pins[pin]; if (v === 0 || v === 1) b.write(Number(pin), v); else b.pwm(Number(pin), v); }
    for (const pin in m.servo) b.servo(Number(pin), m.servo[pin]);
    for (const pin in m.tone) b.tone(Number(pin), m.tone[pin]);
    if (m.oled) b.oled(m.oled);
  };
}
