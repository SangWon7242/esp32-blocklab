import { describe, expect, it } from "vitest";
import { getChapter, loadChapters } from "./content";
import { allSteps, stepStates } from "./gating";
import { judge } from "./judge";
import { blankLines } from "@/lint/blanks";
import { computeLintView } from "@/app/lab/useLint";
import { BLANK, REWRITE_START_FILE, REWRITE_STEP_ID, blankAnswers, blankChoices, blankCode, definedNames, directCode, rewriteDiff, usedChoices, withRewrite } from "./rewrite";
import { judgeSnapshot } from "./snapshot";

const LED = `from machine import Pin, ADC
import time

light = ADC(Pin(34))
led = Pin(26, Pin.OUT)

while True:
    value = light.read()  # 밝기 값
    if value > 2500:
        led.value(1)
    else:
        led.value(0)
    time.sleep(0.5)
`;

describe("rewriteDiff", () => {
  it("같은 코드는 null — 주석 · 빈 줄 · 공백 · 숫자 · 문자열 안 · import 순서는 보지 않는다", () => {
    expect(rewriteDiff(LED, LED)).toBeNull();
    const mine = `import time
from machine import ADC, Pin
light=ADC( Pin(35) )

led = Pin(25, Pin.OUT)   # 내 핀
while True:
    value = light.read()
    if value>1800:
        led.value(1)
    else:
        led.value(0)
    time.sleep(1)`;
    expect(rewriteDiff(mine, LED)).toBeNull();
    expect(rewriteDiff('print("안녕")', "print('잘 가')")).toBeNull();
  });

  it("다르면 학생 코드에서 처음 달라지는 줄 번호", () => {
    const wrong = LED.replace("if value > 2500:", "if value < 2500:");
    expect(rewriteDiff(wrong, LED)).toBe(9);
    // 들여쓰기 깊이가 다르면 다르다
    expect(rewriteDiff(LED.replace("        led.value(1)", "    led.value(1)"), LED)).toBe(10);
    // 2칸 들여쓰기도 깊이가 같으면 같다
    expect(rewriteDiff(LED.replace(/^ {4}/gm, "  "), LED)).toBeNull();
  });

  it("짧으면 마지막 줄 다음, 길면 넘친 줄, import 가 다르면 그 import 줄", () => {
    const short = LED.split("\n").slice(0, 8).join("\n");
    expect(rewriteDiff(short, LED)).toBe(9);
    expect(rewriteDiff(`${LED}print(1)\n`, LED)).toBe(14);
    expect(rewriteDiff(LED.replace("import time", "import utime"), LED)).toBe(2);
    expect(rewriteDiff("", LED)).toBe(1);
  });
});

describe("시작 코드", () => {
  it("빈칸: import 는 두고 나머지 줄을 하나 걸러 비운다 (줄 끝 주석은 힌트로 남김)", () => {
    const lines = blankCode(LED).split("\n");
    expect(lines[0]).toBe("from machine import Pin, ADC");
    expect(lines[3]).toBe("light = ADC(Pin(34))");
    expect(lines[4]).toBe(BLANK);
    expect(lines[7]).toBe(`    ${BLANK}  # 밝기 값`);
    const blanks = lines.filter((l) => l.includes(BLANK)).length;
    expect(blanks).toBe(4);
  });

  it("직접: 쓸 이름만 알려 준다", () => {
    expect(definedNames(LED)).toEqual(["light", "led", "value"]);
    expect(directCode(LED)).toContain("# 쓸 이름: light, led, value");
    expect(directCode(LED)).not.toContain("Pin(");
  });
});

describe("빈칸 보기 조각", () => {
  const start = blankCode(LED);

  it("blankAnswers: 빈칸 줄 번호와 들어갈 코드 (주석 · 들여쓰기 뗌)", () => {
    expect(blankAnswers(LED)).toEqual([
      { line: 5, text: "led = Pin(26, Pin.OUT)" },
      { line: 8, text: "value = light.read()" },
      { line: 10, text: "led.value(1)" },
      { line: 12, text: "led.value(0)" },
    ]);
    expect(blankLines(start)).toEqual([5, 8, 10, 12]);
  });

  it("blankChoices: 답을 모두 담고, 같은 seed 면 같은 순서, 정답 순서 그대로는 아니다", () => {
    const a = blankChoices(LED, "14/rewrite");
    expect([...a].sort()).toEqual(blankAnswers(LED).map((x) => x.text).sort());
    expect(blankChoices(LED, "14/rewrite")).toEqual(a);
    expect(a).not.toEqual(blankAnswers(LED).map((x) => x.text));
  });

  it("보기의 낱말 사이 공백과 스마트 따옴표를 구별한다", () => {
    expect(usedChoices("foriinrange(1):", "____", ["for i in range(1):"])).toEqual([false]);
    expect(usedChoices("print(“cm”)", "____", ['print("cm")'])).toEqual([true]);
  });

  it("usedChoices: 시작 코드보다 늘어난 만큼만 썼다고 본다", () => {
    const choices = ["led.value(1)", "led.value(0)", "led.value(1)"];
    const one = start.replace(/^ {8}____$/m, "        led.value(1)");
    expect(usedChoices(start, start, choices)).toEqual([false, false, false]);
    expect(usedChoices(one, start, choices)).toEqual([true, false, false]);
    expect(usedChoices(one.replace("led.value(1)", "led . value ( 1 )"), start, choices)).toEqual([true, false, false]);
  });

  it("빈칸이 남으면 문법 오류 대신 빈칸 안내, 판정도 빈칸 수를 알려 준다", () => {
    const code = "while True:\n    ____  # 0 → 1022 까지\n        pwm.duty(i)\n";
    const view = computeLintView({ snapshot: null, source: "code", code, parseError: { line: 3, message: "문법 오류" } });
    expect(view.issues).toHaveLength(1);
    expect(view.issues[0]).toMatchObject({ id: "blank", level: "info", line: 2 });
    expect(view.issues[0].ko).toContain("빈칸");
    const r = judge([{ rewriteOf: { file: "main.py" }, fail: "다름" }], { code }, { "main.py": LED });
    expect(r.failures[0]).toContain("빈칸");
  });
});

describe("withRewrite", () => {
  const ch14 = getChapter("14-light-sensor")!;

  it("off 는 그대로, blank · direct 는 성찰 바로 앞에 코드만 쓰는 미션을 붙인다", () => {
    expect(withRewrite(ch14, "off")).toBe(ch14);
    for (const level of ["blank", "direct"] as const) {
      const ch = withRewrite(ch14, level);
      const steps = allSteps(ch);
      const i = steps.findIndex((s) => s.id === REWRITE_STEP_ID);
      expect(steps[i + 1].type).toBe("reflect");
      const step = steps[i];
      expect(step.type === "mission" && step.rewrite).toBe(level);
      expect(ch.files[REWRITE_START_FILE]).toBe(level === "blank" ? blankCode(ch14.files["step2_night_led.py"]) : directCode(ch14.files["step2_night_led.py"]));
      // 원래 챕터는 그대로
      expect(allSteps(ch14).some((s) => s.id === REWRITE_STEP_ID)).toBe(false);
      expect(withRewrite(ch, level)).toBe(ch);
    }
  });

  it("성찰까지 마친 학생에게는 건너뛸 수 있는 단계로 붙는다 (마친 챕터가 다시 열리지 않게)", () => {
    const records = Object.fromEntries(allSteps(ch14).map((s) => [s.id, { status: "done" }]));
    const ch = withRewrite(ch14, "blank", records);
    const step = allSteps(ch).find((s) => s.id === REWRITE_STEP_ID)!;
    expect(step.optional).toBe(true);
    const fresh = allSteps(withRewrite(ch14, "blank", {})).find((s) => s.id === REWRITE_STEP_ID)!;
    expect(fresh.optional).toBeUndefined();
    // 새로 하는 학생은 다시 쓰기를 마쳐야 성찰이 열린다
    const before = Object.fromEntries(allSteps(ch14).filter((s) => s.type !== "reflect").map((s) => [s.id, { status: "done" }]));
    const states = stepStates(withRewrite(ch14, "blank", before), before);
    expect(states[REWRITE_STEP_ID]).toBe("open");
    expect(states.reflect).toBe("locked");
  });

  it("모든 챕터: 붙인 단계의 정답(성찰 코드)은 통과하고, 시작 코드는 통과하지 않는다", () => {
    for (const base of loadChapters()) {
      for (const level of ["blank", "direct"] as const) {
        const ch = withRewrite(base, level);
        const step = allSteps(ch).find((s) => s.id === REWRITE_STEP_ID);
        expect(step, base.id).toBeDefined();
        if (step?.type !== "mission") throw new Error(base.id);
        expect(judge(step.rules, { code: ch.files[step.answerCode!] }, ch.files).pass, `${base.id} 정답`).toBe(true);
        const start = judge(step.rules, { code: ch.files[REWRITE_START_FILE] }, ch.files);
        expect(start.pass, `${base.id} ${level} 시작 코드`).toBe(false);
        expect(start.failures[0]).toMatch(level === "blank" ? /빈칸이 \d+개 남았어요/ : /\d+번째 줄부터 다시 봐요$/);
      }
    }
  });

  it("서버 다시 판정: 다시 쓰기 기록이 있으면 그 단계도 판정한다", () => {
    const code = ch14.files["step2_night_led.py"];
    const summary = judgeSnapshot(ch14, { chapterId: ch14.id, records: { [REWRITE_STEP_ID]: { status: "done", input: { program: { code } }, attempts: 1, updatedAt: "2026-12-10T00:00:00Z" } } } as never);
    expect(summary.steps.find((s) => s.stepId === REWRITE_STEP_ID)?.passed).toBe(true);
    const none = judgeSnapshot(ch14, { chapterId: ch14.id, records: {} } as never);
    expect(none.steps.some((s) => s.stepId === REWRITE_STEP_ID)).toBe(false);
  });
});

describe("rewriteOf 판정 말", () => {
  it("학생 코드가 짧으면 없는 줄 번호 대신 「N번째 줄에서 끝나요」", () => {
    const rule = { rewriteOf: { file: "a.py" }, fail: "아직 원래 코드와 달라요" } as unknown as Parameters<typeof judge>[0][number];
    const expected = "import time\nwhile True:\n    time.sleep(1)\n    print(1)\n";
    const r = judge([rule], { code: "import time\nwhile True:\n    time.sleep(1)\n" }, { "a.py": expected });
    expect(r.failures).toEqual(["아직 원래 코드와 달라요 — 내 코드는 3번째 줄에서 끝나요. 그 뒤에 이어질 줄을 더 써 봐요"]);
  });
});
