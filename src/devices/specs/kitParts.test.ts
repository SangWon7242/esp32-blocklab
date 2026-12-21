import { describe, expect, it } from "vitest";
import { forever, fromCode, ifThen, num, print, toCode, v, type B } from "../testkit";
import { DEVICES } from "../registry";

/*
 * 학생 키트 부품 블록 (센서 보강 S24~S28 · 융합 F18~F24 용):
 * 74HC595 + LED 8개(dev_sr_*), 적외선 장애물 감지 센서(dev_obstacle_*), 센서 일기 그래프(dev_oled_plot) · 리스트 통계(list_stat).
 * 모두 블록 → 코드 → 블록 → 같은 코드 (unparsed 0).
 */

const withInputs = (type: string, inputs: Record<string, B>, fields?: Record<string, unknown>): B => ({
  type, ...(fields ? { fields } : {}),
  inputs: Object.fromEntries(Object.entries(inputs).map(([k, b]) => [k, { block: b }])),
});
const get = (name: string): B => ({ type: "variables_get", fields: { VAR: v(name) } });

describe("74HC595 + LED 8개 (dev_sr_setup)", () => {
  const head = ["from machine import Pin", "", "ds = Pin(23, Pin.OUT)", "shcp = Pin(5, Pin.OUT)", "stcp = Pin(2, Pin.OUT)", "", ""];
  const showBits = [
    "def show_bits(n):",
    "    stcp.value(0)",
    "    for k in range(7, -1, -1):",
    "        bit = (n >> k) & 1",
    "        shcp.value(0)",
    "        ds.value(bit)",
    "        shcp.value(1)",
    "    stcp.value(1)",
  ];
  const showBar = ["def show_bar(k):", "    show_bits(2 ** k - 1)"];
  const setup: B = { type: "dev_sr_setup", fields: { DS: 23, SHCP: 5, STCP: 2 } };

  it("숫자 블록: 준비 세 줄 + show_bits 도우미", () => {
    const code = [...head, ...showBits, "", "", "show_bits(5)", "show_bits(255)", ""].join("\n");
    const blocks = [setup, withInputs("dev_sr_bits", { N: num(5) }), withInputs("dev_sr_bits", { N: num(255) })];
    expect(toCode(blocks)).toBe(code);
    const r = fromCode(code);
    expect(r.tops).toEqual(["procedures_defnoreturn", "start_program"]);
    expect(r.types).toEqual(["dev_sr_setup", "dev_sr_bits", "math_number", "dev_sr_bits", "math_number"]);
    expect(r.body[0].fields).toEqual({ DS: 23, SHCP: 5, STCP: 2 });
    expect(r.unparsed).toEqual([]);
    expect(r.code).toBe(code);
  });

  it("막대 블록: show_bits 다음 show_bar (부르는 것보다 먼저 정의)", () => {
    const code = [...head, ...showBits, "", "", ...showBar, "", "", "show_bar(3)", ""].join("\n");
    expect(toCode([setup, withInputs("dev_sr_bar", { K: num(3) })])).toBe(code);
    const r = fromCode(code);
    expect(r.tops).toEqual(["procedures_defnoreturn", "procedures_defnoreturn", "start_program"]);
    expect(r.types).toEqual(["dev_sr_setup", "dev_sr_bar", "math_number"]);
    expect(r.unparsed).toEqual([]);
    expect(r.code).toBe(code);
  });

  it("다른 핀 번호도 접힌다", () => {
    const code = toCode([{ type: "dev_sr_setup", fields: { DS: 14, SHCP: 27, STCP: 26 } }, withInputs("dev_sr_bits", { N: num(1) })]);
    expect(code).toContain("ds = Pin(14, Pin.OUT)\nshcp = Pin(27, Pin.OUT)\nstcp = Pin(26, Pin.OUT)\n");
    expect(fromCode(code).code).toBe(code);
  });

  it("도우미가 표준 꼴이 아니면 숫자 블록이 아니라 학생 함수 호출 (준비는 그대로 접힌다)", () => {
    const src = [...head, ...showBits.map((l) => l.replace("range(7, -1, -1)", "range(8)")), "", "", "show_bits(5)", ""].join("\n");
    const r = fromCode(src);
    expect(r.types[0]).toBe("dev_sr_setup");
    expect(r.types).not.toContain("dev_sr_bits");
    expect(r.types).toContain("procedures_callnoreturn");
    expect(r.code).toBe(src);
  });

  it("74HC595 준비가 출력 핀 선언보다 앞에 있다 (세 줄이 출력 핀 1줄과 같은 꼴)", () => {
    const ids = DEVICES.map((d) => d.id);
    expect(ids.indexOf("shift595")).toBeLessThan(ids.indexOf("pin_out"));
  });
});

describe("적외선 장애물 감지 센서 (dev_obstacle_setup)", () => {
  const val = (name: string): B => ({ type: "dev_obstacle_near", fields: { VAR: v(name) } });

  it("준비 + 앞에 물건이 있는가 → obstacle.value() == 0, 자기 블록으로 돌아온다", () => {
    const code = toCode([{ type: "dev_obstacle_setup", fields: { PIN: 17, VAR: v("obstacle") } }, forever([ifThen(val("obstacle"), [print(num(1))])])], ["obstacle"]);
    expect(code).toBe("from machine import Pin\n\nobstacle = Pin(17, Pin.IN)\n\nwhile True:\n    if obstacle.value() == 0:\n        print(1)\n");
    const r = fromCode(code);
    expect(r.types).toEqual(["dev_obstacle_setup", "flow_repeat_forever", "controls_if", "esp_print", "math_number", "dev_obstacle_near"]);
    expect(r.body[0].fields).toEqual({ VAR: v("obstacle"), PIN: 17 });
    expect(r.unparsed).toEqual([]);
    expect(r.code).toBe(code);
  });

  it("이름이 obstacle 로 시작하면(obstacle_left) 접히고, 아니면 입력 핀 준비", () => {
    const left = fromCode("from machine import Pin\n\nobstacle_left = Pin(4, Pin.IN)\n");
    expect(left.types).toEqual(["dev_obstacle_setup"]);
    const other = fromCode("from machine import Pin\n\nsensor = Pin(17, Pin.IN)\n\nif sensor.value() == 0:\n    print(1)\n");
    expect(other.types[0]).toBe("esp_pin_setup");
    expect(other.types).not.toContain("dev_obstacle_near");
  });

  it("값만 읽기(obstacle.value())는 핀 값 블록", () => {
    const r = fromCode("from machine import Pin\n\nobstacle = Pin(17, Pin.IN)\n\nprint(obstacle.value())\n");
    expect(r.types).toEqual(["dev_obstacle_setup", "esp_print", "esp_pin_read"]);
    expect(r.unparsed).toEqual([]);
  });

  it("틸트 · PIR 다음, 입력 핀보다 앞", () => {
    const ids = DEVICES.map((d) => d.id);
    expect(ids.indexOf("pir")).toBeLessThan(ids.indexOf("obstacle"));
    expect(ids.indexOf("obstacle")).toBeLessThan(ids.indexOf("pin_in"));
  });
});

describe("센서 일기: OLED 그래프 (dev_oled_plot) · 리스트 통계 (list_stat)", () => {
  const head = ["from machine import Pin, SoftI2C", "import ssd1306", "", "i2c = SoftI2C(scl=Pin(22), sda=Pin(21))", "oled = ssd1306.SSD1306_I2C(128, 64, i2c)", "", ""];
  const plotDef = [
    "def plot(values, low, high):",
    "    oled.fill(0)",
    "    step = 128 // len(values)",
    "    x = 0",
    "    last = 0",
    "    for value in values:",
    "        y = 63 - int((value - low) * 63 / (high - low))",
    "        if x > 0:",
    "            oled.line(x - step, last, x, y, 1)",
    "        last = y",
    "        x = x + step",
    "    oled.show()",
  ];

  it("그래프 블록: 리스트 칸은 변수 블록, plot 도우미가 함께 만들어진다", () => {
    const code = [...head, ...plotDef, "", "", "values = [20, 25, 30]", "plot(values, 0, 50)", ""].join("\n");
    const blocks = [
      { type: "esp_oled_setup", fields: { SCL: 22, SDA: 21 } },
      { type: "list_create_from", fields: { VAR: v("values"), ITEMS: "20, 25, 30" } },
      withInputs("dev_oled_plot", { LIST: get("values"), LOW: num(0), HIGH: num(50) }),
    ];
    expect(toCode(blocks, ["values"])).toBe(code);
    const r = fromCode(code);
    expect(r.tops).toEqual(["procedures_defnoreturn", "start_program"]);
    expect(r.types).toEqual(["esp_oled_setup", "list_create_from", "dev_oled_plot", "math_number", "variables_get", "math_number"]);
    expect(r.unparsed).toEqual([]);
    expect(r.code).toBe(code);
  });

  it("최근 N개만 남기기 · 최고 · 최저 · 평균은 있는 블록 + list_stat 로 왕복한다", () => {
    const code = [
      "values = []",
      "values.append(23)",
      "if len(values) > 20:",
      "    values.pop(0)",
      "print(max(values))",
      "print(min(values))",
      "print(sum(values) / len(values))",
      "",
    ].join("\n");
    const r = fromCode(code);
    expect(r.types).toEqual([
      "list_create", "list_append", "math_number",
      "controls_if", "list_remove_at", "math_number", "logic_compare", "calc_len", "variables_get", "math_number",
      "esp_print", "list_stat", "variables_get",
      "esp_print", "list_stat", "variables_get",
      "esp_print", "calc_arith", "list_stat", "variables_get", "calc_len", "variables_get",
    ]);
    const stat = (b: B) => b.inputs?.VALUE?.block;
    expect(r.body.filter((b) => b.type === "esp_print").map((b) => (stat(b)?.type === "list_stat" ? stat(b) : stat(b)?.inputs?.A?.block)?.fields?.OP)).toEqual(["MAX", "MIN", "SUM"]);
    expect(r.unparsed).toEqual([]);
    expect(r.code).toBe(code);
  });

  it("두 수 max(a, b) 는 그대로 계산의 큰 수 블록, 셋 이상은 코드 그대로", () => {
    expect(fromCode("print(max(3, 7))\n").types).toEqual(["esp_print", "calc_minmax", "math_number", "math_number"]);
    expect(fromCode("print(sum([1, 2]))\n").types).toContain("list_stat");
  });
});
