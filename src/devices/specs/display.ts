import type { DeviceSpec, HelperSpec, Part } from "../types";
import { I2C_ADDR, isSingleArg, pinNo, validPins } from "./common";

const numIn = (name: string, shadow: number): Part => ({ kind: "value", name, check: "Number", shadow });

/** 화면을 지우고 두 줄을 띄우는 show(a, b) — "두 줄 보여주기"(esp_oled_show) 블록의 도우미 */
export const OLED_SHOW: HelperSpec = { name: "show", params: "a, b", body: ["oled.fill(0)", "oled.text(a, 0, 20)", "oled.text(b, 0, 36)", "oled.show()"] };

/**
 * 리스트 values 를 꺾은선 그래프로 그리는 plot(values, low, high) — 「OLED 에 그래프 그리기」 블록의 도우미.
 * 화면을 지우고, 값마다 높이 y 를 구해(low 는 맨 아래 63, high 는 맨 위 0) 앞 점과 선으로 잇는다. 점 사이 간격은 128 // 값 개수.
 * 소수(23.5 ℃)도 그릴 수 있게 int(...) 로 정수 자리로 바꾼다 (oled.line 은 정수만 받는다). 빈 리스트는 0 으로 나눠 오류.
 */
export const OLED_PLOT: HelperSpec = {
  name: "plot", params: "values, low, high",
  body: [
    "oled.fill(0)",
    "step = 128 // len(values)",
    "x = 0",
    "last = 0",
    "for value in values:",
    "  y = 63 - int((value - low) * 63 / (high - low))",
    "  if x > 0:",
    "    oled.line(x - step, last, x, y, 1)",
    "  last = y",
    "  x = x + step",
    "oled.show()",
  ],
};

/**
 * OLED (esp_oled_setup). 이름 i2c/oled 고정. 글·선·사각형은 oled 의 메서드를 그대로 부른다.
 * "두 줄 보여주기"(esp_oled_show) 블록이 show(a, b) 도우미를 부른다.
 */
export const oled: DeviceSpec = {
  id: "oled", category: "display", label: "OLED", toolboxOrder: 70, colour: "#1d4ed8",
  setup: {
    blockType: "esp_oled_setup", message: "OLED 화면 준비하기 (scl 핀 %1, sda 핀 %2)",
    parts: [pinNo("SCL", 22, "bus"), pinNo("SDA", 21, "bus")],
    tooltip: "i2c 와 oled 를 만들어 OLED 화면을 준비합니다.",
    lines: (v) => [`i2c = SoftI2C(scl=Pin(${v.SCL}), sda=Pin(${v.SDA}))`, "oled = ssd1306.SSD1306_I2C(128, 64, i2c)"],
    kind: "oled",
    provides: () => ["i2c", "oled"],
    pattern: {
      lines: [
        /^i2c\s*=\s*SoftI2C\(\s*scl\s*=\s*Pin\(\s*(\d+)\s*\)\s*,\s*sda\s*=\s*Pin\(\s*(\d+)\s*\)\s*\)$/,
        /^oled\s*=\s*ssd1306\.SSD1306_I2C\(\s*128\s*,\s*64\s*,\s*i2c\s*\)$/,
      ],
      fields: ([m]) => (validPins(m[1], m[2]) ? { SCL: m[1], SDA: m[2] } : null),
    },
    libFiles: ["ssd1306.py"],
  },
  actions: [
    {
      blockType: "esp_oled_show", message: "화면에 %1 와(과) %2 보여주기",
      parts: [{ kind: "value", name: "A", shadow: "AUTO DOOR" }, { kind: "value", name: "B", shadow: "Come closer" }],
      tooltip: "show(첫째 줄, 둘째 줄) — 이 블록을 쓰면 화면을 지우고 두 줄을 띄우는 show(a, b) 함수가 함께 만들어집니다 (같은 이름의 함수 블록이 있으면 그것을 써요).",
      code: (v) => `show(${v.A}, ${v.B})`,
      helpers: [OLED_SHOW],
      pattern: { kind: "call", name: "show", args: [null, null] },
    },
    {
      blockType: "dev_oled_text", message: "OLED에 %1 을(를) (x %2, y %3) 에 적기",
      parts: [{ kind: "value", name: "TEXT", shadow: "hello" }, numIn("X", 0), numIn("Y", 0)],
      tooltip: "oled.text(글, x, y) — 화면 버퍼에 글을 적습니다. 'OLED 화면에 내보내기' 를 해야 보입니다.",
      code: (v) => `oled.text(${v.TEXT}, ${v.X}, ${v.Y})`,
      pattern: { kind: "method", name: "text", args: [null, null, null], objName: "oled" },
    },
    {
      blockType: "dev_oled_clear", message: "OLED 지우기", parts: [],
      tooltip: "oled.fill(0) — 화면 버퍼를 모두 지웁니다.",
      code: () => "oled.fill(0)",
      pattern: { kind: "method", name: "fill", args: [["0"]], objName: "oled" },
    },
    {
      blockType: "dev_oled_update", message: "OLED 화면에 내보내기", parts: [],
      tooltip: "oled.show() — 지금까지 적고 그린 것을 화면에 보여 줍니다.",
      code: () => "oled.show()",
      pattern: { kind: "method", name: "show", args: [], objName: "oled" },
    },
    {
      blockType: "dev_oled_line", message: "OLED 선 (%1,%2) 에서 (%3,%4) 까지",
      parts: [numIn("X1", 0), numIn("Y1", 0), numIn("X2", 127), numIn("Y2", 63)],
      tooltip: "oled.line(x1, y1, x2, y2, 1) — 두 점을 잇는 선을 그립니다.",
      code: (v) => `oled.line(${v.X1}, ${v.Y1}, ${v.X2}, ${v.Y2}, 1)`,
      pattern: { kind: "method", name: "line", args: [null, null, null, null, ["1"]], objName: "oled" },
    },
    {
      blockType: "dev_oled_rect", message: "OLED 사각형 (x %1, y %2, 너비 %3, 높이 %4)",
      parts: [numIn("X", 0), numIn("Y", 0), numIn("W", 40), numIn("H", 20)],
      tooltip: "oled.rect(x, y, 너비, 높이, 1) — 테두리만 있는 사각형을 그립니다.",
      code: (v) => `oled.rect(${v.X}, ${v.Y}, ${v.W}, ${v.H}, 1)`,
      pattern: { kind: "method", name: "rect", args: [null, null, null, null, ["1"]], objName: "oled" },
    },
    {
      blockType: "dev_oled_fill_rect", message: "OLED 에 채운 네모 (x %1, y %2, 너비 %3, 높이 %4)",
      parts: [numIn("X", 0), numIn("Y", 0), numIn("W", 20), numIn("H", 20)],
      tooltip: "oled.fill_rect(x, y, 너비, 높이, 1) — 속까지 하얗게 채운 사각형을 그립니다.",
      code: (v) => `oled.fill_rect(${v.X}, ${v.Y}, ${v.W}, ${v.H}, 1)`,
      pattern: { kind: "method", name: "fill_rect", args: [null, null, null, null, ["1"]], objName: "oled" },
    },
    {
      blockType: "dev_oled_plot", message: "OLED 에 리스트 %1 그래프 그리기 (아래 %2, 위 %3)",
      parts: [{ kind: "value", name: "LIST", listVar: "values" }, numIn("LOW", 0), numIn("HIGH", 50)],
      tooltip: "plot(values, 0, 50) — 리스트의 값을 왼쪽부터 꺾은선으로 그려 화면에 내보냅니다. 아래 값은 화면 맨 아래, 위 값은 맨 위예요. 이 블록을 쓰면 plot 함수가 함께 만들어집니다 (같은 이름의 함수 블록이 있으면 그것을 써요).",
      code: (v) => `plot(${v.LIST}, ${v.LOW}, ${v.HIGH})`,
      helpers: [OLED_PLOT],
      pattern: { kind: "call", name: "plot", args: [null, null, null] },
    },
  ],
  values: [],
};

/** LCD 128×32 (dev_lcd_setup). 이름 lcd 고정. Keyestudio lcd128_32 라이브러리: lcd128_32(sda, scl, 버스, 주소) */
export const lcd: DeviceSpec = {
  id: "lcd", category: "display", label: "LCD 128×32", toolboxOrder: 71, colour: "#0058af",
  setup: {
    blockType: "dev_lcd_setup", message: "LCD 128×32 준비하기 (sda 핀 %1, scl 핀 %2, 주소 %3)",
    parts: [pinNo("SDA", 21, "bus"), pinNo("SCL", 22, "bus"), { kind: "text", name: "ADDR", default: "0x3f", validate: I2C_ADDR }],
    tooltip: "lcd = lcd128_32(21, 22, 0, 0x3f) — LCD 를 켜고 지웁니다.",
    lines: (v) => [`lcd = lcd128_32(${v.SDA}, ${v.SCL}, 0, ${v.ADDR})`, "lcd.Init()", "lcd.Clear()"],
    kind: "lcd",
    provides: () => ["lcd"],
    pattern: {
      lines: [
        /^lcd\s*=\s*lcd128_32\(\s*(\d+)\s*,\s*(\d+)\s*,\s*0\s*,\s*(0x[0-9a-fA-F]+)\s*\)$/,
        /^lcd\.Init\(\s*\)$/,
        /^lcd\.Clear\(\s*\)$/,
      ],
      fields: ([m]) => (validPins(m[1], m[2]) ? { SDA: m[1], SCL: m[2], ADDR: m[3] } : null),
    },
    libFiles: ["lcd128_32.py", "lcd128_32_fonts.py"],
  },
  actions: [
    {
      blockType: "dev_lcd_text", message: "LCD %1 줄 %2 칸에 %3 적기",
      parts: [numIn("ROW", 0), numIn("COL", 0), { kind: "value", name: "TEXT", shadow: "hello" }],
      tooltip: "lcd.Cursor(줄, 칸) 다음 lcd.Display(글) — 글은 영문·숫자·기호만 보입니다.",
      code: (v) => `lcd.Cursor(${v.ROW}, ${v.COL})\nlcd.Display(${v.TEXT})`,
      // 그룹이 인자 하나씩일 때만 접는다 (`lcd.Cursor(0, f(a, b))` 를 `0, f(a` / `b)` 로 나누지 않게)
      pattern: {
        kind: "lines",
        lines: [/^lcd\.Cursor\((.+), (.+)\)$/, /^lcd\.Display\((.+)\)$/],
        values: ([c, d]) => ([c[1], c[2], d[1]].every(isSingleArg) ? { ROW: c[1], COL: c[2], TEXT: d[1] } : null),
      },
    },
    {
      blockType: "dev_lcd_clear", message: "LCD 지우기", parts: [],
      tooltip: "lcd.Clear() — 화면을 지웁니다.",
      code: () => "lcd.Clear()",
      pattern: { kind: "method", name: "Clear", args: [], objName: "lcd" },
    },
  ],
  values: [],
};

/**
 * 숫자 화면 TM1637 (dev_tm_setup). 4자리 7세그먼트 + 가운데 점(:) 모듈. 이름 tm 고정, 보드 라이브러리 tm1637.py(mcauser, MIT).
 * 숫자 · 분:초 · 글자 · 지우기 · 밝기는 tm 의 메서드를 그대로 부른다.
 */
export const tm1637: DeviceSpec = {
  id: "tm1637", category: "display", label: "숫자 화면 (TM1637)", toolboxOrder: 72, colour: "#0071ce",
  setup: {
    blockType: "dev_tm_setup", message: "숫자 화면(TM1637) 준비하기 (CLK 핀 %1, DIO 핀 %2)",
    parts: [pinNo("CLK", 18, "out"), pinNo("DIO", 19, "out")],
    tooltip: "tm = tm1637.TM1637(clk=Pin(18), dio=Pin(19)) — 네 자리 숫자 화면을 준비합니다.",
    lines: (v) => [`tm = tm1637.TM1637(clk=Pin(${v.CLK}), dio=Pin(${v.DIO}))`],
    kind: "tm1637",
    provides: () => ["tm"],
    pattern: {
      lines: [/^tm\s*=\s*tm1637\.TM1637\(\s*clk\s*=\s*Pin\(\s*(\d+)\s*\)\s*,\s*dio\s*=\s*Pin\(\s*(\d+)\s*\)\s*\)$/],
      fields: ([m]) => (validPins(m[1], m[2]) ? { CLK: m[1], DIO: m[2] } : null),
    },
    libFiles: ["tm1637.py"],
  },
  actions: [
    {
      blockType: "dev_tm_number", message: "숫자 화면에 숫자 %1 보이기",
      parts: [numIn("N", 1234)],
      tooltip: "tm.number(숫자) — -999 ~ 9999 를 오른쪽에 맞춰 보여 줍니다.",
      code: (v) => `tm.number(${v.N})`,
      pattern: { kind: "method", name: "number", args: [null], objName: "tm" },
      range: { N: { min: -999, max: 9999, label: { ko: "숫자", en: "number" } } },
    },
    {
      blockType: "dev_tm_numbers", message: "숫자 화면에 %1 : %2 보이기 (가운데 점 %3)",
      parts: [numIn("A", 12), numIn("B", 30), { kind: "dropdown", name: "COLON", options: [["켜기", "True"], ["끄기", "False"]] }],
      tooltip: "tm.numbers(앞 두 자리, 뒤 두 자리, 가운데 점) — 분:초나 시:분처럼 두 자리 숫자 둘을 보여 줍니다. 한 자리면 앞에 0 을 붙여요 (5 → 05).",
      code: (v) => `tm.numbers(${v.A}, ${v.B}, ${v.COLON})`,
      pattern: { kind: "method", name: "numbers", args: [null, null, ["True", "False"]], objName: "tm" },
      range: {
        A: { min: 0, max: 99, label: { ko: "앞 두 자리", en: "left pair" } },
        B: { min: 0, max: 99, label: { ko: "뒤 두 자리", en: "right pair" } },
      },
    },
    {
      blockType: "dev_tm_show", message: "숫자 화면에 글자 %1 보이기",
      parts: [{ kind: "value", name: "TEXT", shadow: "End " }],
      tooltip: "tm.show(글자) — 영문 · 숫자 · 빈칸 · - 를 네 칸까지 왼쪽부터 보여 줍니다.",
      code: (v) => `tm.show(${v.TEXT})`,
      pattern: { kind: "method", name: "show", args: [null], objName: "tm" },
    },
    {
      blockType: "dev_tm_clear", message: "숫자 화면 지우기", parts: [],
      tooltip: "tm.write([0, 0, 0, 0]) — 네 칸을 모두 끕니다.",
      code: () => "tm.write([0, 0, 0, 0])",
      pattern: { kind: "method", name: "write", args: [["[0, 0, 0, 0]"]], objName: "tm" },
    },
    {
      blockType: "dev_tm_brightness", message: "숫자 화면 밝기 %1 (0~7)",
      parts: [{ kind: "number", name: "LEVEL", default: 7, min: 0, max: 7 }],
      tooltip: "tm.brightness(밝기) — 0(가장 어둡게) ~ 7(가장 밝게).",
      code: (v) => `tm.brightness(${v.LEVEL})`,
      pattern: { kind: "method", name: "brightness", args: [null], objName: "tm" },
    },
  ],
  values: [],
};
