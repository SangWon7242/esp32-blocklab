import type { Part3D, Pt, Scene3D } from "../wiring3d";

/*
 * 배선 장면을 「회로」로 읽는다: 어느 부품의 어느 다리가 보드의 몇 번 핀(GPIO)에 이어졌는지.
 * 시뮬레이션(부품을 누르면 LED 가 켜지는 등)이 학생 코드와 같은 핀 번호로 말할 수 있게 한다.
 *
 * 잇는 규칙 (실물과 같다)
 *   - 브레드보드: 같은 열의 다섯 칸(가운데 홈의 같은 쪽)은 속에서 이어져 있다. + − 줄은 옆으로 길게 이어져 있다
 *   - 선: 두 끝을 잇는다.  보드 핀 · 모듈 핀 · 서보 플러그 구멍: 그 자리의 점
 *   - 저항: 「구리 그물」 에서는 끊고(양쪽이 다른 전기), 「신호 그물」 에서는 잇는다(LED 를 켜는 핀을 찾을 때 저항을 건너간다)
 */

export type PinKind = { kind: "gpio"; n: number } | { kind: "gnd" } | { kind: "v33" } | { kind: "v5" } | { kind: "other" };

/**
 * 보드 핀 이름 → 종류. Plus: "io13" · "io13 S" · "io13 V" · "I2C SDA" · "SCL" … DevKit: "D13" · "VP" · "RX2" …
 * 확장 보드: "P13 S" · "P13 V" · "SVP S" · "D21" · "VCC" (V 줄 · I2C VCC 는 점퍼 전압이지만 전원이라 v5 로 본다)
 */
export function pinKind(label: string): PinKind {
  const l = label.trim();
  if (/GND|\bG$/.test(l)) return { kind: "gnd" };
  if (/3V3/.test(l)) return { kind: "v33" };
  if (/5V|VIN|VCC|\bV$/.test(l)) return { kind: "v5" };
  if (/SDA/.test(l)) return { kind: "gpio", n: 21 };
  if (/SCL/.test(l)) return { kind: "gpio", n: 22 };
  const alias: Record<string, number> = { VP: 36, VN: 39, SVP: 36, SVN: 39, RX2: 16, TX2: 17, RX0: 3, TX0: 1, RX: 3, TX: 1 };
  const word = l.split(/[\s(]/)[0];
  if (word in alias) return { kind: "gpio", n: alias[word] };
  const m = /^(?:io|D|P)(\d+)/.exec(l);
  if (m) return { kind: "gpio", n: Number(m[1]) };
  return { kind: "other" };
}

const key = (p: Pt) => `${Math.round(p.x)}:${Math.round(p.y)}`;

/**
 * DIP 칩 다리 자리 (1번부터 차례로). 배선 키트 dip() 와 같은 꼴, 다리 사이는 16px (브레드보드 한 칸):
 *   반달 홈 왼쪽   1번 ~ n/2 번은 아래 칸(r.y) 왼→오, 그다음은 위 칸(l.y) 오→왼
 *   flip(홈 오른쪽) 1번 ~ n/2 번은 위 칸(l.y) 오→왼, 그다음은 아래 칸(r.y) 왼→오
 */
export function dipPins(p: Extract<Part3D, { type: "dip" }>): Pt[] {
  const half = Math.round((p.r.x - p.l.x) / 16) + 1;
  const step = half > 1 ? (p.r.x - p.l.x) / (half - 1) : 0;
  const x = (k: number) => p.l.x + k * step;
  const out: Pt[] = [];
  if (p.flip) {
    for (let k = half - 1; k >= 0; k--) out.push({ x: x(k), y: p.l.y });
    for (let k = 0; k < half; k++) out.push({ x: x(k), y: p.r.y });
  } else {
    for (let k = 0; k < half; k++) out.push({ x: x(k), y: p.r.y });
    for (let k = half - 1; k >= 0; k--) out.push({ x: x(k), y: p.l.y });
  }
  return out;
}

/** 74HC595 다리 번호 (1번부터): Q0 15 · Q1~Q7 1~7 · GND 8 · DS 14 · SHCP 11 · STCP 12 · VCC 16 */
export const SR595_PIN = { Q: [15, 1, 2, 3, 4, 5, 6, 7], GND: 8, MR: 10, SHCP: 11, STCP: 12, OE: 13, DS: 14, VCC: 16 } as const;
export const is595 = (p: Part3D): p is Extract<Part3D, { type: "dip" }> => p.type === "dip" && /595/.test(p.label) && Math.round((p.r.x - p.l.x) / 16) === 7;
/**
 * 74HC595 출력(Q0~Q7)에 붙인 LED 를 보드 핀처럼 다루려고 붙이는 「가짜 핀 번호」: 칩 c 의 Qk → 100 + c*8 + k.
 * 시뮬레이션은 칩이 내보낸 값을 outputs.pins[그 번호] 에 쓴다 → LED 는 다른 LED 와 똑같이 켜진다.
 */
export const SR_PIN_BASE = 100;
export const isVirtualPin = (n: number) => n >= SR_PIN_BASE;

class Union {
  private parent = new Map<string, string>();
  find(a: string): string {
    let p = this.parent.get(a);
    if (p === undefined) { this.parent.set(a, a); return a; }
    if (p === a) return a;
    p = this.find(p);
    this.parent.set(a, p);
    return p;
  }
  join(a: string, b: string) {
    const ra = this.find(a), rb = this.find(b);
    if (ra !== rb) this.parent.set(ra, rb);
  }
}

export type Net = { gpio: number[]; gnd: boolean; v33: boolean; v5: boolean };

export type Circuit = {
  /** 그 점(구멍 · 다리 · 핀 끝)이 닿은 GPIO (저항을 건너가며 찾는다). 가장 가까운(구리로 바로 이어진) 것이 먼저 */
  gpioOf: (p: Pt) => number | undefined;
  /** 그 점의 구리 그물 (저항을 건너지 않는다) */
  copper: (p: Pt) => Net;
  /** 그 점의 신호 그물 (저항을 건넌다) */
  signal: (p: Pt) => Net;
};

export function readCircuit(scene: Scene3D): Circuit {
  const copper = new Union(), signal = new Union();
  const both = (a: string, b: string) => { copper.join(a, b); signal.join(a, b); };

  // 브레드보드
  for (const bb of scene.breadboards) {
    const mid = (bb.gap[0] + bb.gap[1]) / 2;
    const split = bb.gap[1] > bb.gap[0];
    const strips = new Map<string, string>();
    for (const [x, y] of bb.holes) {
      const s = `${Math.round(x)}|${split && y > mid ? "lo" : "hi"}|${bb.x}:${bb.y}`;
      const k = key({ x, y });
      const first = strips.get(s);
      if (first) both(first, k);
      else strips.set(s, k);
    }
    for (const r of bb.rails) {
      const ks = r.xs.map((x) => key({ x, y: r.y }));
      for (const k of ks.slice(1)) both(ks[0], k);
    }
  }
  // 선
  for (const w of scene.wires) both(key(w.from), key(w.to));
  // 부품 안에서 늘 이어진 다리 (버튼은 홈을 건넌 같은 열 다리끼리)
  for (const p of scene.parts) {
    if (p.type === "button") {
      both(key(p.legs[0]), key(p.legs[2]));
      both(key(p.legs[1]), key(p.legs[3]));
    }
    if (p.type === "resistor") signal.join(key(p.a), key(p.b));
  }
  const chips = scene.parts.filter(is595);

  // 그물마다 보드 핀 종류를 모은다
  const tag = (u: Union) => {
    const nets = new Map<string, Net>();
    const get = (root: string) => {
      let n = nets.get(root);
      if (!n) nets.set(root, (n = { gpio: [], gnd: false, v33: false, v5: false }));
      return n;
    };
    for (const b of scene.boards) {
      for (const pin of b.pins) {
        const kind = pinKind(pin.label);
        const n = get(u.find(key(pin)));
        if (kind.kind === "gpio") { if (!n.gpio.includes(kind.n)) n.gpio.push(kind.n); }
        else if (kind.kind === "gnd") n.gnd = true;
        else if (kind.kind === "v33") n.v33 = true;
        else if (kind.kind === "v5") n.v5 = true;
      }
    }
    // 74HC595 의 Q0~Q7: 가짜 핀 번호 (보드 핀보다 뒤 — 진짜 GPIO 가 먼저)
    chips.forEach((c, ci) => {
      const at = dipPins(c);
      SR595_PIN.Q.forEach((pinNo, k) => {
        const n = get(u.find(key(at[pinNo - 1])));
        const v = SR_PIN_BASE + ci * 8 + k;
        if (!n.gpio.includes(v)) n.gpio.push(v);
      });
    });
    return (p: Pt): Net => nets.get(u.find(key(p))) ?? { gpio: [], gnd: false, v33: false, v5: false };
  };
  const copperNet = tag(copper), signalNet = tag(signal);
  return {
    copper: copperNet,
    signal: signalNet,
    gpioOf: (p) => copperNet(p).gpio[0] ?? signalNet(p).gpio[0],
  };
}

/* ───────────── 장치: 시뮬레이션이 다루는 단위 ───────────── */

/** 장면 속 부품 하나가 시뮬레이션에서 하는 일. part 는 scene.parts 의 번호 */
export type Device =
  | { kind: "led"; part: number; pin: number; color: string }
  | { kind: "rgb"; part: number; r?: number; g?: number; b?: number }
  | { kind: "button"; part: number; pin: number; activeLow: boolean }
  | { kind: "touch"; part: number; pin: number }
  | { kind: "tilt"; part: number; pin: number; activeLow: boolean }
  | { kind: "buzzer"; part: number; pin: number; active: boolean }
  | { kind: "pot"; part: number; pin: number }
  | { kind: "photo"; part: number; pin: number; brighterIsHigher: boolean }
  | { kind: "irrx"; part: number; pin: number }
  | { kind: "servo"; part: number; pin: number }
  | { kind: "ultrasonic"; part: number; trig?: number; echo?: number }
  | { kind: "oled"; part: number }
  | { kind: "rfid"; part: number }
  | { kind: "dht"; part: number; pin: number }
  /** 자이로 센서 모듈 MPU6050 (I2C) */
  | { kind: "gyro"; part: number }
  | { kind: "pir"; part: number; pin: number }
  | { kind: "sound"; part: number; pin: number }
  | { kind: "flame"; part: number; pin: number }
  /** 토양 수분 센서 · 수위 센서 (아날로그 S) */
  | { kind: "soil"; part: number; pin: number }
  | { kind: "water"; part: number; pin: number }
  /** 릴레이 모듈: 입력 S 핀이 1 이면 COM 과 NO 가 이어져 펌프가 돈다 */
  | { kind: "relay"; part: number; pin: number }
  | { kind: "joystick"; part: number; x?: number; y?: number; b?: number }
  | { kind: "keypad"; part: number }
  | { kind: "fan"; part: number; inP?: number; inM?: number }
  /** 숫자 화면 TM1637 (4자리 + 가운데 점) */
  | { kind: "tm1637"; part: number }
  /** 적외선 장애물 감지 센서: 앞에 물건이 있으면 DO 가 0 (LOW) */
  | { kind: "obstacle"; part: number; pin: number }
  /** 74HC595: DS · SHCP · STCP 를 받아 Q0~Q7 을 가짜 핀 base … base+7 로 내보낸다 (SR_PIN_BASE 참고) */
  | { kind: "shift595"; part: number; ds?: number; shcp?: number; stcp?: number; base: number };

export const legsOf = (p: Part3D): Pt[] => {
  switch (p.type) {
    case "led": return [p.a, p.c];
    case "resistor": case "buzzer": case "photo": case "tilt": return [p.a, p.b];
    case "button": case "pot": case "rgb": case "irrx": return p.legs;
    case "servo": return p.plug;
    case "module": return p.pins;
    case "dip": return dipPins(p);
    case "touch": return [p.clip];
    case "prop": return [];
  }
};

/** 장면의 부품마다 장치로 읽는다. 핀을 찾지 못한 부품(장식 · 전원만 쓰는 것)은 빠진다 */
export function readDevices(scene: Scene3D, circuit: Circuit = readCircuit(scene)): Device[] {
  const out: Device[] = [];
  const g = circuit.gpioOf;
  /** 스위치의 한쪽 다리가 핀, 다른 쪽이 GND 면 눌렀을 때 0 (풀업), 3V3·5V 면 1 */
  const switchOf = (a: Pt[], b: Pt[]) => {
    const ga = a.map(g).find((n) => n !== undefined), gb = b.map(g).find((n) => n !== undefined);
    const pin = ga ?? gb;
    if (pin === undefined) return undefined;
    const other = ga !== undefined ? b : a;
    const net = circuit.copper(other[0]);
    return { pin, activeLow: !(net.v33 || net.v5) || net.gnd };
  };
  scene.parts.forEach((p, part) => {
    switch (p.type) {
      case "led": {
        const pin = g(p.a);
        if (pin !== undefined) out.push({ kind: "led", part, pin, color: p.color });
        break;
      }
      case "rgb": {
        const [r, , gg, b] = p.legs.map(g);
        if (r !== undefined || gg !== undefined || b !== undefined) out.push({ kind: "rgb", part, r, g: gg, b });
        break;
      }
      case "button": {
        const s = switchOf([p.legs[0], p.legs[2]], [p.legs[1], p.legs[3]]);
        if (s) out.push({ kind: "button", part, ...s });
        break;
      }
      case "tilt": {
        const s = switchOf([p.a], [p.b]);
        if (s) out.push({ kind: "tilt", part, ...s });
        break;
      }
      case "buzzer": {
        const pin = g(p.a) ?? g(p.b);
        if (pin !== undefined) out.push({ kind: "buzzer", part, pin, active: p.active });
        break;
      }
      case "pot": {
        const pin = g(p.legs[1]);
        if (pin !== undefined) out.push({ kind: "pot", part, pin });
        break;
      }
      case "photo": {
        // 포토레지스터 한쪽이 핀(가운데 갈림길), 다른 쪽이 3V3 이면 밝을수록 값이 크다
        const pa = circuit.copper(p.a), pb = circuit.copper(p.b);
        const pin = pa.gpio[0] ?? pb.gpio[0] ?? g(p.a) ?? g(p.b);
        if (pin === undefined) break;
        const other = pa.gpio.length ? pb : pa;
        out.push({ kind: "photo", part, pin, brighterIsHigher: other.v33 || other.v5 });
        break;
      }
      case "irrx": {
        const pin = g(p.legs[0]);
        if (pin !== undefined) out.push({ kind: "irrx", part, pin });
        break;
      }
      case "servo": {
        const pin = g(p.plug[2]);
        if (pin !== undefined) out.push({ kind: "servo", part, pin });
        break;
      }
      case "module": {
        const pin = (name: string) => {
          const q = p.pins.find((x) => x.name === name);
          return q ? g(q) : undefined;
        };
        const s = pin("S") ?? pin("OUT");
        switch (p.kind) {
          case "ultrasonic": out.push({ kind: "ultrasonic", part, trig: pin("Trig"), echo: pin("Echo") }); break;
          case "oled": out.push({ kind: "oled", part }); break;
          case "rfid": out.push({ kind: "rfid", part }); break;
          case "mpu6050": out.push({ kind: "gyro", part }); break;
          case "dht": if (s !== undefined) out.push({ kind: "dht", part, pin: s }); break;
          case "pir": if (s !== undefined) out.push({ kind: "pir", part, pin: s }); break;
          case "sound": if (s !== undefined) out.push({ kind: "sound", part, pin: s }); break;
          case "flame": if (s !== undefined) out.push({ kind: "flame", part, pin: s }); break;
          // 조도 센서 모듈: 기판 안이 VCC — 10kΩ — AO — 포토레지스터 — GND 라 어두울수록 AO 가 크다
          case "ldr": { const ao = pin("AO"); if (ao !== undefined) out.push({ kind: "photo", part, pin: ao, brighterIsHigher: false }); break; }
          // RGB LED 모듈(공통 음극): R · G · B 핀 세기를 섞는다. − 는 GND
          case "rgbmod": { const r = pin("R"), gg = pin("G"), b = pin("B"); if (r !== undefined || gg !== undefined || b !== undefined) out.push({ kind: "rgb", part, r, g: gg, b }); break; }
          case "soil": if (s !== undefined) out.push({ kind: "soil", part, pin: s }); break;
          case "water": if (s !== undefined) out.push({ kind: "water", part, pin: s }); break;
          case "relay": if (s !== undefined) out.push({ kind: "relay", part, pin: s }); break;
          case "ir": if (s !== undefined) out.push({ kind: "irrx", part, pin: s }); break;
          case "joystick": out.push({ kind: "joystick", part, x: pin("X"), y: pin("Y"), b: pin("B") }); break;
          case "keypad": out.push({ kind: "keypad", part }); break;
          case "fan": out.push({ kind: "fan", part, inP: pin("IN+"), inM: pin("IN−") }); break;
          case "tm1637": out.push({ kind: "tm1637", part }); break;
          case "irobstacle": { const d = pin("DO") ?? s; if (d !== undefined) out.push({ kind: "obstacle", part, pin: d }); break; }
        }
        break;
      }
      case "touch": {
        const pin = g(p.clip);
        if (pin !== undefined) out.push({ kind: "touch", part, pin });
        break;
      }
      case "dip": {
        const ci = scene.parts.filter(is595).indexOf(p);
        if (ci < 0) break;
        const at = dipPins(p);
        const leg = (n: number) => { const v = g(at[n - 1]); return v !== undefined && !isVirtualPin(v) ? v : undefined; };
        out.push({ kind: "shift595", part, ds: leg(SR595_PIN.DS), shcp: leg(SR595_PIN.SHCP), stcp: leg(SR595_PIN.STCP), base: SR_PIN_BASE + ci * 8 });
        break;
      }
      case "resistor": case "prop": break;
    }
  });
  return out;
}
