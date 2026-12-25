import { beforeAll, describe, expect, it } from "vitest";
import { registerBlocks } from "@/blocks";
import { workspaceJsonToCode, workspaceJsonToCodeWithMap } from "@/codegen";
import { lint } from "@/lint";
import { codeToBlocks, normalizeCode } from "@/parser";
import { bugHuntDiff, makeBugHunts, withBugHunt } from "../bugHunt";
import { codeBlanks, MAX_BLANKS } from "../codeBlanks";
import { getChapter, loadChapters } from "../content";
import { allSteps, stepStates } from "../gating";
import { judge } from "../judge";
import { puzzleProblems, uncoveredLines } from "../linePuzzle";
import { withRewrite } from "../rewrite";
import type { Step } from "../schema";
import { getProjectChapter, MAKE_FILE, MODIFY_FILES, PRIMM_PARTS, PROJECT_FILE } from "./chapter";
import { INPUTS, OUTPUTS } from "./modules";
import { allRecipes, isProjectId, parseProjectId, projectsFor, recipeModules } from "./recipe";
import { josa, OPPOSITES } from "./words";

beforeAll(() => registerBlocks());

const ALL = allRecipes(3);
const asksBack = (fail: string) => /\?\s*$/.test(fail) || /요\?/.test(fail);
const step = <T extends Step["type"]>(id: string, type: T) => {
  const s = allSteps(getProjectChapter(id)!).find((x) => x.type === type);
  if (!s) throw new Error(`${id}: ${type} 단계가 없어요`);
  return s as Extract<Step, { type: T }>;
};
/** 단계 id 로 찾기 (같은 유형이 여럿인 미션 · 글 쓰기 단계) */
const stepById = <T extends Step["type"]>(id: string, stepId: string, type: T) => {
  const s = allSteps(getProjectChapter(id)!).find((x) => x.id === stepId);
  if (!s || s.type !== type) throw new Error(`${id}: ${stepId}(${type}) 단계가 없어요`);
  return s as Extract<Step, { type: T }>;
};

describe("조합 규칙", () => {
  it("부품 id 에는 줄표가 없고 겹치지 않는다 (id 에서 조합을 되찾는다)", () => {
    const ids = [...INPUTS, ...OUTPUTS].map((m) => m.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^[a-z0-9]+$/);
  });

  it("프로젝트가 넉넉히 있고 id 가 겹치지 않는다", () => {
    expect(allRecipes(2).length).toBeGreaterThan(200);
    expect(ALL.length).toBeGreaterThan(1500);
    expect(new Set(ALL.map((r) => r.id)).size).toBe(ALL.length);
  });

  it("id → 조합 → 같은 id, 순서가 다르거나 모르는 id 는 거절", () => {
    for (const r of ALL) expect(parseProjectId(r.id)?.id).toBe(r.id);
    for (const bad of ["mix-servo-ultrasonic", "mix-ultrasonic", "mix-ultrasonic-ultrasonic", "mix-ultrasonic-laser", "mix-led-servo", "mix-ultrasonic-light", "mix-ultrasonic-servo-and", "mix-pir-rfid-and", "10-auto-door", "mix-", "mix-ultrasonic-light-soil-and"]) {
      expect(isProjectId(bad), bad).toBe(false);
      expect(getProjectChapter(bad), bad).toBeUndefined();
    }
    expect(isProjectId("mix-ultrasonic-servo")).toBe(true);
    expect(isProjectId("mix-light-pir-led-and")).toBe(true);
  });

  it("핀: 한 프로젝트 안에서 겹치지 않고, 종류에 맞는 핀만 쓴다", () => {
    const ADC = [32, 33, 34, 35, 36, 39];
    for (const r of ALL) {
      const used: number[] = [];
      for (const m of recipeModules(r)) {
        const pins = r.pins.get(m.id)!;
        for (const n of m.needs) {
          expect(pins[n.role], `${r.id} ${m.id}.${n.role}`).toBeTypeOf("number");
          if (n.kind === "adc") expect(ADC, r.id).toContain(pins[n.role]);
          else expect([34, 35, 36, 39], `${r.id} 입력 전용 핀`).not.toContain(pins[n.role]);
          expect([0, 1, 2, 3, 6, 7, 8, 9, 10, 11, 15], r.id).not.toContain(pins[n.role]);
        }
        if (m.id !== "boardled") used.push(...Object.values(pins));
      }
      expect(new Set(used).size, r.id).toBe(used.length);
    }
  });

  it("카드 리더기는 OLED 와 함께면 18 · 19번으로 옮긴다", () => {
    expect(parseProjectId("mix-rfid-servo")!.pins.get("rfid")).toEqual({ scl: 22, sda: 21 });
    expect(parseProjectId("mix-rfid-oled")!.pins.get("rfid")).toEqual({ scl: 18, sda: 19 });
    expect(parseProjectId("mix-rfid-oled")!.pins.get("oled")).toEqual({ scl: 22, sda: 21 });
  });

  it("제목", () => {
    expect(parseProjectId("mix-ultrasonic-servo")!.title).toBe("가까이 오면 열리는 문");
    expect(parseProjectId("mix-soil-relay")!.title).toBe("흙이 마르면 물 주는 펌프");
    expect(parseProjectId("mix-rfid-buzzer-servo")!.title).toBe("카드를 대면 울리는 경보기와 열리는 문");
    expect(parseProjectId("mix-light-pir-led-and")!.title).toBe("어둡고 사람이 오면 켜지는 등");
    expect(parseProjectId("mix-ultrasonic-light-or")!.title).toBe("가까이 오거나 어두워지면 켜지는 보드 LED");
  });

  it("고른 부품으로 할 수 있는 프로젝트", () => {
    expect(projectsFor(["ultrasonic", "servo"]).exact.map((r) => r.id)).toEqual(["mix-ultrasonic-servo"]);
    const three = projectsFor(["servo", "ultrasonic", "led"]);
    expect(three.exact.map((r) => r.id)).toEqual(["mix-ultrasonic-led-servo"]);
    expect(three.partial.map((r) => r.id).sort()).toEqual(["mix-ultrasonic-led", "mix-ultrasonic-servo"]);
    const two = projectsFor(["light", "pir", "led"]);
    expect(two.exact.map((r) => r.id)).toEqual(["mix-light-pir-led-and", "mix-light-pir-led-or"]);
    expect(two.partial.map((r) => r.id)).toContain("mix-light-pir-and");
    expect(projectsFor(["led", "buzzer"]).withInput.length).toBe(INPUTS.length);
    expect(projectsFor(["led"]).exact).toEqual([]);
    expect(projectsFor(["led", "nope"]).exact).toEqual([]);
    expect(projectsFor(["light", "soil", "water"]).exact).toEqual([]);
  });

  it("조사", () => {
    expect(josa("서보 모터", "을/를")).toBe("서보 모터를");
    expect(josa("버튼", "이/가")).toBe("버튼이");
    expect(josa("LED", "을/를")).toBe("LED 를");
    expect(josa("손잡이(가변저항)", "은/는")).toBe("손잡이(가변저항) 는");
    expect(josa("열리는 문", "과/와")).toBe("열리는 문과");
  });
});

describe("수업 목록과의 관계", () => {
  it("getChapter 로 열리지만 수업 목록에는 없다. 같은 id 는 같은 객체", () => {
    expect(getChapter("mix-ultrasonic-servo")?.title).toBe("가까이 오면 열리는 문");
    expect(getChapter("mix-ultrasonic-servo")).toBe(getChapter("mix-ultrasonic-servo"));
    expect(loadChapters().some((c) => c.track === "project" || c.id.startsWith("mix-"))).toBe(false);
    expect(getChapter("mix-nope")).toBeUndefined();
  });

  it("부품이 배운 수업은 모두 있는 수업이다", () => {
    const ids = new Set(loadChapters().map((c) => c.id));
    for (const m of [...INPUTS, ...OUTPUTS]) expect(ids, m.id).toContain(m.lesson);
  });

  it("다시 쓰기 · 고장 찾기 단계가 디버깅 뒤(살펴보기)에 붙는다", () => {
    const base = getChapter("mix-soil-relay")!;
    const ids = allSteps(withBugHunt(withRewrite(base, "blank"), "blank")).map((s) => s.id);
    expect(ids).toEqual(["predict", "run", "compare", "investigate", "debug", "rewrite", "bughunt", "modify1", "modify2", "modify3", "problem", "analysis", "design", "make", "reflect"]);
  });
});

describe("PRIMM 짜임 (예측 → 실행 → 살펴보기 → 바꿔 보기 → 만들기)", () => {
  const typesOf = (steps: readonly Step[]) => steps.map((s) => s.type);

  it("모든 조합: 다섯 부가 PRIMM 순서로 있고, 부마다 단계가 있다", () => {
    expect(PRIMM_PARTS.map((p) => p.id)).toEqual(["predict", "run", "investigate", "modify", "make"]);
    for (const r of ALL) {
      const chapter = getProjectChapter(r.id)!;
      expect(chapter, `${r.id} 스키마 통과`).toBeDefined();
      expect(chapter.parts.map((p) => p.id), r.id).toEqual(PRIMM_PARTS.map((p) => p.id));
      chapter.parts.forEach((part, k) => {
        expect(part.steps.length, `${r.id} ${part.id}`).toBeGreaterThan(0);
        // 「1부 · 예측하기 (Predict)」: 우리말 이름과 영어 낱말이 함께, 「1부」 는 한 번만
        expect(part.title, r.id).toBe(`${k + 1}부 · ${PRIMM_PARTS[k].title}`);
        expect(part.title).toMatch(/^\d부 · [가-힣 ]+ \((Predict|Run|Investigate|Modify|Make)\)$/);
      });
    }
  });

  it("모든 조합: 부마다 맞는 활동이 맞는 차례로 있다", () => {
    for (const r of ALL) {
      const chapter = getProjectChapter(r.id)!;
      const [predict, run, investigate, modify, make] = chapter.parts.map((p) => p.steps);
      const steps = allSteps(chapter);
      expect(new Set(steps.map((s) => s.id)).size, `${r.id} 단계 id 가 겹치지 않는다`).toBe(steps.length);

      // 예측: 주어진 코드를 읽기만 한다 — 실행 단계보다 앞이고, 그 앞에는 편집기 · 실행 단계가 없다
      expect(typesOf(predict), r.id).toEqual(["predict"]);
      const first = predict[0] as Extract<Step, { type: "predict" }>;
      expect(first.code).toBe(PROJECT_FILE);
      expect(first.blanks.length, r.id).toBeGreaterThanOrEqual(3);
      expect(first.blanks.length, r.id).toBeLessThanOrEqual(5);
      expect(steps.findIndex((s) => s.type === "predict")).toBeLessThan(steps.findIndex((s) => s.type === "run"));
      expect(steps[0].type).toBe("predict");

      // 실행: 같은 코드를 돌리고, 예측과 견준다
      expect(typesOf(run), r.id).toEqual(["run", "problem"]);
      const ran = run[0] as Extract<Step, { type: "run" }>;
      expect(ran.code).toBe(PROJECT_FILE);
      expect(`${ran.body} ${ran.todo?.join(" ")}`, r.id).toMatch(/예측/);
      expect(run[1].id).toBe("compare");

      // 살펴보기: 따라가기 · 설명(읽기 문항) 하나, 고장 찾기 하나
      expect(typesOf(investigate), r.id).toEqual(["readcheck", "debug"]);

      // 바꿔 보기: 처음 코드에서 시작하는 미션 셋, 저마다 채점한다
      expect(modify.map((s) => s.id), r.id).toEqual(["modify1", "modify2", "modify3"]);
      for (const s of modify as Extract<Step, { type: "mission" }>[]) {
        expect(s.type).toBe("mission");
        expect(s.code).toBe(PROJECT_FILE);
        expect(s.rules.length).toBeGreaterThan(0);
      }
      expect(new Set(modify.map((s) => s.title)).size, `${r.id} 바꿔 보기 셋이 서로 다르다`).toBe(3);

      // 만들기: 우리말로 계획(문제 정의 → 조건 분석 → 우리말 설계) → 내 코드 → 성찰
      expect(make.map((s) => `${s.id}:${s.type}`), r.id).toEqual(["problem:problem", "analysis:analysis", "design:problem", "make:mission", "reflect:reflect"]);
      expect((make[3] as Extract<Step, { type: "mission" }>).code).toBe(MAKE_FILE);
      expect(steps.at(-1)!.type).toBe("reflect");
    }
  });

  it("모든 조합: 시간은 지금과 비슷하고(60~75분), 글에 화면 방향 낱말 · 이모지가 없다", () => {
    for (const r of ALL) {
      const chapter = getProjectChapter(r.id)!;
      const steps = allSteps(chapter);
      for (const s of steps) expect(s.minutes, `${r.id} ${s.id}`).toBeGreaterThan(0);
      const total = steps.reduce((n, s) => n + s.minutes!, 0);
      expect(total, r.id).toBeGreaterThanOrEqual(60);
      expect(total, r.id).toBeLessThanOrEqual(75);
      const { files: _files, ...text } = chapter;
      const all = JSON.stringify(text);
      // 긴 글이 통째로 찍히지 않게 걸린 낱말만 견준다
      expect(all.match(/왼쪽|오른쪽|위쪽|아래쪽/)?.[0], r.id).toBeUndefined();
      expect(all.match(/[\u{1F000}-\u{1FAFF}]/u)?.[0], r.id).toBeUndefined();
      expect(all.match(/undefined|\[object|NaN/)?.[0], r.id).toBeUndefined();
    }
  });

  it("차례대로 마치면 끝까지 열린다 (잠겨서 못 가는 단계가 없다)", () => {
    for (const id of ["mix-ultrasonic-led-servo", "mix-rfid-oled", "mix-sound-led", "mix-light-pir-led-and", "mix-button"]) {
      const base = getProjectChapter(id);
      if (!base) continue;
      const chapter = withBugHunt(withRewrite(base, "blank"), "blank");
      const records: Record<string, { status: string }> = {};
      for (const s of allSteps(chapter)) {
        const states = stepStates(chapter, records);
        expect(states[s.id], `${id} ${s.id}`).toBe("open");
        expect(Object.values(states).filter((v) => v === "open"), `${id} ${s.id}: 열린 단계는 하나`).toHaveLength(1);
        records[s.id] = { status: "done" };
      }
    }
  });

  it("알아채는 부품마다 반대 구절이 있다", () => {
    for (const i of INPUTS) {
      expect(OPPOSITES[i.id], i.id).toBeDefined();
      expect(OPPOSITES[i.id].when, i.id).toMatch(/면$/);
      expect(OPPOSITES[i.id].ifDo, i.id).toMatch(/면$/);
    }
  });

  it("예시 조합의 단계 목록", () => {
    const chapter = getProjectChapter("mix-ultrasonic-led-servo")!;
    expect(chapter.parts.map((p) => [p.title, p.steps.map((s) => `${s.id}:${s.type}:${s.minutes}`)])).toEqual([
      ["1부 · 예측하기 (Predict)", ["predict:predict:4"]],
      ["2부 · 실행하기 (Run)", ["run:run:12", "compare:problem:3"]],
      ["3부 · 살펴보기 (Investigate)", ["investigate:readcheck:5", "debug:debug:8"]],
      ["4부 · 바꿔 보기 (Modify)", ["modify1:mission:3", "modify2:mission:3", "modify3:mission:3"]],
      ["5부 · 만들기 (Make)", ["problem:problem:3", "analysis:analysis:4", "design:problem:4", "make:mission:10", "reflect:reflect:5"]],
    ]);
  });
});

describe.each(ALL.map((r) => [r.id] as const))("%s", (id) => {
  it("챕터가 만들어지고 코드 · 판정 · 설명 조각이 맞는다", () => {
    const chapter = getProjectChapter(id)!;
    expect(chapter, "스키마 통과").toBeDefined();
    const code = chapter.files[PROJECT_FILE];
    const lines = code.split("\n");

    // 블록으로 그대로 바뀌고 주의가 없다
    const parsed = codeToBlocks(code);
    if (!parsed.ok) throw new Error(`파싱 실패: ${parsed.error.message}`);
    expect(parsed.unparsed, "블록으로 못 바꾼 줄").toEqual([]);
    expect(normalizeCode(workspaceJsonToCode(parsed.json))).toEqual(normalizeCode(code));
    const { map } = workspaceJsonToCodeWithMap(parsed.json);
    expect(lint(parsed.json, map).filter((i) => i.level !== "info")).toEqual([]);

    // 성찰: 설명 조각 · 빈칸 · 고장 찾기
    const reflect = step(id, "reflect");
    expect(puzzleProblems(reflect.lineCards!, code)).toEqual([]);
    expect(uncoveredLines(reflect.lineCards!, code)).toEqual([]);
    const solve = reflect.lineCards!.filter((c) => !c.given).length;
    expect(solve).toBeGreaterThanOrEqual(5);
    expect(solve).toBeLessThanOrEqual(14);
    const blanks = codeBlanks(code);
    expect(blanks.length).toBeGreaterThanOrEqual(2);
    expect(blanks.length).toBeLessThanOrEqual(MAX_BLANKS);
    expect(makeBugHunts(code, 2, id)).toHaveLength(2);
    expect(bugHuntDiff(code, code)).toBeNull();

    // 살펴보기: 줄 문항은 조건 줄 → 기다리는 줄을 가리키고, 선택 문항의 답은 보기 안에 있다
    const read = step(id, "readcheck").questions;
    const lineQs = read.filter((q) => q.kind === "line");
    expect(lineQs).toHaveLength(2);
    expect(lines[lineQs[0].answer - 1].trim()).toMatch(/^if /);
    expect(lines[lineQs[1].answer - 1].trim()).toMatch(/^time\.sleep(_ms)?\(/);
    const choices = read.filter((q) => q.kind === "choice");
    expect(choices.length).toBeGreaterThanOrEqual(3);
    for (const q of choices) {
      expect(q.answer, q.q).toBeLessThan(q.options.length);
      expect(new Set(q.options).size, q.q).toBe(q.options.length);
    }

    // 바꿔 보기 ① ② ③: 처음 코드는 실패, 정답은 통과. 정답은 블록으로도 바뀌고 처음 코드와 다르다
    const answers = MODIFY_FILES.map((file) => chapter.files[file]);
    MODIFY_FILES.forEach((file, k) => {
      const mission = stepById(id, `modify${k + 1}`, "mission");
      expect(mission.answerCode).toBe(file);
      for (const rule of mission.rules) expect(asksBack(rule.fail), rule.fail).toBe(true);
      expect(judge(mission.rules, { code }, chapter.files).pass, mission.title).toBe(false);
      expect(judge(mission.rules, { code: answers[k] }, chapter.files).failures, mission.title).toEqual([]);
      expect(answers[k], mission.title).not.toBe(code);
      const answer = codeToBlocks(answers[k]);
      expect(answer.ok && answer.unparsed.length === 0, `${mission.title}: 정답도 블록으로`).toBe(true);
    });
    expect(new Set(answers).size, "바꿔 보기 셋의 정답이 서로 다르다").toBe(3);

    // 만들기: 뼈대(시작 코드)는 실패, 처음 장치와 바꿔 본 장치들은 통과 (같은 부품을 쓴 장치면 통과한다)
    const make = stepById(id, "make", "mission");
    const bare = chapter.files[MAKE_FILE];
    for (const rule of make.rules) expect(asksBack(rule.fail), rule.fail).toBe(true);
    expect(judge(make.rules, { code: bare }, chapter.files).pass).toBe(false);
    for (const good of [code, ...answers]) expect(judge(make.rules, { code: good }, chapter.files).failures).toEqual([]);
    const skeleton = codeToBlocks(bare);
    expect(skeleton.ok && skeleton.unparsed.length === 0, "만들기 시작 코드도 블록으로").toBe(true);
    // 뼈대는 반복 앞까지 처음 코드와 같다 (핀 준비 · 함수는 그대로 준다)
    const loopAt = lines.indexOf("while True:");
    expect(bare.split("\n").slice(0, loopAt + 1)).toEqual(lines.slice(0, loopAt + 1));

    // 디버깅: 고장 코드는 실패, 강사 정답은 통과, 고친 곳은 한 줄
    const debug = step(id, "debug");
    expect(debug.symptoms).toHaveLength(3);
    for (const s of debug.symptoms) {
      for (const rule of s.rules) expect(asksBack(rule.fail), rule.fail).toBe(true);
      expect(judge(s.rules, { code: s.code }, chapter.files).pass, s.title).toBe(false);
      expect(judge(s.rules, { code: s.answer!.code! }, chapter.files).failures, s.title).toEqual([]);
      const broken = s.code.split("\n");
      expect(broken.length).toBe(lines.length);
      expect(broken.filter((l, i) => l !== lines[i]), s.title).toHaveLength(1);
    }
  });
});

describe("자율 프로젝트: 덧붙이는 단계의 자리와 배지 이름", () => {
  it("다시 쓰기 · 고장 찾기는 살펴보기의 디버깅 바로 뒤, 만들기 앞에 온다 (붙이는 차례와 상관없이 다시 쓰기 → 고장 찾기)", async () => {
    const { withRewrite } = await import("../rewrite");
    const { withBugHunt } = await import("../bugHunt");
    const base = getProjectChapter("mix-ultrasonic-led-servo")!;
    for (const built of [withBugHunt(withRewrite(base, "blank"), "blank"), withRewrite(withBugHunt(base, "blank"), "blank")]) {
      const ids = built.parts.flatMap((p) => p.steps.map((s) => s.id));
      const at = ids.indexOf("debug");
      expect(ids.slice(at, at + 3)).toEqual(["debug", "rewrite", "bughunt"]);
      expect(ids.indexOf("bughunt")).toBeLessThan(ids.indexOf("make"));
      expect(built.parts[2].steps.map((s) => s.id)).toContain("rewrite");
    }
  });

  it("견주기 · 우리말 설계는 배지 이름을 따로 가진다", () => {
    const steps = getProjectChapter("mix-soil-relay")!.parts.flatMap((p) => p.steps);
    expect(steps.find((s) => s.id === "compare")?.label).toBe("견주기");
    expect(steps.find((s) => s.id === "design")?.label).toBe("우리말 설계");
  });
});

describe("챕터 기억 상한", () => {
  it("요즘 쓴 id 는 같은 객체, 상한을 넘게 지으면 오래된 것은 새로 짓는다", async () => {
    const { CHAPTER_CACHE_MAX, getProjectChapter } = await import("./chapter");
    const first = getProjectChapter(ALL[0].id);
    expect(getProjectChapter(ALL[0].id)).toBe(first);
    // 계속 쓰는 것은 다른 것을 많이 지어도 남는다
    for (const r of ALL.slice(1, CHAPTER_CACHE_MAX)) getProjectChapter(r.id);
    expect(getProjectChapter(ALL[0].id)).toBe(first);
    // 안 쓰는 동안 상한보다 많이 지으면 버려진다 (내용은 같다)
    for (const r of ALL.slice(1, CHAPTER_CACHE_MAX + 2)) getProjectChapter(r.id);
    const again = getProjectChapter(ALL[0].id);
    expect(again).not.toBe(first);
    expect(again).toEqual(first);
  });
});
