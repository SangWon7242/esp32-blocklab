import type { Device } from "./circuit";

/*
 * 시뮬레이션 엔진: 보드 한 대를 흉내 낸다.
 *   - 입력(Inputs): 학생이 3D 에서 조작한 것 (버튼 누름, 손잡이 각도, 빛, 거리, 사람, 카드 …)
 *   - 동작(Behavior): 그 챕터의 완성 코드가 하는 일. 학생 코드처럼 핀 번호로 읽고 쓴다 (b.read(14), b.write(26, 1))
 *   - 출력(Outputs): 핀의 상태 · 서보 각도 · 부저 음 · OLED 글자 … 3D 가 이것을 보고 움직인다
 * 핀은 실물처럼 한 번 쓰면 바꿀 때까지 그 값을 유지한다. 동작 함수는 화면이 그려질 때마다 불린다.
 */

export type Inputs = {
  /** 부품 번호 → 눌렸는지 (버튼 · 터치 패드) */
  pressed: Record<number, boolean>;
  /** 가변저항 손잡이 0~1 */
  knob: Record<number, number>;
  /** 조이스틱 -1~1, 버튼 */
  joy: Record<number, { x: number; y: number; pressed: boolean }>;
  /** 주변 밝기 0~1 */
  light: number;
  /** 손으로 가린 포토레지스터 */
  covered: Record<number, boolean>;
  /** 초음파 센서 앞 물체까지 cm */
  distance: Record<number, number>;
  /** 사람(PIR 감지 범위 안) */
  motion: boolean;
  /** 기울인 틸트 스위치 */
  tilted: Record<number, boolean>;
  /** 부품 번호 → 자이로 센서 모듈의 앞뒤 · 옆 기울기 (도, 평평하면 0 · 0) */
  gyro: Record<number, Tilt>;
  /** 소리 크기 0~1 (박수를 치면 잠깐 커진다) */
  sound: number;
  /** 불꽃이 가까이 있는지 */
  flame: boolean;
  /** 부품 번호 → 장애물 감지 센서 앞에 물건(손)이 있는지 */
  obstacle: Record<number, boolean>;
  temp: number;
  humidity: number;
  /** 화분 흙의 촉촉함 0(바싹 마름)~1(물에 잠김). 펌프가 물을 주면 오르고, 가만두면 아주 천천히 마른다 */
  soil: number;
  /** 물통에 남은 물 0(빈 통)~1(가득). 펌프가 돌면 줄어든다 */
  water: number;
  /** RFID 리더에 댄 카드 번호 (없으면 null) */
  card: string | null;
  /** 아직 읽지 않은 키패드 · 리모컨 누름 */
  keys: string[];
  ir: string[];
  /** 폰 브라우저가 보낸 요청 주소 (예: "/cmd?led=on") — 아직 읽지 않은 것 */
  web: string[];
  /** 노트북 카메라 앞에 든 색깔 카드 (피지컬 AI, AI 가 알아본 이름: "red" … , 없으면 "none") */
  aiCard: string;
  /** 노트북 몸 인식 AI 가 본 머리 · 왼손 · 오른손 높이 (피지컬 AI, 0 화면 아래 ~ 100 위) */
  body: { head: number; left: number; right: number };
  /** 노트북 「숫자로 가르치기」 AI 가 정한 이름 (피지컬 AI P8 — "박수" · "휘파람" · "조용", 정하지 않았으면 "") */
  aiLabel: string;
};

/** 모듈의 자세: 앞뒤(X 화살표 쪽을 들면 +) · 옆(Y 화살표 쪽을 들면 +) 기울기, 도 */
export type Tilt = { pitch: number; roll: number };
const RAD = Math.PI / 180;
/** 평평한 자세에서 기울어진 각도 0~180 (mpu6050.py 의 tilt() 와 같다) */
export const tiltAngle = (t: Tilt) => Math.round(Math.acos(Math.max(-1, Math.min(1, Math.cos(t.pitch * RAD) * Math.cos(t.roll * RAD)))) / RAD);

export const defaultInputs = (): Inputs => ({
  pressed: {}, knob: {}, joy: {}, light: 0.75, covered: {}, distance: {}, motion: false, tilted: {}, gyro: {},
  sound: 0, flame: false, obstacle: {}, temp: 24, humidity: 45, soil: 0.3, water: 0.8, card: null, keys: [], ir: [], web: [], aiCard: "none",
  body: { head: 70, left: 30, right: 30 }, aiLabel: "",
});

/**
 * 화분 세상 (학생 코드가 아니라 바깥 세상이 바뀌는 빠르기, 1초에). 릴레이가 붙어 있고 물통에 물이 있으면 펌프가 물을 보내
 * 흙이 젖고(WET) 물통이 준다(USE). 펌프가 쉬면 흙이 아주 천천히 마른다(DRY). 물통이 비면 펌프가 돌아도 물이 안 나온다.
 */
export const PLANT_RATES = { WET: 0.06, USE: 0.02, DRY: 0.004 } as const;

/** 토양 수분 센서 값(0~4095): 흙이 촉촉할수록 전기가 잘 통해 커진다 (마른 흙 약 300, 물에 담그면 약 3600) */
export const soilAdc = (soil: number) => 300 + soil * 3300;
/** 수위 센서 값(0~4095): 줄무늬 판이 물에 잠길수록 커진다 (빈 통 0, 가득 약 3600) */
export const waterAdc = (water: number) => water * 3600;

export type Outputs = {
  /** 핀 → 0~1 (디지털은 0 · 1, PWM 은 그 사이) */
  pins: Record<number, number>;
  servo: Record<number, number>;
  /** 핀 → 부저 음 높이 Hz (0 이면 조용) */
  tone: Record<number, number>;
  oled: string[] | null;
  /**
   * 숫자 화면(TM1637)에 보이는 네 칸. 가운데 점이 켜지면 둘째 칸 뒤에 ":" (예: "01:05" · "0105" · " End"), null 이면 꺼짐.
   * 글자는 tm1637.py 의 글자표(0~9 · a~z · 빈칸 · -)로 그린다
   */
  tm: string | null;
  /** 시리얼 모니터 줄 (새것이 뒤) */
  serial: string[];
  /** 마지막으로 핀을 바꾼 때 (보드의 파란 LED 가 깜빡인다) */
  activity: number;
  /** 폰 화면: 보드의 웹서버가 보여 주는 단추 · 글 (WiFi 챕터) */
  phone: { title: string; buttons: { label: string; path: string }[]; lines: string[] } | null;
};

export type Board = {
  /** 실행하고 지난 초 */
  t: number;
  /** 지난 화면에서 지난 초 */
  dt: number;
  /** 동작 함수가 기억해 둘 것 (실행할 때마다 비운다) */
  state: Record<string, unknown>;
  /** 디지털 입력 0 · 1 (Pin.value()) */
  read: (pin: number) => 0 | 1;
  /** 아날로그 입력 0~4095 (ADC.read()) */
  adc: (pin: number) => number;
  /** 터치 패드 값 (손가락을 대면 작아진다) */
  touch: (pin: number) => number;
  /** 초음파 거리 cm (get_distance()). 센서가 여럿이면 trig 핀으로 고른다 */
  distance: (trig?: number) => number;
  /** 온습도 (dht.temperature(), dht.humidity()) */
  dht: () => { temp: number; humidity: number };
  /** 자이로 센서 모듈: 앞뒤 · 옆 기울기와 기울어진 각도 (gyro.pitch() · gyro.roll() · gyro.tilt()) */
  gyro: () => Tilt & { tilt: number };
  /** RFID 카드 번호 (없으면 null) */
  card: () => string | null;
  /** 키패드에서 새로 누른 키 (없으면 null) */
  key: () => string | null;
  /** 리모컨에서 새로 누른 단추 (없으면 null) */
  ir: () => string | null;
  /** 노트북 AI 가 지금 알아본 카드 이름 ("none" 은 카드 없음) — 보드에서 on_card(card) 가 불리는 값 */
  aiCard: () => string;
  /** 노트북 몸 인식 AI 가 본 머리 · 왼손 · 오른손 높이 — 보드에서 on_body(head, left, right) · on_hand(height) 가 불리는 값 */
  body: () => { head: number; left: number; right: number };
  /** 노트북 「숫자로 가르치기」 AI 가 정한 이름 — 보드에서 on_label(label) 이 불리는 값 */
  aiLabel: () => string;
  write: (pin: number, v: number | boolean) => void;
  /** PWM 0~1 (duty / 1023) */
  pwm: (pin: number, v: number) => void;
  servo: (pin: number, angle: number) => void;
  /** 부저 음 (0 이면 끔) */
  tone: (pin: number, hz: number) => void;
  oled: (lines: string[]) => void;
  /** 숫자 화면에 보일 네 칸 (가운데 점은 ":", null 이면 끔) */
  tm: (text: string | null) => void;
  print: (line: string) => void;
  /** 폰 화면에 보일 웹 페이지: 제목 · 단추(누르면 그 주소로 요청) · 글 */
  page: (title: string, buttons: { label: string; path: string }[], lines?: string[]) => void;
  /** 폰에서 새로 온 요청 주소 (없으면 null) */
  request: () => string | null;
  /**
   * 74HC595 LED 8개에 바로 보이기 (show_bits(n) 과 같다: k 번째 비트가 1 이면 Qk 의 LED 가 켜짐). chip 은 장면 속 몇 번째 칩인지.
   * write 로 DS · SHCP · STCP 핀을 학생 코드처럼 하나씩 바꿔도 칩이 똑같이 움직인다 (SHCP 가 0→1 이면 한 칸 밀고, STCP 가 0→1 이면 내보낸다)
   */
  shift595: (bits: number, chip?: number) => void;
};

export type Behavior = (b: Board) => void;

/** 등록된 카드 (챕터 코드의 허락된 카드 번호와 같다) · 모르는 카드 */
export const CARDS = { known: "0x6A2B9C11", unknown: "0x13F0C2AA" } as const;

export class Simulator {
  readonly outputs: Outputs = { pins: {}, servo: {}, tone: {}, oled: null, tm: null, serial: [], activity: -1, phone: null };
  /** 이번 화면에서 읽은 값 (읽은 값 판) */
  readonly readings = new Map<string, string>();
  private t = 0;
  // 브라우저가 느려도 누름이 한 프레임도 읽히지 않고 사라지지 않도록 모의 시간으로 잰다.
  private readonly taps = new Map<number, number>();
  tap(part: number) {
    if (this.inputs.pressed[part]) return;
    this.inputs.pressed[part] = true;
    this.taps.set(part, this.t + 0.16);
  }
  private state: Record<string, unknown> = {};
  /** 74HC595 칩마다 속의 8칸 (아직 내보내지 않은 값) */
  private shiftRegs = new Map<number, number>();

  readonly devices: Device[];
  readonly behavior: Behavior | undefined;
  readonly inputs: Inputs;

  constructor(devices: Device[], behavior: Behavior | undefined, inputs: Inputs) {
    this.devices = devices;
    this.behavior = behavior;
    this.inputs = inputs;
  }

  releaseTaps() {
    for (const part of this.taps.keys()) this.inputs.pressed[part] = false;
    this.taps.clear();
  }

  reset() {
    this.t = 0;
    this.state = {};
    this.releaseTaps();
    this.shiftRegs.clear();
    Object.assign(this.outputs, { pins: {}, servo: {}, tone: {}, oled: null, tm: null, serial: [], activity: -1, phone: null });
    this.inputs.web.length = 0;
    this.inputs.keys.length = 0;
    this.inputs.ir.length = 0;
    this.readings.clear();
  }

  private find<K extends Device["kind"]>(kind: K, test?: (d: Extract<Device, { kind: K }>) => boolean) {
    return this.devices.find((d): d is Extract<Device, { kind: K }> => d.kind === kind && (!test || test(d as Extract<Device, { kind: K }>)));
  }

  /** 핀 하나의 디지털 값: 그 핀에 이어진 입력 장치를 보고 정한다 (없으면 풀업처럼 1) */
  private digital(pin: number): 0 | 1 {
    const i = this.inputs;
    for (const d of this.devices) {
      if (d.kind === "button" && d.pin === pin) return (i.pressed[d.part] ? (d.activeLow ? 0 : 1) : d.activeLow ? 1 : 0);
      if (d.kind === "tilt" && d.pin === pin) {
        // 바로 서 있으면 구슬이 다리를 이어 스위치가 닫힌다
        const closed = !i.tilted[d.part];
        return closed ? (d.activeLow ? 0 : 1) : d.activeLow ? 1 : 0;
      }
      if (d.kind === "pir" && d.pin === pin) return i.motion ? 1 : 0;
      if (d.kind === "flame" && d.pin === pin) return i.flame ? 0 : 1;
      // 장애물 감지 센서: 앞에 물건이 있으면 0 (LOW)
      if (d.kind === "obstacle" && d.pin === pin) return i.obstacle[d.part] ? 0 : 1;
      if (d.kind === "sound" && d.pin === pin) return i.sound > 0.5 ? 1 : 0;
      if (d.kind === "joystick" && d.b === pin) return i.joy[d.part]?.pressed ? 0 : 1;
      if (d.kind === "ultrasonic" && d.echo === pin) return 0;
    }
    // 출력으로 쓰는 핀은 마지막으로 쓴 값
    const v = this.outputs.pins[pin];
    return v !== undefined ? (v >= 0.5 ? 1 : 0) : 1;
  }

  private analog(pin: number): number {
    const i = this.inputs;
    const noise = () => Math.round((Math.random() - 0.5) * 24);
    const clamp = (v: number) => Math.max(0, Math.min(4095, Math.round(v)));
    for (const d of this.devices) {
      if (d.kind === "pot" && d.pin === pin) return clamp((i.knob[d.part] ?? 0.5) * 4095 + noise());
      if (d.kind === "photo" && d.pin === pin) {
        const lux = i.covered[d.part] ? 0.04 : i.light;
        // 실제 전압 나누기처럼 끝으로 갈수록 덜 움직인다
        const v = 4095 * (lux / (lux + 0.25)) * 1.25;
        return clamp((d.brighterIsHigher ? v : 4095 - v) + noise());
      }
      if (d.kind === "sound" && d.pin === pin) return clamp(180 + i.sound * 3600 + Math.abs(noise()) * 3);
      // 불꽃(적외선)이 비치면 값이 커진다 (평소 수백)
      if (d.kind === "flame" && d.pin === pin) return clamp((i.flame ? 3600 : 300) + noise());
      if (d.kind === "soil" && d.pin === pin) return clamp(soilAdc(i.soil) + noise());
      if (d.kind === "water" && d.pin === pin) return i.water <= 0 ? Math.abs(noise()) : clamp(waterAdc(i.water) + noise());
      if (d.kind === "joystick") {
        const j = i.joy[d.part] ?? { x: 0, y: 0, pressed: false };
        if (d.x === pin) return clamp(2048 + j.x * 2047 + noise());
        if (d.y === pin) return clamp(2048 + j.y * 2047 + noise());
      }
    }
    return this.digital(pin) * 4095;
  }

  /** 화면 한 장: 시간을 dt 만큼 보내고 동작 함수를 부른다 */
  step(dt: number) {
    this.t += dt;
    const o = this.outputs;
    const sim = this;
    const note = (k: string, v: string) => sim.readings.set(k, v);
    const set = (pin: number, v: number) => {
      const before = o.pins[pin] ?? 0;
      if (o.pins[pin] !== v) o.activity = sim.t;
      o.pins[pin] = v;
      if (before < 0.5 && v >= 0.5) sim.clock595(pin);
    };
    const board: Board = {
      t: this.t,
      dt,
      state: this.state,
      read: (pin) => { const v = sim.digital(pin); note(`${pin}번 핀`, String(v)); return v; },
      adc: (pin) => { const v = sim.analog(pin); note(`${pin}번 아날로그`, String(v)); return v; },
      touch: (pin) => {
        const d = sim.find("touch", (x) => x.pin === pin);
        const v = d && sim.inputs.pressed[d.part] ? 90 + Math.round(Math.random() * 30) : 600 + Math.round(Math.random() * 60);
        note(`${pin}번 터치`, String(v));
        return v;
      },
      distance: (trig) => {
        const d = sim.find("ultrasonic", (x) => trig === undefined || x.trig === trig);
        const cm = d ? (sim.inputs.distance[d.part] ?? 40) : 400;
        const v = Math.round((cm + (Math.random() - 0.5) * 0.6) * 10) / 10;
        note("초음파 거리", `${v} cm`);
        return v;
      },
      dht: () => {
        note("온도", `${sim.inputs.temp} °C`);
        note("습도", `${sim.inputs.humidity} %`);
        return { temp: sim.inputs.temp, humidity: sim.inputs.humidity };
      },
      gyro: () => {
        const d = sim.find("gyro");
        const t = (d && sim.inputs.gyro[d.part]) ?? { pitch: 0, roll: 0 };
        const v = { pitch: Math.round(t.pitch), roll: Math.round(t.roll), tilt: tiltAngle(t) };
        note("기울어진 각도", `${v.tilt}도`);
        return v;
      },
      card: () => { note("카드", sim.inputs.card ?? "없음"); return sim.inputs.card; },
      key: () => sim.inputs.keys.shift() ?? null,
      ir: () => sim.inputs.ir.shift() ?? null,
      aiCard: () => { note("AI 가 본 카드", sim.inputs.aiCard); return sim.inputs.aiCard; },
      aiLabel: () => { if (sim.inputs.aiLabel) note("AI 가 정한 이름", sim.inputs.aiLabel); return sim.inputs.aiLabel; },
      body: () => {
        const { head, left, right } = sim.inputs.body;
        note("머리 · 왼손 · 오른손", `${head} · ${left} · ${right}`);
        return { head, left, right };
      },
      write: (pin, v) => set(pin, v ? 1 : 0),
      pwm: (pin, v) => set(pin, Math.max(0, Math.min(1, v))),
      servo: (pin, angle) => {
        const a = Math.max(0, Math.min(180, angle));
        if (o.servo[pin] !== a) o.activity = sim.t;
        o.servo[pin] = a;
      },
      tone: (pin, hz) => {
        if ((o.tone[pin] ?? 0) !== hz) o.activity = sim.t;
        o.tone[pin] = hz;
      },
      oled: (lines) => {
        if (o.oled?.join("\n") !== lines.join("\n")) { o.oled = [...lines]; o.activity = sim.t; }
      },
      tm: (text) => {
        if (o.tm !== text) { o.tm = text; o.activity = sim.t; }
      },
      page: (title, buttons, lines = []) => {
        const next = { title, buttons, lines };
        if (JSON.stringify(o.phone) !== JSON.stringify(next)) o.phone = next;
      },
      request: () => {
        const r = sim.inputs.web.shift() ?? null;
        if (r) { note("받은 요청", r); o.activity = sim.t; }
        return r;
      },
      print: (line) => {
        o.serial.push(line);
        if (o.serial.length > 40) o.serial.splice(0, o.serial.length - 40);
      },
      shift595: (bits, chip = 0) => {
        const d = sim.devices.filter((x): x is Extract<Device, { kind: "shift595" }> => x.kind === "shift595")[chip];
        if (!d) return;
        sim.shiftRegs.set(d.part, bits & 0xff);
        sim.latch595(d);
      },
    };
    this.behavior?.(board);
    for (const [part, until] of this.taps) {
      if (this.t >= until) {
        this.inputs.pressed[part] = false;
        this.taps.delete(part);
      }
    }
    this.plant(dt);
  }

  /** 핀이 0 → 1 로 바뀌었을 때: 그 핀이 74HC595 의 SHCP 면 DS 값을 한 칸 밀어 넣고, STCP 면 Q0~Q7 로 내보낸다 */
  private clock595(pin: number) {
    for (const d of this.devices) {
      if (d.kind !== "shift595") continue;
      if (d.shcp === pin) {
        const bit = d.ds !== undefined && (this.outputs.pins[d.ds] ?? 0) >= 0.5 ? 1 : 0;
        this.shiftRegs.set(d.part, (((this.shiftRegs.get(d.part) ?? 0) << 1) | bit) & 0xff);
      }
      if (d.stcp === pin) this.latch595(d);
    }
  }

  private latch595(d: Extract<Device, { kind: "shift595" }>) {
    const bits = this.shiftRegs.get(d.part) ?? 0;
    for (let k = 0; k < 8; k++) {
      const v = (bits >> k) & 1;
      if (this.outputs.pins[d.base + k] !== v) this.outputs.activity = this.t;
      this.outputs.pins[d.base + k] = v;
    }
  }

  /** 펌프가 돌면 흙이 젖고 물통이 준다 (릴레이가 있는 장면만) */
  private plant(dt: number) {
    const relay = this.find("relay");
    if (!relay) return;
    const i = this.inputs;
    const pumping = (this.outputs.pins[relay.pin] ?? 0) >= 0.5 && i.water > 0;
    if (pumping) {
      i.soil = Math.min(1, i.soil + PLANT_RATES.WET * dt);
      i.water = Math.max(0, i.water - PLANT_RATES.USE * dt);
    } else {
      i.soil = Math.max(0, i.soil - PLANT_RATES.DRY * dt);
    }
  }

  /** 지금 시간 (실행하고 지난 초) */
  get time() {
    return this.t;
  }
}

/* ───────────── 동작 함수를 쓰기 쉽게 ───────────── */

/** 한 번만: 처음 불릴 때만 true (setup()) */
export function once(b: Board, name = "setup"): boolean {
  if (b.state[name]) return false;
  b.state[name] = true;
  return true;
}

/** 값이 바뀔 때만 시리얼에 찍는다 (같은 줄을 계속 찍지 않게) */
export function printChange(b: Board, name: string, line: string) {
  if (b.state[`print:${name}`] === line) return;
  b.state[`print:${name}`] = line;
  b.print(line);
}

/**
 * time.sleep 이 있는 반복문을 「단계」 로: 단계마다 (할 일, 머무는 초) 를 주면 시간에 맞춰 돌아간다.
 * 예) 깜빡임: cycle(b, [[() => b.write(26, 1), 0.5], [() => b.write(26, 0), 0.5]])
 */
export function cycle(b: Board, steps: [() => void, number][], name = "cycle") {
  const total = steps.reduce((n, [, s]) => n + s, 0);
  let t = b.t % total;
  let k = 0;
  while (k < steps.length - 1 && t >= steps[k][1]) { t -= steps[k][1]; k++; }
  if (b.state[name] !== k) {
    b.state[name] = k;
    steps[k][0]();
  }
}

/** sec 초마다 한 번 (time.sleep 이 있는 반복문 한 바퀴). 처음에는 바로 한 번 */
export function every(b: Board, sec: number, fn: () => void, name = "every") {
  const k = `every:${name}`;
  const last = b.state[k] as number | undefined;
  if (last === undefined || b.t - last >= sec) {
    b.state[k] = last === undefined ? b.t : last + sec * Math.floor((b.t - last) / sec);
    fn();
  }
}
