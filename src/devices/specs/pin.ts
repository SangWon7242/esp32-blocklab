import type { DeviceSpec } from "../types";
import { adcLines, adcPatternLines, ORDER, pinNo, RE_NAME, RE_PIN, validPins } from "./common";

/** 핀 켜기/끄기·값 블록이 받는 변수 종류: 핀, 초음파(trig/echo), 틸트, PIR, 장애물 센서, 74HC595(ds·shcp·stcp) */
const PIN_KINDS = ["pin", "ultrasonic", "tilt", "pir", "obstacle", "shift595"];

/** 핀 출력·입력 (esp_pin_setup). 초음파 trig/echo 도 핀이므로 켜기·끄기·값 블록은 그 변수에도 맞는다 */
export const pinOut: DeviceSpec = {
  id: "pin_out", category: "pin", label: "핀", toolboxOrder: 1, colour: "#00b6b1",
  alsoIn: ["led"], // LED 는 따로 준비 블록이 없다: 출력 핀 준비·켜기·끄기를 LED 카테고리에서 꺼낸다
  // 출력 준비와 켜기·끄기는 LED 카테고리에만 (같은 블록이 두 곳에 겹쳐 보이지 않게). 핀 카테고리에는 안내 한 줄과
  // 변수 번호 핀 준비·값 내보내기·읽기만 둔다. 입력 준비는 바로 아래 입력 핀(pinIn) 블록이 맡는다
  toolboxIn: {
    pin: {
      label: "핀",
      hint: "출력 핀 준비 · 켜기 · 끄기는 「LED」 칸에 있어요",
      items: [
        { blockType: "esp_pin_setup_var", fields: { VAR: "pin1" } },
        { blockType: "dev_pin_write_value", fields: { VAR: "pin1" } },
        { blockType: "esp_pin_read" },
      ],
    },
    led: {
      label: "LED 켜고 끄기",
      items: [
        { blockType: "esp_pin_setup", fields: { VAR: "led", MODE: "OUT" } },
        { blockType: "esp_pin_write", fields: { VAR: "led", VALUE: "1" } },
        { blockType: "esp_pin_write", fields: { VAR: "led", VALUE: "0" } },
      ],
    },
  },
  setup: {
    blockType: "esp_pin_setup",
    message: "핀 %1 을(를) %2 으로 준비하고 %3 이름 붙이기",
    parts: [{ kind: "pin", name: "PIN", default: 26, dir: "mode", modeField: "MODE" }, { kind: "dropdown", name: "MODE", options: [["출력", "OUT"], ["입력", "IN"]] }, { kind: "var", name: "VAR", default: "led" }],
    tooltip: "led = Pin(26, Pin.OUT) 처럼 핀에 이름을 붙입니다. 코드 맨 위에 모입니다.",
    lines: (v) => [`${v.VAR} = Pin(${v.PIN}, Pin.${v.MODE})`],
    kind: "pin",
    provides: (v) => [v.VAR],
    pattern: {
      lines: [new RegExp(String.raw`^${RE_NAME}\s*=\s*Pin\(\s*${RE_PIN}\s*,\s*Pin\.(OUT|IN)\s*\)$`)],
      fields: ([m]) => (validPins(m[2]) ? { VAR: m[1], PIN: m[2], MODE: m[3] } : null),
    },
  },
  extraSetups: [
    {
      // 핀 번호가 변수인 준비 (4장 흐르는 불빛: for pin in pins: 안에서 led = Pin(pin, Pin.OUT)).
      // 맨 위로 올리지 않고 블록 자리에 쓴다. 핀 번호는 실행할 때 정해지므로 검사의 핀 규칙은 보지 않는다 (pin 칸이 없다)
      blockType: "esp_pin_setup_var",
      message: "변수 %1 번 핀을 %2 으로 준비하고 %3 이름 붙이기",
      parts: [{ kind: "var", name: "PINVAR", default: "pin" }, { kind: "dropdown", name: "MODE", options: [["출력", "OUT"], ["입력", "IN"]] }, { kind: "var", name: "VAR", default: "led" }],
      tooltip: "led = Pin(pin, Pin.OUT) — 변수에 든 번호의 핀에 이름을 붙입니다. 반복 안에서 핀을 하나씩 바꿔 가며 준비할 때 씁니다.",
      lines: (v) => [`${v.VAR} = Pin(${v.PINVAR}, Pin.${v.MODE})`],
      inPlace: true,
      kind: "pin",
      provides: (v) => [v.VAR],
      pattern: {
        lines: [new RegExp(String.raw`^${RE_NAME}\s*=\s*Pin\(\s*([A-Za-z_]\w*)\s*,\s*Pin\.(OUT|IN)\s*\)$`)],
        fields: ([m]) => ({ VAR: m[1], PINVAR: m[2], MODE: m[3] }),
      },
    },
  ],
  actions: [
    {
      blockType: "esp_pin_write", message: "%1 %2",
      parts: [{ kind: "var", name: "VAR", default: "led" }, { kind: "dropdown", name: "VALUE", options: [["켜기", "1"], ["끄기", "0"]] }],
      tooltip: "led.value(1) 은 켜기, led.value(0) 은 끄기",
      code: (v) => `${v.VAR}.value(${v.VALUE})`,
      pattern: { kind: "method", name: "value", args: [["0", "1"]], objPart: "VAR", objKinds: PIN_KINDS },
    },
    {
      // 0·1 이 아닌 식을 쓰는 꼴 (led.value(state) 처럼 변수 값을 그대로 내보낼 때). 0·1 글자는 위 켜기·끄기 블록이 먼저 잡는다
      blockType: "dev_pin_write_value", message: "%1 에 %2 값 내보내기",
      parts: [{ kind: "var", name: "VAR", default: "led" }, { kind: "value", name: "VALUE", shadow: 1 }],
      tooltip: "led.value(값) — 값이 1(참)이면 켜고 0(거짓)이면 꺼요. 변수나 계산 값을 그대로 내보낼 때 씁니다.",
      code: (v) => `${v.VAR}.value(${v.VALUE})`,
      pattern: { kind: "method", name: "value", args: [null], objPart: "VAR", objKinds: PIN_KINDS },
    },
  ],
  values: [
    {
      blockType: "esp_pin_read", message: "%1 값",
      parts: [{ kind: "var", name: "VAR", default: "echo" }],
      tooltip: "echo.value() — 입력 핀의 값(0 또는 1)",
      code: (v) => `${v.VAR}.value()`,
      output: ["Number", "Boolean"], // while not echo.value(): 처럼 조건에도 쓴다
      pattern: { kind: "method", name: "value", args: [], objPart: "VAR", objKinds: PIN_KINDS },
    },
  ],
};

/** PWM 핀 (esp_pwm_setup). 세기 블록은 서보 변수에도 쓴다 */
export const pwm: DeviceSpec = {
  id: "pwm", category: "pin", label: "PWM 핀", toolboxOrder: 3, colour: "#4ccaaa",
  setup: {
    blockType: "esp_pwm_setup", message: "PWM %1 을(를) 핀 %2 에 준비하기 (주파수 %3 Hz)",
    parts: [{ kind: "var", name: "VAR", default: "pwm" }, pinNo("PIN", 2, "out"), { kind: "number", name: "FREQ", default: 1000, min: 1 }],
    tooltip: "pwm = PWM(Pin(2)); pwm.freq(1000)",
    lines: (v) => [`${v.VAR} = PWM(Pin(${v.PIN}))`, `${v.VAR}.freq(${v.FREQ})`],
    kind: "pwm",
    provides: (v) => [v.VAR],
    pattern: {
      lines: [new RegExp(String.raw`^${RE_NAME}\s*=\s*PWM\(\s*Pin\(\s*${RE_PIN}\s*\)\s*\)$`), new RegExp(String.raw`^${RE_NAME}\.freq\(\s*(\d+)\s*\)$`)],
      fields: ([a, b]) => (a[1] === b[1] && validPins(a[2]) ? { VAR: a[1], PIN: a[2], FREQ: b[2] } : null),
    },
  },
  actions: [
    {
      blockType: "esp_pwm_duty", message: "%1 세기를 %2 로 정하기",
      parts: [{ kind: "var", name: "VAR", default: "pwm" }, { kind: "value", name: "DUTY", check: "Number", shadow: 32768 }],
      tooltip: "pwm.duty_u16(0~65535)",
      code: (v) => `${v.VAR}.duty_u16(${v.DUTY})`,
      pattern: { kind: "method", name: "duty_u16", args: [null], objPart: "VAR", objKinds: ["pwm", "servo"] },
      range: { DUTY: { min: 0, max: 65535, label: { ko: "세기", en: "duty" } } },
    },
    {
      blockType: "dev_pwm_freq", message: "%1 주파수를 %2 Hz 로 정하기",
      parts: [{ kind: "var", name: "VAR", default: "pwm" }, { kind: "value", name: "FREQ", check: "Number", shadow: 1000 }],
      tooltip: "pwm.freq(주파수) — 1초에 몇 번 켜고 끌지 정합니다.",
      code: (v) => `${v.VAR}.freq(${v.FREQ})`,
      // 준비 2줄(`x = PWM(Pin(n))`, `x.freq(f)`)은 최상위 준비 패턴이 먼저 접으므로 이 꼴은 그 뒤의 freq 호출만 잡는다
      pattern: { kind: "method", name: "freq", args: [null], objPart: "VAR", objKinds: ["pwm", "servo", "beeper"] },
      range: { FREQ: { min: 1, max: 40000, label: { ko: "주파수", en: "frequency" } } },
    },
  ],
  values: [], // 0~1023 세기 블록(dev_pwm_duty10)은 LED 카테고리의 밝기 LED 밑에만 둔다
};

/**
 * 풀업 입력 핀 (dev_pin_in_setup). 풀업 줄은 버튼 선언이 먼저 잡고(같은 꼴이라 버튼 블록으로 돌아온다),
 * 그대로(NONE) 줄은 esp_pin_setup 이 잡는다. 그래서 자기 준비 패턴은 풀다운(PULL_DOWN) 줄 하나뿐이다.
 */
export const pinIn: DeviceSpec = {
  id: "pin_in", category: "pin", label: "입력 핀", toolboxOrder: 2, colour: "#0ea486",
  setup: {
    blockType: "dev_pin_in_setup",
    message: "입력 핀 %1 을(를) %2 준비하고 %3 이름 붙이기",
    parts: [pinNo("PIN", 14, "in"), { kind: "dropdown", name: "PULL", options: [["풀업으로", "PULL_UP"], ["풀다운으로", "PULL_DOWN"], ["그대로", "NONE"]] }, { kind: "var", name: "VAR", default: "button" }],
    tooltip: "button = Pin(14, Pin.IN, Pin.PULL_UP) — 풀업이면 누르지 않을 때 1, 풀다운이면 누르지 않을 때 0 입니다.",
    lines: (v) => [v.PULL === "NONE" ? `${v.VAR} = Pin(${v.PIN}, Pin.IN)` : `${v.VAR} = Pin(${v.PIN}, Pin.IN, Pin.${v.PULL})`],
    kind: "pin",
    provides: (v) => [v.VAR],
    pattern: {
      lines: [new RegExp(String.raw`^${RE_NAME}\s*=\s*Pin\(\s*${RE_PIN}\s*,\s*Pin\.IN\s*,\s*Pin\.PULL_DOWN\s*\)$`)],
      fields: ([m]) => (validPins(m[2]) ? { PIN: m[2], PULL: "PULL_DOWN", VAR: m[1] } : null),
    },
  },
  actions: [],
  values: [],
};

/** 아날로그 핀 (dev_adc_setup). 0~4095 로 읽는다. 조도·가변저항·소리·불꽃·토양 수분·수위 센서도 이 3줄로 접힌다 */
/** 아날로그 값·전압 블록이 받는 변수 종류: 아날로그 핀과 아날로그 센서 여섯 */
const ADC_KINDS = ["adc", "light", "knob", "sound", "flame", "soil", "water"];

export const adc: DeviceSpec = {
  id: "adc", category: "pin", label: "아날로그 핀", toolboxOrder: 4, colour: "#009eb1",
  setup: {
    blockType: "dev_adc_setup",
    message: "아날로그 핀 %1 을(를) 준비하고 %2 이름 붙이기",
    parts: [pinNo("PIN", 36, "adc"), { kind: "var", name: "VAR", default: "adc" }],
    tooltip: "adc = ADC(Pin(36)) — 0~3.3V 를 0~4095 로 읽습니다 (11dB 감쇠, 12비트).",
    lines: (v) => adcLines(v.VAR, v.PIN),
    kind: "adc",
    provides: (v) => [v.VAR],
    pattern: {
      lines: adcPatternLines(),
      fields: ([a, b, c]) => (a[1] === b[1] && a[1] === c[1] && validPins(a[2]) ? { PIN: a[2], VAR: a[1] } : null),
    },
  },
  actions: [],
  values: [
    {
      blockType: "dev_adc_read", message: "%1 값 (0~4095)",
      parts: [{ kind: "var", name: "VAR", default: "adc" }],
      tooltip: "adc.read() — 0(0V) ~ 4095(3.3V)",
      code: (v) => `${v.VAR}.read()`,
      output: "Number",
      pattern: { kind: "method", name: "read", args: [], objPart: "VAR", objKinds: ADC_KINDS },
    },
    {
      blockType: "dev_adc_voltage", message: "%1 전압 (V)",
      parts: [{ kind: "var", name: "VAR", default: "adc" }],
      tooltip: "adc.read() * 3.3 / 4095 — 읽은 값을 전압으로",
      code: (v) => `${v.VAR}.read() * 3.3 / 4095`,
      output: "Number",
      order: ORDER.MULTIPLICATIVE,
      pattern: { kind: "expr", regex: /^(\w+)\.read\(\) \* 3\.3 \/ 4095$/, objPart: "VAR", objKinds: ADC_KINDS },
    },
  ],
};
