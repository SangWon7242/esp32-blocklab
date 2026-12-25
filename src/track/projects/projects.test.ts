import { beforeAll, describe, expect, it } from "vitest";
import { registerBlocks } from "@/blocks";
import { workspaceJsonToCode, workspaceJsonToCodeWithMap } from "@/codegen";
import { lint } from "@/lint";
import { codeToBlocks, normalizeCode } from "@/parser";
import { bugHuntDiff, makeBugHunts, withBugHunt } from "../bugHunt";
import { codeBlanks, MAX_BLANKS } from "../codeBlanks";
import { getChapter, loadChapters } from "../content";
import { allSteps } from "../gating";
import { judge } from "../judge";
import { puzzleProblems, uncoveredLines } from "../linePuzzle";
import { withRewrite } from "../rewrite";
import type { Step } from "../schema";
import { getProjectChapter, MISSION_FILE, PROJECT_FILE } from "./chapter";
import { INPUTS, OUTPUTS } from "./modules";
import { allRecipes, isProjectId, parseProjectId, projectsFor, recipeModules } from "./recipe";
import { josa } from "./words";

beforeAll(() => registerBlocks());

const ALL = allRecipes(3);
const asksBack = (fail: string) => /\?\s*$/.test(fail) || /요\?/.test(fail);
const step = <T extends Step["type"]>(id: string, type: T) => {
  const s = allSteps(getProjectChapter(id)!).find((x) => x.type === type);
  if (!s) throw new Error(`${id}: ${type} 단계가 없어요`);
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

  it("다시 쓰기 · 고장 찾기 단계가 성찰 앞에 붙는다", () => {
    const base = getChapter("mix-soil-relay")!;
    const ids = allSteps(withBugHunt(withRewrite(base, "blank"), "blank")).map((s) => s.id);
    expect(ids).toEqual(["problem", "analysis", "design", "predict", "run", "readcheck", "mission", "debug", "rewrite", "bughunt", "reflect"]);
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

    // 읽기 체크: 줄 문항이 조건 줄을 가리킨다
    for (const q of step(id, "readcheck").questions) if (q.kind === "line") expect(lines[q.answer - 1].trim()).toMatch(/^if /);

    // 미션: 처음 코드는 실패, 정답은 통과
    const mission = step(id, "mission");
    for (const rule of mission.rules) expect(asksBack(rule.fail), rule.fail).toBe(true);
    expect(judge(mission.rules, { code }, chapter.files).pass).toBe(false);
    expect(judge(mission.rules, { code: chapter.files[MISSION_FILE] }, chapter.files).failures).toEqual([]);
    const answer = codeToBlocks(chapter.files[MISSION_FILE]);
    expect(answer.ok && answer.unparsed.length === 0, "미션 정답도 블록으로").toBe(true);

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
