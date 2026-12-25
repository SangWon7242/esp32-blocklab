import { stripComment } from "@/parser/normalize";
import { allSteps } from "./gating";
import { REWRITE_STEP_ID, extraStepPlace, seededShuffle, type RewriteLevel } from "./rewrite";
import type { Chapter, Step, StepOf } from "./schema";

export const BUG_HUNT_STEP_ID = "bughunt";
export type BugHuntProblem = { kind: string; code: string; line: number; error?: string; errorLine?: number; symptom: string; hints: string[] };
type Candidate = Omit<BugHuntProblem, "code" | "hints"> & { replacement: string; area: string; detail: string };

/** 한 줄에 한 고장만 심을 수 있는 자리들을 모은다. */
export function bugHuntCandidates(code: string): BugHuntProblem[] {
  const lines = code.split("\n");
  const candidates: Candidate[] = [];
  const usedPins = new Set([...code.matchAll(/\bPin\(\s*(\d+)/g)].map((m) => m[1]));
  const fakePin = ["25", "26", "27", "32", "33", "15", "2"].find((pin) => !usedPins.has(pin));
  const add = (i: number, kind: string, replacement: string, symptom: string, area: string, detail: string, error?: string, errorLine = i + 1) => {
    const original = stripComment(lines[i]).replace(/\s+$/, "");
    if (replacement === original) return;
    candidates.push({ kind, replacement: replacement + lines[i].slice(stripComment(lines[i]).replace(/\s+$/, "").length), line: i + 1, symptom, area, detail, ...(error ? { error, errorLine } : {}) });
  };
  lines.forEach((raw, i) => {
    const line = stripComment(raw).replace(/\s+$/, "");
    const t = line.trim();
    if (!t || /^(?:from\s+\S+\s+import|import)\b/.test(t)) return;
    const syntax = "SyntaxError: invalid syntax";
    if (/^(?:if|elif|else|while|for|def)\b.*:\s*$/.test(t)) add(i, "colon", line.replace(/:$/, ""), "프로그램이 시작하지 않고 오류가 나요", /^def\b/.test(t) ? "함수를 만드는 줄을 봐요" : "조건이나 반복을 시작하는 줄들을 봐요", "줄 끝에 필요한 기호가 빠졌어요", syntax);
    if (/^\s+\S/.test(line) && i > 0 && /:\s*$/.test(stripComment(lines[i - 1]).trim())) add(i, "indent", line.trimStart(), "프로그램이 시작하지 않고 들여쓰기 오류가 나요", /^def\b/.test(stripComment(lines[i - 1]).trim()) ? "함수 바로 아래 줄을 봐요" : "반복이나 조건 바로 아래 줄을 봐요", "안쪽으로 들어가야 할 줄이 맨 앞으로 나왔어요", "IndentationError: expected an indented block");
    if (/\bif\b.*==/.test(t)) add(i, "equals", line.replace("==", "="), "조건을 읽다가 오류가 나요", "조건을 비교하는 줄을 봐요", "같은지 비교하는 기호가 잘못됐어요", syntax);
    if (/\.value\([01]\)/.test(line) && !/\b(?:trig|motor)\w*\.value/.test(line)) add(i, "value", line.replace(/\.value\(([01])\)/, (_, n: string) => `.value(${n === "1" ? "0" : "1"})`), "켜져야 할 때 꺼지고, 꺼져야 할 때 켜져요", "켜고 끄는 줄들을 봐요", "켜고 끄는 값이 뒤바뀌었어요");
    if (/\.(on|off)\(\)/.test(line)) add(i, "onoff", line.replace(/\.(on|off)\(\)/, (_, n: string) => `.${n === "on" ? "off" : "on"}()`), "켜져야 할 때 꺼지고, 꺼져야 할 때 켜져요", "켜고 끄는 줄들을 봐요", "켜고 끄는 명령이 뒤바뀌었어요");
    if (fakePin && /\bPin\(\s*\d+/.test(line)) {
      add(i, "pin", line.replace(/(\bPin\(\s*)(\d+)/, `$1${fakePin}`), "부품이 전혀 반응하지 않아요. 배선도의 핀과 코드의 핀이 달라요", "핀을 정하는 줄들을 봐요", "핀 번호가 배선과 달라요");
    }
    if (/Pin\.(OUT|IN)\b/.test(line)) {
      add(i, "direction", line.replace(/Pin\.(OUT|IN)\b/, (_, n: string) => `Pin.${n === "OUT" ? "IN" : "OUT"}`), /Pin\.OUT/.test(line) ? "출력 부품이 꿈쩍도 안 해요" : "센서나 버튼 값이 안 바뀌어요", "핀의 방향을 정하는 줄들을 봐요", "입력과 출력 방향이 뒤바뀌었어요");
    }
    // 숫자는 그대로 두고 단위만 바꿔 원래 값을 추론할 수 있게 한다.
    const sleep = /(?<![\w.])time\.sleep(_ms)?\(\s*(\d+)\s*\)/.exec(line);
    if (sleep && Number(sleep[2]) >= 1) {
      const replacement = line.replace(/\bsleep(_ms)?(?=\()/, sleep[1] ? "sleep" : "sleep_ms");
      add(i, "sleep", replacement, sleep[1] ? "기다리는 시간이 너무 길어 멈춘 것 같아요" : "너무 빨라서 움직임이 잘 안 보여요", "기다리는 시간을 정하는 줄들을 봐요", "기다리는 시간의 단위가 잘못됐어요");
    }
    if (/^(?:if|elif|while)\b.*\bin\b/.test(t) && !/\bnot\s+in\b/.test(t)) {
      add(i, "membership", line.replace(/\bin\b/, "not in"), "조건에 맞을 때와 맞지 않을 때의 결과가 뒤바뀌어요", "목록에 들어 있는지 확인하는 줄을 봐요", "목록에 있는지 확인하는 조건이 반대예요");
    }
    if (/\b(?:if|elif|while)\b.*==/.test(t)) add(i, "equality", line.replace("==", "!="), "같을 때와 다를 때의 결과가 뒤바뀌어요", "같은지 비교하는 줄들을 봐요", "같은지 비교하는 조건이 반대예요");
    if (/\b(?:if|elif|while)\b.*(?:<=|>=|<|>)/.test(t)) add(i, "comparison", line.replace(/<=|>=|<|>/, (op) => ({"<": ">", ">": "<", "<=": ">=", ">=": "<="})[op]!), "조건과 반대로 움직여요", "조건을 비교하는 줄들을 봐요", "크기를 비교하는 방향이 반대예요");
    if (/\brange\(\s*[2-9]\d*\s*\)/.test(line)) add(i, "range", line.replace(/(\brange\(\s*)(\d+)/, (_, pre: string, n: string) => pre + (Number(n) - 1)), "마지막 하나가 빠져요", "반복 횟수를 정하는 줄들을 봐요", "반복 횟수가 하나 모자라요");
  });
  const defined = new Set<string>();
  lines.forEach((raw, i) => {
    const line = stripComment(raw).replace(/\s+$/, "");
    const t = line.trim();
    if (!t || /^(?:from\s+\S+\s+import|import|def)\b/.test(t)) return;
    const definition = /^([A-Za-z_]\w*)\s*=(?!=)/.exec(t);
    for (const name of defined) {
      if (name.length < 2 || definition?.[1] === name || name[0] === name[1]) continue;
      const pattern = new RegExp(`(?<![\\w.])${name}(?![\\w]|\\s*=(?!=))`);
      const masked = line.replace(/("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')/g, (part) => " ".repeat(part.length));
      const match = pattern.exec(masked);
      if (!match) continue;
      const wrong = name[1] + name[0] + name.slice(2);
      // 숫자로 시작하면 NameError 가 아니라 SyntaxError 가 된다 (i2c → 2ic)
      if (!/^[A-Za-z_]\w*$/.test(wrong)) continue;
      if (new RegExp(`(?<![\\w])${wrong}(?![\\w])`).test(code)) continue;
      add(i, "name", line.slice(0, match.index) + wrong + line.slice(match.index + name.length), "프로그램이 이름을 찾지 못해 오류가 나요", "앞에서 정한 이름을 쓰는 줄들을 봐요", "이름의 글자 순서가 달라요", `NameError: name '${wrong}' isn't defined`);
      break;
    }
    if (definition) defined.add(definition[1]);
  });
  return candidates.map(({ replacement, area, detail, ...p }) => ({ ...p, code: lines.map((line, i) => i === p.line - 1 ? replacement : line).join("\n"), hints: ["원래는 어떻게 움직여야 하나요? 실제로는 어떻게 됐나요?", area, `${p.line}번 줄이 수상해요`, detail] }));
}

export function makeBugHunts(code: string, count: number, seed: string): BugHuntProblem[] {
  const candidates = bugHuntCandidates(code);
  const errors = seededShuffle(candidates.filter((c) => c.error), `${seed}:error`);
  const actions = seededShuffle(candidates.filter((c) => !c.error), `${seed}:action`);
  const first = errors.find((e) => count < 2 || actions.some((a) => a.line !== e.line));
  if (!first) return [];
  const second = actions.find((a) => a.line !== first.line);
  return count >= 2 && second ? [first, second] : [first];
}

/** 이름과 숫자를 보존하며 주석과 기호 둘레 공백, 따옴표 종류만 무시한다. */
export function bugHuntDiff(actual: string, expected: string): number | null {
  const lines = (code: string) => {
    const stack = [0];
    return code.replace(/\t/g, "    ").split("\n").flatMap((raw, i) => {
      const line = stripComment(raw).replace(/\s+$/, "");
      if (!line.trim()) return [];
      const width = line.length - line.trimStart().length;
      let dedented = false;
      while (stack.length > 1 && width < stack[stack.length - 1]) { stack.pop(); dedented = true; }
      const invalidIndent = dedented && width !== stack[stack.length - 1];
      if (!invalidIndent && width > stack[stack.length - 1]) stack.push(width);
      const tokens = line.trim().match(/(?:"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')|[A-Za-z_]\w*|(?:\d+\.\d*|\.\d+|\d+)|==|!=|<=|>=|\*\*|\/\/|\S/g) ?? [];
      return [{ no: i + 1, indent: invalidIndent ? -1 : stack.length - 1, tokens: tokens.map((t) => /^['"]/.test(t) ? `문자열:${t.slice(1, -1)}` : /^(?:\d+\.?\d*|\.\d+)$/.test(t) ? String(Number(t)) : t) }];
    });
  };
  const a = lines(actual), e = lines(expected);
  for (let i = 0; i < Math.max(a.length, e.length); i++) {
    if (!a[i]) return (a.at(-1)?.no ?? 0) + 1;
    if (!e[i] || a[i].indent !== e[i].indent || JSON.stringify(a[i].tokens) !== JSON.stringify(e[i].tokens)) return a[i].no;
  }
  return null;
}

type Records = Readonly<Record<string, { status: string; input?: Record<string, unknown> } | undefined>>;
export function bugHuntLevelFor(level: RewriteLevel | undefined, records: Records | null | undefined, review = false): RewriteLevel {
  if (!review) return level ?? "off";
  const record = records?.[BUG_HUNT_STEP_ID];
  if (!record) return "off";
  return record.input?.level === "direct" ? "direct" : "blank";
}
/** 「원래는」 칸에 쓸 말: 실행 단계의 expected, 설계 단계의 우리말 설계도, 미션 설명 첫 문장 순. 없으면 주석을 보라는 안내 */
function expectedOf(src: Step | undefined): string {
  const plain = (text: string) => text.replace(/\*\*|`/g, "").replace(/\s+/g, " ").trim();
  if (src?.type === "run" && src.expected) return plain(src.expected);
  if (src?.type === "design" && src.pseudocode?.length) {
    return src.pseudocode.map((p) => plain(p.blank ? p.text.replace(/_{2,}/, String(p.blank.answer)) : p.text)).join(" → ");
  }
  if (src?.type === "mission") {
    const first = plain((src.instructions ?? src.body ?? "").split(/(?<=\.)\s|\n|^- /)[0]);
    if (first) return first;
  }
  return "오늘 만든 코드처럼 움직여요. 줄 끝 # 주석이 그 줄이 할 일이에요";
}

export function withBugHunt<C extends Chapter & { files: Readonly<Record<string, string>> }>(chapter: C, level: RewriteLevel, records?: Records | null): C {
  if (level === "off" || allSteps(chapter).some((s) => s.id === BUG_HUNT_STEP_ID)) return chapter;
  const partIndex = chapter.parts.findIndex((p) => p.steps.some((s) => s.type === "reflect"));
  if (partIndex < 0) return chapter;
  const part = chapter.parts[partIndex];
  const at = part.steps.findIndex((s) => s.type === "reflect");
  const reflect = part.steps[at] as StepOf<"reflect">;
  const code = chapter.files[reflect.lineExplain];
  if (code === undefined) return chapter;
  const problems = makeBugHunts(code, level === "direct" ? 2 : 1, chapter.id);
  if (problems.length !== (level === "direct" ? 2 : 1)) return chapter;
  const src = allSteps(chapter).find((s) => s.id !== REWRITE_STEP_ID && (
    (s.type === "run" && s.code === reflect.lineExplain)
    || (s.type === "mission" && (s.answerCode === reflect.lineExplain || s.answerVariants?.some((v) => v.file === reflect.lineExplain)))
    || (s.type === "design" && s.targetCode === reflect.lineExplain)));
  const step: StepOf<"bughunt"> = { id: BUG_HUNT_STEP_ID, type: "bughunt", minutes: 6, title: "고장 난 코드 고치기", targetCode: reflect.lineExplain, expected: expectedOf(src),
    body: "디버깅은 네 단계로 해요. 증상을 읽고, 고장 난 줄을 찾고, 코드를 고친 뒤, 무엇이 틀렸는지 말해요.\n\n바로 고치지 말고 줄부터 찾아요. 오류 글이 있으면 줄 번호와 낱말부터 읽어요. 고치다 꼬이면 처음 코드로 되돌려요.",
    todo: ["증상 읽기", "고장 난 줄 찾기", "코드 고치기", "무엇이 틀렸는지 말하기"], level, problems, ...(records?.[reflect.id]?.status === "done" && records?.[BUG_HUNT_STEP_ID]?.status !== "done" ? { optional: true } : {}) };
  const place = extraStepPlace(chapter, [REWRITE_STEP_ID]) ?? { partIndex, at };
  return { ...chapter, parts: chapter.parts.map((p, i) => i === place.partIndex ? { ...p, steps: [...p.steps.slice(0, place.at), step, ...p.steps.slice(place.at)] } : p) };
}

/**
 * 콘솔 오류 글을 쉬운 말로 (정답은 말하지 않는다). [영어 조각, 뜻] 쌍을 화면에 보이는 차례대로.
 * 맨 앞은 「line N」(몇 번 줄을 읽다가 멈췄는지), 다음은 오류 이름, 그 다음은 설명 글.
 */
export function errorMeaning(error: string, line?: number): [string, string][] {
  const out: [string, string][] = [];
  if (line) out.push([`line ${line}`, `${line}번 줄을 읽다가 멈췄어요. 그 줄이나 바로 위 줄을 먼저 봐요.`]);
  const [, name = "", detail = ""] = /^(\w+):\s*(.*)$/.exec(error.trim()) ?? [];
  const names: Record<string, string> = {
    SyntaxError: "문법 오류예요. 파이썬의 글쓰기 규칙에 맞지 않는 곳이 있어서, 프로그램을 시작하기도 전에 멈췄어요.",
    IndentationError: "들여쓰기 오류예요. 줄 앞의 띄어쓰기(안쪽으로 들어간 정도)가 맞지 않아요.",
    NameError: "이름 오류예요. 파이썬이 모르는 이름을 썼어요.",
    TypeError: "자료 종류 오류예요. 숫자 · 글자처럼 종류가 맞지 않는 값을 함께 썼어요.",
    ValueError: "값 오류예요. 종류는 맞지만 쓸 수 없는 값이에요.",
    AttributeError: "속성 오류예요. 그 부품(변수)에는 없는 기능을 부르려고 했어요.",
  };
  if (names[name]) out.push([name, names[name]]);
  const undefinedName = /^name '([^']+)' is(?:n't| not) defined$/.exec(detail);
  if (detail === "invalid syntax") out.push([detail, "「잘못된 문법」이라는 뜻이에요. 빠진 기호나 잘못 쓴 기호가 있는지 봐요."]);
  else if (detail === "expected an indented block") out.push([detail, "「안쪽으로 들여 쓴 줄이 와야 해요」라는 뜻이에요. 콜론(:)으로 끝나는 줄 바로 아래를 봐요."]);
  else if (undefinedName) out.push([detail, `「${undefinedName[1]} 라는 이름은 만든 적이 없어요」라는 뜻이에요. 앞에서 만든 이름과 글자 하나하나 견줘 봐요.`]);
  return out;
}
