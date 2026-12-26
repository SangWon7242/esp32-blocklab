import type { DeviceSpec, HelperSpec } from "../types";
import { adcLines, adcPatternLines, pinNo, validPins } from "./common";

/** 메아리 시간 재기: echo 핀이 켜져 있던 시간(µs). 0.03초 안에 메아리가 안 오면 음수(-1 · -2) */
export const ECHO_TIME_CODE = "time_pulse_us(echo, 1, 30000)";

/**
 * 초음파로 거리(cm)를 재는 get_distance() — 거리 블록(esp_distance)의 도우미.
 * ① 소리 쏘기 → ② 메아리 시간 재기(메아리 시간 블록, 0.03초까지만 기다려 멈추지 않는다) → ③ cm 로 바꾸기.
 * 소리가 1cm 를 다녀오는 데 약 58µs 라 `t // 58` 이 cm. 못 들으면 999(아주 멀다): 수업 코드는 "가까우면" 움직여서
 * 놓친 한 번에 문이 열리지 않게. 함수 중간의 return 은 블록이 없어 cm 에 담아 끝에서 돌려준다.
 */
export const GET_DISTANCE: HelperSpec = {
  name: "get_distance", params: "",
  body: [
    "trig.value(1)", "time.sleep_us(10)", "trig.value(0)",
    `t = ${ECHO_TIME_CODE}`,
    "if t < 0:", "  cm = 999",
    "else:", "  cm = t // 58",
    "return cm",
  ],
  // 메아리를 끝없이 기다리던 예전 몸통 (신호를 한 번 놓치면 멈췄다). 저장된 학생 코드도 거리 블록으로 돌아온다
  oldBodies: [[
    "trig.value(1)", "time.sleep_us(10)", "trig.value(0)",
    "while not echo.value():", "  pass",
    "start = time.ticks_us()",
    "while echo.value():", "  pass",
    "stop = time.ticks_us()",
    "t = time.ticks_diff(stop, start) // 2",
    "return int(340 * t // 10000)",
  ]],
};

/**
 * 초음파 (esp_ultrasonic_setup). 이름 trig/echo 고정. 거리 블록이 get_distance() 도우미를 부른다
 * (작업판에 get_distance 함수 블록이 없으면 생성기가 GET_DISTANCE 몸통으로 만든다).
 */
export const ultrasonic: DeviceSpec = {
  id: "ultrasonic", category: "sensor", label: "초음파 센서", toolboxOrder: 46, colour: "#71bb4a",
  setup: {
    blockType: "esp_ultrasonic_setup", message: "초음파 센서 준비하기 (trig 핀 %1, echo 핀 %2)",
    parts: [pinNo("TRIG", 13, "out"), pinNo("ECHO", 12, "in")],
    tooltip: "초음파를 쏘는 trig 핀과 메아리를 듣는 echo 핀을 만듭니다. 거리는 거리 블록(get_distance())으로 읽어요.",
    lines: (v) => [`trig = Pin(${v.TRIG}, Pin.OUT)`, `echo = Pin(${v.ECHO}, Pin.IN)`],
    kind: "ultrasonic",
    provides: () => ["trig", "echo"],
    pattern: {
      lines: [/^trig\s*=\s*Pin\(\s*(\d+)\s*,\s*Pin\.OUT\s*\)$/, /^echo\s*=\s*Pin\(\s*(\d+)\s*,\s*Pin\.IN\s*\)$/],
      fields: ([t, e]) => (validPins(t[1], e[1]) ? { TRIG: t[1], ECHO: e[1] } : null),
    },
  },
  actions: [],
  values: [
    {
      blockType: "esp_distance", message: "거리 (cm)", parts: [],
      tooltip: "get_distance() — 초음파로 잰 거리(cm). 이 블록을 쓰면 거리를 재는 get_distance() 함수가 함께 만들어집니다 (같은 이름의 함수 블록이 있으면 그것을 써요).",
      code: () => "get_distance()",
      output: "Number",
      helpers: [GET_DISTANCE],
      pattern: { kind: "call", name: "get_distance", args: [] },
    },
    {
      blockType: "esp_echo_time", message: "메아리 시간 재기 (µs)", parts: [],
      tooltip: `${ECHO_TIME_CODE} — 소리를 쏜 뒤 메아리가 돌아오기까지 걸린 시간(µs). 0.03초까지만 기다리고, 못 들으면 0 보다 작은 수가 나와요.`,
      code: () => ECHO_TIME_CODE,
      output: "Number",
      pattern: { kind: "expr", regex: /^time_pulse_us\(echo, 1, 30000\)$/ },
    },
  ],
};

/**
 * 아날로그 센서 (조도·가변저항·소리·불꽃·토양 수분·수위). 준비 줄은 아날로그 핀과 같은 3줄이지만, 변수 이름이 그 센서 이름(light…)으로
 * 시작할 때만 그 센서 준비 블록으로 접는다 (아니면 뒤의 dev_adc_setup 이 잡는다 — 레지스트리에서 adc 보다 앞에 둔다).
 * 값 블록(`dev_<id>_value`)은 센서마다 따로 두어 센서 색으로 보이게 한다. kind 도 센서마다 달라서 `light.read()` 는
 * 조도 센서 값 블록으로 돌아온다. 아날로그 핀의 dev_adc_read·dev_adc_voltage 도 이 변수들을 받는다 (objKinds).
 */
export const ADC_SENSOR_KINDS = ["light", "knob", "sound", "flame", "soil", "water"] as const;

function adcSensor(id: (typeof ADC_SENSOR_KINDS)[number], label: string, subject: string, name: string, toolboxOrder: number, colour: string): DeviceSpec {
  const prefix = new RegExp(`^${id}`);
  return {
    id, category: "sensor", label, toolboxOrder, colour,
    setup: {
      blockType: `dev_${id}_setup`,
      message: `${subject} 핀 %1 에 준비하고 %2 이름 붙이기`,
      parts: [pinNo("PIN", 36, "adc"), { kind: "var", name: "VAR", default: name }],
      tooltip: `${name} = ADC(Pin(36)) — 값은 0~4095 로 읽습니다.`,
      lines: (v) => adcLines(v.VAR, v.PIN),
      kind: id,
      provides: (v) => [v.VAR],
      pattern: {
        lines: adcPatternLines(),
        fields: ([a, b, c]) => (a[1] === b[1] && a[1] === c[1] && prefix.test(a[1]) && validPins(a[2]) ? { PIN: a[2], VAR: a[1] } : null),
      },
    },
    actions: [],
    values: [
      {
        blockType: `dev_${id}_value`, message: "%1 값 (0~4095)",
        parts: [{ kind: "var", name: "VAR", default: name }],
        tooltip: `${name}.read() — 0 ~ 4095`,
        code: (v) => `${v.VAR}.read()`,
        output: "Number",
        pattern: { kind: "method", name: "read", args: [], objPart: "VAR" },
      },
    ],
  };
}

export const light = adcSensor("light", "조도 센서", "조도 센서를", "light", 40, "#5b9a1a");
export const knob = adcSensor("knob", "가변저항", "가변저항을", "knob", 41, "#5b8100");
export const sound = adcSensor("sound", "소리 센서", "소리 센서를", "sound", 42, "#918a00");
export const flame = adcSensor("flame", "불꽃 센서", "불꽃 센서를", "flame", 43, "#00935a");
/** 토양 수분 센서: 흙에 꽂은 두 탐침 사이로 전기가 잘 통할수록(흙이 촉촉할수록) 값이 커진다 */
export const soil = adcSensor("soil", "토양 수분 센서", "토양 수분 센서를", "soil", 48, "#5c6c00");
/** 수위 센서: 줄무늬 판이 물에 많이 잠길수록 값이 커진다 */
export const water = adcSensor("water", "수위 센서", "수위 센서를", "water", 49, "#20c982");

/**
 * 불쾌지수 discomfort(t, h): 온도(℃) · 습도(%)로 기상청 불쾌지수를 셈한다 — 불쾌지수 블록의 도우미 (lib-v1.17.0).
 * 초4~6 은 식을 외우지 않고 「불쾌지수(온도, 습도)」 블록 하나로 쓴다. 식은 함수 안에만 있다.
 */
export const DISCOMFORT: HelperSpec = { name: "discomfort", params: "t, h", body: ["return 0.81 * t + 0.01 * h * (0.99 * t - 14.3) + 46.3"] };

/** 온습도 센서 DHT11 (dev_dht_setup). measure() 로 잰 뒤 temperature()·humidity() 를 읽는다 */
export const dht11: DeviceSpec = {
  id: "dht11", category: "sensor", label: "온습도(DHT11)", toolboxOrder: 47, colour: "#847500",
  setup: {
    blockType: "dev_dht_setup",
    message: "온습도 센서(DHT11)를 핀 %1 에 준비하고 %2 이름 붙이기",
    parts: [pinNo("PIN", 13, "bus"), { kind: "var", name: "VAR", default: "dht11" }], // 한 선으로 신호를 주고받는다
    tooltip: "dht11 = dht.DHT11(Pin(13)) — 측정하기 뒤에 온도·습도를 읽습니다.",
    lines: (v) => [`${v.VAR} = dht.DHT11(Pin(${v.PIN}))`],
    kind: "dht",
    provides: (v) => [v.VAR],
    pattern: {
      lines: [/^(\w+)\s*=\s*dht\.DHT11\(\s*Pin\(\s*(\d+)\s*\)\s*\)$/],
      fields: ([m]) => (validPins(m[2]) ? { PIN: m[2], VAR: m[1] } : null),
    },
  },
  actions: [
    {
      blockType: "dev_dht_measure", message: "%1 측정하기",
      parts: [{ kind: "var", name: "VAR", default: "dht11" }],
      tooltip: "dht11.measure() — 온도와 습도를 새로 잽니다 (1초에 한 번쯤).",
      code: (v) => `${v.VAR}.measure()`,
      pattern: { kind: "method", name: "measure", args: [], objPart: "VAR" },
    },
  ],
  values: [
    {
      blockType: "dev_dht_temp", message: "%1 온도 (℃)",
      parts: [{ kind: "var", name: "VAR", default: "dht11" }],
      tooltip: "dht11.temperature() — 마지막으로 잰 온도(℃)",
      code: (v) => `${v.VAR}.temperature()`,
      output: "Number",
      pattern: { kind: "method", name: "temperature", args: [], objPart: "VAR" },
    },
    {
      blockType: "dev_dht_hum", message: "%1 습도 (%)",
      parts: [{ kind: "var", name: "VAR", default: "dht11" }],
      tooltip: "dht11.humidity() — 마지막으로 잰 습도(%)",
      code: (v) => `${v.VAR}.humidity()`,
      output: "Number",
      pattern: { kind: "method", name: "humidity", args: [], objPart: "VAR" },
    },
    {
      blockType: "dev_discomfort", message: "불쾌지수 (온도 %1 습도 %2)",
      parts: [{ kind: "value", name: "T", check: "Number", shadow: 25 }, { kind: "value", name: "H", check: "Number", shadow: 60 }],
      tooltip: "discomfort(온도, 습도) — 온도(℃)와 습도(%)로 불쾌지수를 셉니다. 68 이상이면 불쾌하다고 느끼는 사람이 생기기 시작해요. 이 블록을 쓰면 계산하는 discomfort 함수가 함께 만들어져요.",
      code: (v) => `discomfort(${v.T}, ${v.H})`,
      output: "Number",
      helpers: [DISCOMFORT],
      pattern: { kind: "call", name: "discomfort", args: [null, null] },
    },
  ],
};

/**
 * 자이로 센서 모듈 MPU6050 (dev_gyro_setup). 이름 i2c/gyro 고정 (OLED 와 같은 I2C 두 선 22 · 21).
 * 기울기는 가속도 센서(지구가 당기는 쪽)로, 도는 빠르기는 자이로 센서로 잰다 — 드라이버는 public/lib/mpu6050.py.
 */
export const gyro: DeviceSpec = {
  id: "gyro", category: "sensor", label: "자이로 센서(MPU6050)", toolboxOrder: 47.5, colour: "#0c7907",
  setup: {
    blockType: "dev_gyro_setup", message: "자이로 센서 준비하기 (scl 핀 %1, sda 핀 %2)",
    parts: [pinNo("SCL", 22, "bus"), pinNo("SDA", 21, "bus")],
    tooltip: "i2c 와 gyro 를 만들어 자이로 센서 모듈(MPU6050)을 준비합니다.",
    lines: (v) => [`i2c = SoftI2C(scl=Pin(${v.SCL}), sda=Pin(${v.SDA}))`, "gyro = mpu6050.MPU6050(i2c)"],
    kind: "gyro",
    provides: () => ["i2c", "gyro"],
    pattern: {
      lines: [
        /^i2c\s*=\s*SoftI2C\(\s*scl\s*=\s*Pin\(\s*(\d+)\s*\)\s*,\s*sda\s*=\s*Pin\(\s*(\d+)\s*\)\s*\)$/,
        /^gyro\s*=\s*mpu6050\.MPU6050\(\s*i2c\s*\)$/,
      ],
      fields: ([m]) => (validPins(m[1], m[2]) ? { SCL: m[1], SDA: m[2] } : null),
    },
    libFiles: ["mpu6050.py"],
  },
  actions: [],
  values: [
    {
      blockType: "dev_gyro_tilt", message: "자이로 센서의 기울어진 각도 (0~180도)", parts: [],
      tooltip: "gyro.tilt() — 평평하면 0, 어느 쪽으로든 기울일수록 커져요. 세우면 90, 뒤집으면 180 이에요.",
      code: () => "gyro.tilt()",
      output: "Number",
      pattern: { kind: "method", name: "tilt", args: [], objName: "gyro" },
    },
    {
      blockType: "dev_gyro_pitch", message: "자이로 센서의 앞뒤 기울기 (도)", parts: [],
      tooltip: "gyro.pitch() — 기판에 찍힌 X 화살표 쪽을 들면 +, 내리면 - 예요 (-90~90).",
      code: () => "gyro.pitch()",
      output: "Number",
      pattern: { kind: "method", name: "pitch", args: [], objName: "gyro" },
    },
    {
      blockType: "dev_gyro_roll", message: "자이로 센서의 옆 기울기 (도)", parts: [],
      tooltip: "gyro.roll() — 기판에 찍힌 Y 화살표 쪽을 들면 +, 내리면 - 예요 (-180~180).",
      code: () => "gyro.roll()",
      output: "Number",
      pattern: { kind: "method", name: "roll", args: [], objName: "gyro" },
    },
    {
      blockType: "dev_gyro_spin", message: "자이로 센서가 도는 빠르기 (1초에 몇 도)", parts: [],
      tooltip: "gyro.spin() — 가만히 두면 0 근처, 빨리 돌릴수록 커져요.",
      code: () => "gyro.spin()",
      output: "Number",
      pattern: { kind: "method", name: "spin", args: [], objName: "gyro" },
    },
  ],
};

/**
 * 아날로그 3줄 + 도우미로 온도를 재는 센서의 준비 패턴. 도우미가 이름을 고정해 쓰므로 그 이름일 때만 접는다
 * (다른 이름이거나 도우미가 표준 꼴이 아니면 adc 선언이 dev_adc_setup 으로 잡는다). 그래서 레지스트리에서 adc 보다 앞.
 */
const fixedAdcPattern = (name: string) => ({
  lines: adcPatternLines(),
  fields: ([a, b, c]: RegExpExecArray[]) => (a[1] === name && b[1] === name && c[1] === name && validPins(a[2]) ? { PIN: a[2] } : null),
});

/** 서미스터 온도 ntc_temperature(): 10kΩ NTC(B 3950)의 저항을 온도(℃)로 바꾼다 — 서미스터 온도 블록의 도우미 */
export const NTC_TEMPERATURE: HelperSpec = {
  name: "ntc_temperature", params: "",
  body: [
    "v = ntc.read() / 4095 * 3.3",
    "r = 10 * v / (3.3 - v)",
    "return 1 / (math.log(r / 10) / 3950 + 1 / 298.15) - 273.15",
  ],
};

/** 서미스터 (dev_ntc_setup). 이름 ntc 고정. 온도 블록이 ntc_temperature() 도우미를 부른다 */
export const ntc: DeviceSpec = {
  id: "ntc", category: "sensor", label: "온도(서미스터)", toolboxOrder: 44, colour: "#16b567",
  setup: {
    blockType: "dev_ntc_setup",
    message: "서미스터를 핀 %1 에 준비하기",
    parts: [pinNo("PIN", 36, "adc")],
    tooltip: "ntc = ADC(Pin(36)) — 서미스터를 준비합니다. 온도(℃)는 서미스터 온도 블록(ntc_temperature())으로 읽어요.",
    lines: (v) => adcLines("ntc", v.PIN),
    kind: "adc",
    provides: () => ["ntc"],
    pattern: fixedAdcPattern("ntc"),
  },
  actions: [],
  values: [
    {
      blockType: "dev_ntc_temp", message: "서미스터 온도 (℃)", parts: [],
      tooltip: "ntc_temperature() — 서미스터로 잰 온도(℃). 이 블록을 쓰면 온도를 계산하는 ntc_temperature() 함수가 함께 만들어집니다.",
      code: () => "ntc_temperature()",
      output: "Number",
      helpers: [NTC_TEMPERATURE],
      pattern: { kind: "call", name: "ntc_temperature", args: [] },
    },
  ],
};

/** LM35 온도 lm35_temperature() (10mV/℃) — LM35 온도 블록의 도우미 */
export const LM35_TEMPERATURE: HelperSpec = { name: "lm35_temperature", params: "", body: ["return lm35.read() * 330 / 4095"] };

/** LM35 온도 센서 (dev_lm35_setup). 이름 lm35 고정. 온도 블록이 lm35_temperature() 도우미를 부른다 */
export const lm35: DeviceSpec = {
  id: "lm35", category: "sensor", label: "온도(LM35)", toolboxOrder: 45, colour: "#007d51",
  setup: {
    blockType: "dev_lm35_setup",
    message: "LM35 온도 센서를 핀 %1 에 준비하기",
    parts: [pinNo("PIN", 36, "adc")],
    tooltip: "lm35 = ADC(Pin(36)) — LM35 를 준비합니다. 온도(℃)는 LM35 온도 블록(lm35_temperature())으로 읽어요.",
    lines: (v) => adcLines("lm35", v.PIN),
    kind: "adc",
    provides: () => ["lm35"],
    pattern: fixedAdcPattern("lm35"),
  },
  actions: [],
  values: [
    {
      blockType: "dev_lm35_temp", message: "LM35 온도 (℃)", parts: [],
      tooltip: "lm35_temperature() — LM35 로 잰 온도(℃). 이 블록을 쓰면 온도를 계산하는 lm35_temperature() 함수가 함께 만들어집니다.",
      code: () => "lm35_temperature()",
      helpers: [LM35_TEMPERATURE],
      output: "Number",
      pattern: { kind: "call", name: "lm35_temperature", args: [] },
    },
  ],
};
