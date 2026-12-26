import type { Device } from "../sim/circuit";
import { soilAdc, tiltAngle, waterAdc, type Simulator } from "../sim/engine";
import type { DeviceStateStore } from "./deviceState";
import { deviceId, NATURE_OF, UNIT_OF, WORLD_PROTOCOL, type WorldEvent, type WorldEventKind } from "./events";

/*
 * 가상 어댑터: 화면 속 보드(시뮬레이션)의 장치 상태를 관찰해, 실제 보드가 보내는 것과 같은 모양의 이벤트로 낸다.
 * 완성 예시 · 내 코드(가상) 모드에서 쓴다. 디버깅 패널 · 기록은 어느 모드든 같은 것을 본다.
 * 값은 시뮬레이션의 지금 상태에서 그대로 읽는다 (센서 흔들림은 빼고) — 코드를 읽어 추측하지 않는다.
 */

type Sample = { kind: WorldEventKind; module: string; pin: number | null; value: WorldEvent["value"]; unit?: string };

/** ADC 값을 step 단위로 다듬는다 (0~4095 를 벗어나지 않게) */
const round = (v: number, step = 1) => Math.max(0, Math.min(4095, Math.round(v / step) * step));
const PIN_OUTPUT = new Set<WorldEventKind>(["digital_output", "pwm_output", "servo_angle", "buzzer"]);

/** 시뮬레이션의 지금 상태를 장치마다 읽는다 */
export function observeSim(sim: Simulator, devices: readonly Device[]): Sample[] {
  const i = sim.inputs, o = sim.outputs, out: Sample[] = [];
  const pinOut = (module: string, pin: number | undefined) => {
    if (pin === undefined) return;
    const v = o.pins[pin] ?? 0;
    if (v === 0 || v === 1) out.push({ kind: "digital_output", module, pin, value: v });
    else out.push({ kind: "pwm_output", module, pin, value: Math.round(v * 100), unit: "%" });
  };
  for (const d of devices) {
    switch (d.kind) {
      case "led": case "relay": pinOut(d.kind, d.pin); break;
      case "rgb": pinOut("rgb", d.r); pinOut("rgb", d.g); pinOut("rgb", d.b); break;
      case "fan": pinOut("fan", d.inP); pinOut("fan", d.inM); break;
      case "buzzer":
        if (o.tone[d.pin] !== undefined) out.push({ kind: "buzzer", module: "buzzer", pin: d.pin, value: o.tone[d.pin] });
        else pinOut("buzzer", d.pin);
        break;
      case "servo":
        if (o.servo[d.pin] !== undefined) out.push({ kind: "servo_angle", module: "servo", pin: d.pin, value: Math.round(o.servo[d.pin]) });
        break;
      case "oled":
        if (o.oled) out.push({ kind: "display_text", module: "oled", pin: null, value: o.oled.join("\n") });
        break;
      case "button": out.push({ kind: "digital_input", module: "button", pin: d.pin, value: i.pressed[d.part] ? (d.activeLow ? 0 : 1) : d.activeLow ? 1 : 0 }); break;
      case "tilt": out.push({ kind: "digital_input", module: "tilt", pin: d.pin, value: !i.tilted[d.part] ? (d.activeLow ? 0 : 1) : d.activeLow ? 1 : 0 }); break;
      case "gyro": out.push({ kind: "tilt_angle", module: "gyro", pin: null, value: tiltAngle(i.gyro[d.part] ?? { pitch: 0, roll: 0 }) }); break;
      case "pir": out.push({ kind: "digital_input", module: "pir", pin: d.pin, value: i.motion ? 1 : 0 }); break;
      case "obstacle": out.push({ kind: "digital_input", module: "obstacle", pin: d.pin, value: i.obstacle[d.part] ? 0 : 1 }); break;
      case "touch": out.push({ kind: "analog_input", module: "touch", pin: d.pin, value: i.pressed[d.part] ? 100 : 600 }); break;
      case "pot": out.push({ kind: "analog_input", module: "pot", pin: d.pin, value: round((i.knob[d.part] ?? 0.5) * 4095, 20) }); break;
      case "photo": {
        const lux = i.covered[d.part] ? 0.04 : i.light, v = 4095 * (lux / (lux + 0.25)) * 1.25;
        out.push({ kind: "analog_input", module: "photo", pin: d.pin, value: round(Math.max(0, Math.min(4095, d.brighterIsHigher ? v : 4095 - v)), 20) });
        break;
      }
      case "sound": out.push({ kind: "analog_input", module: "sound", pin: d.pin, value: round(180 + i.sound * 3600, 20) }); break;
      case "flame": out.push({ kind: "analog_input", module: "flame", pin: d.pin, value: i.flame ? 3600 : 300 }); break;
      case "soil": out.push({ kind: "analog_input", module: "soil", pin: d.pin, value: round(soilAdc(i.soil), 20) }); break;
      case "water": out.push({ kind: "analog_input", module: "water", pin: d.pin, value: round(waterAdc(i.water), 20) }); break;
      case "ultrasonic": out.push({ kind: "ultrasonic_distance", module: "ultrasonic", pin: d.echo ?? null, value: Math.round(i.distance[d.part] ?? 40) }); break;
      case "dht":
        out.push({ kind: "temperature", module: "dht", pin: d.pin, value: Math.round(i.temp) });
        out.push({ kind: "humidity", module: "dht", pin: d.pin, value: Math.round(i.humidity) });
        break;
      default: break;
    }
  }
  return out;
}

export class VirtualDeviceAdapter {
  private last = new Map<string, string>();
  private seq = 0;
  private wait = 0;
  session = "virtual";

  readonly devices: readonly Device[];
  readonly store: DeviceStateStore;

  constructor(devices: readonly Device[], store: DeviceStateStore) {
    this.devices = devices;
    this.store = store;
  }

  /** 새 실행 */
  begin(session: string) {
    this.session = session;
    this.seq = 0;
    this.wait = 0;
    this.last.clear();
    this.store.clear();
  }

  /** 한 화면만큼 관찰한다 (0.1초에 한 번만 실제로 본다). 바뀐 것만 이벤트로 낸다 */
  observe(sim: Simulator, dt: number, now: number): WorldEvent[] {
    this.wait -= dt;
    if (this.wait > 0) return [];
    this.wait = 0.1;
    this.store.touch(now);
    const out: WorldEvent[] = [];
    for (const s of observeSim(sim, this.devices)) {
      // 한 핀의 출력은 종류까지 견준다: 켜기 → 밝기 조절 → 다시 켜기로 돌아왔을 때 「그대로」 로 보고 빠뜨리지 않게
      const device = deviceId(s.module, s.pin), isOut = PIN_OUTPUT.has(s.kind);
      const key = isOut ? `${device}|out` : `${device}|${s.kind}`, text = isOut ? `${s.kind}:${String(s.value)}` : String(s.value);
      if (this.last.get(key) === text) continue;
      this.last.set(key, text);
      const e: WorldEvent = {
        v: WORLD_PROTOCOL, session: this.session, seq: ++this.seq, kind: s.kind, device, module: s.module, pin: s.pin, value: s.value,
        unit: s.unit ?? UNIT_OF[s.kind] ?? "", at: now, source: "virtual", nature: NATURE_OF[s.kind],
      };
      this.store.push(e);
      out.push(e);
    }
    return out;
  }
}
