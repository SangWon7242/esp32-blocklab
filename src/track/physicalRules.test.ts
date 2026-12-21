import { describe, expect, it } from "vitest";
import { getChapter } from "./content";
import { allSteps } from "./gating";
import { judge } from "./judge";
import type { Rule } from "./schema";

/*
 * 피지컬 AI P7 · P8 미션 채점: 정답과 「다르게 써도 맞는」 답은 통과, 검토에서 찾은 틀린 답은 떨어진다.
 * (교차 검토 2 의 4 · 11 · 12 · 13)
 */

function mission(chapterId: string, stepId: string) {
  const chapter = getChapter(chapterId)!;
  const step = allSteps(chapter).find((s) => s.id === stepId) as { rules: Rule[]; answerCode: string; code: string };
  const files = chapter.files;
  const grade = (code: string) => judge(step.rules, { code }, files);
  return { grade, answer: files[step.answerCode], start: files[step.code] };
}

/** 고친 코드가 정말 달라졌는지 확인하며 바꾼다 (본뜬 글이 어긋나면 시험이 헛돌지 않게) */
function edit(code: string, from: string | RegExp, to: string): string {
  const out = code.replace(from, to);
  expect(out, `바꿀 곳을 못 찾음: ${String(from)}`).not.toBe(code);
  return out;
}

describe("57장 미션 1 「어둡다」 채점", () => {
  const { grade, answer, start } = mission("57-comfort-ai", "mission-dark");
  const body = 'set_color(100, 100, 100)\n        stop()';

  it("시작 코드는 떨어지고 정답은 통과", () => {
    expect(grade(start).pass).toBe(false);
    expect(grade(answer)).toEqual({ pass: true, failures: [] });
  });

  it("줄 차례를 바꾸거나 print 를 더한 맞는 답도 통과", () => {
    expect(grade(edit(answer, body, 'stop()\n        set_color(100, 100, 100)')).pass).toBe(true);
    expect(grade(edit(answer, 'elif label == "어둡다":\n', 'elif label == "어둡다":\n        print("어두워요")\n')).pass).toBe(true);
    expect(grade(edit(answer, body, 'set_color(100, 100, 100)\n        forward(0)')).pass).toBe(true);
  });

  it("stop() 두 번(하얀 조명 없음) · 팬 멈추지 않음은 떨어진다", () => {
    expect(grade(edit(answer, body, 'stop()\n        stop()')).pass).toBe(false);
    expect(grade(edit(answer, body, 'set_color(100, 100, 100)\n        forward(800)')).pass).toBe(false);
    expect(grade(edit(answer, body, 'set_color(100, 100, 100)')).pass).toBe(false);
  });
});

describe("57장 미션 2 「덥고 어둡다」 채점", () => {
  const { grade, answer, start } = mission("57-comfort-ai", "mission-hot-dark");
  const body = 'set_color(100, 100, 100)\n        forward(800)\n\n\nset';

  it("시작 코드는 떨어지고 정답 · 차례 바꾼 답 · print 더한 답은 통과", () => {
    expect(grade(start).pass).toBe(false);
    expect(grade(answer).pass).toBe(true);
    expect(grade(edit(answer, body, 'forward(1023)\n        set_color(100, 100, 100)\n\n\nset')).pass).toBe(true);
    expect(grade(edit(answer, 'elif label == "덥고 어둡다":\n', 'elif label == "덥고 어둡다":\n        print("덥고 어두워요")\n')).pass).toBe(true);
  });

  it("forward(800) 두 번(조명 없음) · 조명만(팬 없음)은 떨어진다", () => {
    expect(grade(edit(answer, body, 'forward(800)\n        forward(800)\n\n\nset')).pass).toBe(false);
    expect(grade(edit(answer, body, 'set_color(100, 100, 100)\n        stop()\n\n\nset')).pass).toBe(false);
  });
});

describe("58장 미션 1 「휘파람」 채점", () => {
  const { grade, answer, start } = mission("58-clap-whistle", "mission-whistle");
  const body = "show_bar(4)\n        beeper.freq(1047)\n";

  it("시작 코드는 떨어지고 정답 · 부저 줄 뒤에 막대를 둔 답은 통과", () => {
    expect(grade(start).pass).toBe(false);
    expect(grade(answer).pass).toBe(true);
    expect(grade(edit(answer, body, "beeper.freq(1047)\n        show_bar(4)\n")).pass).toBe(true);
  });

  it("높은 도(1047)가 아닌 음, 막대 칸이 다른 답은 떨어진다", () => {
    const r = grade(edit(answer, "beeper.freq(1047)", "beeper.freq(523)"));
    expect(r.pass).toBe(false);
    expect(r.failures.join(" ")).toContain("1047");
    expect(grade(edit(answer, "show_bar(4)", "show_bar(8)")).pass).toBe(false);
  });
});

describe("58장 미션 2 「박수 점수판」 채점", () => {
  const { grade, answer, start } = mission("58-clap-whistle", "mission-count");

  it("시작 코드는 떨어지고 정답은 통과", () => {
    expect(grade(start).pass).toBe(false);
    expect(grade(answer)).toEqual({ pass: true, failures: [] });
  });

  it("claps += 1 · if claps >= 9 · 휘파람에서 막대를 먼저 지우는 답도 통과", () => {
    expect(grade(edit(answer, "claps = claps + 1", "claps += 1")).pass).toBe(true);
    expect(grade(edit(answer, "if claps > 8:", "if claps >= 9:")).pass).toBe(true);
    expect(grade(edit(answer, "claps = 0\n        show_bar(0)", "show_bar(0)\n        claps = 0")).pass).toBe(true);
  });

  it("조용일 때 막대를 지우면(다른 줄을 먼저 써도) 떨어진다", () => {
    const quiet = 'elif label == "조용":\n        show_bar(0)\n';
    expect(grade(edit(answer, "\n\nclaps = 0", `    ${quiet}\n\nclaps = 0`)).pass).toBe(false);
    expect(grade(edit(answer, "\n\nclaps = 0", '    elif label == "조용":\n        print("쉿")\n        show_bar(0)\n\n\nclaps = 0')).pass).toBe(false);
    // 조용일 때 다른 일만 하면 괜찮다
    expect(grade(edit(answer, "\n\nclaps = 0", '    elif label == "조용":\n        print("쉿")\n\n\nclaps = 0')).pass).toBe(true);
  });

  it("claps = claps + 2 · 8 넘어도 되돌리지 않기는 떨어진다", () => {
    expect(grade(edit(answer, "claps = claps + 1", "claps = claps + 2")).pass).toBe(false);
    expect(grade(edit(answer, "if claps > 8:\n            claps = 0\n", "")).pass).toBe(false);
  });
});

describe("58장 디버깅 증상: 정답 코드는 통과, 고장 코드는 떨어진다", () => {
  const chapter = getChapter("58-clap-whistle")!;
  const debug = allSteps(chapter).find((s) => s.type === "debug") as { symptoms: { title: string; code: string; rules: Rule[]; answer: { code: string } }[] };
  for (const sym of debug.symptoms) {
    it(sym.title, () => {
      expect(judge(sym.rules, { code: sym.code }, chapter.files).pass).toBe(false);
      expect(judge(sym.rules, { code: sym.answer.code }, chapter.files).pass).toBe(true);
    });
  }
});
