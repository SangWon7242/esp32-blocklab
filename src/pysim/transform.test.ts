import { describe, expect, it } from "vitest";
import { sourceLine, transform, YIELD_LINE } from "./transform";

const lines = (code: string) => transform(code).code.split("\n");
/** 쉬어 갈 자리가 들어간 줄 바로 다음 줄들 (원래 코드의 어느 줄 앞에 들어갔는지) */
const stopsBefore = (code: string) => {
  const out = lines(code);
  return out.flatMap((line, i) => (line.trim() === YIELD_LINE ? [out[i + 1].trim()] : []));
};

describe("transform — 쉬어 갈 자리", () => {
  it("맨 바깥 줄마다 그 앞에 쉬어 갈 자리를 넣는다 (가져오기 · 함수 만들기 앞은 빼고)", () => {
    const code = "import time\nled = 1\ntime.sleep(1)\nprint(led)\n";
    expect(lines(code)).toEqual(["import time", YIELD_LINE, "led = 1", YIELD_LINE, "time.sleep(1)", YIELD_LINE, "print(led)", ""]);
  });

  it("반복 · 조건 안의 줄도 같은 들여쓰기로 넣는다", () => {
    const code = "while True:\n    if x:\n        time.sleep(0.5)\n    else:\n        y = 1\n    time.sleep_ms(100)\n";
    expect(lines(code)).toEqual([
      YIELD_LINE, "while True:",
      `    ${YIELD_LINE}`, "    if x:",
      `        ${YIELD_LINE}`, "        time.sleep(0.5)",
      "    else:",
      `        ${YIELD_LINE}`, "        y = 1",
      `    ${YIELD_LINE}`, "    time.sleep_ms(100)", "",
    ]);
  });

  it("else · elif · except · finally 앞에는 넣지 않는다 (문법이 깨진다)", () => {
    const code = "try:\n    a = 1\nexcept ValueError:\n    a = 2\nfinally:\n    a = 3\nif a:\n    pass\nelif b:\n    pass\nelse:\n    pass\n";
    const out = lines(code);
    for (const word of ["except ValueError:", "finally:", "elif b:", "else:"]) expect(out[out.indexOf(word) - 1].trim()).not.toBe(YIELD_LINE);
    expect(stopsBefore(code)).toEqual(["try:", "a = 1", "a = 2", "a = 3", "if a:", "pass", "pass", "pass"]);
  });

  it("글자열 · 주석 안의 time.sleep 은 그대로 둔다", () => {
    const code = 'msg = "time.sleep(1) 을 넣어요"  # time.sleep(2)\ndoc = """여러 줄\ntime.sleep(3)\nwhile True:\n"""\n# while True: time.sleep(4)\nprint(msg)\n';
    const out = transform(code);
    expect(out.code).toContain('msg = "time.sleep(1) 을 넣어요"  # time.sleep(2)');
    expect(out.code).toContain('doc = """여러 줄\ntime.sleep(3)\nwhile True:\n"""');
    expect(out.code).toContain("# while True: time.sleep(4)");
    expect(stopsBefore(code)).toEqual(['msg = "time.sleep(1) 을 넣어요"  # time.sleep(2)', 'doc = """여러 줄', "print(msg)"]);
  });

  it("여러 줄에 걸친 괄호 안에는 넣지 않는다", () => {
    const code = "notes = [\n    262,\n    294,\n]\nprint(\n    notes,\n)\n";
    expect(stopsBefore(code)).toEqual(["notes = [", "print("]);
  });

  it("한 줄짜리 반복은 몸통 앞에 붙여 쓴다", () => {
    expect(lines("while button.value() == 1: pass\n")).toEqual([YIELD_LINE, `while button.value() == 1: ${YIELD_LINE}; pass`, ""]);
    expect(lines("for i in range(3): print(i); time.sleep(1)\n")[1]).toBe(`for i in range(3): ${YIELD_LINE}; print(i); time.sleep(1)`);
    // 반복이 아닌 한 줄짜리 조건은 그대로
    expect(lines("if x: y = 1\n")).toEqual([YIELD_LINE, "if x: y = 1", ""]);
  });

  it("줄 번호 표: 바꾼 코드의 줄이 원래 몇 번 줄이었는지", () => {
    const code = "import time\n\nwhile True:\n    print(1)\n    time.sleep(1)\n";
    const t = transform(code);
    const out = t.code.split("\n");
    expect(sourceLine(t, out.indexOf("    print(1)") + 1)).toBe(4);
    expect(sourceLine(t, out.indexOf("    time.sleep(1)") + 1)).toBe(5);
    expect(sourceLine(t, out.indexOf("while True:") + 1)).toBe(3);
    // 끼워 넣은 줄은 그 뒤 줄의 번호
    expect(sourceLine(t, out.indexOf("    time.sleep(1)"))).toBe(5);
    expect(t.lineMap.length).toBe(out.length);
  });

  it("문법이 틀린 코드는 손대지 않는다 (인터프리터가 원래 줄 번호로 알려 준다)", () => {
    const code = "x = 1\nif x\n    print(x)\n";
    const t = transform(code);
    expect(t.changed).toBe(false);
    expect(t.code).toBe(code);
    expect(sourceLine(t, 2)).toBe(2);
  });
});

describe("transform — 함수", () => {
  it("함수 안의 줄에도 쉬어 갈 자리를 넣고, 함수는 async 로 · 부르는 곳은 await 로 바꾼다", () => {
    const code = "def beep(n):\n    buzzer.value(1)\n    time.sleep(n)\n    buzzer.value(0)\n\nwhile True:\n    beep(0.2)\n    x = beep(1) or 0\n";
    const t = transform(code);
    expect(t.asyncNames).toEqual(["beep"]);
    expect(t.code.split("\n")).toEqual([
      "async def beep(n):",
      `    ${YIELD_LINE}`, "    buzzer.value(1)",
      `    ${YIELD_LINE}`, "    time.sleep(n)",
      `    ${YIELD_LINE}`, "    buzzer.value(0)",
      "",
      YIELD_LINE, "while True:",
      `    ${YIELD_LINE}`, "    (await beep(0.2))",
      `    ${YIELD_LINE}`, "    x = (await beep(1)) or 0", "",
    ]);
  });

  it("함수가 함수를 부르면 둘 다 바꾼다 · 조건 안의 부름도 바꾼다", () => {
    const code = "def get():\n    return 1\ndef far():\n    return get() > 10\nwhile far() and not get():\n    pass\n";
    const t = transform(code);
    expect(t.asyncNames.sort()).toEqual(["far", "get"]);
    expect(t.code).toContain("    return (await get()) > 10");
    expect(t.code).toContain("while (await far()) and not (await get()):");
  });

  it("이름을 값으로 넘기는 함수(콜백)는 그대로 둔다 — 그 안의 sleep 도 그대로", () => {
    const code = "def on_press(pin):\n    time.sleep(0.1)\n    print(pin)\nbutton.irq(handler=on_press)\non_press(1)\n";
    const t = transform(code);
    expect(t.asyncNames).toEqual([]);
    expect(t.code).toContain("def on_press(pin):\n    time.sleep(0.1)\n    print(pin)\n");
    expect(t.code).not.toContain("await on_press");
  });

  it("람다 · 리스트 만들기 · f 글자열 · 클래스 안에서 부르는 함수는 그대로 둔다", () => {
    for (const use of ["f = lambda: get()", "xs = [get() for _ in range(3)]", 'print(f"{get()} cm")', "class A:\n    def m(self):\n        return get()"]) {
      const t = transform(`def get():\n    time.sleep(1)\n    return 1\n${use}\n`);
      expect(t.asyncNames, use).toEqual([]);
      expect(t.code, use).toContain("def get():\n    time.sleep(1)\n    return 1\n");
    }
  });

  it("바꿀 수 없는 함수가 부르는 함수도 바꾸지 않는다", () => {
    const code = "def inner():\n    time.sleep(1)\ndef outer():\n    inner()\ntimer.init(callback=outer)\ninner()\n";
    const t = transform(code);
    expect(t.asyncNames).toEqual([]);
    expect(t.code).toContain("def inner():\n    time.sleep(1)\ndef outer():\n    inner()\n");
    expect(t.code).toContain(`${YIELD_LINE}\ninner()\n`);
  });

  it("yield 가 있는 함수 · 꾸민(@) 함수 · 클래스의 메서드는 그대로 둔다", () => {
    expect(transform("def gen():\n    yield 1\nfor x in gen():\n    print(x)\n").asyncNames).toEqual([]);
    const t = transform("@deco\ndef f():\n    time.sleep(1)\nclass A:\n    def m(self):\n        time.sleep(1)\nf()\n");
    expect(t.asyncNames).toEqual([]);
    expect(t.code).toContain("@deco\ndef f():\n    time.sleep(1)\nclass A:\n    def m(self):\n        time.sleep(1)\n");
  });

  it("같은 이름의 메서드 · 속성 부름은 건드리지 않는다", () => {
    const code = "def show(text):\n    oled.fill(0)\n    oled.show()\nshow(\"A\")\n";
    const t = transform(code);
    expect(t.asyncNames).toEqual(["show"]);
    expect(t.code).toContain("    oled.show()");
    expect(t.code).toContain('(await show("A"))');
  });

  it("이름이 변수로도 쓰이면 바꾸지 않는다", () => {
    expect(transform("def show(x):\n    print(x)\nshow = 3\n").asyncNames).toEqual([]);
    expect(transform("def show(x):\n    print(x)\nprint(dict(show=1))\nshow(2)\n").asyncNames).toEqual([]);
  });
});
