import { BLANK } from "@/lint/blanks";
import { blankShape } from "./codeBlanks";
import { stripComment } from "@/parser/normalize";
import { allSteps } from "./gating";
import type { Chapter, Step, StepOf } from "./schema";

/*
 * 「코드로 다시 쓰기」 (lib-v1.23.0): 모든 챕터의 성찰 바로 앞에 붙는 공통 마무리 미션.
 * 성찰에서 줄마다 설명하는 코드(reflect.lineExplain)를 블록 없이 코드로 다시 쓴다.
 * 단계(호스트 설정 rewriteLevel)는 학생마다 다르다 — 챕터를 순서대로 하지 않아도 학생 단계로 어려움이 정해진다.
 *   off    : 단계를 붙이지 않는다 (블록만)
 *   blank  : 코드의 절반쯤 되는 줄이 ____ 로 비어 있고(화면에는 점선 빈칸, components/editor/blankSlots.ts), 그 줄을 채운다. 빈칸마다 들어갈 코드 조각을 「보기」로 준다
 *            (보기를 보면서 빈칸에 직접 쓴다)
 *   direct : 빈 화면에서 처음부터 쓴다 (쓸 이름만 알려 준다)
 * 판정은 rewriteOf 규칙: 주석 · 빈 줄 · 공백 · 숫자 · 글자(문자열 안) · import 순서는 보지 않고 줄의 꼴을 견준다.
 * 챕터 YAML 은 건드리지 않고 화면 · 서버가 withRewrite 로 붙인다.
 */

export const REWRITE_LEVELS = ["off", "blank", "direct"] as const;
export type RewriteLevel = (typeof REWRITE_LEVELS)[number];
export const REWRITE_LEVEL_NAME: Record<RewriteLevel, string> = { off: "끄기 (블록만)", blank: "빈칸 채우기", direct: "처음부터 직접" };

export const isRewriteLevel = (v: unknown): v is RewriteLevel => typeof v === "string" && (REWRITE_LEVELS as readonly string[]).includes(v);

export const REWRITE_STEP_ID = "rewrite";
/** 시작 코드를 담는 파일 이름 (chapter.files 에 덧붙는다. 챕터 폴더의 파일과 겹치지 않게 밑줄로 시작) */
export const REWRITE_START_FILE = "__rewrite_start.py";
export { BLANK };
export const REWRITE_FAIL = "아직 원래 코드와 달라요";
/** 빈칸이 남은 채로 판정 받을 때 */
export const rewriteBlankFail = (count: number) => `아직 빈칸이 ${count}개 남았어요. 보기를 보고 모두 채운 뒤 판정 받아요`;

type Records = Readonly<Record<string, { status: string } | undefined>>;

/* ---------- 줄 꼴 견주기 ---------- */

type Line = { no: number; level: number; text: string };

/** 문자열 안은 비우고("" 로), 숫자는 # 로, 공백은 기호 둘레에서 뗀다. 작은따옴표 · 큰따옴표는 같게 */
function lineShape(text: string): string {
  return text
    .split(/("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')/)
    .map((part, i) => (i % 2 === 1 ? '""' : part
      .replace(/\s+/g, " ")
      .replace(/ ?([^\w\s"]) ?/g, "$1")
      .replace(/(?<![\w.])(\d+\.\d*|\.\d+|\d+)(?!\w)/g, "#")))
    .join("")
    .trim();
}

/** 주석 · 빈 줄을 떼고, 들여쓰기는 깊이(0, 1, 2…)로. 원래 줄 번호(1부터)를 지닌다 */
function codeLines(code: string): Line[] {
  const out: Line[] = [];
  const stack: number[] = [0];
  code.replace(/\t/g, "    ").split("\n").forEach((raw, i) => {
    const line = stripComment(raw).replace(/\s+$/, "");
    if (!line.trim()) return;
    const width = line.length - line.trimStart().length;
    while (stack.length > 1 && width < stack[stack.length - 1]) stack.pop();
    if (width > stack[stack.length - 1]) stack.push(width);
    out.push({ no: i + 1, level: stack.length - 1, text: line.trim() });
  });
  return out;
}

const IMPORT = /^(import\s+[\w.]+(\s+as\s+\w+)?(\s*,\s*[\w.]+(\s+as\s+\w+)?)*|from\s+[\w.]+\s+import\s+.+)$/;

/** import 줄이 가져오는 이름들 (from machine import Pin, ADC → machine.Pin, machine.ADC) */
function importNames(text: string): string[] {
  const from = /^from\s+([\w.]+)\s+import\s+(.+)$/.exec(text);
  if (from) return from[2].replace(/[()]/g, "").split(",").map((n) => `${from[1]}.${n.trim().replace(/\s+/g, " ")}`).filter((n) => !n.endsWith("."));
  return text.replace(/^import\s+/, "").split(",").map((n) => n.trim().replace(/\s+/g, " "));
}

/**
 * 학생 코드가 원래 코드와 같은 꼴인지. 같으면 null, 다르면 학생 코드에서 처음 달라지는 줄 번호(1부터).
 * 학생 코드가 짧으면 마지막 줄 다음 번호. 맨 위(들여쓰기 0)의 import 줄은 순서 없이 가져온 이름 모음으로 견준다.
 */
export function rewriteDiff(actual: string, expected: string): number | null {
  const split = (code: string) => {
    const lines = codeLines(code);
    const imports = lines.filter((l) => l.level === 0 && IMPORT.test(l.text));
    return { imports, body: lines.filter((l) => !imports.includes(l)), all: lines };
  };
  const a = split(actual);
  const e = split(expected);
  const names = (ls: Line[]) => [...new Set(ls.flatMap((l) => importNames(l.text)))].sort().join("|");
  if (names(a.imports) !== names(e.imports)) {
    const want = new Set(e.imports.flatMap((l) => importNames(l.text)));
    const wrong = a.imports.find((l) => importNames(l.text).some((n) => !want.has(n)));
    return wrong?.no ?? a.imports[a.imports.length - 1]?.no ?? a.all[0]?.no ?? 1;
  }
  for (let i = 0; i < e.body.length; i++) {
    const got = a.body[i];
    if (!got) return (a.all[a.all.length - 1]?.no ?? 0) + 1;
    if (got.level !== e.body[i].level || lineShape(got.text) !== lineShape(e.body[i].text)) return got.no;
  }
  return a.body.length > e.body.length ? a.body[e.body.length].no : null;
}

/* ---------- 시작 코드 ---------- */

/** 빈칸으로 비울 줄인지: import · 주석 · 빈 줄은 두고, 나머지 줄을 하나 걸러 (첫 줄은 보기로 남긴다) */
function blankPlan(code: string): { raw: string; blank: boolean }[] {
  let k = 0;
  return code.split("\n").map((raw) => {
    const text = stripComment(raw).trim();
    if (!text || IMPORT.test(text)) return { raw, blank: false };
    k++;
    return { raw, blank: k % 2 === 0 };
  });
}

/** 빈칸 단계: import · 주석 · 빈 줄은 두고, 나머지 줄을 하나 걸러 ____ 로 비운다(첫 줄은 보기로 남긴다). 줄 끝 주석은 힌트로 남긴다 */
export function blankCode(code: string): string {
  return blankPlan(code).map(({ raw, blank }) => {
    if (!blank) return raw;
    const body = stripComment(raw);
    const indent = /^\s*/.exec(raw)![0];
    const comment = raw.slice(body.length).trim();
    return `${indent}${BLANK}${comment ? `  ${comment}` : ""}`;
  }).join("\n");
}

/** 빈칸마다 들어갈 코드 조각 (줄 번호 순서, 들여쓰기 · 주석 뗀 것) */
export function blankAnswers(code: string): { line: number; text: string }[] {
  return blankPlan(code).flatMap(({ raw, blank }, i) => (blank ? [{ line: i + 1, text: stripComment(raw).trim() }] : []));
}

/**
 * 「보기」 조각: 빈칸 답을 섞은 것 (같은 조각이 두 빈칸에 들어가면 두 번). seed 로 늘 같은 순서 —
 * 다시 그려도 조각이 뛰지 않게. 섞어도 정답 순서 그대로면 한 칸 돌린다
 */
export function blankChoices(code: string, seed: string): string[] {
  return seededShuffle(blankAnswers(code).map((a) => a.text), seed);
}

/** seed 로 늘 같은 순서로 섞는다. 섞어도 처음 순서 그대로면 한 칸 돌린다 (보기 조각 · 성찰 코드 조각) */
export function seededShuffle<T>(items: readonly T[], seed: string): T[] {
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  const rand = () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  if (out.length > 1 && new Set(items).size > 1 && out.every((t, i) => t === items[i])) out.push(out.shift()!);
  return out;
}

const codeOf = (line: string) => stripComment(line).trim();

/**
 * 이미 코드에 들어간 보기 조각 (조각마다 true/false). 시작 코드보다 늘어난 만큼만 "썼다" 로 센다
 * (빈칸이 아닌 줄에 이미 같은 코드가 있을 수 있다)
 */
export function usedChoices(code: string, startCode: string, choices: readonly string[]): boolean[] {
  const count = (src: string) => {
    const m = new Map<string, number>();
    for (const l of src.split("\n")) {
      const t = blankShape(codeOf(l));
      if (t) m.set(t, (m.get(t) ?? 0) + 1);
    }
    return m;
  };
  const now = count(code);
  const start = count(startCode);
  const left = new Map<string, number>();
  return choices.map((choice) => {
    const t = blankShape(choice);
    if (!left.has(t)) left.set(t, Math.max(0, (now.get(t) ?? 0) - (start.get(t) ?? 0)));
    const n = left.get(t)!;
    if (n > 0) left.set(t, n - 1);
    return n > 0;
  });
}

/** 코드가 쓰는 이름 (= 로 값을 넣는 이름, def 이름) 나온 순서대로 */
export function definedNames(code: string): string[] {
  const names: string[] = [];
  for (const l of codeLines(code)) {
    const m = /^([A-Za-z_]\w*)\s*=(?!=)/.exec(l.text) ?? /^def\s+([A-Za-z_]\w*)/.exec(l.text) ?? /^for\s+([A-Za-z_]\w*)\s+in\b/.exec(l.text);
    if (m && !names.includes(m[1])) names.push(m[1]);
  }
  return names;
}

/** 직접 단계: 빈 화면에 안내 주석만 */
export function directCode(code: string): string {
  const names = definedNames(code);
  return [
    "# 블록 없이 처음부터 직접 써 보세요",
    ...(names.length ? [`# 쓸 이름: ${names.join(", ")}`] : []),
    "",
  ].join("\n");
}

/* ---------- 단계 붙이기 ---------- */

/** 대상 코드를 앞에서 쓴 단계 (실행 · 미션 · 설계) — 무엇을 하는 코드인지 알려 줄 때 쓴다 */
function sourceStep(chapter: Chapter, file: string): Step | undefined {
  return allSteps(chapter).find((s) =>
    (s.type === "run" && s.code === file)
    || (s.type === "mission" && (s.answerCode === file || s.answerVariants?.some((v) => v.file === file)))
    || (s.type === "design" && s.targetCode === file));
}

function buildStep(chapter: Chapter, reflect: StepOf<"reflect">, level: Exclude<RewriteLevel, "off">, optional: boolean): StepOf<"mission"> {
  const target = reflect.lineExplain;
  const src = sourceStep(chapter, target);
  const what = src ? `앞에서 한 **「${src.title.split(" — ")[0]}」** 의 코드예요.` : "오늘 만든 코드예요.";
  const expected = src?.type === "run" && src.expected ? `\n\n이 코드를 올리면: ${src.expected}` : "";
  const blank = level === "blank";
  return {
    id: REWRITE_STEP_ID,
    type: "mission",
    title: "코드로 다시 쓰기 — 블록 없이 내 손으로",
    minutes: blank ? 6 : 10,
    body: blank
      ? [
        "블록으로 만든 것을 이제 **코드로** 써 봐요. 코드 군데군데 점선 빈칸이 있어요. 빈칸에 들어갈 코드는 **보기**에 다 있어요. 보기를 보고 **직접** 써요.",
        `${what} 바로 다음 성찰에서 이 코드를 한 줄씩 설명해요.${expected}`,
      ].join("\n\n")
      : [
        "블록으로 만든 것을 이제 **코드로 직접** 써요. 보고 따라 치지 말고, 머릿속에서 꺼내 써야 오래 기억에 남아요.",
        `${what} 바로 다음 성찰에서 이 코드를 한 줄씩 설명해요.${expected}`,
      ].join("\n\n"),
    todo: blank
      ? ["보기를 보고 빈칸에 직접 쓰기", "실행해서 앞에서처럼 움직이는지 보기", "판정 받기"]
      : ["앞의 코드를 떠올리며 처음부터 쓰기", "실행해서 앞에서처럼 움직이는지 보기", "판정 받기"],
    instructions: blank
      ? "코드의 점선 빈칸을 눌러 **보기**를 보고 직접 써요.\n- 빈칸 옆 `#` 뒤의 말이 힌트예요\n- 잘못 쓴 글은 고치거나 지울 수 있어요"
      : "블록 없이 **빈 화면에서 처음부터** 코드를 써요.\n- 위 주석의 이름을 그대로 써요\n- 숫자는 내 값으로 바꿔도 괜찮아요\n- 판정이 알려 주는 줄부터 다시 봐요",
    hint: blank
      ? (src ? `「${src.title.split(" — ")[0]}」 단계의 블록 순서를 떠올려 보세요. 위에서부터 한 칸씩, 힌트(# 뒤의 말)와 같은 일을 하는 코드를 보기에서 찾아 직접 써요` : "위에서부터 한 칸씩, 힌트(# 뒤의 말)와 같은 일을 하는 코드를 보기에서 찾아 직접 써요")
      : (src ? `막히면 「${src.title.split(" — ")[0]}」 단계에서 블록으로 만든 모양을 떠올려 보세요. 한 줄씩 위에서부터요` : "한 줄씩 위에서부터 떠올려 보세요"),
    code: REWRITE_START_FILE,
    rules: [{ rewriteOf: { file: target }, fail: REWRITE_FAIL }],
    answerCode: target,
    rewrite: level,
    ...(optional ? { optional: true } : {}),
  };
}

/** 자율 프로젝트 id 머리 (src/track/projects/recipe.ts 의 PROJECT_PREFIX 와 같다 — 서로 물리지 않게 여기에는 글자로 둔다) */
const PROJECT_ID = /^mix-/;

/**
 * 덧붙이는 단계(다시 쓰기 · 고장 찾기)가 들어갈 자리. 보통은 성찰 바로 앞.
 * 자율 프로젝트(PRIMM)는 「살펴보기」 의 디버깅 바로 뒤 — 주어진 코드를 파고드는 일이라 「만들기」 앞에 온다
 * (먼저 붙은 덧붙임 단계가 있으면 그 뒤).
 */
export function extraStepPlace(chapter: Chapter, extraIds: readonly string[]): { partIndex: number; at: number } | null {
  if (PROJECT_ID.test(chapter.id)) {
    const partIndex = chapter.parts.findIndex((p) => p.steps.some((s) => s.type === "debug"));
    if (partIndex >= 0) {
      const steps = chapter.parts[partIndex].steps;
      let at = steps.findIndex((s) => s.type === "debug") + 1;
      while (at < steps.length && extraIds.includes(steps[at].id)) at++;
      return { partIndex, at };
    }
  }
  const partIndex = chapter.parts.findIndex((p) => p.steps.some((s) => s.type === "reflect"));
  if (partIndex < 0) return null;
  return { partIndex, at: chapter.parts[partIndex].steps.findIndex((s) => s.type === "reflect") };
}

/**
 * 챕터에 「코드로 다시 쓰기」 단계를 붙인 챕터 (성찰 바로 앞, 같은 부 안). off 거나 성찰이 없으면 그대로.
 * 이미 성찰까지 마친 학생에게는 건너뛸 수 있는 단계로 붙여(optional) 마친 챕터가 다시 열리지 않게 한다.
 */
export function withRewrite<C extends Chapter & { files: Readonly<Record<string, string>> }>(chapter: C, level: RewriteLevel, records?: Records | null): C {
  if (level === "off") return chapter;
  if (allSteps(chapter).some((s) => s.id === REWRITE_STEP_ID)) return chapter;
  const partIndex = chapter.parts.findIndex((p) => p.steps.some((s) => s.type === "reflect"));
  if (partIndex < 0) return chapter;
  const part = chapter.parts[partIndex];
  const at = part.steps.findIndex((s) => s.type === "reflect");
  const reflect = part.steps[at] as StepOf<"reflect">;
  const target = chapter.files[reflect.lineExplain];
  if (target === undefined) return chapter;
  const optional = records?.[reflect.id]?.status === "done" && records?.[REWRITE_STEP_ID]?.status !== "done";
  const step = buildStep(chapter, reflect, level, optional);
  const place = extraStepPlace(chapter, []) ?? { partIndex, at };
  const parts = chapter.parts.map((p, i) => (i === place.partIndex ? { ...p, steps: [...p.steps.slice(0, place.at), step, ...p.steps.slice(place.at)] } : p));
  const start = level === "blank" ? blankCode(target) : directCode(target);
  return { ...chapter, parts, files: { ...chapter.files, [REWRITE_START_FILE]: start } };
}

/**
 * 화면이 쓸 단계: 열람(review)이면 학생 기록에 이 단계가 있을 때만 보여 주고(단계 모양은 판정과 상관없다),
 * 아니면 호스트 설정(없으면 off).
 */
export function rewriteLevelFor(setting: RewriteLevel | undefined, records: Records | null | undefined, review = false): RewriteLevel {
  if (review) return records?.[REWRITE_STEP_ID] ? "blank" : "off";
  return setting ?? "off";
}
