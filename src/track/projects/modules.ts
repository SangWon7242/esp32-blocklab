import type { Device } from "../sim/circuit";
import { CARDS, type Board } from "../sim/engine";
import type { HazardId } from "../safety";

/*
 * 자율 프로젝트의 부품 목록. 부품 하나가 아는 것:
 *   - 이름 · 우리말 구절(제목과 안내 글을 짓는 데 쓴다)
 *   - 어느 핀이 필요한지 (그 부품을 배운 수업의 핀을 먼저 쓴다 — pins.ts 가 겹치지 않게 나눠 준다)
 *   - 코드 조각(준비 · 함수 · 읽기 · 켜기 · 끄기)과 그 줄의 설명 조각
 *   - 시뮬레이션에서 어떤 장치이고 어떻게 읽고 쓰는지
 * 코드 꼴은 그 부품을 배운 수업 파일(content/chapters)과 같다 — 블록으로 그대로 바뀌는 꼴.
 */

/** 코드 몇 줄 + 그 줄들의 설명 조각 (성찰의 lineCards 가 된다). given 은 학생이 맞추지 않고 처음부터 보이는 조각 */
export type Seg = { code: string[]; card: string; given?: boolean };

export type PinKind = "digital" | "adc" | "touch";
/** 필요한 핀 하나. part 는 부품 쪽 핀 이름(연결표에 적힌다) */
export type PinNeed = { role: string; kind: PinKind; prefer: number[]; part: string };
export type Pins = Readonly<Record<string, number>>;

type ModuleBase = {
  id: string;
  name: string;
  /** 그 부품을 배운 수업 (배선 그림을 거기서 가져온다) */
  lesson: string;
  needs: PinNeed[];
  /** 전원 선 (연결표에 적힌다). null 이면 전원 선이 없다 (브레드보드에 꽂는 낱개 부품) */
  power: "5V" | "3.3V" | null;
  /** from machine import 에 필요한 이름 */
  machine: string[];
  /** 그 밖의 import 줄 */
  imports?: string[];
  hazards?: HazardId[];
  /** 신호 · 전원 말고 더 이어야 하는 선: [부품 쪽, 보드 쪽] (낱개 부품의 GND 다리 …) */
  also?: readonly (readonly [string, string])[];
  /** 함께 준비할 것 (저항 · 브레드보드 …) */
  extras?: string[];
  setup: (p: Pins) => Seg[];
  defs?: (p: Pins) => Seg[];
  device: (part: number, p: Pins) => Device;
};

export type Threshold = { value: number; alt: number; unit: string };

export type InputModule = ModuleBase & {
  role: "input";
  /** level: 조건이 맞는 동안 켜 둔다 · pulse: 한 번 알아채면 잠깐 켰다 끈다 (카드 · 박수 · 사람 감지) */
  style: "level" | "pulse";
  /** 반복마다 값을 담는 변수와 그 줄 (없으면 조건에서 바로 읽는다) */
  read?: (p: Pins) => Seg;
  /** 창에 찍을 식 */
  show: string;
  /** 조건 식. 기준 숫자가 있는 부품은 th 를 넣는다 */
  test: (th: number) => string;
  /** 조건을 거꾸로 쓴 식 (디버깅의 「반대로 움직여요」) */
  flipped: (th: number) => string;
  threshold?: Threshold;
  /** 반복 사이 쉬는 초 */
  interval: number;
  /** 반복 전에 센서가 깨어나길 기다리는 초 */
  wake?: number;
  phrase: {
    /** 「가까이 오면」 */ when: string;
    /** 「가까이 오고」 */ and: string;
    /** 「가까이 오거나」 */ or: string;
    /** 알아야 할 것: 「앞에 있는 것까지의 거리」 */ know: string;
    /** 정해야 할 것 (기준이 있으면) */ decide?: string;
    /** 우리말 설계도 한 줄: 「거리를 잰다」 */ readLine: string;
    /** 조건 한 줄: 「거리가 __ 보다 작으면」 (기준이 없으면 빈칸 없이) */ condLine: string;
    /** 조건이 맞는 상황을 만드는 법: 「센서 앞에 손을 가까이 대면」 */ ifDo: string;
    /** 「…대고」 */ doing: string;
    /** 「…대거나」 */ orDoing: string;
    /** 조건이 맞을 때 창에 더 찍을 말 */ shout: string;
  };
  /** OLED 에 보일 말 (영어 · 숫자만): [맞을 때, 아닐 때] */
  words: [string, string];
  sim: {
    /** 코드가 읽는 값 */ value: (b: Board, p: Pins) => number;
    /** 그 값이 조건에 맞는가 */ hit: (v: number, th: number) => boolean;
  };
};

export type OutputModule = ModuleBase & {
  role: "output";
  on: (p: Pins, word: string) => string[];
  off: (p: Pins, word: string) => string[];
  phrase: {
    /** 제목의 뒷말: 「열리는 문」 */ thing: string;
    /** 해야 할 것: 「문을 여닫는 것」 */ act: string;
    /** 「문을 연다」 */ onLine: string;
    /** 「문을 닫는다」 */ offLine: string;
    /** 확인할 것: 「문이 열리는지」 */ check: string;
    /** 켜졌을 때 보이는 모습: 「서보가 돌아 문이 열려요」 */ seen: string;
    /** 꺼졌을 때: 「문이 닫혀요」 */ rest: string;
    /** 다른 부품과 이어 말할 때: 「문이 열리고」 · 「문이 닫히고」 */ seenAnd: string; restAnd: string;
    /** 설명 조각: 켜는 줄 · 끄는 줄 */ onCard: string; offCard: string;
  };
  sim: {
    on: (b: Board, p: Pins, word: string) => void;
    off: (b: Board, p: Pins, word: string) => void;
  };
};

export type ProjectModule = InputModule | OutputModule;

const adcSetup = (name: string, pin: number, what: string): Seg[] => [{
  code: [`${name} = ADC(Pin(${pin}))  # ${what} S → ${pin}번`, `${name}.atten(ADC.ATTN_11DB)`, `${name}.width(ADC.WIDTH_12BIT)`],
  card: `${pin}번 핀의 ${what}를 ${name} 변수에 준비하고 0~4095 로 읽게 맞춰요`,
}];

const more = (v: number, th: number) => v > th;
const less = (v: number, th: number) => v < th;

export const INPUTS: readonly InputModule[] = [
  {
    id: "ultrasonic", role: "input", name: "초음파 센서", lesson: "17-ultrasonic", style: "level", power: "5V",
    needs: [{ role: "trig", kind: "digital", prefer: [13], part: "Trig" }, { role: "echo", kind: "digital", prefer: [12], part: "Echo" }],
    machine: ["Pin", "time_pulse_us"], hazards: ["five-volt"], extras: ["1kΩ · 2kΩ 저항과 브레드보드 (Echo 신호를 3.3V 로 낮춰요)"],
    setup: (p) => [{
      code: [`trig = Pin(${p.trig}, Pin.OUT)  # 초음파를 쏘는 핀`, `echo = Pin(${p.echo}, Pin.IN)  # 메아리를 듣는 핀`],
      card: `${p.trig}번은 초음파를 쏘는 핀(trig), ${p.echo}번은 메아리를 듣는 핀(echo)으로 준비해요`,
    }],
    defs: () => [
      { code: ["def get_distance():"], card: "거리를 재서 알려 주는 함수 get_distance 를 만들어요", given: true },
      { code: ["    trig.value(1)", "    time.sleep_us(10)", "    trig.value(0)"], card: "초음파를 아주 짧게(10마이크로초) 쏘아요", given: true },
      { code: ["    t = time_pulse_us(echo, 1, 30000)"], card: "메아리가 돌아올 때까지 걸린 시간을 재서 t 에 담아요", given: true },
      { code: ["    if t < 0:", "        cm = 999", "    else:", "        cm = t // 58"], card: "못 들었으면 999(아주 멀다), 들었으면 58 로 나눠 cm 로 바꿔요", given: true },
      { code: ["    return cm"], card: "잰 거리를 알려 줘요(돌려줘요)", given: true },
    ],
    read: () => ({ code: ["d = get_distance()"], card: "거리를 재서 d 에 담아요" }),
    show: "d", test: (th) => `d < ${th}`, flipped: (th) => `d > ${th}`, threshold: { value: 15, alt: 25, unit: "cm" }, interval: 0.3, wake: 2,
    phrase: {
      when: "가까이 오면", and: "가까이 오고", or: "가까이 오거나", know: "앞에 있는 것까지의 거리", decide: "몇 cm 부터 가깝다고 볼지",
      readLine: "거리를 잰다", condLine: "거리가 __ cm 보다 가까우면", ifDo: "센서 앞에 손을 가까이 대면", doing: "센서 앞에 손을 가까이 대고", orDoing: "센서 앞에 손을 가까이 대거나", shout: "가까워요!",
    },
    words: ["NEAR", "FAR"],
    device: (part, p) => ({ kind: "ultrasonic", part, trig: p.trig, echo: p.echo }),
    sim: { value: (b, p) => Math.floor(b.distance(p.trig)), hit: less },
  },
  {
    id: "light", role: "input", name: "빛 센서", lesson: "14-light-sensor", style: "level", power: "3.3V",
    needs: [{ role: "pin", kind: "adc", prefer: [34], part: "S" }], machine: ["Pin", "ADC"],
    setup: (p) => adcSetup("light", p.pin, "빛 센서"),
    read: () => ({ code: ["value = light.read()"], card: "지금 밝기 값을 읽어 value 에 담아요" }),
    show: "value", test: (th) => `value > ${th}`, flipped: (th) => `value < ${th}`, threshold: { value: 2500, alt: 3000, unit: "" }, interval: 0.5,
    phrase: {
      when: "어두워지면", and: "어둡고", or: "어두워지거나", know: "주변이 얼마나 밝은지", decide: "어느 값부터 어둡다고 볼지",
      readLine: "밝기를 잰다", condLine: "밝기 값이 __ 보다 크면(어두우면)", ifDo: "빛 센서를 손으로 가리면", doing: "빛 센서를 손으로 가리고", orDoing: "빛 센서를 손으로 가리거나", shout: "어두워요!",
    },
    words: ["DARK", "BRIGHT"],
    device: (part, p) => ({ kind: "photo", part, pin: p.pin, brighterIsHigher: false }),
    sim: { value: (b, p) => b.adc(p.pin), hit: more },
  },
  {
    id: "soil", role: "input", name: "토양 수분 센서", lesson: "44-smart-plant", style: "level", power: "3.3V",
    needs: [{ role: "pin", kind: "adc", prefer: [34], part: "S" }], machine: ["Pin", "ADC"], hazards: ["water"],
    setup: (p) => adcSetup("soil", p.pin, "토양 수분 센서"),
    read: () => ({ code: ["s = soil.read()"], card: "흙의 촉촉함을 읽어 s 에 담아요" }),
    show: "s", test: (th) => `s < ${th}`, flipped: (th) => `s > ${th}`, threshold: { value: 1500, alt: 2000, unit: "" }, interval: 1,
    phrase: {
      when: "흙이 마르면", and: "흙이 마르고", or: "흙이 마르거나", know: "흙이 얼마나 촉촉한지", decide: "어느 값부터 말랐다고 볼지",
      readLine: "흙의 촉촉함을 잰다", condLine: "촉촉함 값이 __ 보다 작으면(마르면)", ifDo: "토양 센서를 흙에서 빼면", doing: "토양 센서를 흙에서 빼고", orDoing: "토양 센서를 흙에서 빼거나", shout: "흙이 말랐어요!",
    },
    words: ["DRY", "WET"],
    device: (part, p) => ({ kind: "soil", part, pin: p.pin }),
    sim: { value: (b, p) => b.adc(p.pin), hit: less },
  },
  {
    id: "water", role: "input", name: "수위 센서", lesson: "44-smart-plant", style: "level", power: "3.3V",
    needs: [{ role: "pin", kind: "adc", prefer: [35], part: "S" }], machine: ["Pin", "ADC"], hazards: ["water"],
    setup: (p) => adcSetup("water", p.pin, "수위 센서"),
    read: () => ({ code: ["w = water.read()"], card: "물이 얼마나 찼는지 읽어 w 에 담아요" }),
    show: "w", test: (th) => `w < ${th}`, flipped: (th) => `w > ${th}`, threshold: { value: 500, alt: 1000, unit: "" }, interval: 1,
    phrase: {
      when: "물이 떨어지면", and: "물이 떨어지고", or: "물이 떨어지거나", know: "물통에 물이 얼마나 남았는지", decide: "어느 값부터 물이 없다고 볼지",
      readLine: "물 높이를 잰다", condLine: "물 높이 값이 __ 보다 작으면(물이 없으면)", ifDo: "수위 센서를 물에서 꺼내면", doing: "수위 센서를 물에서 꺼내고", orDoing: "수위 센서를 물에서 꺼내거나", shout: "물이 없어요!",
    },
    words: ["EMPTY", "FULL"],
    device: (part, p) => ({ kind: "water", part, pin: p.pin }),
    sim: { value: (b, p) => b.adc(p.pin), hit: less },
  },
  {
    id: "dht", role: "input", name: "온습도 센서", lesson: "15-temp-humidity", style: "level", power: "3.3V",
    needs: [{ role: "pin", kind: "digital", prefer: [13, 27], part: "S" }], machine: ["Pin"], imports: ["import dht"],
    setup: (p) => [{ code: [`dht11 = dht.DHT11(Pin(${p.pin}))  # 온습도 센서 S → ${p.pin}번`], card: `${p.pin}번 핀의 온습도 센서를 dht11 이라는 이름으로 준비해요` }],
    read: () => ({ code: ["dht11.measure()", "temp = dht11.temperature()"], card: "온도를 재서 temp 에 담아요" }),
    show: "temp", test: (th) => `temp >= ${th}`, flipped: (th) => `temp <= ${th}`, threshold: { value: 28, alt: 26, unit: "도" }, interval: 2,
    phrase: {
      when: "더워지면", and: "덥고", or: "덥거나", know: "지금 온도가 몇 도인지", decide: "몇 도부터 덥다고 볼지",
      readLine: "온도를 잰다", condLine: "온도가 __ 도 이상이면", ifDo: "온습도 센서를 손으로 감싸 따뜻하게 하면", doing: "온습도 센서를 손으로 감싸 따뜻하게 하고", orDoing: "온습도 센서를 손으로 감싸 따뜻하게 하거나", shout: "더워요!",
    },
    words: ["HOT", "COOL"],
    device: (part, p) => ({ kind: "dht", part, pin: p.pin }),
    sim: { value: (b) => b.dht().temp, hit: (v, th) => v >= th },
  },
  {
    id: "pir", role: "input", name: "사람 감지 센서", lesson: "16-tilt-pir", style: "pulse", power: "5V",
    needs: [{ role: "pin", kind: "digital", prefer: [23], part: "S" }], machine: ["Pin"], hazards: ["five-volt"],
    setup: (p) => [{ code: [`pir = Pin(${p.pin}, Pin.IN)  # 사람 감지 센서: 사람이 움직이면 1`], card: `${p.pin}번 핀의 사람 감지 센서를 pir 이라는 이름으로 준비해요` }],
    show: "pir.value()", test: () => "pir.value() == 1", flipped: () => "pir.value() == 0", interval: 0.1, wake: 30,
    phrase: {
      when: "사람이 오면", and: "사람이 오고", or: "사람이 오거나", know: "앞에서 사람이 움직이는지",
      readLine: "사람이 움직이는지 본다", condLine: "사람이 움직이면", ifDo: "사람 감지 센서 앞에서 손을 흔들면", doing: "사람 감지 센서 앞에서 손을 흔들고", orDoing: "사람 감지 센서 앞에서 손을 흔들거나", shout: "사람이 왔어요!",
    },
    words: ["MOVE", "NONE"],
    device: (part, p) => ({ kind: "pir", part, pin: p.pin }),
    sim: { value: (b, p) => b.read(p.pin), hit: (v) => v === 1 },
  },
  {
    id: "sound", role: "input", name: "소리 센서", lesson: "13-clap-dial", style: "pulse", power: "3.3V",
    needs: [{ role: "pin", kind: "adc", prefer: [36], part: "S" }], machine: ["Pin", "ADC"],
    setup: (p) => adcSetup("sound", p.pin, "소리 센서"),
    show: "sound.read()", test: (th) => `sound.read() > ${th}`, flipped: (th) => `sound.read() < ${th}`, threshold: { value: 2000, alt: 2500, unit: "" }, interval: 0.01,
    phrase: {
      when: "박수를 치면", and: "박수를 치고", or: "박수를 치거나", know: "소리가 얼마나 큰지", decide: "어느 값부터 큰 소리라고 볼지",
      readLine: "소리 크기를 잰다", condLine: "소리 값이 __ 보다 크면", ifDo: "소리 센서 가까이에서 박수를 치면", doing: "소리 센서 가까이에서 박수를 치고", orDoing: "소리 센서 가까이에서 박수를 치거나", shout: "짝!",
    },
    words: ["CLAP", "QUIET"],
    device: (part, p) => ({ kind: "sound", part, pin: p.pin }),
    sim: { value: (b, p) => b.adc(p.pin), hit: more },
  },
  {
    id: "flame", role: "input", name: "불꽃 센서", lesson: "38-disaster-alarm", style: "level", power: "3.3V",
    needs: [{ role: "pin", kind: "adc", prefer: [34], part: "S" }], machine: ["Pin", "ADC"],
    setup: (p) => adcSetup("flame", p.pin, "불꽃 센서"),
    read: () => ({ code: ["f = flame.read()"], card: "불꽃 값을 읽어 f 에 담아요" }),
    show: "f", test: (th) => `f >= ${th}`, flipped: (th) => `f <= ${th}`, threshold: { value: 1500, alt: 1000, unit: "" }, interval: 0.5,
    phrase: {
      when: "불꽃이 보이면", and: "불꽃이 보이고", or: "불꽃이 보이거나", know: "가까이에 불꽃이 있는지", decide: "어느 값부터 불꽃이라고 볼지",
      readLine: "불꽃 값을 잰다", condLine: "불꽃 값이 __ 이상이면", ifDo: "선생님과 함께 불꽃 센서 앞에 불빛을 비추면", doing: "선생님과 함께 불꽃 센서 앞에 불빛을 비추고", orDoing: "선생님과 함께 불꽃 센서 앞에 불빛을 비추거나", shout: "불이야!",
    },
    words: ["FIRE", "SAFE"],
    device: (part, p) => ({ kind: "flame", part, pin: p.pin }),
    sim: { value: (b, p) => b.adc(p.pin), hit: (v, th) => v >= th },
  },
  {
    id: "tilt", role: "input", name: "기울기 스위치", lesson: "32-smart-cane", style: "level", power: null, also: [["반대쪽 다리", "GND"], ["10kΩ 저항", "핀 쪽 다리 ↔ 3.3V"]],
    needs: [{ role: "pin", kind: "digital", prefer: [14, 27], part: "한쪽 다리" }], machine: ["Pin"], extras: ["10kΩ 저항과 브레드보드"],
    setup: (p) => [{ code: [`tilt = Pin(${p.pin}, Pin.IN)  # 기울기 스위치: 기울면 1`], card: `${p.pin}번 핀의 기울기 스위치를 tilt 라는 이름으로 준비해요` }],
    show: "tilt.value()", test: () => "tilt.value() == 1", flipped: () => "tilt.value() == 0", interval: 0.1,
    phrase: {
      when: "기울면", and: "기울고", or: "기울거나", know: "물건이 기울었는지",
      readLine: "기울었는지 본다", condLine: "기울었으면", ifDo: "기울기 스위치를 기울이면", doing: "기울기 스위치를 기울이고", orDoing: "기울기 스위치를 기울이거나", shout: "기울었어요!",
    },
    words: ["TILT", "FLAT"],
    device: (part, p) => ({ kind: "tilt", part, pin: p.pin, activeLow: true }),
    sim: { value: (b, p) => b.read(p.pin), hit: (v) => v === 1 },
  },
  {
    id: "obstacle", role: "input", name: "장애물 감지 센서", lesson: "46-parking-spots", style: "level", power: "3.3V",
    needs: [{ role: "pin", kind: "digital", prefer: [17], part: "DO" }], machine: ["Pin"],
    setup: (p) => [{ code: [`obstacle = Pin(${p.pin}, Pin.IN)  # 장애물 감지 센서: 앞에 물건이 있으면 0`], card: `${p.pin}번 핀의 장애물 감지 센서를 obstacle 이라는 이름으로 준비해요` }],
    show: "obstacle.value()", test: () => "obstacle.value() == 0", flipped: () => "obstacle.value() == 1", interval: 0.2,
    phrase: {
      when: "물건이 놓이면", and: "물건이 놓이고", or: "물건이 놓이거나", know: "센서 앞에 물건이 있는지",
      readLine: "앞에 물건이 있는지 본다", condLine: "앞에 물건이 있으면", ifDo: "장애물 감지 센서 앞에 물건을 놓으면", doing: "장애물 감지 센서 앞에 물건을 놓고", orDoing: "장애물 감지 센서 앞에 물건을 놓거나", shout: "물건이 있어요!",
    },
    words: ["ITEM", "NONE"],
    device: (part, p) => ({ kind: "obstacle", part, pin: p.pin }),
    sim: { value: (b, p) => b.read(p.pin), hit: (v) => v === 0 },
  },
  {
    id: "button", role: "input", name: "버튼", lesson: "11-button-touch", style: "level", power: null, also: [["대각선 반대쪽 다리", "GND"]],
    needs: [{ role: "pin", kind: "digital", prefer: [14, 27], part: "한쪽 다리" }], machine: ["Pin"], extras: ["브레드보드"],
    setup: (p) => [{ code: [`button = Pin(${p.pin}, Pin.IN, Pin.PULL_UP)  # 버튼: 떼면 1, 누르면 0`], card: `${p.pin}번 핀의 버튼을 button 이라는 이름으로 준비해요(누르면 0)` }],
    show: "button.value()", test: () => "button.value() == 0", flipped: () => "button.value() == 1", interval: 0.1,
    phrase: {
      when: "버튼을 누르면", and: "버튼을 누르고", or: "버튼을 누르거나", know: "버튼이 눌렸는지",
      readLine: "버튼이 눌렸는지 본다", condLine: "버튼이 눌렸으면", ifDo: "버튼을 꾹 누르면", doing: "버튼을 꾹 누르고", orDoing: "버튼을 꾹 누르거나", shout: "눌렸어요!",
    },
    words: ["PUSH", "WAIT"],
    device: (part, p) => ({ kind: "button", part, pin: p.pin, activeLow: true }),
    sim: { value: (b, p) => b.read(p.pin), hit: (v) => v === 0 },
  },
  {
    id: "touch", role: "input", name: "터치 핀", lesson: "11-button-touch", style: "level", power: null,
    needs: [{ role: "pin", kind: "touch", prefer: [4], part: "점퍼선 끝" }], machine: ["Pin", "TouchPad"],
    setup: (p) => [{ code: [`touch = TouchPad(Pin(${p.pin}))  # ${p.pin}번 핀을 터치 패드로`], card: `${p.pin}번 핀을 손이 닿는 걸 아는 터치 패드로 준비해요` }],
    show: "touch.read()", test: (th) => `touch.read() < ${th}`, flipped: (th) => `touch.read() > ${th}`, threshold: { value: 300, alt: 200, unit: "" }, interval: 0.2,
    phrase: {
      when: "손을 대면", and: "손을 대고", or: "손을 대거나", know: "손이 닿았는지", decide: "어느 값부터 닿았다고 볼지",
      readLine: "터치 값을 잰다", condLine: "터치 값이 __ 보다 작으면(손이 닿으면)", ifDo: "터치 핀의 점퍼선 끝을 손가락으로 잡으면", doing: "터치 핀의 점퍼선 끝을 손가락으로 잡고", orDoing: "터치 핀의 점퍼선 끝을 손가락으로 잡거나", shout: "닿았어요!",
    },
    words: ["TOUCH", "WAIT"],
    device: (part, p) => ({ kind: "touch", part, pin: p.pin }),
    sim: { value: (b, p) => b.touch(p.pin), hit: less },
  },
  {
    id: "knob", role: "input", name: "손잡이(가변저항)", lesson: "13-clap-dial", style: "level", power: null, also: [["양쪽 다리", "3.3V · GND"]],
    needs: [{ role: "pin", kind: "adc", prefer: [39], part: "가운데 다리" }], machine: ["Pin", "ADC"], extras: ["브레드보드"],
    setup: (p) => adcSetup("knob", p.pin, "손잡이"),
    read: () => ({ code: ["dial = knob.read()"], card: "손잡이를 돌린 만큼의 값을 읽어 dial 에 담아요" }),
    show: "dial", test: (th) => `dial > ${th}`, flipped: (th) => `dial < ${th}`, threshold: { value: 2000, alt: 3000, unit: "" }, interval: 0.2,
    phrase: {
      when: "손잡이를 돌리면", and: "손잡이를 돌리고", or: "손잡이를 돌리거나", know: "손잡이를 얼마나 돌렸는지", decide: "어느 값부터 켤지",
      readLine: "손잡이 값을 잰다", condLine: "손잡이 값이 __ 보다 크면", ifDo: "손잡이를 끝까지 돌리면", doing: "손잡이를 끝까지 돌리고", orDoing: "손잡이를 끝까지 돌리거나", shout: "돌렸어요!",
    },
    words: ["HIGH", "LOW"],
    device: (part, p) => ({ kind: "pot", part, pin: p.pin }),
    sim: { value: (b, p) => b.adc(p.pin), hit: more },
  },
  {
    id: "rfid", role: "input", name: "카드 리더기(RFID)", lesson: "22-rfid", style: "pulse", power: "3.3V",
    // 핀은 pins.ts 가 정한다: 평소 SCL 22 · SDA 21, OLED 와 함께면 SCL 18 · SDA 19 (같은 두 선을 나눠 쓰면 화면이 안 켜진다)
    needs: [], machine: ["Pin"], imports: ["from mfrc522_i2c import mfrc522", "from blocklab_rfid import *"],
    setup: (p) => [{
      code: [`rc522 = mfrc522(${p.scl}, ${p.sda}, 0x28)  # 카드 리더기 (SCL ${p.scl}번, SDA ${p.sda}번)`, "rc522.PCD_Init()"],
      card: `카드 리더기를 rc522 라는 이름으로 준비해요 (SCL ${p.scl}번, SDA ${p.sda}번)`,
    }],
    show: "", test: () => "card_present(rc522) and card_uid(rc522) in allowed", flipped: () => "card_present(rc522) and card_uid(rc522) not in allowed", interval: 0.1,
    phrase: {
      when: "카드를 대면", and: "카드를 대고", or: "카드를 대거나", know: "댄 카드가 등록된 카드인지", decide: "어느 카드를 등록할지",
      readLine: "카드를 읽는다", condLine: "등록된 카드면", ifDo: "등록한 카드를 리더기에 대면", doing: "등록한 카드를 리더기에 대고", orDoing: "등록한 카드를 리더기에 대거나", shout: "어서 오세요!",
    },
    words: ["PASS", "WAIT"],
    device: (part) => ({ kind: "rfid", part }),
    sim: { value: (b) => (b.card() === CARDS.known ? 1 : 0), hit: (v) => v === 1 },
  },
];

export const OUTPUTS: readonly OutputModule[] = [
  {
    id: "led", role: "output", name: "LED", lesson: "01-led", power: null, also: [["짧은 다리(−)", "GND"]],
    needs: [{ role: "pin", kind: "digital", prefer: [26], part: "긴 다리(+) 쪽 저항" }], machine: ["Pin"], extras: ["220Ω 저항과 브레드보드"],
    setup: (p) => [{ code: [`led = Pin(${p.pin}, Pin.OUT)  # LED → ${p.pin}번`], card: `${p.pin}번 핀의 LED 를 led 라는 이름으로 준비해요` }],
    on: () => ["led.value(1)"], off: () => ["led.value(0)"],
    phrase: { thing: "켜지는 등", act: "불을 켜고 끄는 것", onLine: "LED 를 켠다", offLine: "LED 를 끈다", check: "LED 가 켜지는지", seen: "LED 가 켜져요", rest: "LED 가 꺼져요", seenAnd: "LED 가 켜지고", restAnd: "LED 가 꺼지고", onCard: "LED 를 켜요", offCard: "LED 를 꺼요" },
    device: (part, p) => ({ kind: "led", part, pin: p.pin, color: "#e03131" }),
    sim: { on: (b, p) => b.write(p.pin, 1), off: (b, p) => b.write(p.pin, 0) },
  },
  {
    id: "rgb", role: "output", name: "RGB LED", lesson: "05-rgb-led", power: null, also: [["−", "GND"]],
    needs: [{ role: "r", kind: "digital", prefer: [27], part: "R" }, { role: "g", kind: "digital", prefer: [25], part: "G" }, { role: "b", kind: "digital", prefer: [26], part: "B" }],
    machine: ["Pin", "PWM"],
    setup: (p) => [{
      code: [`red = PWM(Pin(${p.r}))  # RGB LED 빨강 ${p.r}, 초록 ${p.g}, 파랑 ${p.b}`, `green = PWM(Pin(${p.g}))`, `blue = PWM(Pin(${p.b}))`, "red.freq(1000)", "green.freq(1000)", "blue.freq(1000)"],
      card: `RGB LED 의 세 핀(빨강 ${p.r}, 초록 ${p.g}, 파랑 ${p.b})을 밝기를 조절하는 PWM 으로 준비해요`,
    }],
    defs: () => [
      { code: ["def set_color(r, g, b):"], card: "빨강 · 초록 · 파랑 밝기(0~100)로 색을 정하는 함수 set_color 를 만들어요", given: true },
      { code: ["    red.duty(r * 10)", "    green.duty(g * 10)", "    blue.duty(b * 10)"], card: "세 색의 밝기를 PWM 값으로 바꿔 보내요", given: true },
    ],
    on: () => ["set_color(100, 0, 0)"], off: () => ["set_color(0, 100, 0)"],
    phrase: { thing: "색이 바뀌는 등", act: "등의 색을 바꾸는 것", onLine: "등을 빨강으로 바꾼다", offLine: "등을 초록으로 바꾼다", check: "RGB LED 가 빨강이 되는지", seen: "RGB LED 가 빨강이 돼요", rest: "RGB LED 가 초록이 돼요", seenAnd: "RGB LED 가 빨강이 되고", restAnd: "RGB LED 가 초록이 되고", onCard: "RGB LED 를 빨강으로 바꿔요", offCard: "RGB LED 를 초록으로 바꿔요" },
    device: (part, p) => ({ kind: "rgb", part, r: p.r, g: p.g, b: p.b }),
    sim: {
      on: (b, p) => { b.pwm(p.r, 1); b.pwm(p.g, 0); b.pwm(p.b, 0); },
      off: (b, p) => { b.pwm(p.r, 0); b.pwm(p.g, 1); b.pwm(p.b, 0); },
    },
  },
  {
    id: "buzzer", role: "output", name: "부저", lesson: "12-melody-buzzer", power: null, also: [["− 다리", "GND"]],
    needs: [{ role: "pin", kind: "digital", prefer: [25], part: "+ 다리" }], machine: ["Pin"], extras: ["브레드보드"],
    setup: (p) => [{ code: [`buzzer = Pin(${p.pin}, Pin.OUT)  # 능동 부저 → ${p.pin}번`], card: `${p.pin}번 핀의 부저를 buzzer 라는 이름으로 준비해요` }],
    on: () => ["buzzer.value(1)"], off: () => ["buzzer.value(0)"],
    phrase: { thing: "울리는 경보기", act: "소리로 알리는 것", onLine: "부저를 울린다", offLine: "부저를 끈다", check: "부저가 울리는지", seen: "부저가 삐 울려요", rest: "부저가 조용해져요", seenAnd: "부저가 삐 울리고", restAnd: "부저가 조용해지고", onCard: "부저를 울려요", offCard: "부저를 조용히 해요" },
    device: (part, p) => ({ kind: "buzzer", part, pin: p.pin, active: true }),
    sim: { on: (b, p) => b.write(p.pin, 1), off: (b, p) => b.write(p.pin, 0) },
  },
  {
    id: "servo", role: "output", name: "서보 모터", lesson: "18-servo", power: "5V",
    needs: [{ role: "pin", kind: "digital", prefer: [4], part: "주황(신호)" }], machine: ["Pin", "PWM"], hazards: ["five-volt"],
    setup: (p) => [{
      code: [`servo = PWM(Pin(${p.pin}))  # 서보 주황 신호선 → ${p.pin}번`, "servo.freq(50)", "servo.duty_u16(1638)"],
      card: `${p.pin}번 핀의 서보를 준비하고(50Hz) 처음엔 0도(닫힌 자리)에 둬요`,
    }],
    defs: () => [
      { code: ["def set_angle(servo, angle):"], card: "각도만 주면 서보를 돌려 주는 함수 set_angle 을 만들어요", given: true },
      { code: ["    servo.duty_u16(1638 + angle * 36)"], card: "각도(0~180)를 서보가 알아듣는 신호로 바꿔 보내요", given: true },
    ],
    on: () => ["set_angle(servo, 180)"], off: () => ["set_angle(servo, 0)"],
    phrase: { thing: "열리는 문", act: "문을 여닫는 것", onLine: "문(서보)을 연다", offLine: "문(서보)을 닫는다", check: "서보가 돌아 문이 열리는지", seen: "서보가 180도로 돌아 문이 열려요", rest: "서보가 0도로 돌아와 문이 닫혀요", seenAnd: "서보가 180도로 돌아 문이 열리고", restAnd: "서보가 0도로 돌아와 문이 닫히고", onCard: "서보를 180도로 돌려 문을 열어요", offCard: "서보를 0도로 돌려 문을 닫아요" },
    device: (part, p) => ({ kind: "servo", part, pin: p.pin }),
    sim: { on: (b, p) => b.servo(p.pin, 180), off: (b, p) => b.servo(p.pin, 0) },
  },
  {
    id: "relay", role: "output", name: "릴레이와 펌프", lesson: "44-smart-plant", power: "5V",
    needs: [{ role: "pin", kind: "digital", prefer: [26, 27], part: "S" }], machine: ["Pin"], hazards: ["water", "five-volt"], extras: ["물 펌프 · 호스 · 물통"],
    setup: (p) => [{ code: [`relay = Pin(${p.pin}, Pin.OUT)  # 릴레이 S → ${p.pin}번. 1 을 보내면 펌프가 돌아요`], card: `${p.pin}번 핀의 릴레이를 relay 라는 이름으로 준비해요(1 이면 펌프가 돌아요)` }],
    on: () => ["relay.value(1)"], off: () => ["relay.value(0)"],
    phrase: { thing: "물 주는 펌프", act: "물을 주고 멈추는 것", onLine: "펌프를 돌린다", offLine: "펌프를 멈춘다", check: "펌프가 물을 보내는지", seen: "릴레이가 딸깍 붙고 펌프가 물을 보내요", rest: "릴레이가 떨어지고 펌프가 멈춰요", seenAnd: "릴레이가 딸깍 붙어 펌프가 물을 보내고", restAnd: "릴레이가 떨어져 펌프가 멈추고", onCard: "릴레이를 붙여 펌프를 돌려요", offCard: "릴레이를 떼어 펌프를 멈춰요" },
    device: (part, p) => ({ kind: "relay", part, pin: p.pin }),
    sim: { on: (b, p) => b.write(p.pin, 1), off: (b, p) => b.write(p.pin, 0) },
  },
  {
    id: "fan", role: "output", name: "팬 모터", lesson: "07-fan", power: "5V",
    needs: [{ role: "a", kind: "digital", prefer: [13, 18], part: "IN+" }, { role: "b", kind: "digital", prefer: [12, 19], part: "IN-" }], machine: ["Pin"], hazards: ["power", "blade"],
    setup: (p) => [{
      code: [`motor1a = Pin(${p.a}, Pin.OUT)  # 팬 IN+ → ${p.a}번`, `motor1b = Pin(${p.b}, Pin.OUT)  # 팬 IN- → ${p.b}번`],
      card: `팬 모터의 두 핀(IN+ ${p.a}번, IN- ${p.b}번)을 준비해요`,
    }],
    on: () => ["motor1a.value(1)", "motor1b.value(0)"], off: () => ["motor1a.value(0)", "motor1b.value(0)"],
    phrase: { thing: "도는 선풍기", act: "바람을 켜고 끄는 것", onLine: "팬을 돌린다", offLine: "팬을 멈춘다", check: "팬이 도는지", seen: "팬 날개가 돌아요", rest: "팬이 멈춰요", seenAnd: "팬 날개가 돌고", restAnd: "팬이 멈추고", onCard: "한쪽만 1 로 해서 팬을 돌려요", offCard: "둘 다 0 으로 해서 팬을 멈춰요" },
    device: (part, p) => ({ kind: "fan", part, inP: p.a, inM: p.b }),
    sim: { on: (b, p) => { b.write(p.a, 1); b.write(p.b, 0); }, off: (b, p) => { b.write(p.a, 0); b.write(p.b, 0); } },
  },
  {
    id: "oled", role: "output", name: "OLED 화면", lesson: "21-oled", power: "3.3V",
    // 핀은 늘 SCL 22 · SDA 21 (pins.ts)
    needs: [], machine: ["Pin", "SoftI2C"], imports: ["import ssd1306"],
    setup: (p) => [
      { code: [`i2c = SoftI2C(scl=Pin(${p.scl}), sda=Pin(${p.sda}))  # OLED 두 선 (SCL ${p.scl}번, SDA ${p.sda}번)`], card: `OLED 화면이 쓸 두 선(SCL ${p.scl}번, SDA ${p.sda}번)을 정해요` },
      { code: ["oled = ssd1306.SSD1306_I2C(128, 64, i2c)"], card: "128x64 크기 화면을 oled 로 준비해요", given: true },
    ],
    defs: () => [
      { code: ["def show(text):"], card: "글자 한 줄을 화면에 띄우는 함수 show 를 만들어요", given: true },
      { code: ["    oled.fill(0)", "    oled.text(text, 0, 0)", "    oled.show()"], card: "화면을 지우고 글자를 적은 뒤 화면에 나타내요", given: true },
    ],
    on: (_, word) => [`show("${word}")`], off: (_, word) => [`show("${word}")`],
    phrase: { thing: "알려 주는 화면", act: "지금 상태를 화면에 알려 주는 것", onLine: "화면에 알린다", offLine: "화면을 평소 글자로 바꾼다", check: "화면 글자가 바뀌는지", seen: "화면 글자가 바뀌어요", rest: "화면이 평소 글자로 돌아와요", seenAnd: "화면 글자가 바뀌고", restAnd: "화면이 평소 글자로 돌아오고", onCard: "화면에 알리는 글자를 띄워요", offCard: "화면에 평소 글자를 띄워요" },
    device: (part) => ({ kind: "oled", part }),
    sim: { on: (b, _, word) => b.oled([word]), off: (b, _, word) => b.oled([word]) },
  },
];

/** 출력을 고르지 않았을 때 쓰는 보드의 파란 LED (2번 핀). 고르는 목록에는 없다 */
export const BUILTIN_LED: OutputModule = {
  id: "boardled", role: "output", name: "보드의 파란 LED", lesson: "01-led", power: null,
  needs: [], machine: ["Pin"],
  setup: () => [{ code: ["led = Pin(2, Pin.OUT)  # 보드에 달린 파란 LED (2번)"], card: "보드에 달린 파란 LED(2번 핀)를 led 라는 이름으로 준비해요" }],
  on: () => ["led.value(1)"], off: () => ["led.value(0)"],
  phrase: { thing: "켜지는 보드 LED", act: "보드의 불을 켜고 끄는 것", onLine: "보드의 LED 를 켠다", offLine: "보드의 LED 를 끈다", check: "보드의 파란 LED 가 켜지는지", seen: "보드의 파란 LED 가 켜져요", rest: "보드의 파란 LED 가 꺼져요", seenAnd: "보드의 파란 LED 가 켜지고", restAnd: "보드의 파란 LED 가 꺼지고", onCard: "보드의 파란 LED 를 켜요", offCard: "보드의 파란 LED 를 꺼요" },
  device: (part) => ({ kind: "led", part, pin: 2, color: "#1c7ed6" }),
  sim: { on: (b) => b.write(2, 1), off: (b) => b.write(2, 0) },
};

const BY_ID = new Map<string, ProjectModule>([...INPUTS, ...OUTPUTS, BUILTIN_LED].map((m) => [m.id, m]));

export const moduleById = (id: string): ProjectModule | undefined => BY_ID.get(id);
export const inputById = (id: string): InputModule | undefined => { const m = BY_ID.get(id); return m?.role === "input" ? m : undefined; };
export const outputById = (id: string): OutputModule | undefined => { const m = BY_ID.get(id); return m?.role === "output" ? m : undefined; };
