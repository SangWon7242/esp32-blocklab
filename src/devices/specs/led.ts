import type { DeviceSpec, HelperSpec } from "../types";
import { factor, isSingleOperand, unfactor, pinNo, RE_NAME, RE_PIN, validPins } from "./common";

/**
 * 밝기 LED (dev_led_pwm_setup). PWM 2줄과 같은 꼴이지만 freq 가 1000 이고 이름이 led… 일 때만 접는다 (아니면 pwm 선언이 잡는다).
 * 그래서 레지스트리에서 pwm 보다 앞에 둔다. 장치 kind 는 pwm 이라 세기 블록은 PWM 핀에도 쓸 수 있다.
 */
export const ledPwm: DeviceSpec = {
  id: "led_pwm", category: "led", label: "밝기 LED", toolboxOrder: 11, colour: "#c38100",
  setup: {
    blockType: "dev_led_pwm_setup",
    message: "밝기 조절 LED를 핀 %1 에 준비하고 %2 이름 붙이기",
    parts: [pinNo("PIN", 26, "out"), { kind: "var", name: "VAR", default: "led" }],
    tooltip: "led = PWM(Pin(26)); led.freq(1000) — 밝기를 0~1023 세기로 조절합니다.",
    lines: (v) => [`${v.VAR} = PWM(Pin(${v.PIN}))`, `${v.VAR}.freq(1000)`],
    kind: "pwm",
    provides: (v) => [v.VAR],
    pattern: {
      lines: [new RegExp(String.raw`^${RE_NAME}\s*=\s*PWM\(\s*Pin\(\s*${RE_PIN}\s*\)\s*\)$`), new RegExp(String.raw`^${RE_NAME}\.freq\(\s*(\d+)\s*\)$`)],
      // esp_pwm_setup 의 기본 주파수도 1000 이라 같은 줄을 낸다. 이름이 led 로 시작할 때만 밝기 LED 로 접는다 (나머지는 pwm 선언이 잡는다)
      fields: ([a, b]) => (a[1] === b[1] && b[2] === "1000" && /^led/.test(a[1]) && validPins(a[2]) ? { PIN: a[2], VAR: a[1] } : null),
    },
  },
  actions: [
    {
      blockType: "dev_led_brightness", message: "%1 밝기를 %2 % 로",
      parts: [{ kind: "var", name: "VAR", default: "led" }, { kind: "value", name: "PCT", check: "Number", shadow: 50 }],
      // 초4~6 이 읽기 쉽게 `int(퍼센트 * 1023 / 100)` 대신 퍼센트 × 10 (세기 0~1000, lib-v1.17.0). RGB 의 set_color 몸통도 같은 꼴
      tooltip: "led.duty(퍼센트 * 10) — 밝기 0~100(%) 에 10을 곱한 세기. 0 은 꺼짐, 100 은 가장 밝게",
      code: (v) => `${v.VAR}.duty(${factor(v.PCT)} * 10)`,
      // method 패턴이면 인자 식이 계산 블록으로 풀려 dev_pwm_duty10 으로 돌아온다. 1줄 lines 패턴으로 자기 블록으로 되돌린다
      pattern: {
        kind: "lines", objPart: "VAR",
        lines: [/^(\w+)\.duty\((.+) \* 10\)$/],
        values: ([m]) => (isSingleOperand(m[2]) ? { VAR: m[1], PCT: unfactor(m[2]) } : null),
      },
      range: { PCT: { min: 0, max: 100, label: { ko: "밝기", en: "brightness" } } },
    },
    {
      blockType: "dev_pwm_duty10", message: "%1 세기를 %2 로 정하기 (0~1023)",
      parts: [{ kind: "var", name: "VAR", default: "led" }, { kind: "value", name: "DUTY", check: "Number", shadow: 512 }],
      tooltip: "led.duty(0~1023)",
      code: (v) => `${v.VAR}.duty(${v.DUTY})`,
      // RGB LED(red/green/blue)·DC 모터(motor1a/motor1b) 핀도 0~1023 세기로 쓴다 (set_color·forward 함수 몸통)
      pattern: { kind: "method", name: "duty", args: [null], objPart: "VAR", objKinds: ["pwm", "rgb", "motor"] },
      range: { DUTY: { min: 0, max: 1023, label: { ko: "세기", en: "duty" } } },
    },
  ],
  values: [],
};

/** LED: 준비 블록은 핀 출력(esp_pin_setup, pinOut.alsoIn)을 쓴다. 깜빡이기는 반복 블록으로 돌아온다 */
export const led: DeviceSpec = {
  id: "led", category: "led", label: "LED", toolboxOrder: 10, colour: "#c99c00",
  actions: [
    {
      blockType: "dev_led_blink", message: "%1 을(를) %2 초 간격으로 %3 번 깜빡이기",
      parts: [{ kind: "var", name: "VAR", default: "led" }, { kind: "value", name: "SEC", check: "Number", shadow: 0.5 }, { kind: "value", name: "TIMES", check: "Number", shadow: 3 }],
      tooltip: "켜고 기다리고 끄고 기다리기를 정한 번만큼 되풀이합니다.",
      code: (v) => [`for i in range(${v.TIMES}):`, `    ${v.VAR}.value(1)`, `    time.sleep(${v.SEC})`, `    ${v.VAR}.value(0)`, `    time.sleep(${v.SEC})`].join("\n"),
      pattern: { kind: "none" },
      varKinds: ["pin"],
      range: { TIMES: { min: 1, max: 1000, label: { ko: "횟수", en: "times" } } },
    },
  ],
  values: [],
};

const RGB_NAMES = ["red", "green", "blue"] as const;
const hex2 = (n: number) => n.toString(16).padStart(2, "0");

/**
 * 색을 정하는 set_color(r, g, b) — RGB 색 블록들의 도우미. 세 색의 밝기를 0~100(%) 로 받아 10을 곱해 세기(0~1000)로 보낸다.
 * 초4~6 이 읽기 쉽게 0~255 · `* 1023 // 255` 환산 대신 퍼센트 × 10 (lib-v1.17.0). 세기 1000 은 최대(1023)와 눈으로 구별되지 않는다.
 */
export const SET_COLOR: HelperSpec = { name: "set_color", params: "r, g, b", body: ["red.duty(r * 10)", "green.duty(g * 10)", "blue.duty(b * 10)"] };

/** 색 고르기의 0~255 ↔ set_color 의 0~100(%). 퍼센트 → 0~255 는 둥글리면 다시 같은 퍼센트로 돌아온다(255/100 > 1) */
const toPercent = (n: number) => Math.round((n * 100) / 255);
const fromPercent = (p: number) => Math.round((p * 255) / 100);

/** RGB LED (dev_rgb_setup). 이름 red/green/blue 고정. 색 블록들이 set_color(r, g, b) 도우미 (각각 0~100%) 를 부른다 */
export const rgb: DeviceSpec = {
  id: "rgb", category: "led", label: "RGB LED", toolboxOrder: 12, colour: "#9ba624",
  setup: {
    blockType: "dev_rgb_setup",
    message: "RGB LED 준비하기 (빨강 핀 %1, 초록 핀 %2, 파랑 핀 %3)",
    parts: [pinNo("R", 27, "out"), pinNo("G", 25, "out"), pinNo("B", 26, "out")],
    tooltip: "red/green/blue PWM 핀을 만듭니다. 색은 RGB 색 블록(set_color(r, g, b))으로 정해요.",
    lines: (v) => [
      `red = PWM(Pin(${v.R}))`, `green = PWM(Pin(${v.G}))`, `blue = PWM(Pin(${v.B}))`,
      "red.freq(1000)", "green.freq(1000)", "blue.freq(1000)",
    ],
    kind: "rgb",
    provides: () => [...RGB_NAMES],
    pattern: {
      lines: [
        ...RGB_NAMES.map((n) => new RegExp(String.raw`^${n}\s*=\s*PWM\(\s*Pin\(\s*(\d+)\s*\)\s*\)$`)),
        ...RGB_NAMES.map((n) => new RegExp(String.raw`^${n}\.freq\(\s*1000\s*\)$`)),
      ],
      fields: ([r, g, b]) => (validPins(r[1], g[1], b[1]) ? { R: r[1], G: g[1], B: b[1] } : null),
    },
  },
  actions: [
    // 리터럴 셋은 색 블록으로 돌아오도록 dev_rgb_set 보다 앞에 둔다 (lines 패턴은 call 보다 먼저 본다)
    {
      blockType: "dev_rgb_colour", message: "RGB 색 %1",
      parts: [{ kind: "colour", name: "COLOUR", default: "#ff69b4" }],
      tooltip: "고른 색으로 set_color(r, g, b) 를 부릅니다. 이 블록을 쓰면 set_color 함수가 함께 만들어집니다 (같은 이름의 함수 블록이 있으면 그것을 써요).",
      code: (v) => `set_color(${[1, 3, 5].map((i) => toPercent(parseInt(v.COLOUR.slice(i, i + 2), 16))).join(", ")})`,
      helpers: [SET_COLOR],
      pattern: {
        kind: "lines",
        lines: [/^set_color\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)$/],
        values: ([m]) => {
          const ns = [m[1], m[2], m[3]].map(Number);
          return ns.every((n) => n <= 100) ? { COLOUR: "#" + ns.map((n) => hex2(fromPercent(n))).join("") } : null;
        },
      },
    },
    {
      blockType: "dev_rgb_set", message: "RGB 색 정하기 (빨강 %1 초록 %2 파랑 %3)",
      parts: [
        { kind: "value", name: "R", check: "Number", shadow: 100 },
        { kind: "value", name: "G", check: "Number", shadow: 41 },
        { kind: "value", name: "B", check: "Number", shadow: 71 },
      ],
      tooltip: "set_color(빨강, 초록, 파랑) — 각각 밝기 0~100(%)",
      code: (v) => `set_color(${v.R}, ${v.G}, ${v.B})`,
      helpers: [SET_COLOR],
      pattern: { kind: "call", name: "set_color", args: [null, null, null] },
      range: {
        R: { min: 0, max: 100, label: { ko: "빨강", en: "red" } },
        G: { min: 0, max: 100, label: { ko: "초록", en: "green" } },
        B: { min: 0, max: 100, label: { ko: "파랑", en: "blue" } },
      },
    },
    {
      blockType: "dev_rgb_off", message: "RGB 끄기", parts: [],
      tooltip: "set_color(0, 0, 0)",
      code: () => "set_color(0, 0, 0)",
      helpers: [SET_COLOR],
      pattern: { kind: "none" }, // 검은색 색 블록으로 돌아온다
    },
  ],
  values: [],
};

/** LED 를 차례로 켜는 flow_leds(ms) — "LED 차례로 켜기" 블록의 도우미 */
export const FLOW_LEDS: HelperSpec = {
  name: "flow_leds", params: "ms",
  body: ["for pin in pins:", "  led = Pin(pin, Pin.OUT)", "  led.value(1)", "  time.sleep_ms(ms)", "  led.value(0)"],
};

/**
 * 흐르는 LED (dev_flow_setup). 이름 pins 고정. "LED 차례로 켜기" 블록이 flow_leds(ms) 도우미를 부른다.
 * `pins = [...]` 는 흔한 리스트라 코드가 flow_leds 를 정의하거나 부를 때만 이 준비로 접는다 (foldOnlyWith. 아니면 리스트 만들기).
 */
export const flowLed: DeviceSpec = {
  id: "flow_led", category: "led", label: "흐르는 LED", toolboxOrder: 13, colour: "#ea913a",
  setup: {
    blockType: "dev_flow_setup",
    message: "흐르는 LED 준비하기 (핀 목록 %1)",
    parts: [{ kind: "text", name: "PINS", default: "18, 5, 14, 17, 26", validate: /^\d+(\s*,\s*\d+)*$/ }],
    tooltip: "LED 핀 번호 목록 pins 를 만듭니다. LED 차례로 켜기 블록(flow_leds(ms))이 이 목록을 써요.",
    lines: (v) => [`pins = [${v.PINS}]`],
    foldOnlyWith: ["flow_leds"],
    kind: "flow",
    provides: () => ["pins"],
    pattern: {
      lines: [/^pins\s*=\s*\[([\d,\s]+)\]$/],
      fields: ([m]) => {
        const pins = m[1].split(",").map((s) => s.trim()).filter(Boolean);
        return pins.length && validPins(...pins) ? { PINS: pins.join(", ") } : null;
      },
    },
  },
  actions: [
    {
      blockType: "dev_flow_run", message: "LED 차례로 켜기 (간격 %1 ms)",
      parts: [{ kind: "value", name: "MS", check: "Number", shadow: 100 }],
      tooltip: "flow_leds(ms) — 목록의 LED 를 하나씩 켰다 끕니다. 이 블록을 쓰면 flow_leds 함수가 함께 만들어집니다 (같은 이름의 함수 블록이 있으면 그것을 써요).",
      code: (v) => `flow_leds(${v.MS})`,
      helpers: [FLOW_LEDS],
      pattern: { kind: "call", name: "flow_leds", args: [null] },
    },
  ],
  values: [],
};

/**
 * 74HC595 에 8칸(n 의 비트 0~7)을 밀어 넣고 한꺼번에 내보내는 show_bits(n) — 「LED 8개에 숫자 보이기」 블록의 도우미.
 * 7번 칸부터 0번 칸까지 차례로: 칸 값(0 · 1)을 ds 에 두고 shcp 를 0 → 1 로 한 번 톡(한 칸 밀기). 다 밀면 stcp 를 0 → 1 로 톡(내보내기).
 * 그래서 n 의 k 번째 비트가 1 이면 Qk 에 꽂은 LED 가 켜진다 (1 → Q0 만, 255 → 모두).
 */
export const SHOW_BITS: HelperSpec = {
  name: "show_bits", params: "n",
  body: [
    "stcp.value(0)",
    "for k in range(7, -1, -1):",
    "  bit = (n >> k) & 1",
    "  shcp.value(0)",
    "  ds.value(bit)",
    "  shcp.value(1)",
    "stcp.value(1)",
  ],
};

/** 앞에서부터 k 개(0~8)만 켜는 show_bar(k) — 2 ** k - 1 은 아래 k 칸이 모두 1 인 수 (3 → 0b111 = 7) */
export const SHOW_BAR: HelperSpec = { name: "show_bar", params: "k", body: ["show_bits(2 ** k - 1)"] };

/**
 * 시프트 레지스터 74HC595 + LED 8개 (dev_sr_setup). 이름 ds(데이터) · shcp(밀기 시계) · stcp(내보내기) 고정 — 칩 다리 이름과 같다.
 * 키트 배선: DS 23 · SHCP 5 · STCP 2, Q0~Q7 에 LED 와 220Ω. 세 줄은 출력 핀 1줄과 같은 꼴이라 레지스트리에서 pinOut 보다 앞에 둔다
 * (이 세 이름이 연달아 있을 때만 접힌다). 숫자 블록이 show_bits(n), 막대 블록이 show_bar(k) · show_bits(n) 도우미를 부른다.
 */
export const shift595: DeviceSpec = {
  id: "shift595", category: "led", label: "LED 8개 (74HC595)", toolboxOrder: 14, colour: "#c3bb38",
  setup: {
    blockType: "dev_sr_setup",
    message: "74HC595 준비하기 (DS 핀 %1, SHCP 핀 %2, STCP 핀 %3)",
    parts: [pinNo("DS", 23, "out"), pinNo("SHCP", 5, "out"), pinNo("STCP", 2, "out")],
    tooltip: "칩의 세 다리 ds(데이터) · shcp(한 칸 밀기) · stcp(내보내기)를 출력 핀으로 준비합니다. 칩의 Q0~Q7 에 LED 8개를 꽂아요.",
    lines: (v) => [`ds = Pin(${v.DS}, Pin.OUT)`, `shcp = Pin(${v.SHCP}, Pin.OUT)`, `stcp = Pin(${v.STCP}, Pin.OUT)`],
    kind: "shift595",
    provides: () => ["ds", "shcp", "stcp"],
    pattern: {
      lines: [
        /^ds\s*=\s*Pin\(\s*(\d+)\s*,\s*Pin\.OUT\s*\)$/,
        /^shcp\s*=\s*Pin\(\s*(\d+)\s*,\s*Pin\.OUT\s*\)$/,
        /^stcp\s*=\s*Pin\(\s*(\d+)\s*,\s*Pin\.OUT\s*\)$/,
      ],
      fields: ([a, b, c]) => (validPins(a[1], b[1], c[1]) ? { DS: a[1], SHCP: b[1], STCP: c[1] } : null),
    },
  },
  actions: [
    {
      blockType: "dev_sr_bits", message: "LED 8개에 숫자 %1 보이기 (0~255)",
      parts: [{ kind: "value", name: "N", check: "Number", shadow: 5 }],
      tooltip: "show_bits(n) — n 을 0 · 1 여덟 칸(2진수)으로 보고, 1 인 칸의 LED 를 켭니다 (5 = 0b101 → Q0 · Q2). 이 블록을 쓰면 show_bits 함수가 함께 만들어집니다 (같은 이름의 함수 블록이 있으면 그것을 써요).",
      code: (v) => `show_bits(${v.N})`,
      helpers: [SHOW_BITS],
      pattern: { kind: "call", name: "show_bits", args: [null] },
      range: { N: { min: 0, max: 255, label: { ko: "숫자", en: "number" } } },
    },
    {
      blockType: "dev_sr_bar", message: "LED 막대 %1 칸 켜기 (0~8)",
      parts: [{ kind: "value", name: "K", check: "Number", shadow: 3 }],
      tooltip: "show_bar(k) — Q0 부터 k 개의 LED 를 켜고 나머지는 끕니다 (막대그래프). 이 블록을 쓰면 show_bits · show_bar 함수가 함께 만들어집니다.",
      code: (v) => `show_bar(${v.K})`,
      helpers: [SHOW_BITS, SHOW_BAR],
      pattern: { kind: "call", name: "show_bar", args: [null] },
      range: { K: { min: 0, max: 8, label: { ko: "칸 수", en: "count" } } },
    },
  ],
  values: [],
};
